import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, Edit3, Send, ChevronDown, ChevronUp, AlertCircle, UtensilsCrossed } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MICRONUTRIENT_LABELS, MICRONUTRIENT_KEYS, type RecipeMicronutrients, scaleNutrition } from '@shared/schema';

export default function CoachPlanDetail() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { toast } = useToast();
  
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());
  const [swapDialogOpen, setSwapDialogOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<{ day: number; type: string } | null>(null);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [swapping, setSwapping] = useState(false);

  const fetchPlan = async () => {
    setLoading(true);
    try {
      if (!id) throw new Error('ID no proporcionado');
      const res = await apiRequest('GET', `/api/b2b/plans/${id}`);
      const data = await res.json();
      setPlan(data);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo cargar el plan.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchPlan();
    else setLoading(false);
  }, [id]);

  const openSwapDialog = async (day: number, type: string) => {
    setSwapTarget({ day, type });
    setSwapDialogOpen(true);
    if (recipes.length === 0) {
      setRecipesLoading(true);
      try {
        const res = await apiRequest('GET', '/api/recipes');
        const data = await res.json();
        setRecipes(data);
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las recetas.' });
      } finally {
        setRecipesLoading(false);
      }
    }
  };

  const handleSwap = async (newRecipeId: string) => {
    if (!swapTarget || !id) return;
    setSwapping(true);
    try {
      await apiRequest('PATCH', `/api/b2b/plans/${id}`, {
        day: swapTarget.day,
        type: swapTarget.type,
        newRecipeId,
      });
      toast({ title: 'Receta cambiada', description: 'Se creó una nueva versión del plan.', className: 'bg-secondary text-secondary-foreground border-none' });
      setSwapDialogOpen(false);
      setSwapTarget(null);
      await fetchPlan();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo cambiar la receta.' });
    } finally {
      setSwapping(false);
    }
  };

  const publishPlan = async () => {
    if (!id) return;
    setPublishing(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/plans/${id}/publish`);
      const data = await res.json();
      setPlan((prev: any) => prev ? { ...prev, status: data.status || 'PUBLISHED' } : prev);
      toast({ 
        title: 'Plan Publicado', 
        description: 'El paciente ya puede ver este plan en su app.', 
        className: 'bg-primary text-primary-foreground border-none' 
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo publicar el plan.' });
    } finally {
      setPublishing(false);
    }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-muted-foreground">Cargando detalles del plan...</p>
    </div>
  );

  if (!plan) return (
    <div className="p-6 text-center space-y-4 animate-in fade-in">
      <p className="text-destructive">Plan no encontrado.</p>
      <Button variant="outline" className="border-border" onClick={() => setLocation('/clients')}>Volver</Button>
    </div>
  );

  const mealsByDay: Record<number, any[]> = {};
  if (plan.enrichedMeals) {
    for (const meal of plan.enrichedMeals) {
      if (!mealsByDay[meal.day]) mealsByDay[meal.day] = [];
      mealsByDay[meal.day].push(meal);
    }
  }

  const sortedDays = Object.keys(mealsByDay).map(Number).sort((a, b) => a - b);

  const toggleDay = (day: number) => {
    setExpandedDays(prev => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  };

  const getDayMicroTotals = (meals: any[]) => {
    const totals: Partial<RecipeMicronutrients> = {};
    for (const meal of meals) {
      for (const key of MICRONUTRIENT_KEYS) {
        const val = meal.recipe?.micronutrients?.[key];
        if (val) totals[key] = (totals[key] || 0) + val;
      }
    }
    return totals;
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation(`/clients/${plan?.userId}`)}>
        <ArrowLeft className="mr-2" size={18} /> Volver al Paciente
      </Button>

      <div className="space-y-2">
        <div className="flex justify-between items-start">
          <h2 className="text-2xl font-bold tracking-tight">{plan?.name}</h2>
          <div className={`px-2 py-1 rounded-full text-[10px] font-bold ${plan?.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' : 'bg-primary/20 text-primary'}`}>
            {plan?.status}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Revisión y edición de comidas.</p>
      </div>

      {plan.enrichedMeals && plan.enrichedMeals.length > 0 && !plan.enrichedMeals.some((m: any) => m.prescribedGrams) && (
        <Card className="bg-card border border-border bg-amber-500/10 border border-amber-500/20" data-testid="banner-coach-no-prescribed-grams">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-300 mb-1">Plan sin gramos prescritos</p>
              <p className="text-xs text-muted-foreground">
                Este plan no incluye gramos prescritos. Considera generar un nuevo plan con mayor precisión.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-6 mt-6">
        {sortedDays.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-4">Este plan no tiene comidas asignadas.</p>
        ) : (
          sortedDays.map(day => (
            <div key={day} className="space-y-3">
              <h3 className="font-semibold text-lg border-b border-border pb-2">Día {day}</h3>
              {mealsByDay[day].map((meal: any, idx: number) => (
                <Card key={idx} className="bg-card border border-border group">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-primary font-bold mb-1">{meal.type}</div>
                      <div className="font-medium text-foreground group-hover:text-primary transition-colors">{meal.recipe?.name || 'Receta Desconocida'}</div>
                      {meal.prescribedGrams && (
                        <div className="text-[10px] text-primary font-semibold mt-0.5">{meal.prescribedGrams}g prescritos</div>
                      )}
                      {meal.recipe?.ingredients && meal.recipe.ingredients.length > 0 && (
                        <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1" data-testid={`text-coach-ingredient-count-${day}-${idx}`}>
                          <UtensilsCrossed size={10} />
                          {meal.recipe.ingredients.length} ingrediente{meal.recipe.ingredients.length !== 1 ? 's' : ''}
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground mt-1.5 flex gap-2">
                        {(() => {
                          if (!meal.recipe) return <span>Sin datos</span>;
                          const g = meal.prescribedGrams || meal.recipe.servingGrams || 100;
                          const scaled = scaleNutrition(meal.recipe, g);
                          return (
                            <>
                              <span className="font-medium text-white/80">{scaled.calories} kcal</span>
                              <span>• P: {scaled.protein}g</span>
                              <span>• C: {scaled.carbs}g</span>
                              <span>• G: {scaled.fat}g</span>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                    {plan.status === 'DRAFT' && (
                      <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-secondary hover:bg-secondary/20 rounded-full shrink-0" onClick={() => openSwapDialog(meal.day, meal.type)}>
                        <Edit3 size={18} />
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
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
          ))
        )}
      </div>

      {plan?.status === 'DRAFT' && (
        <Button onClick={publishPlan} disabled={publishing} className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground mt-8">
          {publishing ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Send className="mr-2" size={20} />}
          Publicar Plan
        </Button>
      )}

      <Dialog open={swapDialogOpen} onOpenChange={setSwapDialogOpen}>
        <DialogContent className="bg-background border-border max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Cambiar Receta — Día {swapTarget?.day}, {swapTarget?.type}</DialogTitle>
          </DialogHeader>
          {recipesLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              {recipes.map(r => (
                <Card key={r.id} className="bg-card border border-border hover-elevate cursor-pointer" onClick={() => !swapping && handleSwap(r.id)}>
                  <CardContent className="p-3">
                    <div className="font-medium text-sm">{r.name}</div>
                    <div className="text-xs text-muted-foreground mt-1 flex gap-2">
                      <span>{r.calories} kcal</span>
                      <span>• P: {r.protein}g</span>
                      <span>• C: {r.carbs}g</span>
                      <span>• G: {r.fat}g</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {recipes.length === 0 && <p className="text-muted-foreground text-sm text-center py-4">No hay recetas disponibles.</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
