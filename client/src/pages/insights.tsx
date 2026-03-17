import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Trophy, TrendingUp, Flame, Beef, Wheat, Droplets, Target, Star, Lock, Zap, Crown, Flag, Scale, Utensils, Repeat, Leaf, UserCheck, Calendar, Droplets as DropletIcon } from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { getLevelForXp, LEVEL_THRESHOLDS, ACHIEVEMENT_CATALOG } from '@shared/schema';

const ACHIEVEMENT_ICON_MAP: Record<string, any> = {
  flame: Flame,
  utensils: Utensils,
  repeat: Repeat,
  leaf: Leaf,
  target: Target,
  scale: Scale,
  droplets: DropletIcon,
  'user-check': UserCheck,
  calendar: Calendar,
  star: Star,
  crown: Crown,
  flag: Flag,
  trophy: Trophy,
};

const CATEGORY_LABELS: Record<string, string> = {
  streak: "Rachas",
  meals: "Comidas",
  nutrition: "Nutrición",
  body: "Cuerpo",
  habits: "Hábitos",
  general: "General",
  xp: "Experiencia",
  challenges: "Retos",
};

const CATEGORY_ORDER = ["streak", "meals", "nutrition", "body", "habits", "general", "xp", "challenges"];

export default function InsightsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [gamification, setGamification] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [gamificationLoading, setGamificationLoading] = useState(true);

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

    const fetchGamification = async () => {
      try {
        const res = await apiRequest('GET', '/api/gamification');
        setGamification(await res.json());
      } catch {
        // gamification optional, fail silently
      } finally {
        setGamificationLoading(false);
      }
    };

    if (user) {
      fetchInsights();
      fetchGamification();
    }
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
        <Card className="bg-card border border-border">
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

  const levelInfo = gamification ? getLevelForXp(gamification.totalXp || 0) : null;
  const unlockedKeys = new Set<string>((gamification?.achievements || []).map((a: any) => a.key));

  const achievementsByCategory = CATEGORY_ORDER.reduce((acc, cat) => {
    acc[cat] = ACHIEVEMENT_CATALOG.filter(a => a.category === cat);
    return acc;
  }, {} as Record<string, typeof ACHIEVEMENT_CATALOG>);

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex items-end justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">Progreso</h2>
          <p className="text-sm text-muted-foreground">{planName}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full border-border text-muted-foreground hover:text-primary hover:border-primary/40"
          onClick={() => setLocation('/check-ins')}
          data-testid="button-go-evolution"
        >
          <Scale size={14} className="mr-1.5" />
          Evolución
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-card border border-border">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary" data-testid="text-weekly-pct">{weekly.completionPct}%</div>
            <div className="text-[10px] text-muted-foreground mt-1">Cumplimiento</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border bg-amber-500/5">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-amber-400" data-testid="text-streak">{streak}</div>
            <div className="text-[10px] text-muted-foreground mt-1">Racha (días)</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border">
          <CardContent className="p-4 text-center">
            <div className={`text-2xl font-bold ${weekly.avgKcalDeviation >= 0 ? 'text-orange-400' : 'text-primary'}`} data-testid="text-avg-deviation">
              {weekly.avgKcalDeviation > 0 ? '+' : ''}{weekly.avgKcalDeviation}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1">Desv. kcal/día</div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border border-border" data-testid="card-weekly-chart">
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
                      isToday ? 'bg-primary' : d.completionPct === 100 ? 'bg-primary/60' : 'bg-muted'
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

      <Card className="bg-card border border-border" data-testid="card-calorie-chart">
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
                  <div className="flex-1 h-3 bg-muted/50 rounded-full overflow-hidden relative">
                    <div className="absolute left-0 top-0 h-full w-[83.3%] border-r border-dashed border-border" />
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

      <Card className="bg-card border border-border" data-testid="card-macro-summary">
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
                      <Droplets className="w-3 h-3 text-primary/70" />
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
            <div className="mt-3 pt-2 border-t border-border flex gap-4 text-[10px] text-muted-foreground">
              <span>Objetivo/día: P:{weekly.macroTargets.proteinG}g</span>
              <span>C:{weekly.macroTargets.carbsG}g</span>
              <span>G:{weekly.macroTargets.fatG}g</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card border border-border" data-testid="card-meals-detail">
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

      {/* XP/Level summary */}
      {!gamificationLoading && gamification && levelInfo && (
        <Card className="bg-card border border-border" data-testid="card-xp-summary">
          <CardContent className="p-4 space-y-3">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              Experiencia y Nivel
            </h3>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center flex-shrink-0">
                <span className="text-lg font-bold text-primary" data-testid="text-level">{levelInfo.level}</span>
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Nivel {levelInfo.level}</span>
                  <span className="text-primary font-medium" data-testid="text-total-xp">{gamification.totalXp} XP</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, levelInfo.progress)}%` }}
                    data-testid="bar-xp-progress"
                  />
                </div>
                <div className="text-[10px] text-muted-foreground text-right">
                  Próximo nivel: {levelInfo.nextThreshold} XP
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-2">
                <Flame className="w-4 h-4 text-orange-400 flex-shrink-0" />
                <div>
                  <div className="text-xs font-semibold" data-testid="text-current-streak">{gamification.currentStreak} días</div>
                  <div className="text-[10px] text-muted-foreground">Racha actual</div>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-2">
                <Trophy className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                <div>
                  <div className="text-xs font-semibold" data-testid="text-best-streak">{gamification.bestStreak} días</div>
                  <div className="text-[10px] text-muted-foreground">Récord racha</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Achievements showcase */}
      {!gamificationLoading && (
        <div className="space-y-4" data-testid="section-achievements">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-yellow-400" />
            Vitrina de Logros
          </h3>

          {CATEGORY_ORDER.map(category => {
            const catAchievements = achievementsByCategory[category];
            if (!catAchievements || catAchievements.length === 0) return null;
            return (
              <div key={category} data-testid={`section-category-${category}`}>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                  {CATEGORY_LABELS[category] || category}
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {catAchievements.map(achievement => {
                    const isUnlocked = unlockedKeys.has(achievement.key);
                    const IconComp = ACHIEVEMENT_ICON_MAP[achievement.icon] || Trophy;
                    const unlockedData = gamification?.achievements?.find((a: any) => a.key === achievement.key);
                    return (
                      <Card
                        key={achievement.key}
                        className={`bg-card border border-border transition-all ${isUnlocked ? 'bg-primary/5 border border-primary/20' : 'opacity-50 grayscale'}`}
                        data-testid={`card-achievement-${achievement.key}`}
                      >
                        <CardContent className="p-3 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isUnlocked ? 'bg-primary/20' : 'bg-muted'}`}>
                              {isUnlocked ? (
                                <IconComp className="w-4 h-4 text-primary" />
                              ) : (
                                <Lock className="w-4 h-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate" data-testid={`text-achievement-name-${achievement.key}`}>
                                {achievement.name}
                              </div>
                            </div>
                          </div>
                          <p className="text-[10px] text-muted-foreground leading-relaxed line-clamp-2">
                            {achievement.description}
                          </p>
                          {isUnlocked && unlockedData?.unlockedAt && (
                            <div className="text-[10px] text-primary/70" data-testid={`text-achievement-date-${achievement.key}`}>
                              Desbloqueado: {new Date(unlockedData.unlockedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                          )}
                          {!isUnlocked && (
                            <div className="text-[10px] text-muted-foreground/60 flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              Bloqueado
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
