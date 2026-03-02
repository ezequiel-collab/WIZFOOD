import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Loader2, Plus, Trash2, Copy, Users, FileText, Edit3,
  ChevronRight, ArrowLeft, Tag, Utensils, Archive, Search,
  Check, ChevronDown, ChevronUp, Globe, X, AlertTriangle,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { getMacroTypeLabel, MACRO_TYPES, MACRO_TYPE_LABELS } from '@shared/schema';
import { trackEvent } from '@/lib/analytics';

const MEAL_TYPES = ['Desayuno', 'Almuerzo', 'Merienda', 'Cena'];
const DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

interface TemplateMeal {
  day: number;
  type: string;
  recipeId: string;
  recipeName?: string;
  prescribedGrams: number;
  status?: string;
}

interface Template {
  id: string;
  coachId: string;
  name: string;
  description: string | null;
  macroType: string | null;
  mealsPerDay: number | null;
  meals: TemplateMeal[];
  tags: string[] | null;
  isGlobal: boolean;
  archived: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export default function B2BTemplates() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const isAdmin = user?.role === 'ADMIN';
  const [templates, setTemplates] = useState<Template[]>([]);
  const [assignedTemplates, setAssignedTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [applying, setApplying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [recipesLoaded, setRecipesLoaded] = useState(false);

  const [form, setForm] = useState({ name: '', description: '', macroType: 'BALANCED', tags: '' });
  const [editMeals, setEditMeals] = useState<TemplateMeal[]>([]);
  const [editForm, setEditForm] = useState({ name: '', description: '', macroType: 'BALANCED', tags: '' });
  const [expandedDay, setExpandedDay] = useState<number | null>(1);
  const [mealSearch, setMealSearch] = useState<Record<string, { query: string; results: any[]; loading: boolean }>>({});

  const fetchTemplates = async () => {
    try {
      const res = await apiRequest('GET', '/api/b2b/templates');
      const data = await res.json();
      if (isAdmin) {
        setTemplates(Array.isArray(data) ? data : []);
        setAssignedTemplates([]);
      } else if (data && !Array.isArray(data) && data.own) {
        setTemplates(data.own || []);
        setAssignedTemplates(data.assigned || []);
      } else {
        setTemplates(Array.isArray(data) ? data : []);
        setAssignedTemplates([]);
      }
    } catch {} finally { setLoading(false); }
  };

  const loadRecipes = useCallback(async () => {
    if (recipesLoaded) return;
    try {
      const res = await apiRequest('GET', '/api/recipes');
      setRecipes(await res.json());
      setRecipesLoaded(true);
    } catch {}
  }, [recipesLoaded]);

  useEffect(() => { if (user?.role === 'B2B' || user?.role === 'ADMIN') fetchTemplates(); }, [user]);

  const handleCreate = async () => {
    if (!form.name.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El nombre es requerido.' });
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/templates', {
        name: form.name,
        description: form.description,
        macroType: form.macroType,
        meals: [],
        tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      });
      const t = await res.json();
      setTemplates(prev => [t, ...prev]);
      setCreateOpen(false);
      setForm({ name: '', description: '', macroType: 'BALANCED', tags: '' });
      toast({ title: 'Plantilla creada', description: `"${t.name}" lista para editar.` });
      trackEvent('template_created', { name: t.name });
      openEditor(t);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear.' });
    } finally { setCreating(false); }
  };

