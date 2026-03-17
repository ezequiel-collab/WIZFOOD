import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Search, Filter, Edit2, Loader2, Upload, Copy, Globe, User, Download, Trash2, UtensilsCrossed, ImageIcon } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { RECIPE_TAG_LABELS, type RecipeTags, COUNTRY_OPTIONS, getCountryFlag, getMacroTypeLabel } from '@shared/schema';
import { BatchImageUploadModal } from '@/components/batch-image-upload';
import { InlineImageUpload } from '@/components/inline-image-upload';

interface Condition {
  id: string;
  name: string;
}

interface Recipe {
  id: string;
  name: string;
  description: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  macroType: string;
  image?: string;
  foodGroupIds: string[];
  contraindicatedConditionIds: string[];
  tags?: RecipeTags;
  country?: string | null;
  ingredients?: { name: string; quantity: number; unit: string; availability?: string }[];
  isGlobal?: boolean;
  ownerNutritionistId?: string | null;
  createdByRole?: string | null;
}

type OwnerFilter = 'ALL' | 'MINE' | 'GLOBAL';

export default function RecipesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [showBatchUpload, setShowBatchUpload] = useState(false);
  const [cloneDialog, setCloneDialog] = useState<{ open: boolean; recipe: Recipe | null; country: string; copyImage: boolean }>({ open: false, recipe: null, country: '', copyImage: true });

  const handleImageUpdated = (recipeId: string, objectPath: string) => {
    setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, image: objectPath } : r));
  };

  const [, setLocation] = useLocation();

  const isB2B = user?.role === 'B2B';
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [recipesRes, conditionsRes, profileRes] = await Promise.all([
          apiRequest('GET', '/api/recipes'),
          apiRequest('GET', '/api/conditions'),
          apiRequest('GET', '/api/profile').catch(() => null),
        ]);
        const recipesData = await recipesRes.json();
        const conditionsData = await conditionsRes.json();
        setRecipes(recipesData);
        setConditions(conditionsData);
        if (profileRes) {
          const profileData = await profileRes.json();
          if (profileData?.country && profileData.country !== 'GLOBAL') {
            setCountryFilter(profileData.country);
          }
        }
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las recetas.' });
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const [deleting, setDeleting] = useState<string | null>(null);

  const handleDelete = async (recipe: Recipe) => {
    const confirmed = window.confirm(`¿Eliminar "${recipe.name}"?\n\nEsta acción no se puede deshacer.`);
    if (!confirmed) return;
    setDeleting(recipe.id);
    try {
      await apiRequest('DELETE', `/api/recipes/${recipe.id}`);
      setRecipes(prev => prev.filter(r => r.id !== recipe.id));
      toast({ title: 'Receta eliminada', description: `"${recipe.name}" fue eliminada correctamente.` });
    } catch (err: any) {
      const msg = err?.message || 'No se pudo eliminar la receta.';
      toast({ variant: 'destructive', title: 'Error', description: msg });
    } finally {
      setDeleting(null);
    }
  };

  const handleDuplicate = (recipe: Recipe) => {
    if (isAdmin) {
      setCloneDialog({ open: true, recipe, country: recipe.country || 'GLOBAL', copyImage: true });
    } else {
      executeDuplicate(recipe.id);
    }
  };

  const executeDuplicate = async (recipeId: string, country?: string, copyImage?: boolean) => {
    setDuplicating(recipeId);
    try {
      const body: Record<string, any> = {};
      if (country) body.country = country;
      if (copyImage !== undefined) body.copyImage = copyImage;
      const res = await apiRequest('POST', `/api/recipes/${recipeId}/duplicate`, body);
      const copy = await res.json();
      setRecipes(prev => [copy, ...prev]);
      const countryOpt = COUNTRY_OPTIONS.find(c => c.code === (copy.country || 'GLOBAL'));
      const countryLabel = countryOpt ? `${countryOpt.flag} ${countryOpt.label}` : '';
      toast({ title: 'Receta clonada', description: `"${copy.name}" creada${countryLabel ? ` para ${countryLabel}` : ''}.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo duplicar la receta.' });
    } finally {
      setDuplicating(null);
      setCloneDialog({ open: false, recipe: null, country: '', copyImage: true });
    }
  };

  const filtered = recipes.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(search.toLowerCase());
    const matchesCountry = countryFilter === 'ALL' || 
      (countryFilter === 'GLOBAL' ? (!r.country || r.country === 'GLOBAL') : r.country === countryFilter);
    const matchesOwner = ownerFilter === 'ALL' ||
      (ownerFilter === 'MINE' ? !r.isGlobal && r.ownerNutritionistId === user?.id : r.isGlobal);
    return matchesSearch && matchesCountry && matchesOwner;
  });

  const myCount = recipes.filter(r => !r.isGlobal && r.ownerNutritionistId === user?.id).length;
  const globalCount = recipes.filter(r => r.isGlobal).length;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando recetas...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-3">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Recetas</h2>
          <p className="text-muted-foreground">Base de datos nutricional</p>
        </div>
        {(isB2B || isAdmin) && (
          <div className="flex gap-2 flex-wrap">
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full border-zinc-700"
                onClick={() => {
                  const token = localStorage.getItem('wizfood_token');
                  const url = `/api/recipes/export-csv?owner=ALL&country=ALL`;
                  fetch(url, { headers: { Authorization: `Bearer ${token}` } })
                    .then(r => {
                      if (!r.ok) throw new Error('Error al exportar');
                      return r.blob();
                    })
                    .then(blob => {
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(blob);
                      a.download = `wizfood_recetas_backup_${new Date().toISOString().slice(0, 10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(a.href);
                    })
                    .catch(() => toast({ title: 'Error al exportar recetas', variant: 'destructive' }));
                }}
                data-testid="button-export-csv"
              >
                <Download size={16} className="mr-1" /> Backup
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="rounded-full border-zinc-700"
              onClick={() => setShowBatchUpload(true)}
              data-testid="button-batch-images"
            >
              <ImageIcon size={16} className="mr-1" /> Imágenes
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-full border-zinc-700"
              onClick={() => setLocation('/recipes/import')}
              data-testid="button-import-csv"
            >
              <Upload size={16} className="mr-1" /> CSV
            </Button>
            <Button 
              size="sm" 
              className="rounded-full bg-primary text-primary-foreground"
              onClick={() => setLocation('/recipes/new')}
              data-testid="button-new-recipe"
            >
              <Plus size={16} className="mr-1" /> Nueva
            </Button>
          </div>
        )}
      </div>

      {(isB2B || isAdmin) && (
        <div className="flex gap-2" data-testid="owner-filter-tabs">
          <Badge 
            className={`cursor-pointer shrink-0 ${ownerFilter === 'ALL' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
            onClick={() => setOwnerFilter('ALL')}
            data-testid="filter-owner-all"
          >
            Todas ({recipes.length})
          </Badge>
          {isB2B && (
            <Badge 
              className={`cursor-pointer shrink-0 ${ownerFilter === 'MINE' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
              onClick={() => setOwnerFilter('MINE')}
              data-testid="filter-owner-mine"
            >
              <User size={12} className="mr-1" /> Mis recetas ({myCount})
            </Badge>
          )}
          <Badge 
            className={`cursor-pointer shrink-0 ${ownerFilter === 'GLOBAL' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
            onClick={() => setOwnerFilter('GLOBAL')}
            data-testid="filter-owner-global"
          >
            <Globe size={12} className="mr-1" /> Globales ({globalCount})
          </Badge>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <Input 
            placeholder="Buscar recetas..." 
            className="pl-10 bg-card border-border rounded-xl"
            value={search}
            onChange={e => setSearch(e.target.value)}
            data-testid="input-search-recipes"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 lg:pb-0 -mx-1 px-1 scrollbar-hide flex-1">
        <Badge 
          className={`cursor-pointer shrink-0 ${countryFilter === 'ALL' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
          onClick={() => setCountryFilter('ALL')}
          data-testid="filter-country-all"
        >
          Todos
        </Badge>
        <Badge 
          className={`cursor-pointer shrink-0 ${countryFilter === 'GLOBAL' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
          onClick={() => setCountryFilter('GLOBAL')}
          data-testid="filter-country-global"
        >
          Global
        </Badge>
        {COUNTRY_OPTIONS.filter(c => c.code !== 'GLOBAL').map(c => (
          <Badge 
            key={c.code}
            className={`cursor-pointer shrink-0 ${countryFilter === c.code ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'} border-none`}
            onClick={() => setCountryFilter(c.code)}
            data-testid={`filter-country-${c.code.toLowerCase()}`}
          >
            {c.flag} {c.label}
          </Badge>
        ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map(recipe => {
          const isOwned = !recipe.isGlobal && recipe.ownerNutritionistId === user?.id;
          const isAdminEditable = isAdmin && (recipe.isGlobal || isOwned || (!recipe.ownerNutritionistId));
          const canEdit = isAdminEditable || isOwned;
          const showDuplicate = (isB2B && recipe.isGlobal) || isAdmin;

          return (
            <Card key={recipe.id} className="bg-card border border-border hover-elevate overflow-hidden cursor-pointer" data-testid={`card-recipe-${recipe.id}`}>
              <RecipeCardImage recipe={recipe} />
              <CardContent className="p-4">
                {!recipe.image && (
                  <div className="mb-2 flex gap-1">
                    <Badge variant="secondary" className="bg-secondary/20 text-secondary border-none">
                      {getMacroTypeLabel(recipe.macroType)}
                    </Badge>
                    {recipe.isGlobal && (
                      <Badge className="bg-primary/10 text-muted-foreground border-none text-[10px]">
                        <Globe size={10} className="mr-0.5" /> Global
                      </Badge>
                    )}
                  </div>
                )}
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-lg leading-tight mb-1">{recipe.name}</h3>
                  <div className="flex gap-1 -mt-1 -mr-2">
                    {showDuplicate && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicate(recipe);
                        }}
                        disabled={duplicating === recipe.id}
                        data-testid={`button-duplicate-recipe-${recipe.id}`}
                        title={isAdmin ? "Clonar a otro país" : "Duplicar y personalizar"}
                      >
                        {duplicating === recipe.id ? <Loader2 size={16} className="animate-spin" /> : <Copy size={16} />}
                      </Button>
                    )}
                    {canEdit && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(recipe);
                        }}
                        disabled={deleting === recipe.id}
                        data-testid={`button-delete-recipe-${recipe.id}`}
                        title="Eliminar receta"
                      >
                        {deleting === recipe.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                      </Button>
                    )}
                    {canEdit && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocation(`/recipes/${recipe.id}/edit`);
                        }}
                        data-testid={`button-edit-recipe-${recipe.id}`}
                      >
                        <Edit2 size={16} />
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mb-3 line-clamp-1">{recipe.description}</p>
                
                <div className="flex gap-4 text-xs font-medium items-center">
                  <div className="text-primary">{recipe.calories} kcal</div>
                  <div className="text-muted-foreground">P: {recipe.protein}g</div>
                  <div className="text-muted-foreground">C: {recipe.carbs}g</div>
                  <div className="text-muted-foreground">G: {recipe.fat}g</div>
                  {canEdit && (
                    <span className="ml-auto" onClick={e => e.stopPropagation()}>
                      <InlineImageUpload
                        recipeId={recipe.id}
                        recipeName={recipe.name}
                        hasImage={!!recipe.image}
                        onImageUpdated={handleImageUpdated}
                      />
                    </span>
                  )}
                  {!canEdit && recipe.country && recipe.country !== 'GLOBAL' && (
                    <span className="ml-auto text-sm">{getCountryFlag(recipe.country)}</span>
                  )}
                </div>

                {(recipe.tags && Object.entries(recipe.tags).some(([, v]) => v)) || recipe.ingredients?.some((ing: any) => ing.availability === 'rare') ? (
                  <div className="mt-2 flex gap-1 flex-wrap">
                    {recipe.tags && Object.entries(recipe.tags).filter(([k, v]) => v && !['pork','redMeat','legumes','spicy','isKosher'].includes(k)).map(([key]) => (
                      <Badge key={key} className="text-[10px] py-0 px-1 bg-orange-500/20 text-orange-400 border-none">
                        {RECIPE_TAG_LABELS[key as keyof typeof RECIPE_TAG_LABELS]}
                      </Badge>
                    ))}
                    {recipe.tags?.pork && (
                      <Badge className="text-[10px] py-0 px-1 bg-red-500/20 text-red-400 border-none">Cerdo</Badge>
                    )}
                    {recipe.tags?.redMeat && (
                      <Badge className="text-[10px] py-0 px-1 bg-red-500/20 text-red-400 border-none">Carne roja</Badge>
                    )}
                    {recipe.tags?.legumes && (
                      <Badge className="text-[10px] py-0 px-1 bg-green-500/20 text-green-400 border-none">Legumbres</Badge>
                    )}
                    {recipe.tags?.spicy && (
                      <Badge className="text-[10px] py-0 px-1 bg-orange-600/20 text-orange-500 border-none">Picante</Badge>
                    )}
                    {recipe.tags?.isKosher && (
                      <Badge className="text-[10px] py-0 px-1 bg-primary/10 text-primary border-none">Kosher</Badge>
                    )}
                    {recipe.ingredients?.some((ing: any) => ing.availability === 'rare') && (
                      <Badge className="text-[10px] py-0 px-1 bg-amber-500/20 text-amber-400 border-none">
                        Ingredientes raros
                      </Badge>
                    )}
                  </div>
                ) : null}
                {(isB2B || isAdmin) && recipe.contraindicatedConditionIds.length > 0 && (
                  <div className="mt-1 flex gap-1 flex-wrap">
                    {recipe.contraindicatedConditionIds.map(id => (
                      <Badge key={id} variant="destructive" className="text-[10px] py-0 px-1 bg-destructive/20 text-destructive border-none">
                        No en {conditions.find(c => c.id === id)?.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <div className="text-center py-12 text-muted-foreground col-span-full">
            No se encontraron recetas.
          </div>
        )}
      </div>

      {showBatchUpload && (
        <BatchImageUploadModal
          recipes={recipes.map(r => ({ id: r.id, name: r.name, image: r.image }))}
          onClose={() => setShowBatchUpload(false)}
          onImageUpdated={handleImageUpdated}
        />
      )}

      <Dialog open={cloneDialog.open} onOpenChange={(open) => !open && setCloneDialog(prev => ({ ...prev, open: false }))}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle>Clonar receta a otro país</DialogTitle>
          </DialogHeader>
          {cloneDialog.recipe && (
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Receta original:</p>
                <p className="font-semibold">{cloneDialog.recipe.name}</p>
                <p className="text-xs text-muted-foreground">
                  País actual: {getCountryFlag(cloneDialog.recipe.country)} {COUNTRY_OPTIONS.find(c => c.code === (cloneDialog.recipe?.country || 'GLOBAL'))?.label || 'Global'}
                </p>
              </div>

              <div>
                <Label className="text-sm mb-2 block">País destino</Label>
                <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {COUNTRY_OPTIONS.map(c => (
                    <button
                      key={c.code}
                      type="button"
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs border transition-colors ${
                        cloneDialog.country === c.code
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/40'
                      }`}
                      onClick={() => setCloneDialog(prev => ({ ...prev, country: c.code }))}
                      data-testid={`clone-country-${c.code.toLowerCase()}`}
                    >
                      <span>{c.flag}</span>
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {cloneDialog.recipe.image && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="copyImage"
                    checked={cloneDialog.copyImage}
                    onCheckedChange={(checked) => setCloneDialog(prev => ({ ...prev, copyImage: !!checked }))}
                    data-testid="checkbox-copy-image"
                  />
                  <Label htmlFor="copyImage" className="text-sm cursor-pointer">Copiar imagen de la receta</Label>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                Se creará una copia independiente. Podés editarla luego para ajustar ingredientes y terminología local.
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="rounded-xl border-border"
              onClick={() => setCloneDialog(prev => ({ ...prev, open: false }))}
              data-testid="button-cancel-clone"
            >
              Cancelar
            </Button>
            <Button
              className="rounded-xl"
              disabled={!cloneDialog.country || duplicating !== null}
              onClick={() => cloneDialog.recipe && executeDuplicate(cloneDialog.recipe.id, cloneDialog.country, cloneDialog.copyImage)}
              data-testid="button-confirm-clone"
            >
              {duplicating ? <Loader2 size={16} className="animate-spin mr-2" /> : <Copy size={16} className="mr-2" />}
              Clonar receta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecipeCardImage({ recipe }: { recipe: any }) {
  const [failed, setFailed] = useState(false);

  if (!recipe.image || failed) return null;

  return (
    <div className="h-32 w-full relative">
      <img
        src={recipe.image}
        alt={recipe.name}
        className="w-full h-full object-cover"
        onError={() => setFailed(true)}
        data-testid={`img-recipe-card-${recipe.id}`}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-background/90 to-transparent" />
      <div className="absolute bottom-2 left-4 flex gap-1">
        <Badge variant="secondary" className="bg-secondary/80 text-white backdrop-blur-sm border-none">
          {getMacroTypeLabel(recipe.macroType)}
        </Badge>
        {recipe.isGlobal && (
          <Badge className="bg-primary/10 text-muted-foreground backdrop-blur-sm border-none text-[10px]">
            <Globe size={10} className="mr-0.5" /> Global
          </Badge>
        )}
      </div>
    </div>
  );
}
