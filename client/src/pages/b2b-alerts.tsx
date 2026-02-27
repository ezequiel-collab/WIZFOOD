import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Loader2, AlertTriangle, CheckCircle2, Trash2, ArrowLeft, Zap, Bell,
  ShieldCheck, ShieldAlert, Clock, Phone, UserCheck, Settings2, CalendarClock,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

const TASK_TYPE_CONFIG: Record<string, { label: string; icon: typeof Phone; color: string }> = {
  CALL: { label: 'Llamada', icon: Phone, color: 'text-blue-400' },
  FOLLOW_UP: { label: 'Seguimiento', icon: UserCheck, color: 'text-emerald-400' },
  ADJUSTMENT: { label: 'Ajuste', icon: Settings2, color: 'text-amber-400' },
};

function formatDateTime(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('es-ES', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export default function B2BAlerts() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [pendingVerifications, setPendingVerifications] = useState<any[]>([]);
  const [dueTasks, setDueTasks] = useState<any[]>([]);
  const [upcomingTasks, setUpcomingTasks] = useState<any[]>([]);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [markingDoneId, setMarkingDoneId] = useState<string | null>(null);
  const [rescheduleTask, setRescheduleTask] = useState<any | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  const [oldAlerts, setOldAlerts] = useState<any[]>([]);
  const [showResolved, setShowResolved] = useState(false);
  const [scanning, setScanning] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [alertsRes, oldAlertsRes] = await Promise.all([
        apiRequest('GET', '/api/b2b/alerts'),
        apiRequest('GET', `/api/b2b/risk-alerts?resolved=${showResolved}`).catch(() => null),
      ]);
      const data = await alertsRes.json();
      setPendingVerifications(data.pendingVerifications || []);
      setDueTasks(data.dueTasks || []);
      setUpcomingTasks(data.upcomingTasks || []);

      if (oldAlertsRes) {
        try {
          const oldData = await oldAlertsRes.json();
          if (Array.isArray(oldData)) setOldAlerts(oldData);
        } catch {}
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [showResolved]);

  useEffect(() => {
    if (user?.role !== 'B2B') return;
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [user, fetchData]);

  const handleVerify = async (clientId: string) => {
    setVerifyingId(clientId);
    try {
      await apiRequest('POST', `/api/b2b/clients/${clientId}/verify`);
      setPendingVerifications(prev => prev.filter(c => c.id !== clientId));
      toast({ title: 'Verificado', description: 'El usuario fue validado correctamente.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo verificar.' });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleClaim = async (clientId: string) => {
    setClaimingId(clientId);
    try {
      await apiRequest('POST', `/api/b2b/clients/${clientId}/claim`);
      setPendingVerifications(prev => prev.map(c => c.id === clientId ? { ...c, isOrphaned: false } : c));
      toast({ title: 'Cliente asignado', description: 'Ahora sos el nutricionista de este cliente.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo tomar el cliente.' });
    } finally {
      setClaimingId(null);
    }
  };

  const handleMarkDone = async (taskId: string) => {
    setMarkingDoneId(taskId);
    try {
      await apiRequest('PATCH', `/api/b2b/tasks/${taskId}`, { status: 'DONE' });
      setDueTasks(prev => prev.filter(t => t.id !== taskId));
      setUpcomingTasks(prev => prev.filter(t => t.id !== taskId));
      toast({ title: 'Completada', description: 'Tarea marcada como hecha.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar.' });
    } finally {
      setMarkingDoneId(null);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduleTask || !rescheduleDate) return;
    setRescheduling(true);
    try {
      const updated = await (await apiRequest('PATCH', `/api/b2b/tasks/${rescheduleTask.id}`, {
        scheduledAt: new Date(rescheduleDate).toISOString(),
      })).json();
      setDueTasks(prev => prev.filter(t => t.id !== rescheduleTask.id));
      setUpcomingTasks(prev => prev.filter(t => t.id !== rescheduleTask.id));
      const newDate = new Date(updated.scheduledAt);
      const now = new Date();
      const in24h = new Date(now.getTime() + 24 * 3600000);
      if (newDate > now && newDate <= in24h) {
        setUpcomingTasks(prev => [...prev, updated].sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()));
      }
      toast({ title: 'Reprogramada', description: `Tarea movida a ${formatDateTime(updated.scheduledAt)}.` });
      setRescheduleTask(null);
      setRescheduleDate('');
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo reprogramar.' });
    } finally {
      setRescheduling(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/triggers/scan');
      const result = await res.json();
      toast({
        title: 'Escaneo completado',
        description: `${result.newAlerts} alertas nuevas generadas.`,
        className: 'bg-primary text-primary-foreground border-none',
      });
      fetchData();
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo escanear.' });
    } finally { setScanning(false); }
  };

  const handleResolve = async (id: string) => {
    try {
      await apiRequest('POST', `/api/b2b/alerts/${id}/resolve`);
      setOldAlerts(prev => prev.map(a => a.id === id ? { ...a, resolved: true } : a));
      toast({ title: 'Resuelta', description: 'Alerta marcada como resuelta.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo resolver.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/alerts/${id}`);
      setOldAlerts(prev => prev.filter(a => a.id !== id));
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" data-testid="loader-alerts" />
      </div>
    );
  }

  const totalAlerts = pendingVerifications.length + dueTasks.length;
  const pendingOldAlerts = oldAlerts.filter(a => !a.resolved);
  const resolvedOldAlerts = oldAlerts.filter(a => a.resolved);

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')} data-testid="button-back">
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2" data-testid="text-alerts-title">
            <Bell className="w-6 h-6 text-amber-400" /> Alertas
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="text-alerts-count">{totalAlerts} pendiente(s)</p>
        </div>
        <Button
          size="sm"
          className="rounded-full bg-secondary/20 text-secondary"
          onClick={handleScan}
          disabled={scanning}
          data-testid="button-scan-alerts"
        >
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Zap className="w-3.5 h-3.5 mr-1" />}
          Escanear
        </Button>
      </div>

      {/* ─── SECTION A: Pending Verifications ─── */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2" data-testid="text-section-verifications">
          <ShieldAlert size={14} className="text-amber-400" />
          Validaciones pendientes ({pendingVerifications.length})
        </h3>

        {pendingVerifications.length === 0 ? (
          <Card className="bg-card border border-border">
            <CardContent className="p-5 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-400/30 mx-auto" />
              <p className="text-sm text-muted-foreground" data-testid="text-no-verifications">Todos los clientes están verificados</p>
            </CardContent>
          </Card>
        ) : (
          [...pendingVerifications]
            .sort((a, b) => {
              if (a.expired && !b.expired) return -1;
              if (!a.expired && b.expired) return 1;
              return (a.hoursRemaining ?? 999) - (b.hoursRemaining ?? 999);
            })
            .map(client => {
              const isUrgent = !client.expired && client.hoursRemaining != null && client.hoursRemaining < 12;
              const borderClass = client.expired
                ? 'border-red-500/30'
                : isUrgent
                ? 'border-amber-500/30'
                : 'border-border';
              return (
                <Card key={client.id} className={`bg-card border ${borderClass}`} data-testid={`card-verification-${client.id}`}>
                  <CardContent className="p-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        client.expired ? 'bg-red-500/10' : isUrgent ? 'bg-amber-500/10' : 'bg-amber-500/10'
                      }`}>
                        <ShieldAlert className={`w-4 h-4 ${client.expired ? 'text-red-400' : 'text-amber-400'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate flex items-center gap-2" data-testid={`text-client-name-${client.id}`}>
                          {client.name}
                          {client.isOrphaned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-orange-500/15 text-orange-400 font-medium whitespace-nowrap" data-testid={`badge-orphaned-${client.id}`}>Sin asignar</span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground" data-testid={`text-client-email-${client.id}`}>{client.email}</div>
                        <div className="text-[10px] mt-0.5">
                          {client.expired ? (
                            <span className="text-red-400 font-medium" data-testid={`text-expired-${client.id}`}>Expirado — acceso bloqueado</span>
                          ) : isUrgent ? (
                            <span className="text-amber-400 font-medium" data-testid={`text-remaining-${client.id}`}>
                              Por vencer: {Math.floor(client.hoursRemaining)}h {Math.round((client.hoursRemaining % 1) * 60)}m restantes
                            </span>
                          ) : (
                            <span className="text-muted-foreground" data-testid={`text-remaining-${client.id}`}>
                              Quedan {client.hoursRemaining != null ? `${Math.floor(client.hoursRemaining)}h ${Math.round((client.hoursRemaining % 1) * 60)}m` : '—'}
                            </span>
                          )}
                          {client.createdAt && (
                            <span className="text-muted-foreground/50 ml-2">
                              Alta: {new Date(client.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {client.isOrphaned && (
                          <Button
                            size="sm"
                            className="rounded-full bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 border-0"
                            onClick={() => handleClaim(client.id)}
                            disabled={claimingId === client.id}
                            data-testid={`button-claim-${client.id}`}
                          >
                            {claimingId === client.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 mr-1" />
                            )}
                            Tomar
                          </Button>
                        )}
                        <Button
                          size="sm"
                          className="rounded-full bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border-0"
                          onClick={() => handleVerify(client.id)}
                          disabled={verifyingId === client.id}
                          data-testid={`button-verify-${client.id}`}
                        >
                          {verifyingId === client.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                          )}
                          Validar
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
        )}
      </div>

      {/* ─── SECTION B: Tasks ─── */}
      <div className="space-y-4">
        {/* Due tasks */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2" data-testid="text-section-due-tasks">
            <AlertTriangle size={14} className="text-red-400" />
            Tareas vencidas ({dueTasks.length})
          </h3>

          {dueTasks.length === 0 ? (
            <Card className="bg-card border border-border">
              <CardContent className="p-5 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400/30 mx-auto" />
                <p className="text-sm text-muted-foreground" data-testid="text-no-due-tasks">Sin tareas vencidas</p>
              </CardContent>
            </Card>
          ) : (
            dueTasks.map(task => <TaskCard key={task.id} task={task} onMarkDone={handleMarkDone} onReschedule={setRescheduleTask} markingDoneId={markingDoneId} variant="overdue" />)
          )}
        </div>

        {/* Upcoming tasks */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2" data-testid="text-section-upcoming-tasks">
            <CalendarClock size={14} className="text-blue-400" />
            Próximas 24h ({upcomingTasks.length})
          </h3>

          {upcomingTasks.length === 0 ? (
            <Card className="bg-card border border-border">
              <CardContent className="p-5 text-center space-y-2">
                <CalendarClock className="w-8 h-8 text-blue-400/20 mx-auto" />
                <p className="text-sm text-muted-foreground" data-testid="text-no-upcoming-tasks">Sin tareas próximas</p>
              </CardContent>
            </Card>
          ) : (
            upcomingTasks.map(task => <TaskCard key={task.id} task={task} onMarkDone={handleMarkDone} onReschedule={setRescheduleTask} markingDoneId={markingDoneId} variant="upcoming" />)
          )}
        </div>
      </div>

      {/* ─── Old risk-based alerts ─── */}
      {pendingOldAlerts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Zap size={14} className="text-amber-400" />
            Alertas de riesgo ({pendingOldAlerts.length})
          </h3>
          {pendingOldAlerts.map(a => (
            <Card key={a.id} className={`bg-card border border-border ${a.severity === 'warning' ? 'bg-amber-500/5' : 'bg-blue-500/5'}`} data-testid={`card-alert-${a.id}`}>
              <CardContent className="p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${a.severity === 'warning' ? 'text-amber-400' : 'text-blue-400'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{a.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{a.message}</div>
                    <div className="text-[10px] text-muted-foreground/50 mt-1">
                      {new Date(a.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-emerald-400 hover:bg-emerald-500/10"
                      onClick={() => handleResolve(a.id)} data-testid={`button-resolve-${a.id}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:bg-red-500/10"
                      onClick={() => handleDelete(a.id)} data-testid={`button-delete-${a.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {resolvedOldAlerts.length > 0 && (
        <>
          <Button
            variant="ghost"
            className="w-full text-xs text-muted-foreground"
            onClick={() => setShowResolved(!showResolved)}
            data-testid="button-toggle-resolved"
          >
            {showResolved ? 'Ocultar resueltas' : `Mostrar resueltas (${resolvedOldAlerts.length})`}
          </Button>

          {showResolved && (
            <div className="space-y-2 opacity-50">
              {resolvedOldAlerts.map(a => (
                <Card key={a.id} className="bg-card border border-border" data-testid={`card-resolved-${a.id}`}>
                  <CardContent className="p-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="text-sm line-through text-muted-foreground truncate">{a.title}</div>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:bg-red-500/10 shrink-0"
                        onClick={() => handleDelete(a.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* ─── Reschedule Modal ─── */}
      {rescheduleTask && (
        <>
          <div className="fixed inset-0 z-50 bg-black/60" onClick={() => { setRescheduleTask(null); setRescheduleDate(''); }} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[90%] max-w-sm bg-card border border-border rounded-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200" data-testid="modal-reschedule">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <CalendarClock size={18} className="text-primary" />
              Reprogramar tarea
            </h3>
            <p className="text-sm text-muted-foreground">
              {TASK_TYPE_CONFIG[rescheduleTask.type]?.label || rescheduleTask.type}
              {rescheduleTask.notes && ` — ${rescheduleTask.notes}`}
            </p>
            <Input
              type="datetime-local"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="bg-background border-border"
              data-testid="input-reschedule-date"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setRescheduleTask(null); setRescheduleDate(''); }}
                data-testid="button-cancel-reschedule"
              >
                Cancelar
              </Button>
              <Button
                className="flex-1"
                onClick={handleReschedule}
                disabled={!rescheduleDate || rescheduling}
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

function TaskCard({ task, onMarkDone, onReschedule, markingDoneId, variant }: {
  task: any;
  onMarkDone: (id: string) => void;
  onReschedule: (task: any) => void;
  markingDoneId: string | null;
  variant: 'overdue' | 'upcoming';
}) {
  const config = TASK_TYPE_CONFIG[task.type] || { label: task.type, icon: Clock, color: 'text-muted-foreground' };
  const IconComp = config.icon;
  const borderClass = variant === 'overdue' ? 'border-red-500/20 bg-red-500/5' : 'border-border';

  return (
    <Card className={`bg-card border ${borderClass}`} data-testid={`card-task-${task.id}`}>
      <CardContent className="p-3">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-full ${variant === 'overdue' ? 'bg-red-500/10' : 'bg-primary/10'} flex items-center justify-center shrink-0`}>
            <IconComp className={`w-4 h-4 ${config.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-semibold uppercase ${config.color}`} data-testid={`text-task-type-${task.id}`}>{config.label}</span>
              {variant === 'overdue' && <span className="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full font-medium">Vencida</span>}
            </div>
            <div className="text-sm font-medium mt-0.5 truncate" data-testid={`text-task-client-${task.id}`}>
              {task.clientName || task.clientId}
            </div>
            {task.notes && (
              <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2" data-testid={`text-task-notes-${task.id}`}>{task.notes}</div>
            )}
            <div className="text-[10px] text-muted-foreground/60 mt-1 flex items-center gap-1" data-testid={`text-task-time-${task.id}`}>
              <Clock size={10} />
              {formatDateTime(task.scheduledAt)}
            </div>
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-emerald-400 hover:bg-emerald-500/10 text-[11px]"
              onClick={() => onMarkDone(task.id)}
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
              onClick={() => onReschedule(task)}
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
}
