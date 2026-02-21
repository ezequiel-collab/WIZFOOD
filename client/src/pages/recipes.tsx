import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Filter, Edit2 } from 'lucide-react';
import { MOCK_RECIPES, MOCK_FOOD_GROUPS, MOCK_CONDITIONS, Recipe } from '@/lib/mock-data';

export default function RecipesPage() {
  const { user } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [search, setSearch] = useState('');

  const [, setLocation] = useLocation();

  useEffect(() => {
    const saved = localStorage.getItem('wizfood_recipes');
    if (saved) {
      setRecipes(JSON.parse(saved));
    } else {
      setRecipes(MOCK_RECIPES);
      localStorage.setItem('wizfood_recipes', JSON.stringify(MOCK_RECIPES));
    }
  }, []);

  const filtered = recipes.filter(r => r.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Recetas</h2>
          <p className="text-muted-foreground">Base de datos nutricional</p>
        </div>
        {user?.role === 'B2B' && (
          <Button 
            size="sm" 
            className="rounded-full bg-primary text-primary-foreground neon-glow"
            onClick={() => setLocation('/recipes/new')}
          >
            <Plus size={16} className="mr-1" /> Nueva
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <Input 
            placeholder="Buscar recetas..." 
            className="pl-10 bg-background/50 border-white/10 rounded-xl"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Button variant="outline" className="border-white/10 bg-background/50 rounded-xl px-3">
          <Filter size={18} />
        </Button>
      </div>

      <div className="space-y-4">
        {filtered.map(recipe => (
          <Card key={recipe.id} className="glass-card border-none hover-elevate overflow-hidden cursor-pointer">
            {recipe.image && (
              <div className="h-32 w-full relative">
                <img src={recipe.image} alt={recipe.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-background/90 to-transparent" />
                <div className="absolute bottom-2 left-4">
                  <Badge variant="secondary" className="bg-secondary/80 text-white backdrop-blur-sm border-none">
                    {recipe.macroType}
                  </Badge>
                </div>
              </div>
            )}
            <CardContent className="p-4">
              {!recipe.image && (
                <div className="mb-2">
                  <Badge variant="secondary" className="bg-secondary/20 text-secondary border-none">
                    {recipe.macroType}
                  </Badge>
                </div>
              )}
              <div className="flex justify-between items-start">
                <h3 className="font-bold text-lg leading-tight mb-1">{recipe.name}</h3>
                {user?.role === 'B2B' && (
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 -mt-1 -mr-2"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLocation(`/recipes/${recipe.id}/edit`);
                    }}
                  >
                    <Edit2 size={16} />
                  </Button>
                )}
              </div>
              <p className="text-sm text-muted-foreground mb-3 line-clamp-1">{recipe.description}</p>
              
              <div className="flex gap-4 text-xs font-medium">
                <div className="text-primary">{recipe.macros.calories} kcal</div>
                <div className="text-white/60">P: {recipe.macros.protein}g</div>
                <div className="text-white/60">C: {recipe.macros.carbs}g</div>
                <div className="text-white/60">G: {recipe.macros.fat}g</div>
              </div>

              {user?.role === 'B2B' && recipe.contraindicatedConditionIds.length > 0 && (
                <div className="mt-3 flex gap-1 flex-wrap">
                  {recipe.contraindicatedConditionIds.map(id => (
                    <Badge key={id} variant="destructive" className="text-[10px] py-0 px-1 bg-destructive/20 text-destructive border-none">
                      No en {MOCK_CONDITIONS.find(c => c.id === id)?.name}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            No se encontraron recetas.
          </div>
        )}
      </div>
    </div>
  );
}
