import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Loader2, Mic, MicOff, FileText, Check, AlertTriangle, Search, Save, Send, ChevronDown, ChevronUp, Camera, Image as ImageIcon, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { COUNTRY_OPTIONS } from '@shared/schema';
import { trackEvent } from '@/lib/analytics';

interface RecipeMatch {
  id: string;
  name: string;
  score: number;
  calories: number;
  macroType: string;
  confidence?: string;
}

interface RecipeSuggestion {
  id: string;
  name: string;
  score: number;
  confidence: string;
}

interface ParsedMeal {
  day: number;
  type: string;
  originalText: string;
  matches: RecipeMatch[];
  resolved: string | null;
  suggestion: RecipeSuggestion | null;
  prescribedGrams: number;
}

type Step = 'input' | 'resolve' | 'preview';
type InputTab = 'texto' | 'voz' | 'imagen';

function normalizeOcrText(raw: string): string {
  let t = raw.trim();
  t = t.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  t = t.replace(/\n{3,}/g, '\n\n');

  const mealMap: Record<string, string> = {
    'breakfast': 'Desayuno', 'lunch': 'Almuerzo', 'dinner': 'Cena',
    'snack': 'Merienda', 'colacion': 'Merienda', 'colación': 'Merienda',
    'mid morning': 'Merienda', 'mid afternoon': 'Merienda',
  };
  for (const [en, es] of Object.entries(mealMap)) {
    t = t.replace(new RegExp(`\\b${en}\\b`, 'gi'), es);
  }

  t = t.replace(/\bDia\b/g, 'Día');

  t = t.replace(/(Día\s*\d+)/gi, '\n$1');
  t = t.replace(/(Desayuno|Almuerzo|Merienda|Cena)\s*[:.–-]\s*/gi, (m) => '\n' + m.trim().replace(/\s*[:.–-]\s*$/, ': '));

  t = t.replace(/\n{3,}/g, '\n\n').trim();
  return t;
}

function resizeImageBlob(file: File, maxWidth: number = 1600): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.width;
      let h = img.height;
      if (w > maxWidth) {
        h = Math.round(h * (maxWidth / w));
        w = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas not supported'));
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Blob conversion failed')),
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image load failed')); };
    img.src = url;
  });
}

