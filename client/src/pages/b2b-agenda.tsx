import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Loader2, ArrowLeft, Phone, UserCheck, Settings2, Clock,
  CheckCircle2, CalendarClock, ChevronLeft, ChevronRight, ExternalLink,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

const TASK_TYPE_CONFIG: Record<string, { label: string; icon: typeof Phone; color: string; bg: string }> = {
  CALL: { label: 'Llamada', icon: Phone, color: 'text-blue-400', bg: 'bg-blue-500/10' },
  FOLLOW_UP: { label: 'Seguimiento', icon: UserCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  ADJUSTMENT: { label: 'Ajuste', icon: Settings2, color: 'text-amber-400', bg: 'bg-amber-500/10' },
};

const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DAY_NAMES_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function getWeekRange(offset: number) {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset + offset * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { from: monday, to: sunday };
}

function getDaysOfWeek(from: Date): Date[] {
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(from);
    d.setDate(from.getDate() + i);
    days.push(d);
  }
  return days;
}

function formatTime(dateStr: string) {
  return new Date(dateStr).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function isSameDay(d1: Date, d2: Date) {
  return d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth() && d1.getDate() === d2.getDate();
}

function isToday(d: Date) {
  return isSameDay(d, new Date());
}

function isPast(d: Date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

export default function B2BAgenda() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [weekOffset, setWeekOffset] = useState(0);
  const [tasks, setTasks] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ALL');
  const [filterClient, setFilterClient] = useState('ALL');
  const [markingDoneId, setMarkingDoneId] = useState<string | null>(null);
  const [rescheduleTask, setRescheduleTask] = useState<any | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  const { from, to } = useMemo(() => getWeekRange(weekOffset), [weekOffset]);
  const days = useMemo(() => getDaysOfWeek(from), [from]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
      });
      const [tasksRes, clientsRes] = await Promise.all([
        apiRequest('GET', `/api/b2b/tasks?${params}`),
        apiRequest('GET', '/api/b2b/clients'),
      ]);
      setTasks(await tasksRes.json());
      setClients(await clientsRes.json());
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar la agenda.' });
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    if (user?.role === 'B2B') fetchData();
  }, [user, fetchData]);

  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      if (filterType !== 'ALL' && t.type !== filterType) return false;
      if (filterClient !== 'ALL' && t.clientId !== filterClient) return false;
      return true;
    });
  }, [tasks, filterType, filterClient]);

  const tasksByDay = useMemo(() => {
    const map = new Map<number, any[]>();
    days.forEach((_, i) => map.set(i, []));
    filteredTasks.forEach(t => {
      const taskDate = new Date(t.scheduledAt);
      const dayIndex = days.findIndex(d => isSameDay(d, taskDate));
      if (dayIndex >= 0) {
        map.get(dayIndex)!.push(t);
      }
    });
    map.forEach((arr) => arr.sort((a: any, b: any) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()));
    return map;
  }, [filteredTasks, days]);

  const handleMarkDone = async (taskId: string) => {
    setMarkingDoneId(taskId);
    try {
      await apiRequest('PATCH', `/api/b2b/tasks/${taskId}`, { status: 'DONE' });
      setTasks(prev => prev.filter(t => t.id !== taskId));
      toast({ title: 'Completada', description: 'Tarea marcada como hecha.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar.' });
    } finally {
      setMarkingDoneId(null);
    }
  };

  const openReschedule = (task: any) => {
    const d = new Date(task.scheduledAt);
    setRescheduleDate(d.toISOString().slice(0, 10));
    setRescheduleTime(d.toTimeString().slice(0, 5));
    setRescheduleTask(task);
  };

  const handleReschedule = async () => {
    if (!rescheduleTask || !rescheduleDate || !rescheduleTime) return;
    const scheduledAt = new Date(`${rescheduleDate}T${rescheduleTime}`);
    if (scheduledAt <= new Date()) {
      toast({ variant: 'destructive', title: 'Error', description: 'La fecha debe ser en el futuro.' });
      return;
    }
    setRescheduling(true);
    try {
      const updated = await (await apiRequest('PATCH', `/api/b2b/tasks/${rescheduleTask.id}`, {
        scheduledAt: scheduledAt.toISOString(),
      })).json();
      setTasks(prev => prev.map(t => t.id === rescheduleTask.id ? { ...t, ...updated } : t));
      toast({ title: 'Reprogramada', description: 'Tarea movida correctamente.' });
      setRescheduleTask(null);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo reprogramar.' });
    } finally {
      setRescheduling(false);
    }
  };

  const weekLabel = `${from.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${to.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')} data-testid="button-back">
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2" data-testid="text-agenda-title">
          <CalendarClock className="w-6 h-6 text-primary" /> Agenda semanal
        </h2>
      </div>

      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" onClick={() => setWeekOffset(w => w - 1)} data-testid="button-prev-week">
          <ChevronLeft size={20} />
        </Button>
        <div className="text-center">
          <span className="text-sm font-medium" data-testid="text-week-label">{weekLabel}</span>
          {weekOffset !== 0 && (
            <Button variant="link" size="sm" className="text-xs text-primary ml-2 p-0 h-auto" onClick={() => setWeekOffset(0)} data-testid="button-today-week">
              Hoy
            </Button>
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={() => setWeekOffset(w => w + 1)} data-testid="button-next-week">
          <ChevronRight size={20} />
        </Button>
      </div>

      <div className="flex gap-2 flex-wrap">
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-[140px] bg-card border-border text-sm h-8" data-testid="select-filter-type">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos los tipos</SelectItem>
            <SelectItem value="FOLLOW_UP">Seguimiento</SelectItem>
            <SelectItem value="CALL">Llamada</SelectItem>
            <SelectItem value="ADJUSTMENT">Ajuste</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterClient} onValueChange={setFilterClient}>
          <SelectTrigger className="w-[160px] bg-card border-border text-sm h-8" data-testid="select-filter-client">
            <SelectValue placeholder="Cliente" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos los clientes</SelectItem>
            {clients.map((c: any) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[30vh] space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" data-testid="loader-agenda" />
        </div>
      ) : (
        <div className="space-y-4">
          {days.map((day, dayIndex) => {
            const dayTasks = tasksByDay.get(dayIndex) || [];
            const today = isToday(day);
            const past = isPast(day) && !today;

            return (
              <div key={dayIndex} data-testid={`day-column-${dayIndex}`}>
                <div className={`flex items-center gap-2 mb-2 ${today ? 'text-primary' : past ? 'text-muted-foreground/50' : 'text-foreground'}`}>
                  <span className={`text-xs font-bold uppercase tracking-wider ${today ? 'bg-primary text-primary-foreground px-2 py-0.5 rounded-full' : ''}`} data-testid={`text-day-name-${dayIndex}`}>
                    {DAY_NAMES[day.getDay()]}
                  </span>
                  <span className="text-xs text-muted-foreground" data-testid={`text-day-date-${dayIndex}`}>
                    {day.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                  </span>
                  <span className="text-[10px] text-muted-foreground/50">({dayTasks.length})</span>
                </div>

                {dayTasks.length === 0 ? (
                  <div className={`text-xs py-2 pl-4 border-l-2 ${today ? 'border-primary/20' : 'border-border'} text-muted-foreground/40`}>
                    Sin tareas
                  </div>
                ) : (
                  <div className="space-y-2">
                    {dayTasks.map((task: any) => {
                      const config = TASK_TYPE_CONFIG[task.type] || { label: task.type, icon: Clock, color: 'text-muted-foreground', bg: 'bg-muted' };
                      const IconComp = config.icon;
                      const overdue = new Date(task.scheduledAt) < new Date() && task.status === 'SCHEDULED';

                      return (
                        <Card key={task.id} className={`bg-card border ${overdue ? 'border-red-500/20 bg-red-500/5' : today ? 'border-primary/20' : 'border-border'}`} data-testid={`card-task-${task.id}`}>
                          <CardContent className="p-3">
                            <div className="flex items-start gap-3">
                              <div className={`w-8 h-8 rounded-full ${config.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                                <IconComp className={`w-3.5 h-3.5 ${config.color}`} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={`text-[10px] font-semibold uppercase ${config.color}`} data-testid={`text-task-type-${task.id}`}>{config.label}</span>
                                  {overdue && <span className="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full font-medium">Vencida</span>}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-sm font-medium truncate" data-testid={`text-task-client-${task.id}`}>{task.clientName || task.clientId}</span>
                                  <button
                                    className="text-muted-foreground/50 hover:text-primary transition-colors shrink-0"
                                    onClick={() => setLocation(`/clients/${task.clientId}`)}
                                    data-testid={`link-client-${task.id}`}
                                  >
                                    <ExternalLink size={11} />
                                  </button>
                                </div>
                                <div className="text-[10px] text-muted-foreground/60 mt-0.5 flex items-center gap-1" data-testid={`text-task-time-${task.id}`}>
                                  <Clock size={10} />
                                  {formatTime(task.scheduledAt)}
                                </div>
                                {task.notes && (
                                  <div className="text-[11px] text-muted-foreground mt-1 line-clamp-1" data-testid={`text-task-notes-${task.id}`}>{task.notes}</div>
                                )}
                              </div>
                              <div className="flex flex-col gap-1 shrink-0">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-emerald-400 hover:bg-emerald-500/10 text-[11px]"
                                  onClick={() => handleMarkDone(task.id)}
                                  disabled={markingDoneId === task.id}
                                  data-testid={`button-done-${task.id}`}
                                >
                                  {markingDoneId === task.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1" />}
                                  Hecho
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-blue-400 hover:bg-blue-500/10 text-[11px]"
                                  onClick={() => openReschedule(task)}
                                  data-testid={`button-reschedule-${task.id}`}
                                >
                                  <CalendarClock className="w-3.5 h-3.5 mr-1" />
                                  Mover
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rescheduleTask && (
        <>
          <div className="fixed inset-0 z-50 bg-black/60" onClick={() => { setRescheduleTask(null); }} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[90%] max-w-sm bg-card border border-border rounded-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200" data-testid="modal-reschedule">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <CalendarClock size={18} className="text-primary" />
              Reprogramar tarea
            </h3>
            <p className="text-sm text-muted-foreground">
              {TASK_TYPE_CONFIG[rescheduleTask.type]?.label || rescheduleTask.type} — {rescheduleTask.clientName || rescheduleTask.clientId}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Fecha</label>
                <Input
                  type="date"
                  value={rescheduleDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="bg-background border-border"
                  data-testid="input-reschedule-date"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Hora</label>
                <Input
                  type="time"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="bg-background border-border"
                  data-testid="input-reschedule-time"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setRescheduleTask(null)}
                data-testid="button-cancel-reschedule"
              >
                Cancelar
              </Button>
              <Button
                className="flex-1"
                onClick={handleReschedule}
                disabled={!rescheduleDate || !rescheduleTime || rescheduling}
                data-testid="button-confirm-reschedule"
              >
                {rescheduling ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                Confirmar
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
