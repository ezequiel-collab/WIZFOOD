import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, ShoppingCart, Copy, Check, ChevronDown, ChevronUp, CalendarClock, Package, AlertTriangle, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { trackEvent } from '@/lib/analytics';

interface ShoppingItem {
  key: string;
  name: string;
  totalWeekQty: number;
  remainingQty: number;
  totalDisplay: string;
  remainingDisplay: string;
  unit: string;
  recipes: string[];
  foodGroup: string;
  checked: boolean;
}

interface ShoppingCategory {
  name: string;
  items: ShoppingItem[];
}

const CATEGORY_ICONS: Record<string, string> = {
  'Proteínas Magras': '🥩',
  'Carbohidratos Complejos': '🌾',
  'Verduras Fibrosas': '🥬',
  'Grasas Saludables': '🥑',
  'Lácteos': '🥛',
  'Frutas': '🍎',
  'Otros': '📦',
};

export default function ShoppingListPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [categories, setCategories] = useState<ShoppingCategory[]>([]);
  const [allItems, setAllItems] = useState<ShoppingItem[]>([]);
  const [planId, setPlanId] = useState('');
  const [planName, setPlanName] = useState('');
  const [planCreatedAt, setPlanCreatedAt] = useState('');
  const [daysCovered, setDaysCovered] = useState(0);
  const [percentConsumed, setPercentConsumed] = useState(0);
  const [weeklyReminderDue, setWeeklyReminderDue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [noActivePlan, setNoActivePlan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [expandedRecipes, setExpandedRecipes] = useState<Set<string>>(new Set());
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchList();
  }, []);

  const fetchList = async () => {
    setLoading(true);
    setError(null);
    setNoActivePlan(false);
    try {
      const res = await apiRequest('GET', '/api/shopping-list');
      const data = await res.json();
      setCategories(data.categories || []);
      setAllItems(data.items || []);
      setPlanId(data.planId || '');
      setPlanName(data.planName || '');
      setPlanCreatedAt(data.planCreatedAt || '');
      setDaysCovered(data.daysCovered || 0);
      setPercentConsumed(data.summary?.percentConsumed || 0);
      setWeeklyReminderDue(data.weeklyReminderDue || false);
    } catch (err: any) {
      let errorData: any = null;
      try { errorData = JSON.parse(err?.message || '{}'); } catch {}
      if (errorData?.errorCode === 'NO_ACTIVE_PLAN') {
        setNoActivePlan(true);
      } else {
        setError('No se pudo cargar la lista de compras');
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = async (itemKey: string, currentChecked: boolean) => {
    setCategories(prev => prev.map(cat => ({
      ...cat,
      items: cat.items.map(i => i.key === itemKey ? { ...i, checked: !currentChecked } : i),
    })));
    setAllItems(prev => prev.map(i => i.key === itemKey ? { ...i, checked: !currentChecked } : i));

    try {
      await apiRequest('PUT', '/api/shopping-list/toggle', {
        itemKey,
        checked: !currentChecked,
      });
    } catch {
      setCategories(prev => prev.map(cat => ({
        ...cat,
        items: cat.items.map(i => i.key === itemKey ? { ...i, checked: currentChecked } : i),
      })));
      setAllItems(prev => prev.map(i => i.key === itemKey ? { ...i, checked: currentChecked } : i));
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar' });
    }
  };

  const toggleRecipeExpand = (key: string) => {
    setExpandedRecipes(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleCategoryCollapse = (name: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const copyAsText = () => {
    const checked = allItems.filter(i => i.checked);
    if (checked.length === 0) {
      toast({ variant: 'destructive', title: 'Sin items', description: 'Marcá los items que querés incluir en la lista.' });
      return;
    }

    let text = `Lista de compras - ${planName}\n`;
    text += '═'.repeat(30) + '\n\n';
    checked.forEach(i => {
      text += `• ${i.name} — ${i.totalDisplay}\n`;
    });
    text += `\n${checked.length} items · Total semanal`;

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      trackEvent('shopping_list_copied', { itemCount: checked.length });
      toast({ title: 'Copiado', description: `${checked.length} items copiados al portapapeles` });
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo copiar' });
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando lista de compras...</p>
      </div>
    );
  }

  if (noActivePlan) {
    return (
      <div className="p-6 text-center space-y-4 animate-in fade-in" data-testid="state-no-active-plan">
        <ShoppingCart className="w-16 h-16 text-muted-foreground/30 mx-auto" />
        <h2 className="text-xl font-bold">Sin plan activo</h2>
        <p className="text-muted-foreground text-sm max-w-xs mx-auto">
          Generá o activá un plan nutricional para ver tu lista de compras.
        </p>
        <Button className="bg-primary text-primary-foreground" onClick={() => setLocation('/plans')}>
          Ir a Planes
        </Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 text-center space-y-4 animate-in fade-in">
        <p className="text-destructive text-lg font-medium">{error}</p>
        <Button variant="outline" className="border-border" onClick={() => setLocation('/plans')}>
          <ArrowLeft className="mr-2" size={18} /> Volver a Planes
        </Button>
      </div>
    );
  }

  const totalItems = allItems.length;
  const checkedCount = allItems.filter(i => i.checked).length;
  const progress = totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;

  const formattedDate = planCreatedAt
    ? new Date(planCreatedAt).toLocaleDateString('es-ES', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '';

  return (
    <div className="space-y-5 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/plans')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Planes
      </Button>

      {weeklyReminderDue && (
        <Card className="bg-amber-500/10 border border-amber-500/30" data-testid="banner-weekly-reminder">
          <CardContent className="p-3 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-amber-300">Tu plan tiene más de 7 días</p>
              <p className="text-[11px] text-amber-400/70">Generá un nuevo plan para actualizar tu lista de compras semanal.</p>
            </div>
            <Button
              size="sm"
              className="shrink-0 rounded-full bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border-0 text-xs"
              onClick={() => setLocation('/plans')}
              data-testid="button-generate-new-plan"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              Nuevo plan
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <ShoppingCart className="w-6 h-6 text-primary" />
          <h2 className="text-2xl font-bold tracking-tight" data-testid="text-shopping-title">Lista de Compras</h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground ml-9" data-testid="text-plan-info">
          <CalendarClock size={12} />
          <span>{planName}</span>
          {formattedDate && <span>· Prescrito: {formattedDate}</span>}
          {daysCovered > 0 && <span>· {daysCovered} días</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-card border border-border">
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Compras</p>
            <p className="text-lg font-bold text-primary">{checkedCount}/{totalItems}</p>
            <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
                data-testid="progress-bar"
              />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border">
          <CardContent className="p-3 text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Consumido</p>
            <p className="text-lg font-bold text-emerald-400" data-testid="text-percent-consumed">{percentConsumed}%</p>
            <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(percentConsumed, 100)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          className="border-border text-xs"
          onClick={copyAsText}
          data-testid="button-copy-list"
        >
          {copied ? <Check className="mr-1.5 w-3.5 h-3.5 text-primary" /> : <Copy className="mr-1.5 w-3.5 h-3.5" />}
          {copied ? 'Copiado' : 'Copiar lista'}
        </Button>
      </div>

      {categories.map(cat => {
        const catEmoji = CATEGORY_ICONS[cat.name] || '📦';
        const catItems = cat.items;
        const catUnchecked = catItems.filter(i => !i.checked);
        const catChecked = catItems.filter(i => i.checked);
        const isCollapsed = collapsedCategories.has(cat.name);

        return (
          <div key={cat.name} className="space-y-2" data-testid={`category-${cat.name}`}>
            <button
              type="button"
              className="flex items-center gap-2 w-full text-left"
              onClick={() => toggleCategoryCollapse(cat.name)}
              data-testid={`button-category-toggle-${cat.name}`}
            >
              <span className="text-sm">{catEmoji}</span>
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex-1">
                {cat.name} ({catUnchecked.length}/{catItems.length})
              </h3>
              {isCollapsed ? <ChevronDown size={14} className="text-muted-foreground" /> : <ChevronUp size={14} className="text-muted-foreground" />}
            </button>

            {!isCollapsed && (
              <>
                {catUnchecked.map(item => (
                  <Card
                    key={item.key}
                    className="bg-card border border-border cursor-pointer transition-all active:scale-[0.98]"
                    onClick={() => toggleItem(item.key, item.checked)}
                    data-testid={`item-unchecked-${item.key}`}
                  >
                    <CardContent className="p-3 flex items-start gap-3">
                      <div className="mt-0.5 w-5 h-5 rounded border-2 border-zinc-500 flex items-center justify-center shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-foreground truncate">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-[11px] text-muted-foreground">Total: <span className="font-semibold text-foreground">{item.totalDisplay}</span></span>
                          <span className="text-[11px] text-muted-foreground">Restante: <span className="font-semibold text-primary">{item.remainingDisplay}</span></span>
                        </div>
                        {item.recipes.length > 0 && (
                          <div className="mt-1">
                            <button
                              type="button"
                              className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1"
                              onClick={(e) => { e.stopPropagation(); toggleRecipeExpand(item.key); }}
                            >
                              {item.recipes.length} receta{item.recipes.length > 1 ? 's' : ''}
                              {expandedRecipes.has(item.key) ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                            </button>
                            {expandedRecipes.has(item.key) && (
                              <div className="mt-1 text-[10px] text-muted-foreground space-y-0.5">
                                {item.recipes.map((r, i) => (
                                  <div key={i}>• {r}</div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {catChecked.map(item => (
                  <Card
                    key={item.key}
                    className="bg-card border border-border cursor-pointer transition-all active:scale-[0.98] opacity-60"
                    onClick={() => toggleItem(item.key, item.checked)}
                    data-testid={`item-checked-${item.key}`}
                  >
                    <CardContent className="p-3 flex items-start gap-3">
                      <div className="mt-0.5 w-5 h-5 rounded bg-primary/20 border-2 border-primary flex items-center justify-center shrink-0">
                        <Check size={12} className="text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-foreground line-through truncate">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-[11px] text-muted-foreground">Total: {item.totalDisplay}</span>
                          <span className="text-[11px] text-muted-foreground">Restante: {item.remainingDisplay}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </>
            )}
          </div>
        );
      })}

      {totalItems === 0 && (
        <div className="text-center py-12">
          <Package className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">El plan vigente no tiene ingredientes disponibles</p>
        </div>
      )}
    </div>
  );
}
