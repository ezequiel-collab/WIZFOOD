import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Loader2, Flame, Beef, Wheat, Droplets, CheckCircle2, ThumbsUp, ThumbsDown,
  AlertCircle, CalendarHeart, Info, Trophy, TrendingUp, Droplet, Plus, Minus,
  Clock, MapPin, ChevronRight, Lightbulb, Star, Zap, Target, Camera, ShieldAlert, UtensilsCrossed, Dumbbell,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import MealBottomSheet from '@/components/meal-bottom-sheet';
import { GENERAL_TIPS, CYCLE_PHASE_TIPS, getLevelForXp, LEVEL_THRESHOLDS, XP_ACTIONS, CHALLENGE_RULE_LABELS, scaleNutrition, computeDelta, getMacroTypeLabel, getCountryFlag } from '@shared/schema';
import { Badge } from '@/components/ui/badge';

const FIELD_LABELS: Record<string, string> = {
  country: 'País',
  sex: 'Sexo',
  age: 'Edad',
  height: 'Estatura',
  weight: 'Peso',
  goal: 'Objetivo',
  activityLevel: 'Nivel de actividad',
  mealsPerDay: 'Comidas por día',
};

const VALID_GOALS = ['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_MUSCLE', 'fat_loss', 'maintenance', 'muscle_gain', 'recomposition'];
const VALID_ACTIVITY = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE', 'sedentary', 'light', 'moderate', 'active', 'high'];

function getProfileMissingFields(profile: any): string[] {
  if (!profile) return Object.values(FIELD_LABELS);
  const missing: string[] = [];
  if (!profile.country || typeof profile.country !== 'string' || !profile.country.trim()) missing.push(FIELD_LABELS.country);
  if (profile.sex !== 'M' && profile.sex !== 'F') missing.push(FIELD_LABELS.sex);
  if (!profile.age || !Number.isInteger(Number(profile.age)) || Number(profile.age) <= 0) missing.push(FIELD_LABELS.age);
  if (!profile.height || !Number.isInteger(Number(profile.height)) || Number(profile.height) <= 0) missing.push(FIELD_LABELS.height);
  if (!profile.weight || !Number.isInteger(Number(profile.weight)) || Number(profile.weight) <= 0) missing.push(FIELD_LABELS.weight);
  if (!profile.goal || !VALID_GOALS.includes(profile.goal)) missing.push(FIELD_LABELS.goal);
  if (!profile.activityLevel || !VALID_ACTIVITY.includes(profile.activityLevel)) missing.push(FIELD_LABELS.activityLevel);
  if (!profile.mealsPerDay || !Number.isInteger(Number(profile.mealsPerDay)) || Number(profile.mealsPerDay) <= 0) missing.push(FIELD_LABELS.mealsPerDay);
  return missing;
}

interface CycleInfo {
  cycleDay: number;
  phase: string;
  phaseName: string;
  daysUntilNext: number;
  tip: string;
}

