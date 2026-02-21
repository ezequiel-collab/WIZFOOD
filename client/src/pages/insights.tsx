import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Trophy, TrendingUp, Flame, Beef, Wheat, Droplets, Target, ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

export default function InsightsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInsights = async () => {
      try {
        const res = await apiRequest('GET', '/api/insights');
        setData(await res.json());
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los insights.' });
      } finally {
        setLoading(false);
      }
    };
    if (user) fetchInsights();
  }, [user, toast]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando insights...</p>
      </div>
    );
  }

  if (!data?.hasPlan) {
    return (
      <div className="space-y-6 animate-in slide-in-from-bottom-4 pb-24">
        <h2 className="text-2xl font-bold tracking-tight">Progreso</h2>
        <Card className="glass-card border-none">
          <CardContent className="p-6 text-center space-y-3">
            <Trophy className="w-12 h-12 text-muted-foreground mx-auto opacity-30" />
            <p className="text-muted-foreground text-sm">Genera un plan nutricional para ver tu progreso.</p>
            <Button className="rounded-xl bg-primary hover:bg-primary/90" onClick={() => setLocation('/plans')}>
              Ir a Planes
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { weekly, streak, planName } = data;
  const maxBarHeight = 80;

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Progreso</h2>
        <p className="text-sm text-muted-foreground">{planName}</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="glass-card border-none bg-primary/5">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary" data-testid="text-weekly-pct">{weekly.completionPct}%</div>
            <div className="text-[10px] text-muted-foreground mt-1">Cumplimiento</div>
          </CardContent>
        </Card>
        <Card className="glass-card border-none bg-amber-500/5">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-amber-400" data-testid="text-streak">{streak}</div>
            <div className="text-[10px] text-muted-foreground mt-1">Racha (días)</div>
          </CardContent>
        </Card>
        <Card className="glass-card border-none bg-secondary/5">
          <CardContent className="p-4 text-center">
            <div className={`text-2xl font-bold ${weekly.avgKcalDeviation >= 0 ? 'text-orange-400' : 'text-cyan-400'}`} data-testid="text-avg-deviation">
              {weekly.avgKcalDeviation > 0 ? '+' : ''}{weekly.avgKcalDeviation}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1">Desv. kcal/día</div>
          </CardContent>
        </Card>
      </div>

      <Card className="glass-card border-none" data-testid="card-weekly-chart">
        <CardContent className="p-4">
          <h3 className="font-semibold text-sm mb-4 flex items-center gap-2">
            <Target className="w-4 h-4 text-primary" />
            Cumplimiento diario
          </h3>
          <div className="flex items-end justify-between gap-1 h-24">
            {weekly.dailyData.map((d: any) => {
              const height = Math.max(4, (d.completionPct / 100) * maxBarHeight);
              const isToday = d.day === (new Date().getDay() === 0 ? 7 : new Date().getDay());
              return (
                <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-[9px] text-muted-foreground">{d.completionPct}%</span>
                  <div
                    className={`w-full rounded-t-md transition-all duration-500 ${
                      isToday ? 'bg-primary' : d.completionPct === 100 ? 'bg-primary/60' : 'bg-white/10'
                    }`}
                    style={{ height: `${height}px` }}
                  />
                  <span className={`text-[10px] ${isToday ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                    {d.dayName}
                  </span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card border-none" data-testid="card-calorie-chart">
        <CardContent className="p-4">
          <h3 className="font-semibold text-sm mb-4 flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400" />
            Calorías consumidas vs objetivo
          </h3>
          <div className="space-y-2">
            {weekly.dailyData.map((d: any) => {
              const target = weekly.targetCalories || 1;
              const consumedPct = Math.min(120, Math.round((d.consumedCalories / target) * 100));
              const isOver = d.consumedCalories > target;
              const isToday = d.day === (new Date().getDay() === 0 ? 7 : new Date().getDay());
              return (
                <div key={d.day} className="flex items-center gap-2">
                  <span className={`text-[10px] w-7 ${isToday ? 'text-primary font-bold' : 'text-muted-foreground'}`}>{d.dayName}</span>
                  <div className="flex-1 h-3 bg-white/5 rounded-full overflow-hidden relative">
                    <div className="absolute left-0 top-0 h-full w-[83.3%] border-r border-dashed border-white/10" />
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isOver ? 'bg-orange-400' : 'bg-primary'
                      }`}
                      style={{ width: `${Math.min(100, consumedPct * 0.833)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground w-14 text-right">
                    {d.consumedCalories}/{target}
                  </span>
                </div>
              );
            })}
          </div>
          {weekly.targetCalories > 0 && (
            <p className="text-[10px] text-muted-foreground mt-2">Línea punteada = objetivo diario ({weekly.targetCalories} kcal)</p>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card border-none" data-testid="card-macro-summary">
        <CardContent className="p-4">
          <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-secondary" />
            Macros consumidos esta semana
          </h3>
          <div className="space-y-3">
            {weekly.dailyData.map((d: any) => {
              const isToday = d.day === (new Date().getDay() === 0 ? 7 : new Date().getDay());
              return (
                <div key={d.day} className={`flex items-center gap-3 ${isToday ? '' : 'opacity-60'}`}>
                  <span className={`text-[10px] w-7 ${isToday ? 'text-primary font-bold' : 'text-muted-foreground'}`}>{d.dayName}</span>
                  <div className="flex-1 flex gap-3 text-[10px]">
                    <span className="flex items-center gap-1">
                      <Beef className="w-3 h-3 text-red-400" />
                      P:{d.consumedProtein}g
                    </span>
                    <span className="flex items-center gap-1">
                      <Wheat className="w-3 h-3 text-yellow-400" />
                      C:{d.consumedCarbs}g
                    </span>
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-blue-400" />
                      G:{d.consumedFat}g
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame className="w-3 h-3 text-orange-400" />
                      {d.consumedCalories} kcal
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {weekly.macroTargets && (
            <div className="mt-3 pt-2 border-t border-white/5 flex gap-4 text-[10px] text-muted-foreground">
              <span>Objetivo/día: P:{weekly.macroTargets.proteinG}g</span>
              <span>C:{weekly.macroTargets.carbsG}g</span>
              <span>G:{weekly.macroTargets.fatG}g</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card border-none" data-testid="card-meals-detail">
        <CardContent className="p-4">
          <h3 className="font-semibold text-sm mb-3">Detalle comidas completadas</h3>
          <div className="grid grid-cols-7 gap-1">
            {weekly.dailyData.map((d: any) => {
              const isToday = d.day === (new Date().getDay() === 0 ? 7 : new Date().getDay());
              return (
                <div key={d.day} className="text-center">
                  <div className={`text-[10px] mb-1 ${isToday ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                    {d.dayName}
                  </div>
                  <div className={`text-xs font-bold ${
                    d.completionPct === 100 ? 'text-primary' : d.completionPct > 0 ? 'text-secondary' : 'text-muted-foreground'
                  }`}>
                    {d.completedMeals}/{d.totalMeals}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