  const openEditor = async (t: Template) => {
    await loadRecipes();
    setEditingTemplate(t);
    setEditMeals([...(t.meals || [])]);
    setEditForm({
      name: t.name,
      description: t.description || '',
      macroType: t.macroType || 'BALANCED',
      tags: (t.tags || []).join(', '),
    });
    setExpandedDay(1);
    setMealSearch({});
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate) return;
    setSaving(true);
    try {
      const payload = {
        name: editForm.name,
        description: editForm.description,
        macroType: editForm.macroType,
        meals: editMeals,
        tags: editForm.tags ? editForm.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        mealsPerDay: new Set(editMeals.filter(m => m.day === 1).map(m => m.type)).size || 3,
      };
      const res = await apiRequest('PUT', `/api/b2b/templates/${editingTemplate.id}`, payload);
      const updated = await res.json();
      setTemplates(prev => {
        const exists = prev.find(p => p.id === updated.id);
        if (exists) return prev.map(p => p.id === updated.id ? updated : p);
        return [updated, ...prev];
      });
      setEditingTemplate(null);
      toast({ title: 'Plantilla guardada' });
      trackEvent('template_updated', { id: updated.id, mealsCount: editMeals.length });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo guardar.' });
    } finally { setSaving(false); }
  };

  const addMealToDay = (day: number, type: string) => {
    setEditMeals(prev => [...prev, { day, type, recipeId: '', prescribedGrams: 0, status: 'PENDING' }]);
  };

  const removeMeal = (idx: number) => {
    setEditMeals(prev => prev.filter((_, i) => i !== idx));
  };

  const setMealRecipe = (idx: number, recipeId: string, recipeName?: string) => {
    setEditMeals(prev => prev.map((m, i) => i === idx ? { ...m, recipeId, recipeName } : m));
  };

  const setMealGrams = (idx: number, grams: number) => {
    setEditMeals(prev => prev.map((m, i) => i === idx ? { ...m, prescribedGrams: grams } : m));
  };

  const searchRecipes = async (key: string, query: string) => {
    if (!query.trim()) return;
    setMealSearch(prev => ({ ...prev, [key]: { query, results: [], loading: true } }));
    try {
      const res = await apiRequest('GET', `/api/recipes?search=${encodeURIComponent(query)}&limit=10`);
      const data = await res.json();
      const results = Array.isArray(data) ? data : (data.recipes || []);
      setMealSearch(prev => ({ ...prev, [key]: { query, results, loading: false } }));
    } catch {
      setMealSearch(prev => ({ ...prev, [key]: { query, results: [], loading: false } }));
    }
  };

  const handleDuplicate = async (t: Template) => {
    try {
      const res = await apiRequest('POST', `/api/b2b/templates/${t.id}/duplicate`);
      const dup = await res.json();
      setTemplates(prev => [dup, ...prev]);
      toast({ title: 'Duplicada', description: `"${dup.name}" creada.` });
      trackEvent('template_duplicated', { originalId: t.id });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo duplicar.' });
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await apiRequest('POST', `/api/b2b/templates/${id}/archive`);
      setTemplates(prev => prev.filter(t => t.id !== id));
      toast({ title: 'Archivada' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo archivar.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/templates/${id}`);
      setTemplates(prev => prev.filter(t => t.id !== id));
      toast({ title: 'Eliminada' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  const openApplyDialog = async (template: Template) => {
    setSelectedTemplate(template);
    setApplyOpen(true);
    if (clients.length === 0) {
      setLoadingClients(true);
      try {
        if (isAdmin) {
          const res = await apiRequest('GET', '/api/admin/users');
          const allUsers = await res.json();
          setClients(allUsers.filter((u: any) => u.role === 'B2C'));
        } else {
          const res = await apiRequest('GET', '/api/b2b/clients');
          setClients(await res.json());
        }
      } catch {} finally { setLoadingClients(false); }
    }
  };

  const handleApply = async (clientId: string) => {
    if (!selectedTemplate) return;
    setApplying(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/templates/${selectedTemplate.id}/apply/${clientId}`);
      if (!res.ok) {
        const err = await res.json();
        toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo aplicar.' });
        return;
      }
      const plan = await res.json();
      toast({
        title: 'Plantilla aplicada',
        description: `Plan "${plan.name}" creado.`,
        className: 'bg-primary text-primary-foreground border-none',
      });
      setApplyOpen(false);
      trackEvent('template_applied', { templateId: selectedTemplate.id, clientId, planName: plan.name });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo aplicar.' });
    } finally { setApplying(false); }
  };

  if (user?.role !== 'B2B' && user?.role !== 'ADMIN') return <div className="p-6 text-center">No tienes acceso.</div>;

  const renderTemplateCard = (t: Template, isAssigned: boolean) => {
    const isOwner = t.coachId === user?.id;
    return (
      <Card key={t.id} className="bg-card border border-border" data-testid={`card-template-${t.id}`}>
        <CardContent className="p-4">
          <div className="flex items-start justify-between mb-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold truncate">{t.name}</span>
                {isAssigned && (
                  <Badge className="text-[9px] bg-blue-500/15 text-blue-400 border-none shrink-0">
                    Asignada
                  </Badge>
                )}
              </div>
              {t.description && <div className="text-xs text-muted-foreground mt-0.5 truncate">{t.description}</div>}
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold shrink-0 ml-2">
              {getMacroTypeLabel(t.macroType || 'BALANCED')}
            </span>
          </div>

          <div className="flex items-center gap-2 mt-2 text-[10px] text-muted-foreground">
            <Utensils className="w-3 h-3" />
            <span>{(t.meals as any[])?.length || 0} comidas</span>
            {(() => {
              const days = new Set((t.meals as any[])?.map(m => m.day) || []);
              return <span>· {days.size} días</span>;
            })()}
            {t.tags && (t.tags as string[]).length > 0 && (
              <>
                <Tag className="w-3 h-3 ml-2" />
                <span className="truncate">{(t.tags as string[]).join(', ')}</span>
              </>
            )}
          </div>

          <div className="flex gap-1.5 mt-3">
            {(isOwner || isAdmin) && (
              <Button
                size="sm"
                variant="outline"
                className="flex-1 border-border text-foreground hover:bg-muted/30 rounded-xl text-xs"
                onClick={() => openEditor(t)}
                data-testid={`button-edit-template-${t.id}`}
              >
                <Edit3 className="w-3 h-3 mr-1" /> Editar
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="flex-1 border-secondary/30 text-secondary hover:bg-secondary/10 rounded-xl text-xs"
              onClick={() => openApplyDialog(t)}
              data-testid={`button-apply-template-${t.id}`}
            >
              <Users className="w-3 h-3 mr-1" /> Aplicar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-foreground rounded-xl"
              onClick={() => handleDuplicate(t)}
              data-testid={`button-dup-template-${t.id}`}
            >
              <Copy className="w-3 h-3" />
            </Button>
            {(isOwner || isAdmin) && (
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground hover:text-yellow-400 rounded-xl"
                onClick={() => handleArchive(t.id)}
                data-testid={`button-archive-template-${t.id}`}
              >
                <Archive className="w-3 h-3" />
              </Button>
            )}
            {(isOwner || isAdmin) && (
              <Button
                size="sm"
                variant="ghost"
                className="text-red-400 hover:bg-red-500/10 rounded-xl"
                onClick={() => handleDelete(t.id)}
                data-testid={`button-delete-template-${t.id}`}
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (editingTemplate) {
    const days = [1, 2, 3, 4, 5, 6, 7];
    return (
      <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500 pb-24" data-testid="template-editor">
        <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setEditingTemplate(null)}>
          <ArrowLeft className="mr-2" size={18} /> Volver a Plantillas
        </Button>

        <div className="space-y-3">
          <Input
            value={editForm.name}
            onChange={e => setEditForm({ ...editForm, name: e.target.value })}
            className="bg-card border-border rounded-xl text-lg font-semibold"
            placeholder="Nombre de la plantilla"
            data-testid="input-edit-template-name"
          />
          <div className="flex gap-2">
            <div className="flex-1">
              <Textarea
                value={editForm.description}
                onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                className="bg-card border-border rounded-xl text-sm min-h-[60px]"
                placeholder="Nota / descripción (opcional)"
                data-testid="input-edit-template-desc"
              />
            </div>
            <Select value={editForm.macroType} onValueChange={v => setEditForm({ ...editForm, macroType: v })}>
              <SelectTrigger className="w-[140px] bg-card border-border rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MACRO_TYPES.map(mt => (
                  <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {days.map(day => {
          const dayMeals = editMeals
            .map((m, idx) => ({ ...m, _idx: idx }))
            .filter(m => m.day === day);
          const isExpanded = expandedDay === day;
          const hasMeals = dayMeals.length > 0;
          const allFilled = dayMeals.every(m => m.recipeId);

          return (
            <Card key={day} className="bg-card border border-border" data-testid={`day-card-${day}`}>
              <CardContent className="p-0">
                <button
                  type="button"
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-muted/30 transition-colors"
                  onClick={() => setExpandedDay(isExpanded ? null : day)}
                >
                  <div className="flex items-center gap-2">
                    <Badge className="bg-primary/20 text-primary border-none text-xs">Día {day}</Badge>
                    <span className="text-xs text-muted-foreground">{DAY_LABELS[day - 1]}</span>
                    <span className="text-xs text-muted-foreground">{dayMeals.length} comidas</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasMeals && allFilled && <Check size={16} className="text-primary" />}
                    {hasMeals && !allFilled && <AlertTriangle size={16} className="text-yellow-500" />}
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 space-y-3 border-t border-border/50">
                    {dayMeals.map(meal => {
                      const mealKey = `${day}-${meal.type}-${meal._idx}`;
                      const recipe = recipes.find(r => r.id === meal.recipeId);
                      const searchState = mealSearch[mealKey];

                      return (
                        <div key={mealKey} className="p-3 rounded-lg bg-background/30 border border-border/50 space-y-2" data-testid={`meal-edit-${meal._idx}`}>
                          <div className="flex items-center justify-between">
                            <Badge className="text-[10px] bg-muted text-muted-foreground border-none">{meal.type}</Badge>
                            <button type="button" className="text-red-400 hover:text-red-300" onClick={() => removeMeal(meal._idx)}>
                              <X size={14} />
                            </button>
                          </div>

                          {meal.recipeId && recipe ? (
                            <div className="flex items-center justify-between px-2 py-1.5 rounded bg-primary/10 text-sm">
                              <span className="text-primary font-medium truncate">{recipe.name}</span>
                              <button type="button" className="text-xs text-muted-foreground hover:text-white ml-2 shrink-0" onClick={() => setMealRecipe(meal._idx, '', undefined)}>
                                Cambiar
                              </button>
                            </div>
                          ) : meal.recipeId && meal.recipeName ? (
                            <div className="flex items-center justify-between px-2 py-1.5 rounded bg-primary/10 text-sm">
                              <span className="text-primary font-medium truncate">{meal.recipeName}</span>
                              <button type="button" className="text-xs text-muted-foreground hover:text-white ml-2 shrink-0" onClick={() => setMealRecipe(meal._idx, '', undefined)}>
                                Cambiar
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="Buscar receta..."
                                  className="flex-1 bg-card border border-border rounded-lg px-3 py-1.5 text-sm text-white placeholder:text-muted-foreground outline-none focus:border-primary"
                                  value={searchState?.query || ''}
                                  onChange={e => setMealSearch(prev => ({ ...prev, [mealKey]: { query: e.target.value, results: prev[mealKey]?.results || [], loading: false } }))}
                                  onKeyDown={e => { if (e.key === 'Enter') searchRecipes(mealKey, searchState?.query || ''); }}
                                  data-testid={`search-meal-recipe-${meal._idx}`}
                                />
                                <Button type="button" variant="outline" size="sm" className="border-border" onClick={() => searchRecipes(mealKey, searchState?.query || '')}>
                                  <Search size={14} />
                                </Button>
                              </div>
                              {searchState?.loading && <div className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Buscando...</div>}
                              {searchState?.results && searchState.results.length > 0 && (
                                <div className="space-y-1 max-h-32 overflow-y-auto">
                                  {searchState.results.map((r: any) => (
                                    <button
                                      key={r.id}
                                      type="button"
                                      className="w-full text-left px-3 py-1.5 rounded bg-muted/30 hover:bg-muted/60 flex items-center justify-between text-sm transition-colors"
                                      onClick={() => {
                                        setMealRecipe(meal._idx, r.id, r.name);
                                        setMealSearch(prev => ({ ...prev, [mealKey]: { query: '', results: [], loading: false } }));
                                      }}
                                    >
                                      <span className="text-white truncate">{r.name}</span>
                                      <span className="text-xs text-primary shrink-0 ml-2">{r.calories} kcal</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                              {searchState?.results && searchState.results.length === 0 && searchState.query && !searchState.loading && (
                                <p className="text-xs text-muted-foreground">Sin resultados</p>
                              )}
                            </div>
                          )}

                          {meal.recipeId && (
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-muted-foreground">Gramos:</label>
                              <input
                                type="number"
                                className="w-20 bg-card border border-border rounded px-2 py-1 text-sm text-white outline-none focus:border-primary"
                                value={meal.prescribedGrams || ''}
                                onChange={e => setMealGrams(meal._idx, parseInt(e.target.value) || 0)}
                                placeholder="Auto"
                                data-testid={`grams-edit-${meal._idx}`}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap gap-1.5">
                      {MEAL_TYPES.map(type => (
                        <Button
                          key={type}
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-xs text-muted-foreground hover:text-primary border border-dashed border-border/50 rounded-lg h-7"
                          onClick={() => addMealToDay(day, type)}
                          data-testid={`add-meal-day${day}-${type}`}
                        >
                          <Plus size={12} className="mr-1" /> {type}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}

        <div className="flex gap-2 sticky bottom-20 z-10">
          <Button
            variant="outline"
            className="flex-1 border-border rounded-xl"
            onClick={() => setEditingTemplate(null)}
          >
            Cancelar
          </Button>
          <Button
            className="flex-1 rounded-xl bg-primary text-primary-foreground font-semibold"
            onClick={handleSaveTemplate}
            disabled={saving || !editForm.name.trim()}
            data-testid="button-save-template"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Guardar Plantilla
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')}>
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight" data-testid="text-templates-title">Plantillas de Plan</h2>
          <p className="text-sm text-muted-foreground">{isAdmin ? 'Todas las plantillas del sistema' : 'Planes reutilizables para tus pacientes'}</p>
        </div>
        <Button size="sm" className="rounded-full bg-primary text-primary-foreground" onClick={() => setCreateOpen(true)} data-testid="button-new-template">
          <Plus size={16} className="mr-1" /> Nueva
        </Button>
      </div>

      {templates.length === 0 && assignedTemplates.length === 0 ? (
        <Card className="bg-card border border-border">
          <CardContent className="p-8 text-center space-y-3">
            <FileText className="w-10 h-10 text-muted-foreground/30 mx-auto" />
            <p className="text-muted-foreground text-sm">No hay plantillas aún.</p>
            <p className="text-muted-foreground text-xs">Crea una plantilla y agregá las comidas día por día.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {templates.map(t => renderTemplateCard(t, false))}

          {assignedTemplates.length > 0 && (
            <>
              <div className="pt-4 pb-1">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Asignadas por Admin</h3>
              </div>
              {assignedTemplates.map(t => renderTemplateCard(t, true))}
            </>
          )}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Nueva Plantilla</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Nombre *</Label>
              <Input
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="Ej: Keto Estándar 1500kcal"
                className="bg-card border-border rounded-xl"
                data-testid="input-template-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Nota / Descripción</Label>
              <Textarea
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Descripción breve (opcional)"
                className="bg-card border-border rounded-xl min-h-[60px]"
                data-testid="input-template-desc"
              />
            </div>
            <div className="space-y-2">
              <Label>Tipo de Macros</Label>
              <Select value={form.macroType} onValueChange={v => setForm({ ...form, macroType: v })}>
                <SelectTrigger className="bg-card border-border rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MACRO_TYPES.map(mt => (
                    <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tags (separados por coma)</Label>
              <Input
                value={form.tags}
                onChange={e => setForm({ ...form, tags: e.target.value })}
                placeholder="keto, bajar peso, mujer"
                className="bg-card border-border rounded-xl"
                data-testid="input-template-tags"
              />
            </div>
            <Button
              className="w-full rounded-xl bg-primary hover:bg-primary/90"
              onClick={handleCreate}
              disabled={creating}
              data-testid="button-create-template"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Crear Plantilla
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Aplicar "{selectedTemplate?.name}" a paciente</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">Se creará un nuevo plan con nombre: "{selectedTemplate?.name} – {new Date().toISOString().slice(0, 16).replace('T', ' ')}"</p>
          {loadingClients ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : clients.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">No tienes pacientes.</p>
          ) : (
            <div className="space-y-2 pt-2 max-h-[50vh] overflow-y-auto">
              {clients.map((c: any) => (
                <Card
                  key={c.id}
                  className="bg-card border border-border hover-elevate cursor-pointer"
                  onClick={() => !applying && handleApply(c.id)}
                  data-testid={`button-apply-to-${c.id}`}
                >
                  <CardContent className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-secondary/20 flex items-center justify-center text-secondary text-sm font-bold">
                        {c.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <div className="font-medium text-sm">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground">{c.email}</div>
                      </div>
                    </div>
                    {applying ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