function calculateCycleInfo(lastMenstruationDate: string, cycleLength = 28): CycleInfo {
  const lastDate = new Date(lastMenstruationDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  lastDate.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - lastDate.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const cycleDay = ((diffDays % cycleLength) + cycleLength) % cycleLength + 1;
  const daysUntilNext = cycleLength - cycleDay + 1;

  let phase: string, phaseName: string, tip: string;
  if (cycleDay <= 5) {
    phase = 'menstrual'; phaseName = 'Menstrual';
    tip = 'Prioriza alimentos ricos en hierro y magnesio.';
  } else if (cycleDay <= 13) {
    phase = 'follicular'; phaseName = 'Folicular';
    tip = 'Tu energía aumenta. Buen momento para variar tu alimentación.';
  } else if (cycleDay <= 16) {
    phase = 'ovulatory'; phaseName = 'Ovulatoria';
    tip = 'Momento de mayor energía. Verduras frescas y fibra son ideales.';
  } else {
    phase = 'luteal'; phaseName = 'Lútea';
    tip = 'Posibles antojos. Opta por grasas saludables y reduce la sal.';
  }
  return { cycleDay, phase, phaseName, daysUntilNext, tip };
}

const phaseColors: Record<string, { bg: string; text: string; border: string; icon: string }> = {
  menstrual: { bg: 'bg-red-500/10', text: 'text-red-300', border: 'border-red-500/20', icon: 'text-red-400' },
  follicular: { bg: 'bg-emerald-500/10', text: 'text-emerald-300', border: 'border-emerald-500/20', icon: 'text-emerald-400' },
  ovulatory: { bg: 'bg-amber-500/10', text: 'text-amber-300', border: 'border-amber-500/20', icon: 'text-amber-400' },
  luteal: { bg: 'bg-violet-500/10', text: 'text-violet-300', border: 'border-violet-500/20', icon: 'text-violet-400' },
};

const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function getTipOfTheDay(profile: any, cycleInfo: CycleInfo | null): string {
  if (cycleInfo) {
    const phaseTips = CYCLE_PHASE_TIPS[cycleInfo.phase] || [];
    if (phaseTips.length > 0) {
      const dayIndex = new Date().getDate() % phaseTips.length;
      return phaseTips[dayIndex];
    }
  }
  const dayIndex = new Date().getDate() % GENERAL_TIPS.length;
  return GENERAL_TIPS[dayIndex];
}

export default function TodayPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [selectedMeal, setSelectedMeal] = useState<any>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const fetchToday = useCallback(async () => {
    try {
      const res = await apiRequest('GET', '/api/today');
      const d = await res.json();
      setData(d);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los datos.' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const evaluateGamification = useCallback(async () => {
    try {
      const res = await apiRequest('POST', '/api/gamification/evaluate');
      const result = await res.json();
      if (result.leveledUp) {
        toast({
          title: '🎉 ¡Subiste de nivel!',
          description: `¡Alcanzaste el nivel ${result.newLevel}! Sigue así.`,
        });
      }
      if (result.newAchievements && result.newAchievements.length > 0) {
        for (const ach of result.newAchievements) {
          toast({
            title: `🏆 ¡Logro desbloqueado!`,
            description: ach.name || 'Nuevo logro conseguido.',
          });
        }
      }
    } catch {}
  }, [toast]);

  useEffect(() => {
    if (user) {
      fetchToday();
      evaluateGamification();
    }
  }, [user, fetchToday, evaluateGamification]);

  const handleWaterChange = async (delta: number) => {
    if (!data) return;
    const newGlasses = Math.max(0, (data.water?.glasses || 0) + delta);
    setData({ ...data, water: { ...data.water, glasses: newGlasses } });
    try {
      await apiRequest('PUT', '/api/water', { glasses: newGlasses });
    } catch {}
  };

  const handleTrackingUpdated = async (day: number, mealType: string, tracking: any) => {
    if (!data) return;
    const wasCompleted = data.todayMeals.find((m: any) => m.day === day && m.type === mealType)?.tracking?.completed;
    const isNowCompleted = tracking?.completed;
    setData({
      ...data,
      todayMeals: data.todayMeals.map((m: any) =>
        m.day === day && m.type === mealType ? { ...m, tracking } : m
      ),
    });
    if (selectedMeal && selectedMeal.day === day && selectedMeal.type === mealType) {
      setSelectedMeal({ ...selectedMeal, tracking });
    }
    if (!wasCompleted && isNowCompleted) {
      trackEvent('meal_completed', { day, mealType });
      try {
        const xpRes = await apiRequest('POST', '/api/gamification/xp', { action: 'meal_completed' });
        const xpResult = await xpRes.json();
        const xpGained = XP_ACTIONS['meal_completed']?.xp || 10;
        toast({
          title: `+${xpGained} XP`,
          description: XP_ACTIONS['meal_completed']?.label || 'Comida completada',
        });
        if (xpResult.leveledUp) {
          toast({
            title: '🎉 ¡Subiste de nivel!',
            description: `¡Alcanzaste el nivel ${xpResult.newLevel}!`,
          });
        }
      } catch {}
    }
    setTimeout(fetchToday, 500);
  };

  const handlePlanUpdated = () => {
    fetchToday();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando tu día...</p>
      </div>
    );
  }

  const profile = data?.profile;
  const plan = data?.plan;
  const todayMeals = data?.todayMeals || [];
  const targets = data?.dailyTargets;
  const consumed = data?.consumed || { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const water = data?.water || { glasses: 0, goal: 8 };
  const compliance = data?.compliance;
  const settings = data?.settings;
  const gamification = data?.gamification;
  const activeChallenges = data?.activeChallenges || [];

  const showCycleCard = profile?.sex === 'F' && !profile?.noMenstruo && profile?.lastMenstruationDate;
  const cycleInfo = showCycleCard && profile?.lastMenstruationDate ? calculateCycleInfo(profile.lastMenstruationDate) : null;
  const colors = cycleInfo ? phaseColors[cycleInfo.phase] : null;

  const tip = getTipOfTheDay(profile, cycleInfo);

  const calPct = targets?.calories ? Math.min(100, Math.round((consumed.calories / targets.calories) * 100)) : 0;
  const proteinPct = targets?.proteinG ? Math.min(100, Math.round((consumed.protein / targets.proteinG) * 100)) : 0;
  const carbsPct = targets?.carbsG ? Math.min(100, Math.round((consumed.carbs / targets.carbsG) * 100)) : 0;
  const fatPct = targets?.fatG ? Math.min(100, Math.round((consumed.fat / targets.fatG) * 100)) : 0;

  const waterPct = water.goal > 0 ? Math.min(100, Math.round((water.glasses / water.goal) * 100)) : 0;

  const todayName = dayNames[new Date().getDay()];

  const xpInfo = gamification ? getLevelForXp(gamification.totalXp || 0) : null;

  // Reminder banner
  let reminderBanner: string | null = null;
  if (settings?.enableReminders && settings?.mealSchedule?.length > 0) {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    for (const entry of settings.mealSchedule) {
      const [h, m] = entry.time.split(':').map(Number);
      const mealMinutes = h * 60 + m;
      const diff = mealMinutes - currentMinutes;
      if (diff > 0 && diff <= 30) {
        const completedMeal = todayMeals.find((tm: any) => tm.type === entry.mealType && tm.tracking?.completed);
        if (!completedMeal) {
          reminderBanner = `${entry.mealType} en ${diff} minutos`;
          break;
        }
      }
    }
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight" data-testid="text-greeting">Hola, {user?.name} 👋</h2>
          <p className="text-muted-foreground text-sm">{todayName} · Tu día nutricional</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="default"
            className="rounded-xl flex items-center justify-center gap-1.5 bg-primary hover:bg-primary/90 h-9 px-3"
            onClick={() => setLocation('/meal-photo')}
            data-testid="button-meal-photo"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span className="text-xs truncate">Registrar foto</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl border-border flex items-center justify-center gap-1.5 h-9 px-3"
            onClick={() => setLocation('/fridge-scan')}
            data-testid="button-fridge-scan"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span className="text-xs truncate">Heladera</span>
          </Button>
        </div>
      </div>

      {!user?.profileComplete && (
        <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="card-incomplete-profile">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-destructive mb-1">Perfil Incompleto</p>
              <p className="text-xs text-muted-foreground mb-3">
                Completa tus datos para generar planes personalizados y ver tu progreso.
              </p>
              <Button
                size="sm"
                className="bg-destructive hover:bg-destructive/90 text-white rounded-xl"
                onClick={() => setLocation('/profile')}
                data-testid="button-complete-profile"
              >
                Completar Perfil
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {data?.weeklyReminderDue && (
        <Card className="bg-card border border-primary/20 rounded-xl" data-testid="banner-weekly-shopping">
          <CardContent className="p-3 flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-card-foreground">Generá la lista de compras de esta semana</p>
              <p className="text-[11px] text-muted-foreground">Tu plan tiene más de 7 días. Revisá tu lista o generá un plan nuevo.</p>
            </div>
            <Button
              size="sm"
              className="shrink-0 rounded-xl bg-primary/15 text-primary hover:bg-primary/25 border-0 text-xs font-medium"
              onClick={() => setLocation('/shopping-list')}
              data-testid="button-goto-shopping"
            >
              Ver lista
            </Button>
          </CardContent>
        </Card>
      )}

      {xpInfo && gamification && (
        <Card className="bg-card border border-border" data-testid="card-xp-level">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-primary" />
                <span className="font-semibold text-sm">Nivel {xpInfo.level}</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {(gamification.currentStreak || 0) > 0 && (
                  <div className="flex items-center gap-1 text-orange-400" data-testid="text-xp-streak">
                    <Flame className="w-3 h-3" />
                    <span>{gamification.currentStreak} días</span>
                  </div>
                )}
                {(gamification.bestStreak || 0) > 0 && (
                  <div className="flex items-center gap-1 text-muted-foreground" data-testid="text-xp-best-streak">
                    <Trophy className="w-3 h-3" />
                    <span>Récord: {gamification.bestStreak}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 mb-2">
              <div className="flex-1">
                <div className="h-2.5 bg-muted/50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, xpInfo.progress)}%` }}
                    data-testid="bar-xp-progress"
                  />
                </div>
              </div>
              <div className="text-xs text-muted-foreground shrink-0" data-testid="text-xp-total">
                {gamification.totalXp || 0} XP
              </div>
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Nivel {xpInfo.level}</span>
              <span>{xpInfo.nextThreshold} XP → Nivel {xpInfo.level + 1}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <Card
        className="bg-card border border-border cursor-pointer hover:border-primary/40 transition-colors"
        onClick={() => setLocation('/training')}
        data-testid="card-training"
      >
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <Dumbbell className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-sm">Mi entrenamiento</span>
            <p className="text-[11px] text-muted-foreground">Revisá tu rutina de ejercicios</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </CardContent>
      </Card>

      {reminderBanner && (
        <Card className="bg-card border border-border bg-amber-500/10 border border-amber-500/20 animate-in fade-in" data-testid="card-reminder">
          <CardContent className="p-3 flex items-center gap-3">
            <Clock className="w-5 h-5 text-amber-400 shrink-0" />
            <p className="text-sm text-amber-300 font-medium">{reminderBanner}</p>
          </CardContent>
        </Card>
      )}

      {cycleInfo && colors && (
        <Card className={`bg-card border border-border ${colors.bg} border ${colors.border}`} data-testid="card-menstrual-cycle">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <CalendarHeart size={18} className={colors.icon} />
                <span className={`font-semibold text-sm ${colors.text}`}>Tu Ciclo</span>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button className="p-1 rounded-full hover:bg-muted/50"><Info size={14} className="text-muted-foreground" /></button>
                </TooltipTrigger>
                <TooltipContent side="left" className="max-w-[240px] text-xs">
                  <p>{cycleInfo.tip}</p>
                  <p className="mt-1 opacity-70">Guía general, no sustituye consejo médico.</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className={`text-xl font-bold ${colors.text}`} data-testid="text-cycle-day">{cycleInfo.cycleDay}</div>
                <div className="text-[10px] text-muted-foreground">Día</div>
              </div>
              <div>
                <div className={`text-sm font-bold ${colors.text}`} data-testid="text-cycle-phase">{cycleInfo.phaseName}</div>
                <div className="text-[10px] text-muted-foreground">Etapa</div>
              </div>
              <div>
                <div className={`text-xl font-bold ${colors.text}`}>{cycleInfo.daysUntilNext}</div>
                <div className="text-[10px] text-muted-foreground">Restantes</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {compliance && (
        <Card className="bg-card border border-border" data-testid="card-compliance">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-sm">Cumplimiento de hoy</span>
              </div>
              <Button variant="link" className="text-primary text-xs p-0 h-auto" onClick={() => setLocation('/insights')}>
                Ver más <ChevronRight className="w-3 h-3 ml-1" />
              </Button>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="4" className="text-white/5" />
                  <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="4"
                    className="text-primary" strokeDasharray={`${compliance.todayPct * 1.76} 176`} strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-bold" data-testid="text-today-pct">{compliance.todayPct}%</span>
                </div>
              </div>
              <div className="flex-1 space-y-1">
                <div className="text-sm">
                  <span className="font-bold text-primary">{compliance.todayCompletedCount}</span>
                  <span className="text-muted-foreground">/{compliance.todayTotalCount} comidas</span>
                </div>
                {compliance.streak > 0 && (
                  <div className="flex items-center gap-1 text-xs text-amber-400">
                    <TrendingUp className="w-3 h-3" />
                    <span data-testid="text-streak">{compliance.streak} día{compliance.streak > 1 ? 's' : ''} de racha</span>
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  Semanal: {compliance.completionPct}%
                </div>
                {compliance.weeklyAdherence && (
                  <div className="flex gap-3 text-xs mt-1">
                    <span className="text-orange-400" data-testid="text-kcal-adherence">Kcal: {compliance.weeklyAdherence.kcalAdherencePct}%</span>
                    <span className="text-red-400" data-testid="text-protein-adherence">Prot: {compliance.weeklyAdherence.proteinAdherencePct}%</span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {targets && (
        <div className="grid grid-cols-2 gap-3" data-testid="section-macros">
          <Card className="bg-card border border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Flame className="w-4 h-4 text-orange-400" />
                <span className="text-xs font-medium text-muted-foreground">Calorías</span>
              </div>
              <div className="text-xl font-bold" data-testid="text-consumed-cal">{consumed.calories}</div>
              <div className="text-[10px] text-muted-foreground">de {targets.calories} kcal</div>
              <div className="mt-2 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${calPct}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-card border border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Beef className="w-4 h-4 text-red-400" />
                <span className="text-xs font-medium text-muted-foreground">Proteína</span>
              </div>
              <div className="text-xl font-bold" data-testid="text-consumed-protein">{consumed.protein}g</div>
              <div className="text-[10px] text-muted-foreground">de {targets.proteinG || '—'}g</div>
              <div className="mt-2 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                <div className="h-full bg-red-400 rounded-full transition-all duration-500" style={{ width: `${proteinPct}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-card border border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Wheat className="w-4 h-4 text-yellow-400" />
                <span className="text-xs font-medium text-muted-foreground">Carbos</span>
              </div>
              <div className="text-lg font-bold">{consumed.carbs}g</div>
              <div className="text-[10px] text-muted-foreground">de {targets.carbsG || '—'}g</div>
              <div className="mt-2 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                <div className="h-full bg-yellow-400 rounded-full transition-all duration-500" style={{ width: `${carbsPct}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-card border border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Droplets className="w-4 h-4 text-primary/70" />
                <span className="text-xs font-medium text-muted-foreground">Grasas</span>
              </div>
              <div className="text-lg font-bold">{consumed.fat}g</div>
              <div className="text-[10px] text-muted-foreground">de {targets.fatG || '—'}g</div>
              <div className="mt-2 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                <div className="h-full bg-primary/60 rounded-full transition-all duration-500" style={{ width: `${fatPct}%` }} />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="bg-card border border-border" data-testid="card-water">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Droplet className="w-4 h-4 text-primary" />
              <span className="font-semibold text-sm">Agua</span>
            </div>
            <span className="text-xs text-muted-foreground">{water.glasses}/{water.goal} vasos</span>
          </div>
          <div className="h-2 bg-muted/50 rounded-full overflow-hidden mb-3">
            <div className="h-full bg-primary/70 rounded-full transition-all duration-500" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="flex items-center justify-center gap-4">
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 rounded-xl bg-muted/50 hover:bg-muted"
              onClick={() => handleWaterChange(-1)}
              data-testid="button-water-minus"
            >
              <Minus className="w-4 h-4" />
            </Button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(water.goal, 12) }).map((_, i) => (
                <div
                  key={i}
                  className={`w-3 h-6 rounded-sm transition-all duration-300 ${
                    i < water.glasses ? 'bg-primary/70' : 'bg-muted/50'
                  }`}
                />
              ))}
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 rounded-xl bg-muted/50 hover:bg-muted"
              onClick={() => handleWaterChange(1)}
              data-testid="button-water-plus"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {activeChallenges.length > 0 && (
        <div className="space-y-3" data-testid="section-active-challenges">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Target className="w-4 h-4 text-primary" />
            <span>Retos activos</span>
          </h3>
          {activeChallenges.map((assignment: any, idx: number) => {
            const challenge = assignment.challenge;
            const progressJson = assignment.progressJson || {};
            const ruleResults = progressJson.ruleResults || [];
            const progressPct = progressJson.progressPct ?? 0;
            const isPartial = progressJson.partial;
            const endsAt = assignment.endsAt ? new Date(assignment.endsAt) : null;
            const daysRemaining = endsAt
              ? Math.max(0, Math.ceil((endsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
              : null;

            return (
              <Card key={assignment.id || idx} className="bg-card border border-border" data-testid={`card-challenge-${assignment.id || idx}`}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Trophy className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="font-semibold text-sm truncate" data-testid={`text-challenge-name-${idx}`}>
                          {challenge?.name || 'Reto'}
                        </span>
                      </div>
                      {challenge?.description && (
                        <p className="text-[11px] text-muted-foreground">{challenge.description}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end shrink-0 ml-2 gap-1">
                      <span className="text-[11px] font-bold text-primary" data-testid={`text-challenge-pct-${idx}`}>{Math.round(progressPct)}%</span>
                      {daysRemaining !== null && (
                        <span className="text-[10px] text-muted-foreground">{daysRemaining}d restantes</span>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 bg-muted/50 rounded-full overflow-hidden mb-2">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, progressPct)}%` }}
                    />
                  </div>
                  {isPartial && (
                    <p className="text-[10px] text-amber-400 mb-2">Progreso parcial</p>
                  )}
                  {ruleResults.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {ruleResults.map((rule: any, rIdx: number) => (
                        <div key={rIdx} className="flex items-center justify-between text-[10px]">
                          <span className="text-muted-foreground">
                            {CHALLENGE_RULE_LABELS[rule.ruleType as keyof typeof CHALLENGE_RULE_LABELS] || rule.ruleType}
                          </span>
                          <span className={rule.met ? 'text-primary font-medium' : 'text-muted-foreground'}>
                            {rule.current ?? '—'} / {rule.target ?? '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {challenge?.xpReward && (
                    <div className="flex items-center gap-1 mt-2 text-[10px] text-muted-foreground">
                      <Zap className="w-3 h-3 text-primary" />
                      <span>{challenge.xpReward} XP al completar</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {plan ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <span>Comidas de hoy</span>
              <span className="text-xs text-muted-foreground font-normal">· {plan.name}</span>
            </h3>
            {plan.status !== 'PENDING_REVIEW' && (
              <Button variant="link" className="text-primary text-xs p-0 h-auto" onClick={() => setLocation(`/plans/${plan.id}`)}>
                Ver plan completo
              </Button>
            )}
          </div>

          {(plan.status === 'PENDING_REVIEW') && (
            <Card className="bg-card border border-amber-500/30 bg-amber-500/10" data-testid="banner-plan-pending-review">
              <CardContent className="p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-amber-300 mb-1">Plan en revisión</p>
                  <p className="text-xs text-muted-foreground">
                    Tu plan está siendo revisado por tu nutricionista. Recibirás una notificación cuando sea aprobado (~24h).
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {plan.recommendations && (
            <Card className="bg-primary/5 border border-primary/20 rounded-xl" data-testid="card-today-recommendations">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-primary shrink-0" />
                  <p className="text-sm font-semibold text-primary">Pautas de tu nutricionista</p>
                </div>
                <div className="ml-7 space-y-1.5">
                  {plan.recommendations.split('\n\n').map((block: string, i: number) => (
                    <p key={i} className="text-xs text-foreground/90 leading-relaxed whitespace-pre-line">{block}</p>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {plan.status !== 'PENDING_REVIEW' && todayMeals.length > 0 && !todayMeals.some((m: any) => m.prescribedGrams) && (
            <Card className="bg-card border border-border bg-amber-500/10 border border-amber-500/20" data-testid="banner-today-no-prescribed-grams">
              <CardContent className="p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-amber-300 mb-1">Plan sin gramos prescritos</p>
                  <p className="text-xs text-muted-foreground mb-3">
                    Este plan fue generado sin gramos prescritos. Genera un plan nuevo para mayor precisión.
                  </p>
                  <Button
                    size="sm"
                    className="bg-amber-500 hover:bg-amber-400 text-white rounded-xl"
                    onClick={() => setLocation('/plans')}
                    data-testid="button-today-go-to-plans"
                  >
                    Ir a Planes
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {plan.status !== 'PENDING_REVIEW' && (todayMeals.length === 0 ? (
            <Card className="bg-card border border-border">
              <CardContent className="p-4 text-center text-muted-foreground text-sm">
                No hay comidas planificadas para hoy.
              </CardContent>
            </Card>
          ) : (
            todayMeals.map((meal: any, idx: number) => {
              const isCompleted = meal.tracking?.completed;
              const recipe = meal.recipe;
              const hasPrescribedMacros = meal.prescribedKcal != null;
              const g = meal.prescribedGrams || recipe?.servingGrams || 100;
              const macros = hasPrescribedMacros
                ? { calories: meal.prescribedKcal, protein: meal.prescribedProteinG, carbs: meal.prescribedCarbsG, fat: meal.prescribedFatG }
                : recipe ? scaleNutrition(recipe, g) : null;

              return (
                <Card
                  key={idx}
                  className={`bg-card border border-border overflow-hidden cursor-pointer transition-all active:scale-[0.98] ${
                    isCompleted ? 'ring-1 ring-primary/30' : ''
                  }`}
                  onClick={() => { setSelectedMeal(meal); setSheetOpen(true); }}
                  data-testid={`card-today-meal-${idx}`}
                >
                  <MealCardImage image={recipe?.image} name={recipe?.name} isCompleted={isCompleted} idx={idx} />

                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] uppercase tracking-wider text-primary font-bold">{meal.type}</span>
                      {recipe?.macroType && (
                        <Badge className="text-[10px] py-0 px-1.5 bg-primary/15 text-primary border-none font-medium">
                          {getMacroTypeLabel(recipe.macroType)}
                        </Badge>
                      )}
                      {recipe?.country && recipe.country !== 'GLOBAL' && (
                        <Badge className="text-[10px] py-0 px-1.5 bg-primary/10 text-muted-foreground border-none">
                          {getCountryFlag(recipe.country)} {recipe.country}
                        </Badge>
                      )}
                      {(!recipe?.country || recipe.country === 'GLOBAL') && (
                        <Badge className="text-[10px] py-0 px-1.5 bg-white/10 text-muted-foreground border-none">
                          🌐 Global
                        </Badge>
                      )}
                      {meal.originalRecipeId && (
                        <Badge className="text-[10px] py-0 px-1.5 bg-muted text-muted-foreground border-none">sustituido</Badge>
                      )}
                      {meal.tracking?.feedback === 'like' && <ThumbsUp className="w-3 h-3 text-green-400" />}
                      {meal.tracking?.feedback === 'dislike' && <ThumbsDown className="w-3 h-3 text-red-400" />}
                    </div>

                    <div>
                      <h3 className="font-bold text-base leading-tight">{recipe?.name || 'Sin receta'}</h3>
                      {recipe?.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{recipe.description}</p>
                      )}
                    </div>

                    {macros && (
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-primary font-semibold">{macros.calories} kcal</span>
                        <span className="text-muted-foreground">P: {macros.protein}g</span>
                        <span className="text-muted-foreground">C: {macros.carbs}g</span>
                        <span className="text-muted-foreground">G: {macros.fat}g</span>
                        {meal.prescribedGrams && (
                          <span className="ml-auto text-primary font-semibold text-[11px]">{meal.prescribedGrams}g</span>
                        )}
                      </div>
                    )}

                    {recipe?.tags && Object.entries(recipe.tags).some(([, v]: any) => v) && (
                      <div className="flex gap-1 flex-wrap">
                        {recipe.tags.glutenFree && <Badge className="text-[9px] py-0 px-1 bg-orange-500/15 text-orange-400 border-none">Sin gluten</Badge>}
                        {recipe.tags.dairyFree && <Badge className="text-[9px] py-0 px-1 bg-orange-500/15 text-orange-400 border-none">Sin lácteos</Badge>}
                        {recipe.tags.nutFree && <Badge className="text-[9px] py-0 px-1 bg-orange-500/15 text-orange-400 border-none">Sin frutos secos</Badge>}
                        {recipe.tags.eggFree && <Badge className="text-[9px] py-0 px-1 bg-orange-500/15 text-orange-400 border-none">Sin huevo</Badge>}
                        {recipe.tags.pork && <Badge className="text-[9px] py-0 px-1 bg-red-500/15 text-red-400 border-none">Cerdo</Badge>}
                        {recipe.tags.redMeat && <Badge className="text-[9px] py-0 px-1 bg-red-500/15 text-red-400 border-none">Carne roja</Badge>}
                        {recipe.tags.isKosher && <Badge className="text-[9px] py-0 px-1 bg-primary/10 text-primary border-none">Kosher</Badge>}
                      </div>
                    )}

                    {isCompleted && meal.tracking?.gramsConsumed && meal.prescribedGrams && (
                      (() => {
                        const delta = computeDelta(meal.prescribedGrams, meal.tracking.gramsConsumed);
                        const color = delta.severity === 'ok' ? 'text-green-400' : delta.severity === 'warn' ? 'text-yellow-400' : 'text-red-400';
                        return <div className={`text-[10px] font-medium ${color}`} data-testid={`text-delta-${idx}`}>{delta.label}</div>;
                      })()
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      {isCompleted ? (
                        <div className="flex items-center gap-1.5 text-primary text-xs font-medium">
                          <CheckCircle2 className="w-4 h-4" /> Completada
                        </div>
                      ) : (
                        <button
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-colors"
                          onClick={(e) => { e.stopPropagation(); setSelectedMeal(meal); setSheetOpen(true); }}
                          data-testid={`button-change-meal-${idx}`}
                        >
                          Cambiar
                        </button>
                      )}
                      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 ml-auto" />
                    </div>
                  </CardContent>
                </Card>
              );
            })
          ))}
        </div>
      ) : (
        (() => {
          const missingFields = getProfileMissingFields(profile);
          if (missingFields.length > 0) {
            return (
              <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="card-today-profile-incomplete">
                <CardContent className="p-4 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-destructive mb-1" data-testid="text-today-profile-incomplete-title">Perfil incompleto</p>
                    <p className="text-xs text-muted-foreground mb-2">
                      Completa los siguientes datos antes de generar tu plan:
                    </p>
                    <ul className="list-disc list-inside text-xs text-muted-foreground mb-3 space-y-0.5" data-testid="list-today-missing-fields">
                      {missingFields.map(field => (
                        <li key={field} data-testid={`text-today-missing-field-${field}`}>{field}</li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      className="bg-destructive hover:bg-destructive/90 text-white rounded-xl"
                      onClick={() => setLocation('/profile')}
                      data-testid="button-today-complete-profile"
                    >
                      Completar ahora
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          }
          return (
            <Card className="bg-card border border-border">
              <CardContent className="p-6 text-center space-y-3">
                <p className="text-muted-foreground text-sm">
                  Aún no tienes un plan nutricional.
                </p>
                <Button
                  className="rounded-xl bg-primary hover:bg-primary/90"
                  onClick={() => setLocation('/plans')}
                  data-testid="button-generate-plan"
                >
                  Generar mi primer plan
                </Button>
              </CardContent>
            </Card>
          );
        })()
      )}

      <Card className="bg-card border border-border" data-testid="card-tip">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Lightbulb className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-foreground/90">{tip}</p>
              <p className="text-[10px] text-muted-foreground mt-1">Información general, no sustituye asesoría profesional.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {plan && (
        <MealBottomSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          planId={plan.id}
          day={selectedMeal?.day ?? 0}
          mealType={selectedMeal?.type ?? ''}
          recipe={selectedMeal?.recipe ?? null}
          tracking={selectedMeal?.tracking ?? null}
          originalRecipeId={selectedMeal?.originalRecipeId}
          prescribedGrams={selectedMeal?.prescribedGrams}
          onPlanUpdated={handlePlanUpdated}
          onTrackingUpdated={handleTrackingUpdated}
          userCountry={(user as any)?.profile?.country}
        />
      )}
    </div>
  );
}

function MealCardImage({ image, name, isCompleted, idx }: { image?: string | null; name?: string; isCompleted: boolean; idx: number }) {
  const [failed, setFailed] = useState(false);
  const showImage = !!image && image.length > 0 && !failed;

  return (
    <div className="relative w-full h-36 overflow-hidden" data-testid={`thumbnail-recipe-${idx}`}>
      {showImage ? (
        <>
          <img
            src={image}
            alt={name || ''}
            className="w-full h-full object-cover"
            onError={() => setFailed(true)}
            data-testid={`img-recipe-${idx}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
        </>
      ) : (
        <div className="w-full h-full bg-elevated flex flex-col items-center justify-center gap-2">
          <UtensilsCrossed className="w-7 h-7 text-muted-foreground/40" />
          {name && (
            <span className="text-[11px] text-muted-foreground/50 px-4 text-center line-clamp-1">{name}</span>
          )}
        </div>
      )}
      {isCompleted && (
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/90 text-primary-foreground text-[10px] font-semibold">
          <CheckCircle2 className="w-3 h-3" /> Hecha
        </div>
      )}
    </div>
  );
}
