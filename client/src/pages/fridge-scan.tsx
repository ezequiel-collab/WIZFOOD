import { useState, useRef, useCallback } from 'react';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, Camera, Upload, X, ChevronLeft, ChevronRight, Check, Clock, Utensils, Zap } from 'lucide-react';

interface DetectedIngredient {
  name: string;
  confidence: number;
  categoryHint: 'protein' | 'carb' | 'vegetable' | 'fat' | 'dairy' | 'fruit';
}

interface RecipeResult {
  id?: string;
  name: string;
  prepTimeMin: number;
  difficulty: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: { name: string; fromFridge?: boolean }[];
  isGenerated?: boolean;
}

const MEAL_SLOTS = [
  { value: 'desayuno', label: 'Desayuno' },
  { value: 'almuerzo', label: 'Almuerzo' },
  { value: 'merienda', label: 'Merienda' },
  { value: 'cena', label: 'Cena' },
];

const CATEGORY_COLORS: Record<string, string> = {
  protein: 'bg-red-500/20 text-red-400 border-red-500/30',
  carb: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  vegetable: 'bg-green-500/20 text-green-400 border-green-500/30',
  fat: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  dairy: 'bg-primary/15 text-primary border-primary/30',
  fruit: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
};

const CATEGORY_LABELS: Record<string, string> = {
  protein: 'Proteína',
  carb: 'Carbohidrato',
  vegetable: 'Verdura',
  fat: 'Grasa',
  dairy: 'Lácteo',
  fruit: 'Fruta',
};

function confidenceLabel(confidence: number) {
  if (confidence >= 0.8) return { label: 'Alta', className: 'bg-green-500/20 text-green-400' };
  if (confidence >= 0.5) return { label: 'Media', className: 'bg-yellow-500/20 text-yellow-400' };
  return { label: 'Baja', className: 'bg-red-500/20 text-red-400' };
}

