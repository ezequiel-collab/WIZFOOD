import { useState, useRef, useCallback } from 'react';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/use-auth';
import {
  Camera, Upload, ArrowLeft, Loader2, Check, X, Edit2, AlertTriangle,
  Beef, Wheat, Droplets, Flame, ImageIcon,
} from 'lucide-react';

const MEAL_TYPES = [
  { value: 'desayuno', label: 'Desayuno' },
  { value: 'almuerzo', label: 'Almuerzo' },
  { value: 'merienda', label: 'Merienda' },
  { value: 'cena', label: 'Cena' },
  { value: 'snack', label: 'Snack / Colación' },
  { value: 'fuera_del_plan', label: 'Fuera del plan' },
];

const TIER_COLORS: Record<string, string> = {
  bajo: 'text-green-400',
  medio: 'text-amber-400',
  alto: 'text-red-400',
};

const TIER_LABELS: Record<string, string> = {
  bajo: 'Bajo (<300 kcal)',
  medio: 'Medio (300-600 kcal)',
  alto: 'Alto (>600 kcal)',
};

type Step = 'capture' | 'analyzing' | 'confirm' | 'saving' | 'done';

interface Analysis {
  mealType: string;
  description: string;
  detectedItems: string[];
  estimatedCalories: number;
  calorieTier: string;
  estimatedProteinG: number;
  estimatedCarbsG: number;
  estimatedFatG: number;
  confidence: number;
}

interface PlanMatch {
  planId: string;
  planDay: number;
  planMealType: string;
  recipeId: string;
}

