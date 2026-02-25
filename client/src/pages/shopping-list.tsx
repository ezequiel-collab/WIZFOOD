import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, ShoppingCart, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

interface ShoppingItem {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  recipes: string[];
  checked: boolean;
}

export default function ShoppingListPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ planId: string }>();
  const planId = params?.planId;
  const { toast } = useToast();

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [planName, setPlanName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [expandedRecipes, setExpandedRecipes] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!planId) {
      setError('ID de plan no proporcionado');
      setLoading(false);
      return;
    }
    fetchList();
  }, [planId]);

  const fetchList = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('GET', `/api/plans/${planId}/shopping-list`);
      const data = await res.json();
      setItems(data.items || []);
      setPlanName(data.planName || '');
    } catch (err: any) {
      const msg = err.message?.includes('404')
        ? 'Plan no encontrado'
        : err.message?.includes('403')
          ? 'No tienes acceso a este plan'
          : 'No se pudo cargar la lista de compras';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = async (itemKey: string, currentChecked: boolean) => {
    setItems(prev => prev.map(i =>
      i.key === itemKey ? { ...i, checked: !currentChecked } : i
    ));

    try {
      await apiRequest('PUT', `/api/plans/${planId}/shopping-list/toggle`, {
        itemKey,
        checked: !currentChecked,
      });
    } catch {
      setItems(prev => prev.map(i =>
        i.key === itemKey ? { ...i, checked: currentChecked } : i
      ));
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

  const copyAsText = () => {
    const unchecked = items.filter(i => !i.checked);
    const checked = items.filter(i => i.checked);
    let text = `Lista de compras - ${planName}\n`;
    text += '═'.repeat(30) + '\n\n';

    if (unchecked.length > 0) {
      text += 'Por comprar:\n';
      unchecked.forEach(i => {
        text += `☐ ${i.name} — ${i.quantity} ${i.unit}\n`;
      });
    }
    if (checked.length > 0) {
      text += '\nComprados:\n';
      checked.forEach(i => {
        text += `☑ ${i.name} — ${i.quantity} ${i.unit}\n`;
      });
    }

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      toast({ title: 'Copiado', description: 'Lista copiada al portapapeles' });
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

  const uncheckedItems = items.filter(i => !i.checked);
  const checkedItems = items.filter(i => i.checked);
  const progress = items.length > 0 ? Math.round((checkedItems.length / items.length) * 100) : 0;

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation(`/plans/${planId}`)}>
        <ArrowLeft className="mr-2" size={18} /> Volver al Plan
      </Button>

      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <ShoppingCart className="w-6 h-6 text-primary" />
          <h2 className="text-2xl font-bold tracking-tight" data-testid="text-shopping-title">Lista de Compras</h2>
        </div>
        <p className="text-sm text-muted-foreground">{planName}</p>
      </div>

      <Card className="bg-card border border-border">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">{checkedItems.length} de {items.length} comprados</span>
            <span className="text-sm font-bold text-primary">{progress}%</span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
              data-testid="progress-bar"
            />
          </div>
        </CardContent>
      </Card>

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

      {uncheckedItems.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Por comprar ({uncheckedItems.length})
          </h3>
          {uncheckedItems.map(item => (
            <Card
              key={item.key}
              className="bg-card border border-border cursor-pointer transition-all active:scale-[0.98]"
              onClick={() => toggleItem(item.key, item.checked)}
              data-testid={`item-unchecked-${item.key}`}
            >
              <CardContent className="p-3 flex items-start gap-3">
                <div className="mt-0.5 w-5 h-5 rounded border-2 border-white/30 flex items-center justify-center shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-foreground truncate">{item.name}</span>
                    <span className="text-sm text-primary font-bold whitespace-nowrap">{item.quantity} {item.unit}</span>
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
        </div>
      )}

      {checkedItems.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Comprados ({checkedItems.length})
          </h3>
          {checkedItems.map(item => (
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
                    <span className="text-sm text-muted-foreground font-bold whitespace-nowrap">{item.quantity} {item.unit}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {items.length === 0 && (
        <div className="text-center py-12">
          <ShoppingCart className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">Este plan no tiene ingredientes disponibles</p>
        </div>
      )}
    </div>
  );
}
