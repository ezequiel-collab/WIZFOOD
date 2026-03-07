import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import {
  X, Check, ThumbsUp, ThumbsDown, RefreshCw,
  Loader2, Flame, Beef, Wheat, Droplets,
  Minus, Plus, ArrowLeft, CheckCircle2, Utensils,
  MapPin, Lightbulb, AlertCircle, Mic, MicOff,
  ChefHat, Clock, BookOpen, ChevronDown, ChevronUp, Globe, ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { GENERAL_TIPS, AWAY_CONTEXT_LABELS, AWAY_CONTEXT_TIPS, PORTION_UNITS, convertToGrams, getCountryFlag, scaleNutrition, computeDelta, getIngredientName, RecipeIngredient, RecipeMicronutrients, RecipeLocalReplacement, RecipePathologyChecks, PATHOLOGY_CHECK_KEYS, PATHOLOGY_CHECK_LABELS } from '@shared/schema';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLocation } from 'wouter';
import { useSpeechRecognition, parseVoiceCommand, getSpeechLang, type VoiceCommand } from '@/hooks/use-speech-recognition';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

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
  micronutrients?: RecipeMicronutrients;
  steps?: string[];
  prepTimeMin?: number | null;
  difficulty?: string | null;
  batchCookingNotes?: string | null;
  localReplacements?: RecipeLocalReplacement[];
  pathologyChecks?: RecipePathologyChecks;
}

interface MealTrackingData {
  completed: boolean;
  gramsConsumed: number | null;
  feedback: string | null;
  portionUnit?: string | null;
  portionQty?: number | null;
}

interface MealBottomSheetProps {
  open: boolean;
  onClose: () => void;
  planId: string;
  day: number;
  mealType: string;
  recipe: MealRecipe | null;
  tracking: MealTrackingData | null;
  originalRecipeId?: string;
  prescribedGrams?: number;
  onPlanUpdated: (updatedPlan: any) => void;
  onTrackingUpdated: (day: number, mealType: string, tracking: MealTrackingData) => void;
  userCountry?: string;
}

interface AlternativeRecipe extends MealRecipe {
  foodGroupIds: string[];
  contraindicatedConditionIds: string[];
  discardReason?: string;
}