export default function MealPhotoPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();

  const [step, setStep] = useState<Step>('capture');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [planMatch, setPlanMatch] = useState<PlanMatch | null>(null);
  const [editMode, setEditMode] = useState(false);

  const [mealType, setMealType] = useState('almuerzo');
  const [description, setDescription] = useState('');
  const [estimatedCalories, setEstimatedCalories] = useState(0);
  const [calorieTier, setCalorieTier] = useState('medio');
  const [proteinG, setProteinG] = useState(0);
  const [carbsG, setCarbsG] = useState(0);
  const [fatG, setFatG] = useState(0);
  const [detectedItems, setDetectedItems] = useState<string[]>([]);
  const [inPlan, setInPlan] = useState(false);
  const [notes, setNotes] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);

    setStep('analyzing');
    try {
      const formData = new FormData();
      formData.append('image', file);
      const resp = await fetch('/api/meal-photos/analyze', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('wizfood_token')}` },
        body: formData,
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.message || 'Error al analizar');
      }
      const data = await resp.json();
      const a = data.analysis as Analysis;
      setAnalysis(a);
      setMealType(a.mealType);
      setDescription(a.description);
      setEstimatedCalories(a.estimatedCalories);
      setCalorieTier(a.calorieTier);
      setProteinG(a.estimatedProteinG);
      setCarbsG(a.estimatedCarbsG);
      setFatG(a.estimatedFatG);
      setDetectedItems(a.detectedItems);

      if (data.planMatch) {
        setPlanMatch(data.planMatch);
        setInPlan(true);
      }

      setStep('confirm');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'No se pudo analizar la foto', variant: 'destructive' });
      setStep('capture');
    }
  }, [toast]);

  const handleSave = async () => {
    if (!imageFile) return;
    setStep('saving');
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      formData.append('mealType', mealType);
      formData.append('mealTypeSource', analysis ? 'ai' : 'manual');
      formData.append('description', description);
      formData.append('estimatedCalories', String(estimatedCalories));
      formData.append('calorieTier', calorieTier);
      formData.append('estimatedProteinG', String(proteinG));
      formData.append('estimatedCarbsG', String(carbsG));
      formData.append('estimatedFatG', String(fatG));
      formData.append('detectedItems', JSON.stringify(detectedItems));
      formData.append('inPlan', String(inPlan));
      formData.append('notes', notes);
      if (inPlan && planMatch) {
        formData.append('planId', planMatch.planId);
        formData.append('planDay', String(planMatch.planDay));
        formData.append('planMealType', planMatch.planMealType);
      }

      const resp = await fetch('/api/meal-photos', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('wizfood_token')}` },
        body: formData,
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.message || 'Error al guardar');
      }

      trackEvent('meal_photo_saved', { mealType, inPlan, calorieTier });
      setStep('done');
      toast({ title: 'Registro guardado', description: 'Tu comida fue registrada correctamente.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
      setStep('confirm');
    }
  };

  const handleReset = () => {
    setStep('capture');
    setImageFile(null);
    setImagePreview(null);
    setAnalysis(null);
    setPlanMatch(null);
    setEditMode(false);
    setMealType('almuerzo');
    setDescription('');
    setEstimatedCalories(0);
    setCalorieTier('medio');
    setProteinG(0);
    setCarbsG(0);
    setFatG(0);
    setDetectedItems([]);
    setInPlan(false);
    setNotes('');
  };

  return (
    <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="rounded-xl" onClick={() => setLocation('/')} data-testid="button-back-meal-photo">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h2 className="text-xl font-bold tracking-tight" data-testid="text-meal-photo-title">Registrar comida con foto</h2>
          <p className="text-xs text-muted-foreground">Tomá o subí una foto de tu comida</p>
        </div>
      </div>

      {step === 'capture' && (
        <Card className="bg-card border-border rounded-xl" data-testid="card-capture">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Camera className="w-10 h-10 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground text-center">
                Sacá una foto de tu comida o elegí una de tu galería
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="rounded-xl h-14 flex flex-col gap-1"
                onClick={() => cameraInputRef.current?.click()}
                data-testid="button-take-photo"
              >
                <Camera className="w-5 h-5" />
                <span className="text-xs">Tomar foto</span>
              </Button>
              <Button
                variant="outline"
                className="rounded-xl h-14 flex flex-col gap-1"
                onClick={() => fileInputRef.current?.click()}
                data-testid="button-upload-photo"
              >
                <Upload className="w-5 h-5" />
                <span className="text-xs">Subir imagen</span>
              </Button>
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
              data-testid="input-camera"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
              data-testid="input-file"
            />

            <div className="bg-muted/50 rounded-xl p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">
                Las estimaciones de calorías y macros son <strong>aproximadas</strong> y no reemplazan el seguimiento clínico de tu nutricionista.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'analyzing' && (
        <Card className="bg-card border-border rounded-xl" data-testid="card-analyzing">
          <CardContent className="p-6">
            {imagePreview && (
              <div className="rounded-xl overflow-hidden mb-4 max-h-56">
                <img src={imagePreview} alt="Comida" className="w-full h-full object-cover" />
              </div>
            )}
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-sm text-muted-foreground">Analizando tu comida...</p>
              <p className="text-xs text-muted-foreground/60">Esto puede tomar unos segundos</p>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'confirm' && analysis && (
        <>
          <Card className="bg-card border-border rounded-xl overflow-hidden" data-testid="card-photo-preview">
            {imagePreview && (
              <div className="max-h-48 overflow-hidden">
                <img src={imagePreview} alt="Comida" className="w-full object-cover" />
              </div>
            )}
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium" data-testid="text-description">{description || 'Comida detectada'}</p>
                <Button variant="ghost" size="sm" className="h-7 px-2 rounded-lg" onClick={() => setEditMode(!editMode)} data-testid="button-toggle-edit">
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
              </div>
              {analysis.confidence < 0.5 && (
                <p className="text-xs text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Confianza baja — revisá los datos
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card border-border rounded-xl" data-testid="card-meal-details">
            <CardContent className="p-4 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Tipo de comida {analysis && <span className="text-primary">(sugerido por el sistema, podés cambiarlo)</span>}</label>
                <div className="grid grid-cols-3 gap-2">
                  {MEAL_TYPES.map(mt => (
                    <button
                      key={mt.value}
                      onClick={() => {
                        setMealType(mt.value);
                        if (mt.value === 'fuera_del_plan') setInPlan(false);
                      }}
                      className={`text-xs py-2 px-3 rounded-xl border transition-colors ${
                        mealType === mt.value ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted border-border hover:border-primary/50'
                      }`}
                      data-testid={`button-mealtype-${mt.value}`}
                    >
                      {mt.label}
                    </button>
                  ))}
                </div>
              </div>

              {editMode && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">Descripción</label>
                  <input
                    type="text"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    className="w-full bg-muted border border-border rounded-xl px-3 py-2 text-sm"
                    maxLength={120}
                    data-testid="input-description"
                  />
                </div>
              )}

              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Estimación nutricional (aprox.)</label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-muted/50 rounded-xl p-3 text-center">
                    <Flame className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                    {editMode ? (
                      <input
                        type="number"
                        value={estimatedCalories}
                        onChange={e => {
                          const v = parseInt(e.target.value) || 0;
                          setEstimatedCalories(v);
                          setCalorieTier(v < 300 ? 'bajo' : v <= 600 ? 'medio' : 'alto');
                        }}
                        className="w-full bg-background border border-border rounded-lg px-2 py-1 text-sm text-center"
                        data-testid="input-calories"
                      />
                    ) : (
                      <p className="text-lg font-bold" data-testid="text-calories">~{estimatedCalories}</p>
                    )}
                    <p className="text-xs text-muted-foreground">kcal</p>
                    <p className={`text-xs font-medium ${TIER_COLORS[calorieTier] || 'text-muted-foreground'}`} data-testid="text-tier">
                      {TIER_LABELS[calorieTier] || calorieTier}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <MacroRow icon={<Beef className="w-3.5 h-3.5 text-red-400" />} label="Proteína" value={proteinG} unit="g" editable={editMode} onChange={setProteinG} testId="protein" />
                    <MacroRow icon={<Wheat className="w-3.5 h-3.5 text-amber-400" />} label="Carbos" value={carbsG} unit="g" editable={editMode} onChange={setCarbsG} testId="carbs" />
                    <MacroRow icon={<Droplets className="w-3.5 h-3.5 text-primary/70" />} label="Grasas" value={fatG} unit="g" editable={editMode} onChange={setFatG} testId="fat" />
                  </div>
                </div>
              </div>

              {detectedItems.length > 0 && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">Alimentos detectados</label>
                  <div className="flex flex-wrap gap-1.5">
                    {detectedItems.map((item, i) => (
                      <span key={i} className="bg-muted text-xs px-2.5 py-1 rounded-full border border-border" data-testid={`chip-item-${i}`}>
                        {item}
                        {editMode && (
                          <button className="ml-1 text-muted-foreground hover:text-destructive" onClick={() => setDetectedItems(prev => prev.filter((_, j) => j !== i))}>
                            <X className="w-3 h-3 inline" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {planMatch && (
                <div className="bg-primary/10 border border-primary/20 rounded-xl p-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inPlan}
                      onChange={e => setInPlan(e.target.checked)}
                      className="rounded accent-primary"
                      data-testid="checkbox-in-plan"
                    />
                    <span className="text-xs">Corresponde a una comida del plan activo ({planMatch.planMealType})</span>
                  </label>
                </div>
              )}

              {!planMatch && (
                <div className="bg-muted/50 rounded-xl p-3">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Esta comida se guardará como registro fuera del plan
                  </p>
                </div>
              )}

              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Notas (opcional)</label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Ej: Me sentí satisfecho, comí un poco más de lo habitual..."
                  className="w-full bg-muted border border-border rounded-xl px-3 py-2 text-sm resize-none h-16"
                  data-testid="input-notes"
                />
              </div>

              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                <p className="text-xs text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Los valores son estimados por IA y pueden variar. No representan mediciones clínicas.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <Button variant="outline" className="rounded-xl" onClick={handleReset} data-testid="button-cancel">
                  <X className="w-4 h-4 mr-1.5" /> Cancelar
                </Button>
                <Button className="rounded-xl bg-primary hover:bg-primary/90" onClick={handleSave} data-testid="button-save">
                  <Check className="w-4 h-4 mr-1.5" /> Guardar
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {step === 'saving' && (
        <Card className="bg-card border-border rounded-xl" data-testid="card-saving">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Guardando registro...</p>
          </CardContent>
        </Card>
      )}

      {step === 'done' && (
        <Card className="bg-card border-border rounded-xl" data-testid="card-done">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <Check className="w-8 h-8 text-primary" />
              </div>
              <h3 className="text-lg font-semibold">Comida registrada</h3>
              <p className="text-sm text-muted-foreground text-center">
                Tu {MEAL_TYPES.find(m => m.value === mealType)?.label?.toLowerCase() || 'comida'} fue guardada correctamente.
                {!inPlan && ' Se registró como comida fuera del plan.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="rounded-xl" onClick={handleReset} data-testid="button-register-another">
                <Camera className="w-4 h-4 mr-1.5" /> Otra foto
              </Button>
              <Button className="rounded-xl bg-primary hover:bg-primary/90" onClick={() => setLocation('/')} data-testid="button-go-home">
                Volver al inicio
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function MacroRow({ icon, label, value, unit, editable, onChange, testId }: {
  icon: React.ReactNode; label: string; value: number; unit: string;
  editable: boolean; onChange: (v: number) => void; testId: string;
}) {
  return (
    <div className="bg-muted/50 rounded-lg px-3 py-1.5 flex items-center gap-2">
      {icon}
      <span className="text-xs text-muted-foreground flex-1">{label}</span>
      {editable ? (
        <input
          type="number"
          value={value}
          onChange={e => onChange(parseInt(e.target.value) || 0)}
          className="w-14 bg-background border border-border rounded px-1.5 py-0.5 text-xs text-right"
          data-testid={`input-${testId}`}
        />
      ) : (
        <span className="text-xs font-medium" data-testid={`text-${testId}`}>~{value}{unit}</span>
      )}
    </div>
  );
}
