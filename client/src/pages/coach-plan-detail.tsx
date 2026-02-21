import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, Edit3, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { MOCK_RECIPES } from '@/lib/mock-data';

export default function CoachPlanDetail() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { toast } = useToast();
  
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate API fetch
    const fetchPlan = async () => {
      setLoading(true);
      try {
        await new Promise(resolve => setTimeout(resolve, 600));
        if (!id) throw new Error('ID no proporcionado');
        setPlan({
          id: id,
          name: id === 'p1' ? 'Plan de Definición KETO' : 'Borrador Ajuste Semanal',
          status: id === 'p1' ? 'PUBLISHED' : 'DRAFT',
          clientId: '1',
          days: [
            { 
              day: 1, 
              meals: [
                { type: 'Desayuno', recipeId: 'r2' }, 
                { type: 'Almuerzo', recipeId: 'r5' }, 
                { type: 'Cena', recipeId: 'r1' }
              ] 
            }
          ]
        });
      } catch (err) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar el plan.' });
      } finally {
        setLoading(false);
      }
    };
    if (id) {
      fetchPlan();
    } else {
      setLoading(false);
    }
  }, [id, toast]);

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-muted-foreground">Cargando detalles del plan...</p>
    </div>
  );

  const publishPlan = () => {
    setPlan({ ...plan, status: 'PUBLISHED' });
    toast({ 
      title: 'Plan Publicado', 
      description: 'El paciente ya puede ver este plan en su app.', 
      className: 'bg-primary text-primary-foreground border-none' 
    });
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation(`/clients/${plan?.clientId}`)}>
        <ArrowLeft className="mr-2" size={18} /> Volver al Paciente
      </Button>

      <div className="space-y-2">
        <div className="flex justify-between items-start">
          <h2 className="text-2xl font-bold tracking-tight">{plan?.name}</h2>
          <div className={`px-2 py-1 rounded-full text-[10px] font-bold ${plan?.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' : 'bg-primary/20 text-primary'}`}>
            {plan?.status}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Revisión y edición de comidas.</p>
      </div>

      <div className="space-y-6 mt-6">
        {plan?.days.map((day: any) => (
          <div key={day.day} className="space-y-3">
            <h3 className="font-semibold text-lg border-b border-white/10 pb-2">Día {day.day}</h3>
            {day.meals.map((meal: any, idx: number) => {
              const recipe = MOCK_RECIPES.find(r => r.id === meal.recipeId);
              return (
                <Card key={idx} className="glass-card border-none group">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-primary font-bold mb-1">{meal.type}</div>
                      <div className="font-medium text-foreground group-hover:text-primary transition-colors">{recipe?.name || 'Receta Desconocida'}</div>
                      <div className="text-xs text-muted-foreground mt-1.5 flex gap-2">
                        <span className="font-medium text-white/80">{recipe?.macros.calories} kcal</span>
                        <span>• P: {recipe?.macros.protein}g</span>
                        <span>• C: {recipe?.macros.carbs}g</span>
                        <span>• G: {recipe?.macros.fat}g</span>
                      </div>
                    </div>
                    {plan.status === 'DRAFT' && (
                      <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-secondary hover:bg-secondary/20 rounded-full shrink-0" onClick={() => toast({description: 'Módulo de intercambio de receta (Mock)'})}>
                        <Edit3 size={18} />
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}
      </div>

      {plan?.status === 'DRAFT' && (
        <Button onClick={publishPlan} className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground neon-glow mt-8">
          <Send className="mr-2" size={20} /> Publicar Plan
        </Button>
      )}
    </div>
  );
}