export default function PlanFromTextPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ clientId: string }>();
  const clientId = params.clientId;
  const { toast } = useToast();

  const [step, setStep] = useState<Step>('input');
  const [inputTab, setInputTab] = useState<InputTab>('texto');
  const [text, setText] = useState('');
  const [country, setCountry] = useState('');
  const [parsing, setParsing] = useState(false);
  const [meals, setMeals] = useState<ParsedMeal[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [clientName, setClientName] = useState('');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<any>(null);
  const [recipeSearch, setRecipeSearch] = useState<Record<string, { query: string; results: RecipeMatch[]; loading: boolean }>>({});
  const [allRecipes, setAllRecipes] = useState<any[]>([]);
  const [recipesLoaded, setRecipesLoaded] = useState(false);

  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [ocrPreview, setOcrPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setSpeechSupported(!!SpeechRecognition);
  }, []);

  useEffect(() => {
    if (clientId) {
      apiRequest('GET', `/api/b2b/clients`)
        .then(r => r.json())
        .then(clients => {
          const c = clients.find((cl: any) => cl.id === clientId);
          if (c) {
            setClientName(c.name || c.email);
            if (c.profile?.country) setCountry(c.profile.country);
          }
        })
        .catch(() => {});
    }
  }, [clientId]);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ variant: 'destructive', title: 'Error', description: 'Tu navegador no soporta reconocimiento de voz.' });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    let finalTranscript = text;

    recognition.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += (finalTranscript ? '\n' : '') + transcript;
          setText(finalTranscript);
        }
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') {
        toast({ variant: 'destructive', title: 'Error de audio', description: event.error });
      }
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
    setIsRecording(true);
    trackEvent('voice_transcribe_started');
  };

  useEffect(() => {
    return () => {
      if (ocrPreview) URL.revokeObjectURL(ocrPreview);
    };
  }, [ocrPreview]);

  const handleOcrFile = useCallback(async (file: File) => {
    if (!file || !file.type.startsWith('image/')) {
      toast({ variant: 'destructive', title: 'Error', description: 'Seleccioná un archivo de imagen válido.' });
      return;
    }

    if (ocrPreview) URL.revokeObjectURL(ocrPreview);
    const previewUrl = URL.createObjectURL(file);
    setOcrPreview(previewUrl);
    setOcrProcessing(true);
    setOcrProgress(0);
    setOcrStatus('Preparando imagen…');

    try {
      const resizedBlob = await resizeImageBlob(file, 1600);
      setOcrStatus('Cargando motor OCR…');
      setOcrProgress(5);

      const Tesseract = await import('tesseract.js');

      const result = await Tesseract.recognize(resizedBlob, 'spa+eng', {
        logger: (m: any) => {
          if (m.status === 'recognizing text') {
            const pct = Math.round((m.progress || 0) * 100);
            setOcrProgress(Math.min(5 + pct * 0.95, 100));
            setOcrStatus(pct < 30 ? 'Leyendo imagen…' : pct < 70 ? 'Reconociendo texto…' : 'Finalizando…');
          } else if (m.status === 'loading language traineddata') {
            setOcrStatus('Descargando idioma…');
            setOcrProgress(3);
          }
        },
      });

      const rawText = result.data.text || '';
      if (!rawText.trim()) {
        toast({ variant: 'destructive', title: 'Sin texto', description: 'No se detectó texto en la imagen. Intentá con otra foto.' });
        setOcrProcessing(false);
        setOcrProgress(0);
        setOcrStatus('');
        return;
      }

      const normalized = normalizeOcrText(rawText);
      setText(normalized);
      setInputTab('texto');
      setOcrProgress(100);
      setOcrStatus('Listo');
      if (fileInputRef.current) fileInputRef.current.value = '';
      trackEvent('plan_from_image_processed', { textLength: normalized.length });
      toast({ title: 'Texto extraído', description: 'Revisá y editá el texto antes de analizar.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error OCR', description: err.message || 'No se pudo procesar la imagen.' });
    } finally {
      setOcrProcessing(false);
    }
  }, [toast, ocrPreview]);

  const handleParse = async () => {
    if (!text.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Pegá o dictá el texto del plan primero.' });
      return;
    }
    if (!country) {
      toast({ variant: 'destructive', title: 'Error', description: 'Seleccioná el país del cliente.' });
      return;
    }

    setParsing(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/plans/from-text`, { text, country });
      const data = await res.json();

      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Error', description: data.message || 'Error al parsear el plan' });
        return;
      }

      setMeals(data.meals || []);
      setWarnings(data.warnings || []);
      setStep('resolve');
      trackEvent('plan_from_text_preview', { days: data.parsed?.days || 0, totalMeals: data.parsed?.totalMeals || 0 });

      const parsedMeals: ParsedMeal[] = data.meals || [];
      const autoResolved = parsedMeals.filter(m => m.resolved).length;
      const withSuggestion = parsedMeals.filter(m => !m.resolved && m.suggestion).length;
      if (autoResolved > 0 || withSuggestion > 0) {
        trackEvent('recipe_suggested', { autoResolved, withSuggestion, totalMeals: parsedMeals.length, unresolvedNoSuggestion: parsedMeals.length - autoResolved - withSuggestion });
      }

      const unresolvedCount = parsedMeals.filter((m: ParsedMeal) => !m.resolved).length;
      if (unresolvedCount > 0) {
        toast({ title: `${unresolvedCount} comida(s) sin receta`, description: 'Resolvernos manualmente.' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Error al procesar el texto.' });
    } finally {
      setParsing(false);
    }
  };

  const loadRecipesOnce = async () => {
    if (recipesLoaded) return allRecipes;
    try {
      const res = await apiRequest('GET', `/api/recipes`);
      const recipes = await res.json();
      setAllRecipes(recipes);
      setRecipesLoaded(true);
      return recipes;
    } catch {
      return [];
    }
  };

  const searchRecipesForMeal = async (mealKey: string, query: string) => {
    if (query.length < 2) return;
    setRecipeSearch(prev => ({ ...prev, [mealKey]: { query, results: [], loading: true } }));
    const recipes = await loadRecipesOnce();
    const q = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const filtered = recipes
      .filter((r: any) => {
        if (country && r.country && r.country !== 'GLOBAL' && r.country !== country) return false;
        const name = (r.name || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return name.includes(q) || q.split(/\s+/).some((w: string) => w.length > 2 && name.includes(w));
      })
      .slice(0, 10)
      .map((r: any) => ({
        id: r.id, name: r.name, score: 100, calories: r.calories, macroType: r.macroType,
      }));
    setRecipeSearch(prev => ({ ...prev, [mealKey]: { query, results: filtered, loading: false } }));
  };

  const resolveMeal = (index: number, recipeId: string) => {
    setMeals(prev => prev.map((m, i) => i === index ? { ...m, resolved: recipeId } : m));
  };

  const updateGrams = (index: number, grams: number) => {
    setMeals(prev => prev.map((m, i) => i === index ? { ...m, prescribedGrams: grams } : m));
  };

  const allResolved = meals.length > 0 && meals.every(m => m.resolved);

  const handleSave = async (action: 'draft' | 'publish') => {
    if (!allResolved) {
      toast({ variant: 'destructive', title: 'Error', description: 'Todas las comidas deben tener una receta asignada.' });
      return;
    }

    setSaving(true);
    try {
      const resolvedMeals = meals.map(m => ({
        day: m.day,
        type: m.type,
        recipeId: m.resolved,
        prescribedGrams: m.prescribedGrams || 0,
      }));

      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/plans/from-text`, {
        resolvedMeals,
        country,
        action,
      });
      const data = await res.json();

      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Error', description: data.message });
        return;
      }

      trackEvent('plan_from_text_saved', { action, mealsCount: data.mealsCount });
      toast({ title: action === 'publish' ? 'Plan publicado' : 'Plan guardado como borrador', description: `${data.mealsCount} comidas creadas.` });
      setLocation(`/clients/${clientId}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Error al guardar el plan.' });
    } finally {
      setSaving(false);
    }
  };

  const dayNumbers = [...new Set(meals.map(m => m.day))].sort((a, b) => a - b);

  const tabs: { key: InputTab; label: string; icon: React.ReactNode }[] = [
    { key: 'texto', label: 'Texto', icon: <FileText size={14} /> },
    { key: 'voz', label: 'Voz', icon: <Mic size={14} /> },
    { key: 'imagen', label: 'Imagen', icon: <Camera size={14} /> },
  ];

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24" data-testid="plan-from-text-page">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation(`/clients/${clientId}`)}>
        <ArrowLeft className="mr-2" size={18} /> {clientName || 'Volver'}
      </Button>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Crear Plan desde Texto</h2>
        <p className="text-muted-foreground text-sm">
          {clientName ? `Para ${clientName}` : 'Pegá, dictá o escaneá el plan y lo mapeamos a recetas existentes.'}
        </p>
      </div>

      {step === 'input' && (
        <div className="space-y-4">
          <div className="flex gap-1 p-1 bg-muted/30 rounded-xl border border-border">
            {tabs.map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setInputTab(tab.key)}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  inputTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
                data-testid={`tab-${tab.key}`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          <Card className="bg-card border border-border">
            <CardContent className="p-5 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">País del cliente</label>
                <Select value={country} onValueChange={setCountry}>
                  <SelectTrigger className="bg-card border-border" data-testid="select-country">
                    <SelectValue placeholder="Seleccionar país" />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRY_OPTIONS.filter(c => c.code !== 'GLOBAL').map(c => (
                      <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {inputTab === 'imagen' && (
                <div className="space-y-3">
                  <label className="text-sm font-medium">Subir o tomar foto del plan</label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleOcrFile(file);
                    }}
                    data-testid="input-ocr-file"
                  />

                  {!ocrProcessing && !ocrPreview && (
                    <div
                      className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/20 transition-all"
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleOcrFile(file);
                      }}
                      data-testid="dropzone-ocr"
                    >
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                          <Upload size={24} className="text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">Arrastrá una imagen o tocá para seleccionar</p>
                          <p className="text-xs text-muted-foreground mt-1">JPG, PNG — foto de plan en papel, Word, o pantalla</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" className="border-primary/30 text-primary" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                          <Camera size={14} className="mr-1.5" /> Tomar foto / Elegir archivo
                        </Button>
                      </div>
                    </div>
                  )}

                  {ocrPreview && (
                    <div className="space-y-3">
                      <div className="relative rounded-xl overflow-hidden border border-border bg-black/20">
                        <img src={ocrPreview} alt="Preview" className="w-full max-h-48 object-contain" />
                        {!ocrProcessing && (
                          <button
                            type="button"
                            className="absolute top-2 right-2 bg-background/80 hover:bg-background rounded-lg px-2 py-1 text-xs text-muted-foreground"
                            onClick={() => {
                              setOcrPreview(null);
                              setOcrProgress(0);
                              setOcrStatus('');
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                          >
                            Cambiar imagen
                          </button>
                        )}
                      </div>

                      {ocrProcessing && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">{ocrStatus}</span>
                            <span className="text-primary font-medium">{ocrProgress}%</span>
                          </div>
                          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full transition-all duration-300"
                              style={{ width: `${ocrProgress}%` }}
                            />
                          </div>
                          {ocrProgress > 0 && ocrProgress < 50 && (
                            <p className="text-[11px] text-muted-foreground/70">Puede demorar 10–30 segundos según el tamaño de la imagen.</p>
                          )}
                        </div>
                      )}

                      {!ocrProcessing && ocrProgress === 100 && (
                        <div className="flex items-center gap-2 text-sm text-primary">
                          <Check size={14} /> Texto extraído. Revisá el resultado en la pestaña "Texto".
                        </div>
                      )}

                      {!ocrProcessing && ocrProgress === 0 && (
                        <Button
                          type="button"
                          className="w-full h-10 rounded-xl bg-primary text-primary-foreground font-medium"
                          onClick={() => {
                            if (fileInputRef.current?.files?.[0]) handleOcrFile(fileInputRef.current.files[0]);
                          }}
                          data-testid="button-retry-ocr"
                        >
                          <ImageIcon size={14} className="mr-2" /> Reintentar OCR
                        </Button>
                      )}
                    </div>
                  )}

                  <div className="p-3 rounded-lg bg-muted/30 border border-border/50 text-xs text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">Tips para mejor resultado:</p>
                    <p>• Foto clara, bien iluminada, sin sombras</p>
                    <p>• Texto legible y en foco (evitá ángulos extremos)</p>
                    <p>• Funciona con planes en español e inglés</p>
                    <p>• Todo el procesamiento es local (la imagen NO se sube al servidor)</p>
                  </div>
                </div>
              )}

              {inputTab === 'voz' && (
                <div className="space-y-3">
                  <label className="text-sm font-medium">Dictá el plan por voz</label>

                  {!speechSupported ? (
                    <div className="p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-sm text-yellow-400">
                      <AlertTriangle size={14} className="inline mr-2" />
                      Tu navegador no soporta reconocimiento de voz. Usá Chrome o Edge.
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-4 py-4">
                      <button
                        type="button"
                        onClick={toggleRecording}
                        className={`w-20 h-20 rounded-full flex items-center justify-center transition-all ${
                          isRecording
                            ? 'bg-destructive text-white animate-pulse shadow-lg shadow-destructive/30'
                            : 'bg-primary/10 text-primary hover:bg-primary/20 border border-primary/30'
                        }`}
                        data-testid="button-record-audio"
                      >
                        {isRecording ? <MicOff size={32} /> : <Mic size={32} />}
                      </button>
                      <p className="text-sm text-muted-foreground">
                        {isRecording ? 'Grabando... hablá claro. Tocá para detener.' : 'Tocá para comenzar a dictar.'}
                      </p>
                      {text && (
                        <div className="w-full text-xs text-primary flex items-center gap-1">
                          <Check size={12} /> Texto capturado. Revisá en la pestaña "Texto".
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {inputTab === 'texto' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Texto del plan</label>

                  <Textarea
                    value={text}
                    onChange={e => setText(e.target.value)}
                    placeholder={`Día 1\nDesayuno: Avena con frutas\nAlmuerzo: Pollo al horno con ensalada\nMerienda: Yogur con frutos secos\nCena: Salmón con verduras\n\nDía 2\nDesayuno: Huevos revueltos\n...`}
                    className="bg-card border-border min-h-[240px] font-mono text-sm"
                    data-testid="textarea-plan-text"
                  />
                </div>
              )}

              {inputTab === 'texto' && (
                <div className="p-3 rounded-lg bg-muted/30 border border-border/50 text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">Formato esperado:</p>
                  <p>• Cada día empieza con "Día 1", "Día 2", "Lunes", "Martes", etc.</p>
                  <p>• Cada comida: "Desayuno: nombre de receta"</p>
                  <p>• Tipos válidos: Desayuno, Almuerzo, Merienda, Snack, Colación, Cena</p>
                  <p>• Las recetas se buscan en tu biblioteca + recetas globales del país</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Button
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold text-base"
            onClick={handleParse}
            disabled={parsing || !text.trim() || !country}
            data-testid="button-parse-plan"
          >
            {parsing ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Procesando...</> : <><FileText className="mr-2 h-5 w-5" /> Analizar Plan</>}
          </Button>
        </div>
      )}

      {step === 'resolve' && (
        <div className="space-y-4">
          {warnings.length > 0 && (
            <Card className="bg-yellow-500/10 border border-yellow-500/30">
              <CardContent className="p-4 space-y-1">
                {warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-yellow-400">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-lg">{dayNumbers.length} días, {meals.length} comidas</h3>
              <p className="text-xs text-muted-foreground">
                {meals.filter(m => m.resolved).length}/{meals.length} recetas resueltas
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => { setStep('input'); setMeals([]); }}>
              <ArrowLeft size={14} className="mr-1" /> Editar texto
            </Button>
          </div>

          {dayNumbers.map(day => (
            <Card key={day} className="bg-card border border-border">
              <CardContent className="p-0">
                <button
                  type="button"
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-muted/30 transition-colors"
                  onClick={() => setExpandedDay(expandedDay === day ? null : day)}
                >
                  <div className="flex items-center gap-2">
                    <Badge className="bg-primary/20 text-primary border-none text-xs">Día {day}</Badge>
                    <span className="text-sm text-muted-foreground">
                      {meals.filter(m => m.day === day).length} comidas
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {meals.filter(m => m.day === day).every(m => m.resolved)
                      ? <Check size={16} className="text-primary" />
                      : <AlertTriangle size={16} className="text-yellow-500" />
                    }
                    {expandedDay === day ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {(expandedDay === day || expandedDay === null) && (
                  <div className="px-4 pb-4 space-y-3 border-t border-border/50">
                    {meals.filter(m => m.day === day).map((meal, _idx) => {
                      const mealIndex = meals.indexOf(meal);
                      const mealKey = `${meal.day}-${meal.type}-${mealIndex}`;
                      const selectedRecipe = meal.resolved
                        ? meal.matches.find(m => m.id === meal.resolved) || null
                        : null;
                      const searchState = recipeSearch[mealKey];

                      return (
                        <div key={mealKey} className="p-3 rounded-lg bg-background/30 border border-border/50 space-y-2" data-testid={`meal-resolve-${mealIndex}`}>
                          <div className="flex items-center justify-between">
                            <div>
                              <Badge className="text-[10px] bg-muted text-muted-foreground border-none mr-2">{meal.type}</Badge>
                              <span className="text-sm text-white">{meal.originalText}</span>
                            </div>
                            {meal.resolved && <Check size={16} className="text-primary" />}
                          </div>

                          {meal.matches.length > 0 && !meal.resolved && !meal.suggestion && (
                            <div className="space-y-1">
                              <p className="text-xs text-muted-foreground">Sugerencias:</p>
                              {meal.matches.map(match => (
                                <button
                                  key={match.id}
                                  type="button"
                                  className="w-full text-left px-3 py-2 rounded bg-muted/30 hover:bg-muted/60 flex items-center justify-between text-sm transition-colors"
                                  onClick={() => {
                                    resolveMeal(mealIndex, match.id);
                                    trackEvent('suggestion_accepted', { recipeId: match.id, recipeName: match.name, score: match.score, source: 'match_list' });
                                  }}
                                  data-testid={`match-select-${match.id}`}
                                >
                                  <span className="text-white">{match.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-primary">{match.calories} kcal</span>
                                    <Badge className={`text-[9px] border-none ${match.confidence === 'high' ? 'bg-primary/15 text-primary/80' : match.confidence === 'medium' ? 'bg-yellow-500/15 text-yellow-400' : 'bg-muted text-muted-foreground'}`}>{match.score}%</Badge>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}

                          {!meal.resolved && meal.suggestion && (
                            <div className="space-y-2">
                              <div className={`px-3 py-2 rounded-lg border ${meal.suggestion.confidence === 'high' ? 'bg-primary/10 border-primary/30' : 'bg-yellow-500/10 border-yellow-500/30'}`}>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-xs text-muted-foreground">
                                    Sugerencia{meal.suggestion.confidence === 'medium' ? ' (baja confianza)' : ''}:
                                  </span>
                                  <Badge className={`text-[9px] border-none ${meal.suggestion.confidence === 'high' ? 'bg-primary/15 text-primary/80' : 'bg-yellow-500/15 text-yellow-400'}`}>
                                    ~{meal.suggestion.score}%
                                  </Badge>
                                </div>
                                <p className={`text-sm font-medium ${meal.suggestion.confidence === 'high' ? 'text-primary' : 'text-yellow-400'}`} data-testid={`suggestion-name-${mealIndex}`}>
                                  {meal.suggestion.name}
                                </p>
                                <div className="flex gap-2 mt-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 text-xs bg-primary/20 text-primary hover:bg-primary/30 border-none"
                                    onClick={() => {
                                      resolveMeal(mealIndex, meal.suggestion!.id);
                                      if (!meal.matches.find(m => m.id === meal.suggestion!.id)) {
                                        setMeals(prev => prev.map((m, i) => i === mealIndex ? { ...m, matches: [...m.matches, { id: meal.suggestion!.id, name: meal.suggestion!.name, score: meal.suggestion!.score, calories: 0, macroType: '' }] } : m));
                                      }
                                      trackEvent('suggestion_accepted', { recipeId: meal.suggestion!.id, recipeName: meal.suggestion!.name, score: meal.suggestion!.score, confidence: meal.suggestion!.confidence });
                                    }}
                                    data-testid={`button-accept-suggestion-${mealIndex}`}
                                  >
                                    <Check size={12} className="mr-1" /> Aceptar sugerencia
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 text-xs text-muted-foreground hover:text-white"
                                    onClick={() => {
                                      setMeals(prev => prev.map((m, i) => i === mealIndex ? { ...m, suggestion: null } : m));
                                      trackEvent('suggestion_replaced', { originalSuggestion: meal.suggestion!.name, score: meal.suggestion!.score });
                                    }}
                                    data-testid={`button-replace-suggestion-${mealIndex}`}
                                  >
                                    <Search size={12} className="mr-1" /> Buscar otra
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )}

                          {meal.resolved && selectedRecipe && (
                            <div className="flex items-center justify-between px-2 py-1.5 rounded bg-primary/10 text-sm">
                              <span className="text-primary font-medium">{selectedRecipe.name}</span>
                              <button type="button" className="text-xs text-muted-foreground hover:text-white" onClick={() => resolveMeal(mealIndex, '')}>
                                Cambiar
                              </button>
                            </div>
                          )}

                          {meal.resolved && !selectedRecipe && (
                            <div className="flex items-center justify-between px-2 py-1.5 rounded bg-primary/10 text-sm">
                              <span className="text-primary font-medium">Receta seleccionada</span>
                              <button type="button" className="text-xs text-muted-foreground hover:text-white" onClick={() => resolveMeal(mealIndex, '')}>
                                Cambiar
                              </button>
                            </div>
                          )}

                          {!meal.resolved && !meal.suggestion && (
                            <div className="space-y-1">
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="Buscar receta..."
                                  className="flex-1 bg-card border border-border rounded-lg px-3 py-1.5 text-sm text-white placeholder:text-muted-foreground outline-none focus:border-primary"
                                  value={searchState?.query || ''}
                                  onChange={e => {
                                    const q = e.target.value;
                                    setRecipeSearch(prev => ({ ...prev, [mealKey]: { ...prev[mealKey], query: q, results: prev[mealKey]?.results || [], loading: false } }));
                                  }}
                                  onKeyDown={e => { if (e.key === 'Enter') searchRecipesForMeal(mealKey, searchState?.query || ''); }}
                                  data-testid={`search-recipe-${mealIndex}`}
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="border-border"
                                  onClick={() => searchRecipesForMeal(mealKey, searchState?.query || '')}
                                >
                                  <Search size={14} />
                                </Button>
                              </div>
                              {searchState?.loading && (
                                <div className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Buscando...</div>
                              )}
                              {searchState?.results && searchState.results.length > 0 && (
                                <div className="space-y-1 max-h-32 overflow-y-auto">
                                  {searchState.results.map(r => (
                                    <button
                                      key={r.id}
                                      type="button"
                                      className="w-full text-left px-3 py-1.5 rounded bg-muted/30 hover:bg-muted/60 flex items-center justify-between text-sm transition-colors"
                                      onClick={() => {
                                        resolveMeal(mealIndex, r.id);
                                        setMeals(prev => prev.map((m, i) => i === mealIndex ? { ...m, matches: [...m.matches, r] } : m));
                                      }}
                                    >
                                      <span className="text-white truncate">{r.name}</span>
                                      <span className="text-xs text-primary shrink-0 ml-2">{r.calories} kcal</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                              {searchState?.results && searchState.results.length === 0 && searchState.query && !searchState.loading && (
                                <p className="text-xs text-muted-foreground">Sin resultados para "{searchState.query}"</p>
                              )}
                            </div>
                          )}

                          {meal.resolved && (
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-muted-foreground">Gramos:</label>
                              <input
                                type="number"
                                className="w-20 bg-card border border-border rounded px-2 py-1 text-sm text-white outline-none focus:border-primary"
                                value={meal.prescribedGrams || ''}
                                onChange={e => updateGrams(mealIndex, parseInt(e.target.value) || 0)}
                                placeholder="Auto"
                                data-testid={`grams-${mealIndex}`}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}

          <div className="flex gap-3">
            <Button
              className="flex-1 h-12 rounded-xl bg-muted text-white font-semibold"
              onClick={() => handleSave('draft')}
              disabled={saving || !allResolved}
              data-testid="button-save-draft"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Guardar Borrador
            </Button>
            <Button
              className="flex-1 h-12 rounded-xl bg-primary text-primary-foreground font-semibold"
              onClick={() => handleSave('publish')}
              disabled={saving || !allResolved}
              data-testid="button-publish-plan"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Publicar Plan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
