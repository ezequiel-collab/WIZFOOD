import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, CalendarDays, Flame, Beef, Wheat, Droplets, ChevronDown, ChevronUp, CheckCircle2, ThumbsUp, ThumbsDown, ShoppingCart, AlertCircle, UtensilsCrossed, Clock, Lightbulb } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { MICRONUTRIENT_LABELS, MICRONUTRIENT_KEYS, type RecipeMicronutrients, type RecipeIngredient, type RecipeLocalReplacement, type RecipePathologyChecks, scaleNutrition, computeDelta, getMacroTypeLabel, getCountryFlag } from '@shared/schema';
import { Badge } from '@/components/ui/badge';
import MealBottomSheet from '@/components/meal-bottom-sheet';

interface MealRecipe {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  macroType: string;
  image?: string | null;
  description?: string;
  servingGrams?: number | null;
  dataComplete?: boolean;
  ingredients?: RecipeIngredient[];
  steps?: string[];
  prepTimeMin?: number | null;
  difficulty?: string | null;
  batchCookingNotes?: string | null;
  localReplacements?: RecipeLocalReplacement[];
  pathologyChecks?: RecipePathologyChecks;
  mealSlot?: string | null;
}

interface MealTrackingData {
  completed: boolean;
  gramsConsumed: number | null;
  feedback: string | null;
}

interface EnrichedMeal {
  day: number;
  type: string;
  recipeId: string;
  prescribedGrams?: number;
  recipe: MealRecipe | null;
  tracking: MealTrackingData | null;
  originalRecipeId?: string;
}

interface PlanDetail {
  id: string;
  name: string;
  status: string;
  macroType: string;
  createdAt: string;
  enrichedMeals: EnrichedMeal[];
  recommendations?: string | null;
}

