import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Loader2, Mic, MicOff, FileText, Check, AlertTriangle, Search, Save, Send, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { COUNTRY_OPTIONS } from '@shared/schema';

interface RecipeMatch {
  id: string;
  name: string;
  score: number;
  calories: number;
  macroType: string;
}

interface ParsedMeal {
  day: number;
  type: string;
  originalText: string;
  matches: RecipeMatch[];
  resolved: string | null;
  prescribedGrams: number;
}

type Step = 'input' | 'resolve' | 'preview';

export default function PlanFromTextPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ clientId: string }>();
  const clientId = params.clientId;
  const { toast } = useToast();

  const [step, setStep] = useState<Step>('input');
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
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += (finalTranscript ? '\n' : '') + transcript;
          setText(finalTranscript);
        } else {
          interim = transcript;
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
  };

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

      const unresolvedCount = (data.meals || []).filter((m: ParsedMeal) => !m.resolved).length;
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

      toast({ title: action === 'publish' ? 'Plan publicado' : 'Plan guardado como borrador', description: `${data.mealsCount} comidas creadas.` });
      setLocation(`/clients/${clientId}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Error al guardar el plan.' });
    } finally {
      setSaving(false);
    }
  };

  const dayNumbers = [...new Set(meals.map(m => m.day))].sort((a, b) => a - b);

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24" data-testid="plan-from-text-page">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation(`/clients/${clientId}`)}>
        <ArrowLeft className="mr-2" size={18} /> {clientName || 'Volver'}
      </Button>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Crear Plan desde Texto</h2>
        <p className="text-muted-foreground text-sm">
          {clientName ? `Para ${clientName}` : 'Pegá o dictá el plan y lo mapeamos a recetas existentes.'}
        </p>
      </div>

      {step === 'input' && (
        <div className="space-y-4">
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

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-medium">Texto del plan</label>
                  {speechSupported && (
                    <Button
                      type="button"
                      variant={isRecording ? "destructive" : "outline"}
                      size="sm"
                      onClick={toggleRecording}
                      className={isRecording ? '' : 'border-border'}
                      data-testid="button-record-audio"
                    >
                      {isRecording ? <><MicOff size={14} className="mr-1" /> Detener</> : <><Mic size={14} className="mr-1" /> Dictar</>}
                    </Button>
                  )}
                </div>

                <Textarea
                  value={text}
                  onChange={e => setText(e.target.value)}
                  placeholder={`Día 1\nDesayuno: Avena con frutas\nAlmuerzo: Pollo al horno con ensalada\nMerienda: Yogur con frutos secos\nCena: Salmón con verduras\n\nDía 2\nDesayuno: Huevos revueltos\n...`}
                  className="bg-card border-border min-h-[240px] font-mono text-sm"
                  data-testid="textarea-plan-text"
                />
                {isRecording && (
                  <div className="flex items-center gap-2 text-sm text-destructive animate-pulse">
                    <Mic size={14} /> Grabando... habla claro
                  </div>
                )}
              </div>

              <div className="p-3 rounded-lg bg-muted/30 border border-border/50 text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground">Formato esperado:</p>
                <p>• Cada día empieza con "Día 1", "Día 2", "Lunes", "Martes", etc.</p>
                <p>• Cada comida: "Desayuno: nombre de receta"</p>
                <p>• Tipos válidos: Desayuno, Almuerzo, Merienda, Snack, Colación, Cena</p>
                <p>• Las recetas se buscan en tu biblioteca + recetas globales del país</p>
              </div>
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

                          {meal.matches.length > 0 && !meal.resolved && (
                            <div className="space-y-1">
                              <p className="text-xs text-muted-foreground">Sugerencias:</p>
                              {meal.matches.map(match => (
                                <button
                                  key={match.id}
                                  type="button"
                                  className="w-full text-left px-3 py-2 rounded bg-muted/30 hover:bg-muted/60 flex items-center justify-between text-sm transition-colors"
                                  onClick={() => resolveMeal(mealIndex, match.id)}
                                  data-testid={`match-select-${match.id}`}
                                >
                                  <span className="text-white">{match.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-primary">{match.calories} kcal</span>
                                    <Badge className="text-[9px] bg-primary/15 text-primary/80 border-none">{match.score}%</Badge>
                                  </div>
                                </button>
                              ))}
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

                          {(!meal.resolved || meal.matches.length === 0) && (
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
