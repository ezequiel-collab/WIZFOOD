import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Clock, Droplet, Bell, Plus, X, ArrowLeft, Save } from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import type { MealScheduleEntry } from '@shared/schema';

const DEFAULT_SCHEDULE: MealScheduleEntry[] = [
  { mealType: 'Desayuno', time: '08:00' },
  { mealType: 'Almuerzo', time: '13:00' },
  { mealType: 'Cena', time: '20:00' },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mealSchedule, setMealSchedule] = useState<MealScheduleEntry[]>([]);
  const [waterGoal, setWaterGoal] = useState(8);
  const [enableReminders, setEnableReminders] = useState(true);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await apiRequest('GET', '/api/settings');
        const data = await res.json();
        setMealSchedule(data.mealSchedule?.length > 0 ? data.mealSchedule : DEFAULT_SCHEDULE);
        setWaterGoal(data.waterGoalGlasses ?? 8);
        setEnableReminders(data.enableReminders ?? true);
      } catch {} finally {
        setLoading(false);
      }
    };
    if (user) fetchSettings();
  }, [user]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('PUT', '/api/settings', {
        mealSchedule,
        waterGoalGlasses: waterGoal,
        enableReminders,
      });
      toast({ title: 'Guardado', description: 'Tu configuración se actualizó correctamente.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo guardar.' });
    } finally {
      setSaving(false);
    }
  };

  const updateScheduleTime = (index: number, time: string) => {
    setMealSchedule(prev => prev.map((s, i) => i === index ? { ...s, time } : s));
  };

  const removeScheduleEntry = (index: number) => {
    setMealSchedule(prev => prev.filter((_, i) => i !== index));
  };

  const addScheduleEntry = () => {
    const types = ['Merienda', 'Snack', 'Colación'];
    const used = new Set(mealSchedule.map(s => s.mealType));
    const next = types.find(t => !used.has(t)) || `Comida ${mealSchedule.length + 1}`;
    setMealSchedule(prev => [...prev, { mealType: next, time: '16:00' }]);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')}>
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <h2 className="text-2xl font-bold tracking-tight">Configuración</h2>

      <Card className="bg-card border border-border" data-testid="card-meal-schedule">
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Clock className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Horarios de comidas</h3>
          </div>
          <p className="text-xs text-muted-foreground">Configura tus horarios habituales para recibir recordatorios.</p>

          <div className="space-y-3">
            {mealSchedule.map((entry, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <div className="flex-1 text-sm font-medium">{entry.mealType}</div>
                <Input
                  type="time"
                  value={entry.time}
                  onChange={(e) => updateScheduleTime(idx, e.target.value)}
                  className="w-28 bg-muted/50 border-border rounded-xl text-center"
                  data-testid={`input-schedule-${idx}`}
                />
                {!['Desayuno', 'Almuerzo', 'Cena'].includes(entry.mealType) && (
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => removeScheduleEntry(idx)}>
                    <X className="w-4 h-4 text-muted-foreground" />
                  </Button>
                )}
              </div>
            ))}
          </div>

          {mealSchedule.length < 6 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full border-border rounded-xl"
              onClick={addScheduleEntry}
              data-testid="button-add-schedule"
            >
              <Plus className="w-4 h-4 mr-2" /> Agregar comida
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card border border-border" data-testid="card-water-goal">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Droplet className="w-4 h-4 text-cyan-400" />
            <h3 className="font-semibold text-sm">Meta de agua diaria</h3>
          </div>
          <div className="flex items-center gap-4">
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 rounded-xl bg-muted/50"
              onClick={() => setWaterGoal(Math.max(1, waterGoal - 1))}
              data-testid="button-water-goal-minus"
            >
              <span className="text-lg font-bold">−</span>
            </Button>
            <div className="text-center">
              <div className="text-3xl font-bold text-cyan-400" data-testid="text-water-goal">{waterGoal}</div>
              <div className="text-xs text-muted-foreground">vasos/día</div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 rounded-xl bg-muted/50"
              onClick={() => setWaterGoal(Math.min(20, waterGoal + 1))}
              data-testid="button-water-goal-plus"
            >
              <span className="text-lg font-bold">+</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border border-border" data-testid="card-reminders-toggle">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400" />
              <div>
                <h3 className="font-semibold text-sm">Recordatorios</h3>
                <p className="text-xs text-muted-foreground">Banners de próximas comidas en tu pantalla Hoy</p>
              </div>
            </div>
            <button
              onClick={() => setEnableReminders(!enableReminders)}
              className={`w-12 h-7 rounded-full transition-all ${
                enableReminders ? 'bg-primary' : 'bg-muted'
              }`}
              data-testid="toggle-reminders"
            >
              <div className={`w-5 h-5 rounded-full bg-white shadow-md transition-all ${
                enableReminders ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>
        </CardContent>
      </Card>

      <Button
        className="w-full rounded-xl bg-primary hover:bg-primary/90 h-12"
        onClick={handleSave}
        disabled={saving}
        data-testid="button-save-settings"
      >
        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
        Guardar configuración
      </Button>
    </div>
  );
}