export default function PlanDetailPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { toast } = useToast();

  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());
  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMeal, setSelectedMeal] = useState<EnrichedMeal | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (!id) {
      setError('ID de plan no proporcionado');
      setLoading(false);
      return;
    }

    const fetchPlan = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest('GET', `/api/plans/${id}`);
        const data = await res.json();
        setPlan(data);
      } catch (err: any) {
        const msg = err.message?.includes('404')
          ? 'Plan no encontrado'
          : err.message?.includes('403')
            ? 'No tienes acceso a este plan'
            : 'No se pudo cargar el plan';
        setError(msg);
        toast({ variant: 'destructive', title: 'Error', description: msg });
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [id]);

  const openMealSheet = (meal: EnrichedMeal) => {
    setSelectedMeal(meal);
    setSheetOpen(true);
  };

  const handleTrackingUpdated = (day: number, mealType: string, tracking: MealTrackingData) => {
    if (!plan) return;
    setPlan({
      ...plan,
      enrichedMeals: plan.enrichedMeals.map(m =>
        m.day === day && m.type === mealType
          ? { ...m, tracking }
          : m
      ),
    });
    if (selectedMeal && selectedMeal.day === day && selectedMeal.type === mealType) {
      setSelectedMeal({ ...selectedMeal, tracking });
    }
  };

  const handlePlanUpdated = (updatedPlan: PlanDetail) => {
    setPlan(updatedPlan);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando plan...</p>
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="p-6 text-center space-y-4 animate-in fade-in">
        <p className="text-destructive text-lg font-medium">{error || 'Plan no encontrado'}</p>
        <Button variant="outline" className="border-border" onClick={() => setLocation('/plans')}>
          <ArrowLeft className="mr-2" size={18} /> Volver a Planes
        </Button>
      </div>
    );
  }

  const mealsByDay = plan.enrichedMeals.reduce<Record<number, EnrichedMeal[]>>((acc, meal) => {
    if (!acc[meal.day]) acc[meal.day] = [];
    acc[meal.day].push(meal);
    return acc;
  }, {});

  const days = Object.keys(mealsByDay).map(Number).sort((a, b) => a - b);
  const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  const toggleDay = (day: number) => {
    setExpandedDays(prev => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  };

  const getDayMicroTotals = (meals: EnrichedMeal[]) => {
    const totals: Partial<RecipeMicronutrients> = {};
    for (const meal of meals) {
      if (!meal.recipe) continue;
      const g = (meal as any).prescribedGrams || (meal.recipe as any).servingGrams || 100;
      const scaled = scaleNutrition(meal.recipe as any, g);
      for (const key of MICRONUTRIENT_KEYS) {
        const val = scaled.micronutrients?.[key];
        if (val) totals[key] = (totals[key] || 0) + val;
      }
    }
    return totals;
  };

  const totalCalories = plan.enrichedMeals.reduce((sum, m) => sum + (m.recipe?.calories || 0), 0);
  const avgCalories = days.length > 0 ? Math.round(totalCalories / days.length) : 0;

  const hasAnyPrescribedGrams = plan.enrichedMeals.some(m => m.prescribedGrams);
  const userCountry = (user as any)?.profile?.country as string | undefined;

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/plans')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Planes
      </Button>

      {!hasAnyPrescribedGrams && plan.enrichedMeals.length > 0 && (
        <Card className="bg-card border border-border bg-amber-500/10 border border-amber-500/20" data-testid="banner-no-prescribed-grams">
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
                data-testid="button-go-to-plans"
              >
                Ir a Planes
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {plan.enrichedMeals.some((m: any) => m.repeated) && (() => {
        const repeatedBySlot: Record<string, number> = {};
        plan.enrichedMeals.forEach((m: any) => {
          if (m.repeated) repeatedBySlot[m.type] = (repeatedBySlot[m.type] || 0) + 1;
        });
        return (
          <Card className="bg-amber-500/10 border border-amber-500/20" data-testid="banner-insufficient-library">
            <CardContent className="p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-300 mb-1">Recetas alternadas por falta de repertorio</p>
                <p className="text-xs text-muted-foreground mb-1">
                  La biblioteca no tiene suficientes recetas únicas para cubrir 7 días. Se alternaron en round-robin:
                </p>
                <ul className="list-disc list-inside text-xs text-muted-foreground space-y-0.5">
                  {Object.entries(repeatedBySlot).map(([slot, count]) => (
                    <li key={slot}>{slot}: {count} comida{count > 1 ? 's' : ''} repetida{count > 1 ? 's' : ''}</li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      <div className="space-y-2">
        <div className="flex justify-between items-start">
          <h2 className="text-2xl font-bold tracking-tight" data-testid="text-plan-name">{plan.name}</h2>
          <div className={`px-2 py-1 rounded-full text-[10px] font-bold ${
            plan.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' :
            plan.status === 'PENDING_REVIEW' ? 'bg-amber-500/20 text-amber-400' :
            plan.status === 'REJECTED' ? 'bg-destructive/20 text-destructive' :
            'bg-primary/20 text-primary'
          }`} data-testid="text-plan-status">
            {plan.status === 'DRAFT' ? 'BORRADOR' :
             plan.status === 'PENDING_REVIEW' ? 'EN REVISIÓN' :
             plan.status === 'REJECTED' ? 'RECHAZADO' :
             'ACTIVO'}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {new Date(plan.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </div>

      <Card className="bg-card border border-border">
        <CardContent className="p-4">
          <div className="flex items-center justify-around text-center">
            <div className="space-y-1">
              <Flame className="w-5 h-5 text-primary mx-auto" />
              <div className="text-lg font-bold">{avgCalories}</div>
              <div className="text-[10px] text-muted-foreground">kcal/día</div>
            </div>
            <div className="space-y-1">
              <CalendarDays className="w-5 h-5 text-secondary mx-auto" />
              <div className="text-lg font-bold">{days.length}</div>
              <div className="text-[10px] text-muted-foreground">días</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold text-primary mx-auto bg-primary/10 px-2 py-1 rounded-lg">{getMacroTypeLabel(plan.macroType)}</div>
              <div className="text-[10px] text-muted-foreground mt-1">tipo</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {plan.recommendations && (
        <Card className="bg-primary/5 border border-primary/20 rounded-xl" data-testid="card-recommendations">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-5 h-5 text-primary shrink-0" />
              <p className="text-sm font-semibold text-primary">Pautas de tu nutricionista</p>
            </div>
            <div className="ml-7 space-y-2">
              {plan.recommendations.split('\n\n').map((block: string, i: number) => (
                <p key={i} className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">{block}</p>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card
        className="bg-card border border-border cursor-pointer transition-all active:scale-[0.98] hover:ring-1 hover:ring-primary/20"
        onClick={() => setLocation('/shopping-list')}
        data-testid="card-shopping-list"
      >
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <ShoppingCart className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <div className="font-medium text-foreground">Lista de Compras</div>
            <div className="text-[11px] text-muted-foreground">Ver ingredientes necesarios para el plan</div>
          </div>
          <ArrowLeft className="w-4 h-4 text-muted-foreground rotate-180" />
        </CardContent>
      </Card>

      <div className="space-y-6 mt-4">
        {days.map(day => (
          <div key={day} className="space-y-3">
            <h3 className="font-semibold text-lg border-b border-border pb-2">
              {dayNames[day - 1] || `Día ${day}`}
            </h3>
            {mealsByDay[day].map((meal, idx) => {
              const isCompleted = meal.tracking?.completed;
              const hasFeedback = meal.tracking?.feedback;
              return (
                <Card
                  key={idx}
                  className={`bg-card border border-border overflow-hidden cursor-pointer transition-all active:scale-[0.98] hover:border-primary/20 ${
                    isCompleted ? 'ring-1 ring-primary/30' : ''
                  }`}
                  onClick={() => openMealSheet(meal)}
                  data-testid={`card-meal-${day}-${idx}`}
                >
                  <PlanMealImage image={meal.recipe?.image} name={meal.recipe?.name} isCompleted={isCompleted} dayIdx={`${day}-${idx}`} />
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] uppercase tracking-wider text-primary font-bold">{meal.type}</span>
                      {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                      {hasFeedback === 'like' && <ThumbsUp className="w-3 h-3 text-green-400" />}
                      {hasFeedback === 'dislike' && <ThumbsDown className="w-3 h-3 text-red-400" />}
                      {meal.originalRecipeId && (
                        <Badge className="text-[9px] py-0 px-1.5 bg-secondary/15 text-secondary border-none">sustituido</Badge>
                      )}
                      {(meal as any).repeated && (
                        <Badge className="text-[9px] py-0 px-1.5 bg-amber-500/15 text-amber-400 border-none" data-testid={`badge-repeated-${day}-${idx}`}>repetida</Badge>
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-base leading-tight">{meal.recipe?.name || 'Receta no disponible'}</div>
                      {meal.recipe?.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{meal.recipe.description}</p>
                      )}
                    </div>
                    {meal.prescribedGrams && (
                      <div className="text-[10px] text-primary font-semibold">{meal.prescribedGrams}g prescritos</div>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      {meal.recipe?.ingredients && meal.recipe.ingredients.length > 0 && (
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1" data-testid={`text-ingredient-count-${day}-${idx}`}>
                          <UtensilsCrossed size={10} />
                          {meal.recipe.ingredients.length} ing.
                        </div>
                      )}
                      {meal.recipe?.prepTimeMin && (
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1" data-testid={`text-prep-time-${day}-${idx}`}>
                          <Clock size={10} />
                          {meal.recipe.prepTimeMin}m
                        </div>
                      )}
                      {meal.recipe?.difficulty && (
                        <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded-full ${
                          meal.recipe.difficulty === 'fácil'
                            ? 'bg-green-500/15 text-green-400'
                            : meal.recipe.difficulty === 'media'
                              ? 'bg-yellow-500/15 text-yellow-400'
                              : 'bg-red-500/15 text-red-400'
                        }`} data-testid={`badge-difficulty-${day}-${idx}`}>
                          {meal.recipe.difficulty}
                        </span>
                      )}
                    </div>
                    {meal.tracking?.gramsConsumed != null && (
                      <div className="text-[10px] text-muted-foreground">
                        {meal.tracking.gramsConsumed}g consumidos
                        {meal.prescribedGrams && (() => {
                          const d = computeDelta(meal.prescribedGrams, meal.tracking.gramsConsumed);
                          const c = d.severity === 'ok' ? 'text-green-400' : d.severity === 'warn' ? 'text-yellow-400' : 'text-red-400';
                          return <span className={`ml-1 ${c}`}>({d.label})</span>;
                        })()}
                      </div>
                    )}
                    {meal.recipe && (
                      <div className="flex gap-3 mt-2 text-xs text-muted-foreground">
                        {(() => {
                          const hasPrescribed = (meal as any).prescribedKcal != null;
                          const kcal = hasPrescribed ? (meal as any).prescribedKcal : (() => { const g = meal.prescribedGrams || meal.recipe!.servingGrams || 100; return scaleNutrition(meal.recipe!, g).calories; })();
                          const pG = hasPrescribed ? (meal as any).prescribedProteinG : (() => { const g = meal.prescribedGrams || meal.recipe!.servingGrams || 100; return scaleNutrition(meal.recipe!, g).protein; })();
                          const cG = hasPrescribed ? (meal as any).prescribedCarbsG : (() => { const g = meal.prescribedGrams || meal.recipe!.servingGrams || 100; return scaleNutrition(meal.recipe!, g).carbs; })();
                          const fG = hasPrescribed ? (meal as any).prescribedFatG : (() => { const g = meal.prescribedGrams || meal.recipe!.servingGrams || 100; return scaleNutrition(meal.recipe!, g).fat; })();
                          return (
                            <>
                              <span className="flex items-center gap-1">
                                <Flame size={12} className="text-orange-400" />
                                <span className="font-medium text-white/80">{kcal} kcal</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <Beef size={12} className="text-red-400" />
                                P: {pG}g
                              </span>
                              <span className="flex items-center gap-1">
                                <Wheat size={12} className="text-yellow-400" />
                                C: {cG}g
                              </span>
                              <span className="flex items-center gap-1">
                                <Droplets size={12} className="text-primary/70" />
                                G: {fG}g
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            {(() => {
              const microTotals = getDayMicroTotals(mealsByDay[day]);
              const nonZeroKeys = MICRONUTRIENT_KEYS.filter(k => microTotals[k]);
              if (nonZeroKeys.length === 0) return null;
              const isExpanded = expandedDays.has(day);
              return (
                <div className="bg-muted/50 rounded-lg px-3 py-2 mt-1">
                  <button
                    type="button"
                    className="flex items-center justify-between w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => toggleDay(day)}
                    data-testid={`toggle-micro-day-${day}`}
                  >
                    <span>Micronutrientes del día</span>
                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {isExpanded && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2" data-testid={`micro-summary-day-${day}`}>
                      {nonZeroKeys.map(key => (
                        <div key={key} className="flex justify-between text-xs text-muted-foreground">
                          <span>{MICRONUTRIENT_LABELS[key].label}</span>
                          <span className="font-medium">{Math.round((microTotals[key] || 0) * 10) / 10} {MICRONUTRIENT_LABELS[key].unit}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ))}
      </div>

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
        userCountry={userCountry}
      />
    </div>
  );
}

function PlanMealImage({ image, name, isCompleted, dayIdx }: { image?: string | null; name?: string; isCompleted?: boolean; dayIdx: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = image && !failed;

  return (
    <div className="relative w-full h-28 overflow-hidden" data-testid={`thumbnail-plan-meal-${dayIdx}`}>
      {showImage ? (
        <>
          <img
            src={image}
            alt={name || ''}
            className="w-full h-full object-cover"
            onError={() => setFailed(true)}
            data-testid={`img-plan-meal-${dayIdx}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
        </>
      ) : (
        <div className={`w-full h-full flex flex-col items-center justify-center gap-1.5 ${isCompleted ? 'bg-primary/10' : 'bg-muted/30'}`}>
          {isCompleted ? (
            <CheckCircle2 className="w-7 h-7 text-primary/60" />
          ) : (
            <UtensilsCrossed className="w-7 h-7 text-muted-foreground/30" />
          )}
        </div>
      )}
      {isCompleted && (
        <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/90 text-primary-foreground text-[10px] font-semibold">
          <CheckCircle2 className="w-3 h-3" /> Hecha
        </div>
      )}
    </div>
  );
}
