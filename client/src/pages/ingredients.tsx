import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Search, Loader2, ChefHat, ChevronDown, ChevronUp } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { getMacroTypeLabel } from '@shared/schema';

interface IngredientEntry {
  id: string;
  canonicalName: string;
  aliases: string[];
  country: string | null;
  foodGroup: string | null;
  isGlobal: boolean;
  recipeCount: number;
}

interface RecipeSummary {
  id: string;
  name: string;
  calories: number;
  macroType: string;
  country: string | null;
}

export default function IngredientsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [ingredients, setIngredients] = useState<IngredientEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [recipesMap, setRecipesMap] = useState<Record<string, RecipeSummary[]>>({});
  const [loadingRecipes, setLoadingRecipes] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await apiRequest('GET', '/api/ingredients?withCount=true');
        const data = await res.json();
        setIngredients(data);
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los ingredientes.' });
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleToggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!recipesMap[id]) {
      setLoadingRecipes(id);
      try {
        const res = await apiRequest('GET', `/api/ingredients/${id}/recipes`);
        const data = await res.json();
        setRecipesMap(prev => ({ ...prev, [id]: data }));
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las recetas.' });
      } finally {
        setLoadingRecipes(null);
      }
    }
  };

  const filtered = ingredients.filter(ing => {
    const q = search.toLowerCase();
    if (!q) return true;
    if (ing.canonicalName.toLowerCase().includes(q)) return true;
    if (ing.aliases?.some(a => a.toLowerCase().includes(q))) return true;
    return false;
  });

  const withRecipes = filtered.filter(ing => ing.recipeCount > 0);
  const withoutRecipes = filtered.filter(ing => ing.recipeCount === 0);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando ingredientes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24" data-testid="ingredients-page">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/recipes')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Recetas
      </Button>

      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">Ingredientes</h2>
        <p className="text-muted-foreground">{ingredients.length} ingredientes únicos en el catálogo</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Buscar ingrediente..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="pl-9 bg-card border-border"
          data-testid="input-search-ingredients"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2">
        {withRecipes.map(ing => (
          <Card
            key={ing.id}
            className={`bg-card border border-border cursor-pointer transition-colors ${expandedId === ing.id ? 'border-primary/50' : 'hover:border-primary/30'}`}
            onClick={() => handleToggleExpand(ing.id)}
            data-testid={`ingredient-card-${ing.id}`}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white truncate">{ing.canonicalName}</h3>
                    {ing.aliases && ing.aliases.length > 0 && (
                      <p className="text-xs text-muted-foreground truncate">
                        {ing.aliases.slice(0, 3).join(', ')}{ing.aliases.length > 3 ? ` +${ing.aliases.length - 3}` : ''}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {ing.foodGroup && (
                    <Badge className="text-[10px] bg-muted text-muted-foreground border-none hidden sm:inline-flex">
                      {ing.foodGroup}
                    </Badge>
                  )}
                  <Badge className="text-[10px] bg-primary/20 text-primary border-none">
                    <ChefHat size={10} className="mr-0.5" /> {ing.recipeCount}
                  </Badge>
                  {expandedId === ing.id ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
                </div>
              </div>

              {expandedId === ing.id && (
                <div className="mt-3 pt-3 border-t border-border space-y-2">
                  {ing.aliases && ing.aliases.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {ing.aliases.map((a, i) => (
                        <Badge key={i} className="text-[10px] bg-zinc-800 text-zinc-400 border-none">{a}</Badge>
                      ))}
                    </div>
                  )}
                  {loadingRecipes === ing.id ? (
                    <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                      <Loader2 size={14} className="animate-spin" /> Cargando recetas...
                    </div>
                  ) : recipesMap[ing.id] && recipesMap[ing.id].length > 0 ? (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Recetas con este ingrediente:</p>
                      {recipesMap[ing.id].map(r => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between py-1.5 px-2 rounded bg-muted/50 hover:bg-muted cursor-pointer"
                          onClick={e => { e.stopPropagation(); setLocation(`/recipes/${r.id}/edit`); }}
                          data-testid={`recipe-link-${r.id}`}
                        >
                          <span className="text-sm text-white truncate">{r.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs text-primary">{r.calories} kcal</span>
                            <Badge className="text-[9px] bg-secondary/20 text-secondary border-none">{getMacroTypeLabel(r.macroType)}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-1">Sin recetas asociadas</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {withoutRecipes.length > 0 && withRecipes.length > 0 && (
          <div className="pt-4 col-span-full">
            <p className="text-xs text-muted-foreground mb-2">{withoutRecipes.length} ingredientes sin recetas asociadas</p>
          </div>
        )}

        {withoutRecipes.map(ing => (
          <Card key={ing.id} className="bg-card border border-border/50 opacity-60" data-testid={`ingredient-card-${ing.id}`}>
            <CardContent className="p-3 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{ing.canonicalName}</span>
              {ing.aliases && ing.aliases.length > 0 && (
                <span className="text-[10px] text-muted-foreground">{ing.aliases.length} alias</span>
              )}
            </CardContent>
          </Card>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-12 text-muted-foreground col-span-full">
            No se encontraron ingredientes.
          </div>
        )}
      </div>
    </div>
  );
}