export default function MealBottomSheet({
  open, onClose, planId, day, mealType, recipe,
  tracking, originalRecipeId, prescribedGrams, onPlanUpdated, onTrackingUpdated, userCountry,
}: MealBottomSheetProps) {
  const { toast } = useToast();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [, navigate] = useLocation();

  const [completed, setCompleted] = useState(tracking?.completed ?? false);
  const [grams, setGrams] = useState<string>(tracking?.gramsConsumed?.toString() ?? '');
  const [feedback, setFeedback] = useState<string | null>(tracking?.feedback ?? null);
  const [saving, setSaving] = useState(false);

  const [showAlternatives, setShowAlternatives] = useState(false);
  const [alternatives, setAlternatives] = useState<AlternativeRecipe[]>([]);
  const [loadingAlts, setLoadingAlts] = useState(false);
  const [substituting, setSubstituting] = useState(false);
  const [showAwayMode, setShowAwayMode] = useState(false);
  const [savingAway, setSavingAway] = useState(false);
  const [portionUnit, setPortionUnit] = useState<string>('g');
  const [portionQty, setPortionQty] = useState<string>('');
  const [awayOptions, setAwayOptions] = useState<any[]>([]);
  const [loadingAway, setLoadingAway] = useState(false);
  const [awayCountry, setAwayCountry] = useState<string>('');
  const [voiceConfirm, setVoiceConfirm] = useState<{ command: VoiceCommand; label: string } | null>(null);
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const speechLang = getSpeechLang(userCountry || undefined);
  const handleVoiceResult = (transcript: string) => {
    const cmd = parseVoiceCommand(transcript);
    executeVoiceCommand(cmd);
  };
  const speech = useSpeechRecognition({ lang: speechLang, timeoutMs: 10000, onResult: handleVoiceResult });

  const executeVoiceCommand = (cmd: VoiceCommand) => {
    switch (cmd.type) {
      case 'complete':
        if (!completed) { setCompleted(true); saveTracking({ completed: true }); }
        toast({ title: 'Comida completada', description: `"${cmd.raw}"` });
        break;
      case 'uncomplete':
        if (completed) { setCompleted(false); saveTracking({ completed: false }); }
        toast({ title: 'Comida desmarcada', description: `"${cmd.raw}"` });
        break;
      case 'grams':
        if (cmd.value != null) {
          setGrams(cmd.value.toString());
          setPortionUnit('g');
          saveTracking({ gramsConsumed: cmd.value });
          toast({ title: `${cmd.value}g registrados`, description: `"${cmd.raw}"` });
        }
        break;
      case 'like':
        setFeedback('like');
        saveTracking({ feedback: 'like' });
        toast({ title: 'Me gustó', description: `"${cmd.raw}"` });
        break;
      case 'dislike':
        setFeedback('dislike');
        saveTracking({ feedback: 'dislike' });
        toast({ title: 'No me gustó', description: `"${cmd.raw}"` });
        break;
      case 'away':
        setShowAwayMode(true);
        toast({ title: 'Fuera de casa', description: `"${cmd.raw}"` });
        break;
      case 'substitute':
        setVoiceConfirm({ command: cmd, label: cmd.text || '' });
        loadAlternatives();
        toast({ title: 'Buscando alternativas...', description: `"${cmd.raw}"` });
        break;
      case 'unknown':
        toast({ title: 'No entendí el comando', description: `"${cmd.raw}" — Prueba: "comí 200 gramos", "marcar hecha", "me gustó"`, variant: 'destructive' });
        break;
    }
  };

  useEffect(() => {
    setCompleted(tracking?.completed ?? false);
    setGrams(tracking?.gramsConsumed?.toString() ?? '');
    setFeedback(tracking?.feedback ?? null);
    setShowAlternatives(false);
    setShowAwayMode(false);
    setAlternatives([]);
    setPortionUnit(tracking?.portionUnit || 'g');
    setPortionQty(tracking?.portionQty?.toString() ?? '');
    setVoiceConfirm(null);
    setStepsExpanded(false);
    speech.clear();
  }, [tracking, recipe, open]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  const saveTracking = async (updates: Partial<MealTrackingData> & { portionUnit?: string | null; portionQty?: number | null }) => {
    setSaving(true);
    try {
      await apiRequest('PUT', `/api/plans/${planId}/meals/track`, {
        day, mealType, ...updates,
      });
      const newTracking: MealTrackingData = {
        completed: updates.completed ?? completed,
        gramsConsumed: updates.gramsConsumed !== undefined ? updates.gramsConsumed : (tracking?.gramsConsumed ?? null),
        feedback: updates.feedback !== undefined ? updates.feedback : (tracking?.feedback ?? null),
      };
      onTrackingUpdated(day, mealType, newTracking);
    } catch {
      toast({ title: 'Error', description: 'No se pudo guardar', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const toggleCompleted = () => {
    const next = !completed;
    setCompleted(next);
    saveTracking({ completed: next });
  };

  const handleFeedback = (type: 'like' | 'dislike') => {
    const next = feedback === type ? null : type;
    setFeedback(next);
    saveTracking({ feedback: next });
  };

  const handleGramsBlur = () => {
    const val = grams ? parseFloat(grams) : null;
    saveTracking({ gramsConsumed: val });
  };

  const adjustGrams = (delta: number) => {
    const current = parseFloat(grams) || 0;
    const next = Math.max(0, current + delta);
    setGrams(next.toString());
    saveTracking({ gramsConsumed: next });
  };

  const loadAlternatives = async () => {
    if (!recipe) return;
    setLoadingAlts(true);
    setShowAlternatives(true);
    try {
      const res = await apiRequest('GET', `/api/plans/${planId}/alternatives/${recipe.id}`);
      const data = await res.json();
      setAlternatives(data);
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar alternativas', variant: 'destructive' });
    } finally {
      setLoadingAlts(false);
    }
  };

  const handleSubstitute = async (newRecipe: AlternativeRecipe) => {
    if (!recipe) return;
    setSubstituting(true);
    try {
      const res = await apiRequest('POST', `/api/plans/${planId}/meals/substitute`, {
        day, mealType, oldRecipeId: recipe.id, newRecipeId: newRecipe.id,
      });
      const updatedPlan = await res.json();
      onPlanUpdated(updatedPlan);
      toast({ title: 'Sustituido', description: `Cambiado a ${newRecipe.name}` });
      onClose();
    } catch {
      toast({ title: 'Error', description: 'No se pudo sustituir la comida', variant: 'destructive' });
    } finally {
      setSubstituting(false);
    }
  };

  useEffect(() => {
    if (showAwayMode && awayOptions.length === 0) {
      setLoadingAway(true);
      apiRequest('GET', '/api/away-options')
        .then(res => res.json())
        .then(data => {
          setAwayOptions(data.options || []);
          setAwayCountry(data.country || '');
        })
        .catch(() => {
          toast({ title: 'Error', description: 'No se pudieron cargar opciones', variant: 'destructive' });
        })
        .finally(() => setLoadingAway(false));
    }
  }, [showAwayMode]);

  const handleAwayEvent = async (context: string, chosenOption?: string) => {
    setSavingAway(true);
    try {
      await apiRequest('POST', '/api/away-events', {
        planId, day, mealType, context,
        date: new Date().toISOString().split('T')[0],
        chosenOption: chosenOption || undefined,
      });
      toast({ title: 'Registrado', description: `Comida fuera de casa: ${AWAY_CONTEXT_LABELS[context]}` });
      setShowAwayMode(false);
    } catch {
      toast({ title: 'Error', description: 'No se pudo registrar', variant: 'destructive' });
    } finally {
      setSavingAway(false);
    }
  };

  if (!open || !recipe) return null;

  const mealTip = GENERAL_TIPS[Math.abs((day * 7 + mealType.length) % GENERAL_TIPS.length)];

  const mealTypeLabels: Record<string, string> = {
    Desayuno: '🌅', Almuerzo: '☀️', Cena: '🌙',
    Merienda: '🍎', Snack: '🥜', Colación: '🧃',
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-black/60 z-50 transition-opacity"
        onClick={onClose}
        data-testid="meal-sheet-overlay"
      />

      <div
        ref={sheetRef}
        className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border rounded-t-[1.5rem] max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-300"
        data-testid="meal-bottom-sheet"
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="px-5 pb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <span>{mealTypeLabels[mealType] || '🍽️'}</span>
              <span>{mealType}</span>
              <span className="text-muted-foreground font-normal">· Día {day}</span>
            </div>
            <div className="flex items-center gap-1">
              {speech.isSupported ? (
                <Button
                  size="icon"
                  variant="ghost"
                  className={`h-8 w-8 transition-all ${
                    speech.status === 'listening'
                      ? 'bg-red-500/20 text-red-400 animate-pulse'
                      : 'text-muted-foreground hover:text-primary'
                  }`}
                  onClick={speech.toggle}
                  data-testid="button-mic"
                >
                  {speech.status === 'listening' ? <Mic className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground/40 cursor-not-allowed" disabled data-testid="button-mic-disabled">
                      <MicOff className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    <p className="text-xs">Tu navegador no soporta voz</p>
                  </TooltipContent>
                </Tooltip>
              )}
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onClose} data-testid="button-close-sheet">
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {(speech.status !== 'idle' || speech.transcript || speech.error) && (
            <div className="mb-3 p-3 rounded-xl border border-border bg-white/[0.03]" data-testid="section-voice">
              <div className="flex items-center gap-2 mb-1">
                <Mic className="w-3 h-3 text-primary shrink-0" />
                <span className="text-[10px] uppercase tracking-wider font-bold text-primary">
                  {speech.status === 'listening' ? 'Escuchando…' : speech.status === 'processing' ? 'Procesando…' : speech.error ? 'Error' : 'Voz'}
                </span>
                {speech.status === 'listening' && (
                  <div className="flex gap-0.5 ml-auto">
                    <div className="w-1 h-3 bg-primary rounded-full animate-pulse" style={{ animationDelay: '0ms' }} />
                    <div className="w-1 h-4 bg-primary rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
                    <div className="w-1 h-2 bg-primary rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
                    <div className="w-1 h-5 bg-primary rounded-full animate-pulse" style={{ animationDelay: '100ms' }} />
                  </div>
                )}
              </div>
              {speech.transcript && (
                <p className="text-sm text-white/80 italic" data-testid="text-voice-transcript">"{speech.transcript}"</p>
              )}
              {speech.error && (
                <p className="text-xs text-red-400" data-testid="text-voice-error">{speech.error}</p>
              )}
            </div>
          )}

          {!showAlternatives && !showAwayMode ? (
            <>
              {!prescribedGrams && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2" data-testid="banner-no-prescribed-grams">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-amber-300 font-medium">Este plan no incluye gramos prescritos. Genera un nuevo plan para mayor precisión.</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1.5 h-7 text-xs text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 px-2 -ml-2"
                      onClick={() => { onClose(); navigate('/plans'); }}
                      data-testid="button-generate-new-plan"
                    >
                      Generar plan nuevo →
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex gap-4 mb-5">
                <RecipeImageBox image={recipe.image} name={recipe.name} />
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-lg leading-tight mb-1" data-testid="text-meal-name">{recipe.name}</h3>
                  {originalRecipeId && (
                    <div className="text-[10px] text-secondary bg-secondary/10 px-2 py-0.5 rounded-full inline-block mb-1">
                      Sustituido
                    </div>
                  )}
                  {prescribedGrams && (
                    <div className="text-[11px] font-semibold text-primary mb-1" data-testid="text-prescribed-grams">
                      Porción prescrita: {prescribedGrams}g
                    </div>
                  )}
                  {(() => {
                    const displayGrams = prescribedGrams || recipe.servingGrams || 100;
                    const scaled = scaleNutrition(recipe, displayGrams);
                    return (
                      <div className="flex gap-3 text-xs text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1">
                          <Flame size={11} className="text-orange-400" />
                          <span className="font-medium text-white/80">{scaled.calories}</span> kcal
                        </span>
                        <span className="flex items-center gap-1">
                          <Beef size={11} className="text-red-400" />
                          P:{scaled.protein}g
                        </span>
                        <span className="flex items-center gap-1">
                          <Wheat size={11} className="text-yellow-400" />
                          C:{scaled.carbs}g
                        </span>
                        <span className="flex items-center gap-1">
                          <Droplets size={11} className="text-blue-400" />
                          G:{scaled.fat}g
                        </span>
                        {prescribedGrams && (
                          <span className="text-[10px] text-muted-foreground/60">
                            (por {displayGrams}g)
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  {recipe.dataComplete === false && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-2 py-0.5 rounded-full" data-testid="badge-estimated-data">
                      ⚠ Datos nutricionales estimados
                    </div>
                  )}
                </div>
              </div>

              {(() => {
                const pathChecks = recipe.pathologyChecks;
                const activeWarnings = pathChecks ? PATHOLOGY_CHECK_KEYS.filter(k => pathChecks[k]) : [];
                if (activeWarnings.length === 0) return null;
                return (
                  <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30" data-testid="section-pathology-checks">
                    <div className="flex items-center gap-2 mb-2">
                      <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                      <span className="text-xs font-semibold text-red-400 uppercase tracking-wider">Advertencias de salud</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeWarnings.map(key => (
                        <span key={key} className="text-[10px] font-medium bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded-full" data-testid={`badge-pathology-${key}`}>
                          {PATHOLOGY_CHECK_LABELS[key]}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {(recipe.prepTimeMin || recipe.difficulty) && (
                <div className="flex items-center gap-3 mb-4" data-testid="section-recipe-meta">
                  {recipe.prepTimeMin && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/50 border border-border rounded-lg px-2.5 py-1.5" data-testid="badge-prep-time">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      <span>{recipe.prepTimeMin} min</span>
                    </div>
                  )}
                  {recipe.difficulty && (
                    <div className={`flex items-center gap-1.5 text-xs border rounded-lg px-2.5 py-1.5 ${
                      recipe.difficulty === 'fácil'
                        ? 'text-green-400 bg-green-500/10 border-green-500/30'
                        : recipe.difficulty === 'media'
                          ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30'
                          : 'text-red-400 bg-red-500/10 border-red-500/30'
                    }`} data-testid="badge-difficulty">
                      <ChefHat className="w-3.5 h-3.5" />
                      <span className="capitalize">{recipe.difficulty}</span>
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const servingBase = recipe.servingGrams || 100;
                const displayGrams = prescribedGrams || servingBase;
                const scaleFactor = displayGrams / servingBase;
                const ingredients = recipe.ingredients;
                return (
                  <div className="mb-4" data-testid="section-ingredients">
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Ingredientes</h4>
                    {(!ingredients || ingredients.length === 0) ? (
                      <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2" data-testid="warning-no-ingredients">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Sin datos de ingredientes</span>
                      </div>
                    ) : (
                      <div className="space-y-1" data-testid="list-ingredients">
                        {ingredients.map((ing, idx) => {
                          const scaledQty = Math.round(ing.quantity * scaleFactor * 10) / 10;
                          const displayName = userCountry ? getIngredientName(ing.name, userCountry) : ing.name;
                          return (
                            <div key={idx} className="flex items-center justify-between text-xs py-1.5 border-b border-border last:border-0" data-testid={`ingredient-row-${idx}`}>
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="text-white/80 truncate">{displayName}</span>
                                {ing.foodGroup && (
                                  <span className="text-[9px] font-medium bg-primary/10 text-primary/80 border border-primary/20 px-1.5 py-0.5 rounded-full shrink-0" data-testid={`badge-food-group-${idx}`}>
                                    {ing.foodGroup}
                                  </span>
                                )}
                              </div>
                              <span className="text-muted-foreground font-medium shrink-0 ml-2">{scaledQty} {ing.unit}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {recipe.steps && recipe.steps.length > 0 && (
                <div className="mb-4" data-testid="section-steps">
                  <button
                    type="button"
                    className="flex items-center justify-between w-full text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 hover:text-foreground transition-colors"
                    onClick={() => setStepsExpanded(v => !v)}
                    data-testid="toggle-steps"
                  >
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Preparación ({recipe.steps.length} pasos)</span>
                    </div>
                    {stepsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {stepsExpanded && (
                    <div className="space-y-2" data-testid="list-steps">
                      {recipe.steps.map((step, idx) => (
                        <div key={idx} className="flex gap-2.5 text-xs" data-testid={`step-${idx}`}>
                          <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="text-white/80 leading-relaxed">{step}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {recipe.batchCookingNotes && (
                <div className="mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20" data-testid="section-batch-cooking">
                  <div className="flex items-start gap-2">
                    <ChefHat className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-400 mb-1">Batch cooking</p>
                      <p className="text-xs text-white/70">{recipe.batchCookingNotes}</p>
                    </div>
                  </div>
                </div>
              )}

              {recipe.localReplacements && recipe.localReplacements.length > 0 && (() => {
                const relevantReplacements = userCountry
                  ? recipe.localReplacements!.filter(r => r.country === userCountry || r.country === 'GLOBAL')
                  : recipe.localReplacements;
                if (!relevantReplacements || relevantReplacements.length === 0) return null;
                return (
                  <div className="mb-4" data-testid="section-local-replacements">
                    <div className="flex items-center gap-1.5 mb-2">
                      <Globe className="w-3.5 h-3.5 text-cyan-400" />
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Reemplazos locales</h4>
                    </div>
                    <div className="space-y-1.5">
                      {relevantReplacements.map((r, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs p-2 rounded-lg bg-muted/50 border border-border" data-testid={`replacement-${idx}`}>
                          <span className="text-muted-foreground">{r.ingredient}</span>
                          <span className="text-white/30">→</span>
                          <span className="text-cyan-400 font-medium">{r.replacement}</span>
                          <span className="ml-auto text-[10px] text-muted-foreground/60">{getCountryFlag(r.country)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  onClick={toggleCompleted}
                  disabled={saving}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm transition-all ${
                    completed
                      ? 'bg-primary/20 text-primary border border-primary/30'
                      : 'bg-muted/50 text-muted-foreground border border-border hover:border-primary/30'
                  }`}
                  data-testid="button-toggle-completed"
                >
                  {completed ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Check className="w-5 h-5" />
                  )}
                  {completed ? 'Completada' : 'Marcar hecha'}
                </button>

                <div className="flex items-center gap-1 bg-muted/50 border border-border rounded-xl px-2">
                  <Select value={portionUnit} onValueChange={(v) => {
                    setPortionUnit(v);
                    if (v === 'g') {
                    } else if (portionQty) {
                      const converted = convertToGrams(v, parseFloat(portionQty) || 0);
                      setGrams(converted.toString());
                      saveTracking({ gramsConsumed: converted, portionUnit: v, portionQty: parseFloat(portionQty) || null });
                    }
                  }}>
                    <SelectTrigger className="border-0 bg-transparent h-10 w-[90px] px-1 text-xs" data-testid="select-portion-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PORTION_UNITS.map(u => (
                        <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0"
                    onClick={() => {
                      if (portionUnit === 'g') { adjustGrams(-10); }
                      else {
                        const cur = parseFloat(portionQty) || 0;
                        const next = Math.max(0, cur - 0.5);
                        setPortionQty(next.toString());
                        const converted = convertToGrams(portionUnit, next);
                        setGrams(converted.toString());
                        saveTracking({ gramsConsumed: converted, portionUnit, portionQty: next || null });
                      }
                    }}
                    data-testid="button-portion-minus">
                    <Minus className="w-3.5 h-3.5" />
                  </Button>
                  {portionUnit === 'g' ? (
                    <Input type="number" step="1" min="0" placeholder="g" value={grams}
                      onChange={(e) => setGrams(e.target.value)}
                      onBlur={handleGramsBlur}
                      className="border-0 bg-transparent text-center text-sm font-medium h-10 px-0 w-14 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      data-testid="input-grams" />
                  ) : (
                    <Input type="number" step="0.5" min="0" placeholder="qty" value={portionQty}
                      onChange={(e) => setPortionQty(e.target.value)}
                      onBlur={() => {
                        const qty = parseFloat(portionQty) || 0;
                        const converted = convertToGrams(portionUnit, qty);
                        setGrams(converted.toString());
                        saveTracking({ gramsConsumed: converted, portionUnit, portionQty: qty || null });
                      }}
                      className="border-0 bg-transparent text-center text-sm font-medium h-10 px-0 w-14 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      data-testid="input-portion-qty" />
                  )}
                  <span className="text-xs text-muted-foreground shrink-0">{portionUnit === 'g' ? 'g' : `≈${grams}g`}</span>
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0"
                    onClick={() => {
                      if (portionUnit === 'g') { adjustGrams(10); }
                      else {
                        const cur = parseFloat(portionQty) || 0;
                        const next = cur + 0.5;
                        setPortionQty(next.toString());
                        const converted = convertToGrams(portionUnit, next);
                        setGrams(converted.toString());
                        saveTracking({ gramsConsumed: converted, portionUnit, portionQty: next || null });
                      }
                    }}
                    data-testid="button-portion-plus">
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {prescribedGrams && grams && parseFloat(grams) > 0 && (
                <div className="mb-3" data-testid="section-delta">
                  {(() => {
                    const delta = computeDelta(prescribedGrams, parseFloat(grams));
                    const colorClass = delta.severity === 'ok' ? 'text-green-400 bg-green-500/10 border-green-500/20' : delta.severity === 'warn' ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' : 'text-red-400 bg-red-500/10 border-red-500/20';
                    return (
                      <div className={`text-xs font-medium px-3 py-1.5 rounded-lg border inline-flex items-center gap-1.5 ${colorClass}`}>
                        <span>{delta.label}</span>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="flex gap-3 mb-4">
                <button
                  onClick={() => handleFeedback('like')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm transition-all ${
                    feedback === 'like'
                      ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                      : 'bg-muted/50 text-muted-foreground border border-border hover:border-green-500/30'
                  }`}
                  data-testid="button-like"
                >
                  <ThumbsUp className="w-4 h-4" />
                  Me gusta
                </button>
                <button
                  onClick={() => handleFeedback('dislike')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm transition-all ${
                    feedback === 'dislike'
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'bg-muted/50 text-muted-foreground border border-border hover:border-red-500/30'
                  }`}
                  data-testid="button-dislike"
                >
                  <ThumbsDown className="w-4 h-4" />
                  No me gusta
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="border-secondary/30 text-secondary hover:bg-secondary/10 rounded-xl h-11"
                  onClick={loadAlternatives}
                  data-testid="button-modify-meal"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Modificar
                </Button>
                <Button
                  variant="outline"
                  className="border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 rounded-xl h-11"
                  onClick={() => setShowAwayMode(true)}
                  data-testid="button-away-mode"
                >
                  <MapPin className="w-4 h-4 mr-2" />
                  Fuera de casa
                </Button>
              </div>

              <div className="mt-3 p-3 rounded-xl bg-white/[0.03] border border-border">
                <div className="flex items-start gap-2">
                  <Lightbulb className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  <p className="text-[11px] text-muted-foreground">{mealTip}</p>
                </div>
              </div>
            </>
          ) : showAwayMode ? (
            <>
              <div className="flex items-center gap-2 mb-4">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setShowAwayMode(false); setAwayOptions([]); }}>
                  <ArrowLeft className="w-4 h-4" />
                </Button>
                <h3 className="font-bold text-base">Fuera de casa</h3>
                {awayCountry && awayCountry !== 'GLOBAL' && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    {getCountryFlag(awayCountry)} Opciones locales
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground mb-3">Selecciona qué comiste o vas a comer fuera:</p>

              {loadingAway ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : awayOptions.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground text-sm">
                  No hay opciones disponibles para tu perfil.
                  <div className="mt-2 text-xs">Registra el contexto manualmente:</div>
                  <div className="mt-2 space-y-2">
                    {Object.entries(AWAY_CONTEXT_LABELS).map(([key, label]) => (
                      <button key={key} onClick={() => handleAwayEvent(key)} disabled={savingAway}
                        className="w-full p-3 rounded-xl bg-muted/50 border border-border hover:border-cyan-500/30 transition-all text-left"
                        data-testid={`button-away-${key}`}>
                        <div className="font-medium text-sm">{label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                  {awayOptions.map((option, i) => (
                    <button key={i}
                      onClick={() => handleAwayEvent(option.type, option.name)}
                      disabled={savingAway}
                      className="w-full p-3 rounded-xl bg-muted/50 border border-border hover:border-cyan-500/30 transition-all text-left"
                      data-testid={`button-away-option-${i}`}>
                      <div className="flex justify-between items-start">
                        <div className="font-medium text-sm">{option.name}</div>
                        <span className="text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded">
                          {option.type === 'restaurant' ? '🍽️' : option.type === 'kiosk' ? '🏪' : '✈️'}
                        </span>
                      </div>
                      {option.calories && (
                        <div className="flex gap-3 text-[10px] text-muted-foreground mt-1">
                          <span className="text-primary">{option.calories} kcal</span>
                          {option.protein && <span>P:{option.protein}g</span>}
                          {option.carbs && <span>C:{option.carbs}g</span>}
                          {option.fat && <span>G:{option.fat}g</span>}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-4">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setShowAlternatives(false)} data-testid="button-back-from-alts">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
                <h3 className="font-bold text-base">Alternativas para {recipe.name}</h3>
              </div>

              {loadingAlts ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : alternatives.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No se encontraron alternativas compatibles
                </div>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                  {voiceConfirm && (
                    <div className="mb-2 p-2 rounded-lg bg-secondary/10 border border-secondary/20 text-xs text-secondary" data-testid="voice-confirm-filter">
                      Buscando: "{voiceConfirm.label}"
                      <Button size="sm" variant="ghost" className="ml-2 h-5 text-[10px] px-1 text-muted-foreground" onClick={() => setVoiceConfirm(null)}>Limpiar</Button>
                    </div>
                  )}
                  {(voiceConfirm
                    ? alternatives.filter(a => !a.discardReason && a.name.toLowerCase().includes(voiceConfirm.label.toLowerCase()))
                    : alternatives
                  ).map((alt) => (
                    <Card
                      key={alt.id}
                      className={`bg-muted/50 border-border hover:border-primary/30 transition-all cursor-pointer ${alt.discardReason ? 'opacity-40' : ''}`}
                      onClick={() => !substituting && !alt.discardReason && handleSubstitute(alt)}
                      data-testid={`card-alternative-${alt.id}`}
                    >
                      <CardContent className="p-3 flex items-center gap-3">
                        <AltRecipeThumb image={alt.image} name={alt.name} />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">{alt.name}</div>
                          <div className="flex gap-2 text-[10px] text-muted-foreground mt-0.5">
                            <span>{alt.calories} kcal</span>
                            <span>P:{alt.protein}g</span>
                            <span>C:{alt.carbs}g</span>
                            <span>G:{alt.fat}g</span>
                          </div>
                          {alt.discardReason && (
                            <span className="text-[10px] text-red-400/70 block mt-0.5">
                              Descartada: {alt.discardReason}
                            </span>
                          )}
                        </div>
                        <RefreshCw className={`w-4 h-4 text-secondary shrink-0 ${substituting ? 'animate-spin' : ''}`} />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function RecipeImageBox({ image, name }: { image?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = image && !failed;

  return (
    <div className="w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 bg-muted/50" data-testid="box-recipe-image">
      {showImage ? (
        <img
          src={image}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
          data-testid="img-meal-recipe"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Utensils className="w-8 h-8 text-muted-foreground/40" />
        </div>
      )}
    </div>
  );
}

function AltRecipeThumb({ image, name }: { image?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = image && !failed;

  return (
    <div className="w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-muted/50">
      {showImage ? (
        <img
          src={image}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Utensils className="w-5 h-5 text-muted-foreground/40" />
        </div>
      )}
    </div>
  );
}
