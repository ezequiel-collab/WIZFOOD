import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Save, Loader2, ImageIcon, AlertTriangle, Upload, ChevronDown, Trash2 as TrashIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { RECIPE_TAG_LABELS, RECIPE_TAG_KEYS, type RecipeTags, MICRONUTRIENT_LABELS, MICRONUTRIENT_KEYS, type RecipeMicronutrients, COUNTRY_OPTIONS, type RecipeIngredient, INGREDIENT_FOOD_GROUPS, type RecipeLocalReplacement, type RecipePathologyChecks, PATHOLOGY_CHECK_LABELS, PATHOLOGY_CHECK_KEYS, MEAL_SLOTS, DIFFICULTY_LEVELS, MACRO_TYPES, MACRO_TYPE_LABELS } from '@shared/schema';
import { Plus as PlusIcon, Trash2 } from 'lucide-react';
import IngredientAutocomplete from '@/components/ingredient-autocomplete';
import { compressImage } from '@/lib/image-utils';

interface FoodGroup {
  id: string;
  name: string;
}

interface Condition {
  id: string;
  name: string;
}

export default function RecipeEdit() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { toast } = useToast();
  
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [foodGroups, setFoodGroups] = useState<FoodGroup[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [showUrlFallback, setShowUrlFallback] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    macroType: 'BALANCED' as string,
    foodGroupIds: [] as string[],
    contraindicatedConditionIds: [] as string[],
    image: '',
    tags: {} as RecipeTags,
    micronutrients: {} as RecipeMicronutrients,
    country: '' as string,
    ingredients: [] as RecipeIngredient[],
    servingGrams: '100',
    nutriSource: '',
    steps: [] as string[],
    prepTimeMin: '' as string,
    difficulty: '' as string,
    batchCookingNotes: '',
    localReplacements: [] as RecipeLocalReplacement[],
    pathologyChecks: {} as RecipePathologyChecks,
    mealSlot: '' as string,
  });

  const addIngredient = () => {
    setFormData(prev => ({
      ...prev,
      ingredients: [...prev.ingredients, { name: '', quantity: 0, unit: 'g', availability: 'common', foodGroup: undefined }],
    }));
  };

  const removeIngredient = (index: number) => {
    setFormData(prev => ({
      ...prev,
      ingredients: prev.ingredients.filter((_, i) => i !== index),
    }));
  };

  const updateIngredient = (index: number, field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      ingredients: prev.ingredients.map((ing, i) => i === index ? { ...ing, [field]: field === 'quantity' ? Number(value) : value } : ing),
    }));
  };

  const addStep = () => {
    setFormData(prev => ({ ...prev, steps: [...prev.steps, ''] }));
  };

  const removeStep = (index: number) => {
    setFormData(prev => ({ ...prev, steps: prev.steps.filter((_, i) => i !== index) }));
  };

  const updateStep = (index: number, value: string) => {
    setFormData(prev => ({ ...prev, steps: prev.steps.map((s, i) => i === index ? value : s) }));
  };

  const addLocalReplacement = () => {
    setFormData(prev => ({ ...prev, localReplacements: [...prev.localReplacements, { ingredient: '', replacement: '', country: '' }] }));
  };

  const removeLocalReplacement = (index: number) => {
    setFormData(prev => ({ ...prev, localReplacements: prev.localReplacements.filter((_, i) => i !== index) }));
  };

  const updateLocalReplacement = (index: number, field: keyof RecipeLocalReplacement, value: string) => {
    setFormData(prev => ({
      ...prev,
      localReplacements: prev.localReplacements.map((lr, i) => i === index ? { ...lr, [field]: value } : lr),
    }));
  };

  useEffect(() => {
    if (!id) return;
    
    const fetchData = async () => {
      try {
        const [recipesRes, fgRes, cRes] = await Promise.all([
          apiRequest('GET', '/api/recipes'),
          apiRequest('GET', '/api/food-groups'),
          apiRequest('GET', '/api/conditions'),
        ]);
        const recipesData = await recipesRes.json();
        const fgData = await fgRes.json();
        const cData = await cRes.json();
        
        setFoodGroups(fgData);
        setConditions(cData);

        const recipe = recipesData.find((r: any) => r.id === id);
        if (recipe && user?.role === 'B2B' && (recipe.isGlobal || (recipe.ownerNutritionistId && recipe.ownerNutritionistId !== user.id))) {
          toast({ variant: 'destructive', title: 'Sin permisos', description: 'No podés editar recetas globales. Usá "Duplicar" para crear tu propia versión.' });
          setLocation('/recipes');
          return;
        }
        if (recipe && user?.role === 'ADMIN' && !recipe.isGlobal && recipe.ownerNutritionistId && recipe.ownerNutritionistId !== user.id) {
          toast({ variant: 'destructive', title: 'Sin permisos', description: 'Esta receta pertenece a otro nutricionista.' });
          setLocation('/recipes');
          return;
        }
        if (recipe) {
          setFormData({
            name: recipe.name,
            description: recipe.description,
            calories: String(recipe.calories),
            protein: String(recipe.protein),
            carbs: String(recipe.carbs),
            fat: String(recipe.fat),
            macroType: recipe.macroType,
            foodGroupIds: recipe.foodGroupIds || [],
            contraindicatedConditionIds: recipe.contraindicatedConditionIds || [],
            image: recipe.image || '',
            tags: recipe.tags || {},
            micronutrients: recipe.micronutrients || {},
            country: recipe.country || '',
            ingredients: recipe.ingredients || [],
            servingGrams: String(recipe.servingGrams ?? 100),
            nutriSource: recipe.nutriSource || '',
            steps: recipe.steps || [],
            prepTimeMin: recipe.prepTimeMin != null ? String(recipe.prepTimeMin) : '',
            difficulty: recipe.difficulty || '',
            batchCookingNotes: recipe.batchCookingNotes || '',
            localReplacements: recipe.localReplacements || [],
            pathologyChecks: recipe.pathologyChecks || {},
            mealSlot: recipe.mealSlot || '',
          });
          if (recipe.image) {
            setImagePreview(recipe.image);
          }
        } else {
          toast({ variant: 'destructive', title: 'Error', description: 'Receta no encontrada.' });
        }
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los datos.' });
      } finally {
        setFetching(false);
      }
    };
    fetchData();
  }, [id, toast]);

  const dataComplete = useMemo(() => {
    const cal = Number(formData.calories);
    const prot = Number(formData.protein);
    const carbs = Number(formData.carbs);
    const fat = Number(formData.fat);
    return cal > 0 && prot > 0 && carbs > 0 && fat > 0;
  }, [formData.calories, formData.protein, formData.carbs, formData.fat]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ variant: 'destructive', title: 'Archivo muy grande', description: 'El tamaño máximo es 5 MB.' });
      e.target.value = '';
      return;
    }
    try {
      const compressed = await compressImage(file, 800, 0.80, 'image/jpeg');
      setImageFile(compressed);
      setImagePreview(URL.createObjectURL(compressed));
      setFormData(prev => ({ ...prev, image: '' }));
    } catch {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setFormData(prev => ({ ...prev, image: '' }));
    }
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview('');
    setFormData(prev => ({ ...prev, image: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile) return formData.image || null;
    setUploading(true);
    try {
      const token = localStorage.getItem('wizfood_token');
      const metaResp = await fetch('/api/uploads/recipe-image', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: imageFile.name, size: imageFile.size, contentType: imageFile.type }),
      });
      if (!metaResp.ok) {
        const err = await metaResp.json().catch(() => ({ message: 'Error al subir imagen' }));
        throw new Error(err.message);
      }
      const { uploadURL, objectPath } = await metaResp.json();
      const putResp = await fetch(uploadURL, {
        method: 'PUT',
        body: imageFile,
        headers: { 'Content-Type': imageFile.type || 'application/octet-stream' },
      });
      if (!putResp.ok) throw new Error('Error al subir archivo al almacenamiento.');
      return objectPath;
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error de imagen', description: err.message });
      return null;
    } finally {
      setUploading(false);
    }
  };

  if (user?.role !== 'B2B' && user?.role !== 'ADMIN') return <div className="p-6 text-center text-muted-foreground">No tenés permisos para editar recetas.</div>;

  const toggleArrayItem = (field: 'foodGroupIds' | 'contraindicatedConditionIds', itemId: string) => {
    setFormData(prev => {
      const current = prev[field];
      if (current.includes(itemId)) {
        return { ...prev, [field]: current.filter(id => id !== itemId) };
      } else {
        return { ...prev, [field]: [...current, itemId] };
      }
    });
  };

  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    const confirmed = window.confirm(`¿Eliminar "${formData.name}"?\n\nEsta acción no se puede deshacer.`);
    if (!confirmed) return;
    setDeleting(true);
    try {
      await apiRequest('DELETE', `/api/recipes/${id}`);
      toast({ title: 'Receta eliminada', description: `"${formData.name}" fue eliminada correctamente.` });
      setLocation('/recipes');
    } catch (err: any) {
      const msg = err?.message || 'No se pudo eliminar la receta.';
      toast({ variant: 'destructive', title: 'Error', description: msg });
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.calories) {
      toast({ variant: 'destructive', title: 'Error', description: 'Por favor completa los campos requeridos.' });
      return;
    }
    if (!Number(formData.protein) || !Number(formData.carbs) || !Number(formData.fat)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Proteínas, carbohidratos y grasas son requeridos y deben ser mayor a 0.' });
      return;
    }

    setLoading(true);
    
    try {
      const imageUrl = await uploadImage();
      if (imageFile && !imageUrl) {
        setLoading(false);
        return;
      }
      await apiRequest('PUT', `/api/recipes/${id}`, {
        name: formData.name,
        description: formData.description,
        calories: Number(formData.calories),
        protein: Number(formData.protein || 0),
        carbs: Number(formData.carbs || 0),
        fat: Number(formData.fat || 0),
        macroType: formData.macroType,
        foodGroupIds: formData.foodGroupIds,
        contraindicatedConditionIds: formData.contraindicatedConditionIds,
        image: (imageUrl ?? formData.image) || undefined,
        tags: formData.tags,
        micronutrients: Object.fromEntries(
          Object.entries(formData.micronutrients).filter(([, v]) => v !== undefined && v !== '' && !isNaN(Number(v))).map(([k, v]) => [k, Number(v)])
        ),
        country: formData.country || null,
        ingredients: formData.ingredients.filter(ing => ing.name.trim() !== ''),
        servingGrams: Number(formData.servingGrams) || 100,
        nutriSource: formData.nutriSource || null,
        dataComplete,
        steps: formData.steps.filter(s => s.trim() !== ''),
        prepTimeMin: formData.prepTimeMin ? Number(formData.prepTimeMin) : null,
        difficulty: formData.difficulty || null,
        batchCookingNotes: formData.batchCookingNotes || null,
        localReplacements: formData.localReplacements.filter(lr => lr.ingredient.trim() !== ''),
        pathologyChecks: formData.pathologyChecks,
        mealSlot: formData.mealSlot || null,
      });

      toast({
        title: "Receta Actualizada",
        description: "Los cambios han sido guardados.",
        className: "bg-primary border-primary text-primary-foreground",
      });
      
      setLocation('/recipes');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar la receta.' });
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando receta...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/recipes')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Recetas
      </Button>

      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">Editar Receta</h2>
        <p className="text-muted-foreground">Modifica los detalles del plato</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <div className="space-y-2">
              <Label>Nombre de la Receta *</Label>
              <Input 
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                placeholder="Ej. Salmón con espárragos"
                className="bg-card border-border"
                required
                data-testid="input-recipe-name"
              />
            </div>
            
            <div className="space-y-2">
              <Label>Descripción Corta</Label>
              <Textarea 
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                placeholder="Breve descripción del plato..."
                className="bg-card border-border resize-none h-20"
                data-testid="textarea-description"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Slot de Comida</Label>
                <Select value={formData.mealSlot || ''} onValueChange={v => setFormData({...formData, mealSlot: v === 'NONE' ? '' : v})}>
                  <SelectTrigger className="bg-card border-border" data-testid="select-meal-slot-trigger">
                    <SelectValue placeholder="Sin slot específico" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Sin slot específico</SelectItem>
                    {MEAL_SLOTS.map(slot => (
                      <SelectItem key={slot} value={slot} data-testid={`option-meal-slot-${slot}`}>
                        {slot.charAt(0).toUpperCase() + slot.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Dificultad</Label>
                <Select value={formData.difficulty || ''} onValueChange={v => setFormData({...formData, difficulty: v === 'NONE' ? '' : v})}>
                  <SelectTrigger className="bg-card border-border" data-testid="select-difficulty-trigger">
                    <SelectValue placeholder="Sin especificar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Sin especificar</SelectItem>
                    {DIFFICULTY_LEVELS.map(level => (
                      <SelectItem key={level} value={level} data-testid={`option-difficulty-${level}`}>
                        {level.charAt(0).toUpperCase() + level.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Tiempo de Preparación (min)</Label>
              <Input
                type="number"
                min="0"
                value={formData.prepTimeMin}
                onChange={e => setFormData({...formData, prepTimeMin: e.target.value})}
                placeholder="Ej. 30"
                className="bg-card border-border"
                data-testid="input-prep-time"
              />
            </div>

            <div className="space-y-2">
              <Label>Tipo de Macros</Label>
              <Select value={formData.macroType} onValueChange={(v: any) => setFormData({...formData, macroType: v})}>
                <SelectTrigger className="bg-card border-border border-primary/50 text-primary">
                  <SelectValue placeholder="Selecciona" />
                </SelectTrigger>
                <SelectContent>
                  {MACRO_TYPES.map(mt => (
                    <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>País</Label>
              <Select value={formData.country || ''} onValueChange={v => setFormData({...formData, country: v === 'NONE' ? '' : v})}>
                <SelectTrigger className="bg-card border-border" data-testid="select-recipe-country">
                  <SelectValue placeholder="Global (todos los países)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Global (todos los países)</SelectItem>
                  {COUNTRY_OPTIONS.filter(c => c.code !== 'GLOBAL').map(c => (
                    <SelectItem key={c.code} value={c.code}>{c.flag} {c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Las recetas sin país se muestran a todos los usuarios.</p>
            </div>

            <div className="space-y-3 pt-2">
              <Label className="flex items-center gap-2">
                <ImageIcon size={16} /> Imagen
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                className="hidden"
                data-testid="input-image-file"
              />
              {imagePreview ? (
                <div className="relative h-40 rounded-xl overflow-hidden border border-border">
                  <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  <div className="absolute top-2 right-2 flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => fileInputRef.current?.click()}
                      data-testid="button-change-image"
                    >
                      Cambiar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={removeImage}
                      data-testid="button-remove-image"
                    >
                      Quitar
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-32 rounded-xl border-2 border-dashed border-border hover:border-primary/50 transition-colors flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-primary"
                  data-testid="button-upload-image"
                >
                  <Upload size={24} />
                  <span className="text-sm">Subir imagen (max 5 MB)</span>
                  <span className="text-xs">JPEG, PNG o WebP</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowUrlFallback(!showUrlFallback)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-toggle-url-fallback"
              >
                <ChevronDown size={12} className={`transition-transform ${showUrlFallback ? 'rotate-180' : ''}`} />
                URL externa (avanzado)
              </button>
              {showUrlFallback && (
                <Input
                  value={formData.image}
                  onChange={e => {
                    setFormData({ ...formData, image: e.target.value });
                    if (e.target.value) {
                      setImageFile(null);
                      setImagePreview(e.target.value);
                    }
                  }}
                  placeholder="https://..."
                  className="bg-card border-border text-sm"
                  data-testid="input-image-url"
                />
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg">Ingredientes</h3>
              <Button type="button" variant="outline" size="sm" className="border-border" onClick={addIngredient} data-testid="btn-add-ingredient">
                <PlusIcon size={14} className="mr-1" /> Agregar
              </Button>
            </div>
            {formData.ingredients.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay ingredientes. Presiona "Agregar" para añadir.</p>
            )}
            {formData.ingredients.map((ing, index) => (
              <div key={index} className="space-y-2 p-3 bg-background/30 rounded-lg border border-border" data-testid={`ingredient-row-${index}`}>
                <div className="flex gap-2 items-end flex-wrap">
                  <div className="flex-1 min-w-[120px] space-y-1">
                    <Label className="text-xs">Nombre</Label>
                    <IngredientAutocomplete
                      value={ing.name}
                      canonicalId={ing.canonicalId}
                      onChange={(name, canonicalId, foodGroup) => {
                        setFormData(prev => ({
                          ...prev,
                          ingredients: prev.ingredients.map((item, i) =>
                            i === index
                              ? { ...item, name, canonicalId, foodGroup: foodGroup || item.foodGroup }
                              : item
                          ),
                        }));
                      }}
                      className="bg-card border-border"
                      data-testid={`input-ingredient-name-${index}`}
                    />
                  </div>
                  <div className="w-20 space-y-1">
                    <Label className="text-xs">Cantidad</Label>
                    <Input
                      type="number"
                      value={ing.quantity || ''}
                      onChange={e => updateIngredient(index, 'quantity', e.target.value)}
                      className="bg-card border-border"
                    />
                  </div>
                  <div className="w-20 space-y-1">
                    <Label className="text-xs">Unidad</Label>
                    <Input
                      value={ing.unit}
                      onChange={e => updateIngredient(index, 'unit', e.target.value)}
                      placeholder="g"
                      className="bg-card border-border"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Disponibilidad</Label>
                    <Select
                      value={ing.availability || 'common'}
                      onValueChange={v => updateIngredient(index, 'availability', v)}
                    >
                      <SelectTrigger className="bg-card border-border w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="common">Común</SelectItem>
                        <SelectItem value="medium">Medio</SelectItem>
                        <SelectItem value="rare">Raro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10" onClick={() => removeIngredient(index)}>
                    <Trash2 size={16} />
                  </Button>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Grupo de Alimento</Label>
                  <Select
                    value={ing.foodGroup || 'NONE'}
                    onValueChange={v => updateIngredient(index, 'foodGroup', v === 'NONE' ? undefined : v)}
                  >
                    <SelectTrigger className="bg-card border-border" data-testid={`select-ingredient-foodgroup-${index}`}>
                      <SelectValue placeholder="Sin clasificar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Sin clasificar</SelectItem>
                      {INGREDIENT_FOOD_GROUPS.map(fg => (
                        <SelectItem key={fg} value={fg}>{fg}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg">Pasos de Preparación</h3>
              <Button type="button" variant="outline" size="sm" className="border-border" onClick={addStep} data-testid="btn-add-step">
                <PlusIcon size={14} className="mr-1" /> Agregar paso
              </Button>
            </div>
            {formData.steps.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay pasos. Presiona "Agregar paso" para añadir.</p>
            )}
            {formData.steps.map((step, index) => (
              <div key={index} className="flex gap-2 items-start" data-testid={`step-row-${index}`}>
                <span className="text-sm text-muted-foreground mt-2 w-6 shrink-0">{index + 1}.</span>
                <Textarea
                  value={step}
                  onChange={e => updateStep(index, e.target.value)}
                  placeholder={`Paso ${index + 1}...`}
                  className="bg-card border-border resize-none h-16 flex-1"
                  data-testid={`input-step-${index}`}
                />
                <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10 mt-1" onClick={() => removeStep(index)}>
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <h3 className="font-semibold text-lg">Notas de Batch Cooking</h3>
            <Textarea
              value={formData.batchCookingNotes}
              onChange={e => setFormData({...formData, batchCookingNotes: e.target.value})}
              placeholder="Notas para preparación en lote, conservación, etc."
              className="bg-card border-border resize-none h-24"
              data-testid="textarea-batch-cooking-notes"
            />
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg">Reemplazos Locales</h3>
              <Button type="button" variant="outline" size="sm" className="border-border" onClick={addLocalReplacement} data-testid="btn-add-local-replacement">
                <PlusIcon size={14} className="mr-1" /> Agregar
              </Button>
            </div>
            {formData.localReplacements.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay reemplazos locales definidos.</p>
            )}
            {formData.localReplacements.map((lr, index) => (
              <div key={index} className="flex gap-2 items-end flex-wrap" data-testid={`local-replacement-row-${index}`}>
                <div className="flex-1 min-w-[100px] space-y-1">
                  <Label className="text-xs">Ingrediente original</Label>
                  <Input
                    value={lr.ingredient}
                    onChange={e => updateLocalReplacement(index, 'ingredient', e.target.value)}
                    placeholder="Ej. Aguacate"
                    className="bg-card border-border"
                  />
                </div>
                <div className="flex-1 min-w-[100px] space-y-1">
                  <Label className="text-xs">Reemplazo</Label>
                  <Input
                    value={lr.replacement}
                    onChange={e => updateLocalReplacement(index, 'replacement', e.target.value)}
                    placeholder="Ej. Palta"
                    className="bg-card border-border"
                  />
                </div>
                <div className="w-36 space-y-1">
                  <Label className="text-xs">País</Label>
                  <Select
                    value={lr.country || ''}
                    onValueChange={v => updateLocalReplacement(index, 'country', v)}
                  >
                    <SelectTrigger className="bg-card border-border">
                      <SelectValue placeholder="País" />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRY_OPTIONS.filter(c => c.code !== 'GLOBAL').map(c => (
                        <SelectItem key={c.code} value={c.code}>{c.flag} {c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10" onClick={() => removeLocalReplacement(index)}>
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-lg">Macronutrientes</h3>
              {!dataComplete && (
                <Badge variant="outline" className="text-yellow-500 border-yellow-500/50 gap-1" data-testid="badge-datos-estimados">
                  <AlertTriangle size={12} /> Datos estimados
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Porción base (g) *</Label>
                <Input 
                  type="number" 
                  value={formData.servingGrams}
                  onChange={e => setFormData({...formData, servingGrams: e.target.value})}
                  className="bg-card border-border"
                  min="1"
                  data-testid="input-serving-grams"
                />
              </div>
              <div className="space-y-2">
                <Label>Fuente nutricional (ej: USDA)</Label>
                <Input 
                  value={formData.nutriSource}
                  onChange={e => setFormData({...formData, nutriSource: e.target.value})}
                  placeholder="Ej. USDA, tabla local"
                  className="bg-card border-border"
                  data-testid="input-nutri-source"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground" data-testid="text-serving-hint">
              Los valores nutricionales corresponden a {formData.servingGrams || 100}g
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Calorías (kcal) *</Label>
                <Input 
                  type="number" 
                  value={formData.calories}
                  onChange={e => setFormData({...formData, calories: e.target.value})}
                  className="bg-card border-border"
                  required
                  data-testid="input-calories"
                />
              </div>
              <div className="space-y-2">
                <Label>Proteínas (g) *</Label>
                <Input 
                  type="number" 
                  value={formData.protein}
                  onChange={e => setFormData({...formData, protein: e.target.value})}
                  className="bg-card border-border"
                  data-testid="input-protein"
                />
              </div>
              <div className="space-y-2">
                <Label>Carbohidratos (g) *</Label>
                <Input 
                  type="number" 
                  value={formData.carbs}
                  onChange={e => setFormData({...formData, carbs: e.target.value})}
                  className="bg-card border-border"
                  data-testid="input-carbs"
                />
              </div>
              <div className="space-y-2">
                <Label>Grasas (g) *</Label>
                <Input 
                  type="number" 
                  value={formData.fat}
                  onChange={e => setFormData({...formData, fat: e.target.value})}
                  className="bg-card border-border"
                  data-testid="input-fat"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="data-complete-edit"
                checked={dataComplete}
                disabled
                className=""
                data-testid="checkbox-data-complete"
              />
              <Label htmlFor="data-complete-edit" className="font-normal text-sm text-muted-foreground">
                Datos completos (se activa automáticamente cuando todos los macros son &gt; 0)
              </Label>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-4">
            <h3 className="font-semibold text-lg mb-2">Micronutrientes</h3>
            <div className="grid grid-cols-2 gap-4">
              {MICRONUTRIENT_KEYS.map(key => (
                <div key={key} className="space-y-2">
                  <Label>{MICRONUTRIENT_LABELS[key].label} ({MICRONUTRIENT_LABELS[key].unit})</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.18"
                    value={formData.micronutrients[key] ?? ''}
                    onChange={e => {
                      const raw = e.target.value.replace(',', '.');
                      if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                        setFormData(prev => ({
                          ...prev,
                          micronutrients: { ...prev.micronutrients, [key]: raw },
                        }));
                      }
                    }}
                    className="bg-card border-border"
                    data-testid={`input-micro-${key}`}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-6">
            <div className="space-y-3">
              <Label className="text-base font-semibold">Grupos de Alimentos</Label>
              <div className="space-y-2 p-4 bg-background/30 rounded-xl border border-border">
                {foodGroups.map(group => (
                  <div key={group.id} className="flex items-center space-x-2">
                    <Checkbox 
                      id={`fg-${group.id}`} 
                      checked={formData.foodGroupIds.includes(group.id)}
                      onCheckedChange={() => toggleArrayItem('foodGroupIds', group.id)}
                      className=""
                    />
                    <Label htmlFor={`fg-${group.id}`} className="font-normal cursor-pointer text-sm">
                      {group.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-base font-semibold text-destructive">Contraindicaciones</Label>
              <p className="text-xs text-muted-foreground -mt-2 mb-2">Marca las características y patologías para las cuales esta receta aplica o NO debe ser recetada.</p>
              <div className="space-y-2 p-4 bg-destructive/10 rounded-xl border border-destructive/20">
                {RECIPE_TAG_KEYS.map(key => (
                  <div key={key} className="flex items-center space-x-2">
                    <Checkbox
                      id={`tag-${key}`}
                      checked={!!(formData.tags as any)?.[key]}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        tags: { ...prev.tags, [key]: !!checked },
                      }))}
                      className=""
                      data-testid={`checkbox-tag-${key}`}
                    />
                    <Label htmlFor={`tag-${key}`} className="font-normal cursor-pointer text-sm">
                      {RECIPE_TAG_LABELS[key]}
                    </Label>
                  </div>
                ))}
                <div className="border-t border-border my-2 pt-2" />
                <p className="text-xs text-muted-foreground mb-1">Patologías contraindicadas:</p>
                {conditions.map(condition => (
                  <div key={condition.id} className="flex items-center space-x-2">
                    <Checkbox 
                      id={`c-${condition.id}`} 
                      checked={formData.contraindicatedConditionIds.includes(condition.id)}
                      onCheckedChange={() => toggleArrayItem('contraindicatedConditionIds', condition.id)}
                      className=""
                    />
                    <Label htmlFor={`c-${condition.id}`} className="font-normal cursor-pointer text-sm text-destructive-foreground">
                      No apta para {condition.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-base font-semibold text-orange-400">Checks de Patología</Label>
              <p className="text-xs text-muted-foreground -mt-2 mb-2">Indica si esta receta NO es apta para las siguientes patologías.</p>
              <div className="space-y-2 p-4 bg-orange-500/10 rounded-xl border border-orange-500/20">
                {PATHOLOGY_CHECK_KEYS.map(key => (
                  <div key={key} className="flex items-center space-x-2">
                    <Checkbox
                      id={`pc-${key}`}
                      checked={!!(formData.pathologyChecks as any)?.[key]}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        pathologyChecks: { ...prev.pathologyChecks, [key]: !!checked },
                      }))}
                      className=""
                      data-testid={`checkbox-pathology-${key}`}
                    />
                    <Label htmlFor={`pc-${key}`} className="font-normal cursor-pointer text-sm">
                      {PATHOLOGY_CHECK_LABELS[key]}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button 
            type="button"
            variant="outline"
            disabled={deleting || loading}
            className="h-14 rounded-xl text-lg font-semibold border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
            onClick={handleDelete}
            data-testid="btn-delete-recipe"
          >
            {deleting ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <TrashIcon className="mr-2 h-5 w-5" />
            )}
            Borrar
          </Button>
          <Button 
            type="submit" 
            disabled={loading || uploading}
            className="flex-1 h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
            data-testid="btn-save-recipe"
          >
            {uploading ? (
              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Subiendo imagen...</>
            ) : loading ? (
              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Guardando...</>
            ) : (
              <><Save className="mr-2 h-5 w-5" /> Guardar Cambios</>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