export default function FridgeScanPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [detectedIngredients, setDetectedIngredients] = useState<DetectedIngredient[]>([]);
  const [visionError, setVisionError] = useState<string | null>(null);

  const [preferredProtein, setPreferredProtein] = useState<string | null>(null);
  const [preferredCarb, setPreferredCarb] = useState<string | null>(null);

  const [mealSlot, setMealSlot] = useState<string>('almuerzo');
  const [timeAvailableMin, setTimeAvailableMin] = useState<number>(30);

  const [loadingRecs, setLoadingRecs] = useState(false);
  const [mainRecipe, setMainRecipe] = useState<RecipeResult | null>(null);
  const [alternatives, setAlternatives] = useState<RecipeResult[]>([]);
  const [generatedRecipe, setGeneratedRecipe] = useState<RecipeResult | null>(null);
  const [recError, setRecError] = useState<string | null>(null);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
    setVisionError(null);
  }, []);

  const handleAnalyze = async () => {
    if (!imageFile) return;
    setAnalyzingImage(true);
    setVisionError(null);
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      const token = localStorage.getItem('wizfood_token');
      const res = await fetch('/api/vision/fridge', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: 'Error de análisis' }));
        if (res.status === 429) {
          setVisionError('Has alcanzado el límite de escaneos diarios. Intenta mañana.');
        } else {
          setVisionError(body.message || 'No se pudo analizar la imagen.');
        }
        return;
      }
      const data = await res.json();
      trackEvent('fridge_scan_completed', { ingredientCount: data.ingredients?.length || 0 });
      setDetectedIngredients(data.ingredients || []);
      setPreferredProtein(null);
      setPreferredCarb(null);
      setStep(2);
    } catch (err: any) {
      setVisionError(err.message || 'Error al conectar con el servidor.');
    } finally {
      setAnalyzingImage(false);
    }
  };

  const removeIngredient = (name: string) => {
    setDetectedIngredients(prev => prev.filter(i => i.name !== name));
  };

  const proteins = detectedIngredients.filter(i => i.categoryHint === 'protein');
  const carbs = detectedIngredients.filter(i => i.categoryHint === 'carb');

  const handleGetRecommendations = async () => {
    setLoadingRecs(true);
    setRecError(null);
    try {
      const token = localStorage.getItem('wizfood_token');
      const res = await fetch('/api/recipes/recommend-from-fridge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          detectedIngredients: detectedIngredients.map(i => ({ name: i.name, confidence: i.confidence, categoryHint: i.categoryHint })),
          preferredIngredient: preferredProtein || preferredCarb || undefined,
          mealSlot,
          timeAvailableMin,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: 'Error al obtener recomendaciones' }));
        setRecError(body.message || 'No se pudieron obtener recomendaciones.');
        return;
      }
      const data = await res.json();
      setMainRecipe(data.mainRecipe || null);
      setAlternatives(data.alternatives || []);
      setGeneratedRecipe(data.generatedRecipe || null);
      setStep(4);
    } catch (err: any) {
      setRecError(err.message || 'Error al conectar con el servidor.');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleAddToPlan = async (recipe: RecipeResult) => {
    toast({ title: 'Receta agregada', description: `"${recipe.name}" fue agregada a tu plan.` });
  };

  const handleLogOutOfPlan = (recipe: RecipeResult) => {
    toast({ title: 'Comida registrada', description: `"${recipe.name}" registrada fuera del plan.` });
  };

  const fridgeIngredientNames = new Set(detectedIngredients.map(i => i.name.toLowerCase()));

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex items-center gap-3">
        <button
          onClick={() => step === 1 ? setLocation('/') : setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
          className="p-2 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
          data-testid="button-back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Escanear Refrigerador</h2>
          <p className="text-muted-foreground text-sm">
            {step === 1 && 'Toma o sube una foto de tu refri'}
            {step === 2 && 'Confirma los ingredientes detectados'}
            {step === 3 && 'Indica tus preferencias'}
            {step === 4 && 'Recetas recomendadas'}
          </p>
        </div>
      </div>

      <div className="flex gap-1">
        {[1, 2, 3, 4].map(s => (
          <div
            key={s}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${s <= step ? 'bg-primary' : 'bg-muted'}`}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          {imagePreview ? (
            <div className="relative rounded-xl overflow-hidden border border-border">
              <img src={imagePreview} alt="Preview" className="w-full max-h-64 object-cover" data-testid="img-fridge-preview" />
              <button
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 transition-colors"
                onClick={() => { setImagePreview(null); setImageFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                data-testid="button-remove-image"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-border rounded-xl p-10 flex flex-col items-center gap-4 text-muted-foreground" data-testid="section-image-upload">
              <Camera className="w-12 h-12 opacity-30" />
              <p className="text-sm text-center">Toma una foto de tu refrigerador o sube una imagen</p>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="rounded-xl border-border"
                  onClick={() => {
                    if (fileInputRef.current) {
                      fileInputRef.current.setAttribute('capture', 'environment');
                      fileInputRef.current.click();
                    }
                  }}
                  data-testid="button-camera-capture"
                >
                  <Camera className="w-4 h-4 mr-2" />
                  Cámara
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl border-border"
                  onClick={() => {
                    if (fileInputRef.current) {
                      fileInputRef.current.removeAttribute('capture');
                      fileInputRef.current.click();
                    }
                  }}
                  data-testid="button-file-upload"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Subir
                </Button>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
            data-testid="input-image-file"
          />

          {visionError && (
            <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="error-vision">
              <CardContent className="p-3 text-sm text-destructive">{visionError}</CardContent>
            </Card>
          )}

          <Button
            className="w-full rounded-xl"
            disabled={!imageFile || analyzingImage}
            onClick={handleAnalyze}
            data-testid="button-analyze"
          >
            {analyzingImage ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Analizando...
              </>
            ) : (
              'Analizar'
            )}
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {detectedIngredients.length === 0 ? (
            <Card className="bg-card border border-border" data-testid="card-no-ingredients">
              <CardContent className="p-6 text-center text-muted-foreground text-sm">
                No se detectaron ingredientes. Intenta con una imagen más clara.
              </CardContent>
            </Card>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Toca la <strong>x</strong> para eliminar ingredientes que no tienes:</p>
              <div className="flex flex-wrap gap-2" data-testid="section-ingredients">
                {detectedIngredients.map((ing) => {
                  const conf = confidenceLabel(ing.confidence);
                  return (
                    <div
                      key={ing.name}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium ${CATEGORY_COLORS[ing.categoryHint]}`}
                      data-testid={`chip-ingredient-${ing.name.replace(/\s/g, '-')}`}
                    >
                      <span>{ing.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${conf.className}`}>{conf.label}</span>
                      <button
                        onClick={() => removeIngredient(ing.name)}
                        className="ml-1 opacity-70 hover:opacity-100 transition-opacity"
                        data-testid={`button-remove-ingredient-${ing.name.replace(/\s/g, '-')}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {proteins.length > 1 && (
                <Card className="bg-card border border-amber-500/30" data-testid="card-protein-pick">
                  <CardContent className="p-4 space-y-2">
                    <p className="text-sm font-semibold text-amber-400">¿Qué proteína prefieres usar hoy?</p>
                    <div className="flex flex-wrap gap-2">
                      {proteins.map(p => (
                        <button
                          key={p.name}
                          onClick={() => setPreferredProtein(preferredProtein === p.name ? null : p.name)}
                          className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${preferredProtein === p.name ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted border-border text-muted-foreground hover:bg-accent'}`}
                          data-testid={`button-preferred-protein-${p.name.replace(/\s/g, '-')}`}
                        >
                          {p.name}
                          {preferredProtein === p.name && <Check className="w-3 h-3 inline ml-1" />}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {carbs.length > 1 && (
                <Card className="bg-card border border-yellow-500/30" data-testid="card-carb-pick">
                  <CardContent className="p-4 space-y-2">
                    <p className="text-sm font-semibold text-yellow-400">¿Qué carbohidrato prefieres usar hoy?</p>
                    <div className="flex flex-wrap gap-2">
                      {carbs.map(c => (
                        <button
                          key={c.name}
                          onClick={() => setPreferredCarb(preferredCarb === c.name ? null : c.name)}
                          className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${preferredCarb === c.name ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted border-border text-muted-foreground hover:bg-accent'}`}
                          data-testid={`button-preferred-carb-${c.name.replace(/\s/g, '-')}`}
                        >
                          {c.name}
                          {preferredCarb === c.name && <Check className="w-3 h-3 inline ml-1" />}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1 rounded-xl border-border" onClick={() => setStep(1)} data-testid="button-back-step1">
              Volver
            </Button>
            <Button
              className="flex-1 rounded-xl"
              disabled={detectedIngredients.length === 0}
              onClick={() => setStep(3)}
              data-testid="button-next-step3"
            >
              Continuar <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <Card className="bg-card border border-border">
            <CardContent className="p-4 space-y-3">
              <p className="text-sm font-semibold flex items-center gap-2">
                <Utensils className="w-4 h-4 text-primary" />
                Momento del día
              </p>
              <div className="grid grid-cols-2 gap-2">
                {MEAL_SLOTS.map(slot => (
                  <button
                    key={slot.value}
                    onClick={() => setMealSlot(slot.value)}
                    className={`px-3 py-2.5 rounded-xl text-sm font-medium border transition-colors ${mealSlot === slot.value ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted border-border text-muted-foreground hover:bg-accent'}`}
                    data-testid={`button-meal-slot-${slot.value}`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  Tiempo disponible
                </p>
                <span className="text-primary font-bold text-sm" data-testid="text-time-value">{timeAvailableMin} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={timeAvailableMin}
                onChange={e => setTimeAvailableMin(Number(e.target.value))}
                className="w-full accent-primary"
                data-testid="slider-time"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>5 min</span>
                <span>60 min</span>
              </div>
            </CardContent>
          </Card>

          {recError && (
            <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="error-recommendations">
              <CardContent className="p-3 text-sm text-destructive">{recError}</CardContent>
            </Card>
          )}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1 rounded-xl border-border" onClick={() => setStep(2)} data-testid="button-back-step2">
              Volver
            </Button>
            <Button
              className="flex-1 rounded-xl"
              onClick={handleGetRecommendations}
              disabled={loadingRecs}
              data-testid="button-get-recommendations"
            >
              {loadingRecs ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Buscando...
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 mr-2" />
                  Ver recetas
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          {mainRecipe && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recomendación principal</p>
              <RecipeCard
                recipe={mainRecipe}
                fridgeIngredientNames={fridgeIngredientNames}
                onAddToPlan={handleAddToPlan}
                onLogOutOfPlan={handleLogOutOfPlan}
                testIdSuffix="main"
              />
            </div>
          )}

          {alternatives.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Alternativas</p>
              {alternatives.map((rec, idx) => (
                <RecipeCard
                  key={idx}
                  recipe={rec}
                  fridgeIngredientNames={fridgeIngredientNames}
                  onAddToPlan={handleAddToPlan}
                  onLogOutOfPlan={handleLogOutOfPlan}
                  testIdSuffix={`alt-${idx}`}
                />
              ))}
            </div>
          )}

          {generatedRecipe && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                <Zap className="w-3 h-3" />
                Receta generada con IA
              </p>
              <RecipeCard
                recipe={generatedRecipe}
                fridgeIngredientNames={fridgeIngredientNames}
                onAddToPlan={handleAddToPlan}
                onLogOutOfPlan={handleLogOutOfPlan}
                testIdSuffix="generated"
                isGenerated
              />
            </div>
          )}

          {!mainRecipe && !generatedRecipe && (
            <Card className="bg-card border border-border" data-testid="card-no-results">
              <CardContent className="p-6 text-center text-muted-foreground text-sm">
                No se encontraron recetas con los ingredientes disponibles.
              </CardContent>
            </Card>
          )}

          <Button
            variant="outline"
            className="w-full rounded-xl border-border"
            onClick={() => { setStep(1); setImagePreview(null); setImageFile(null); setDetectedIngredients([]); setMainRecipe(null); setAlternatives([]); setGeneratedRecipe(null); }}
            data-testid="button-scan-again"
          >
            Escanear de nuevo
          </Button>
        </div>
      )}
    </div>
  );
}

function RecipeCard({
  recipe,
  fridgeIngredientNames,
  onAddToPlan,
  onLogOutOfPlan,
  testIdSuffix,
  isGenerated,
}: {
  recipe: RecipeResult;
  fridgeIngredientNames: Set<string>;
  onAddToPlan: (r: RecipeResult) => void;
  onLogOutOfPlan: (r: RecipeResult) => void;
  testIdSuffix: string;
  isGenerated?: boolean;
}) {
  return (
    <Card className={`bg-card border ${isGenerated ? 'border-amber-500/30' : 'border-border'}`} data-testid={`card-recipe-${testIdSuffix}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-base leading-tight" data-testid={`text-recipe-name-${testIdSuffix}`}>{recipe.name}</h3>
          <div className="flex gap-1.5 shrink-0">
            {recipe.difficulty && (
              <Badge className="text-[10px] bg-muted text-muted-foreground border-none">{recipe.difficulty}</Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {recipe.prepTimeMin ?? '?'} min
          </span>
          <span className="text-primary font-medium">{recipe.calories} kcal</span>
          <span>P: {recipe.protein}g</span>
          <span>C: {recipe.carbs}g</span>
          <span>G: {recipe.fat}g</span>
        </div>

        {recipe.ingredients && recipe.ingredients.length > 0 && (
          <div className="flex flex-wrap gap-1" data-testid={`section-ingredients-${testIdSuffix}`}>
            {recipe.ingredients.map((ing, i) => {
              const fromFridge = ing.fromFridge !== undefined
                ? ing.fromFridge
                : fridgeIngredientNames.has(ing.name.toLowerCase());
              return (
                <span
                  key={i}
                  className={`text-[11px] px-2 py-0.5 rounded-full ${fromFridge ? 'bg-green-500/20 text-green-400' : 'bg-muted text-muted-foreground'}`}
                  data-testid={`badge-ingredient-${testIdSuffix}-${i}`}
                >
                  {fromFridge ? '✓ ' : ''}{ing.name}
                </span>
              );
            })}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <Button
            size="sm"
            className="flex-1 rounded-xl text-xs"
            onClick={() => onAddToPlan(recipe)}
            data-testid={`button-add-to-plan-${testIdSuffix}`}
          >
            Agregar al plan
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 rounded-xl border-border text-xs"
            onClick={() => onLogOutOfPlan(recipe)}
            data-testid={`button-log-out-of-plan-${testIdSuffix}`}
          >
            Registrar fuera de plan
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
