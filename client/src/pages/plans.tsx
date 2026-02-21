import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { MOCK_RECIPES, Recipe } from '@/lib/mock-data';
import { Loader2, Wand2 } from 'lucide-react';

interface Plan {
  id: string;
  userId: string;
  name: string;
  status: 'DRAFT' | 'PUBLISHED';
  days: {
    day: number;
    meals: { type: string; recipeId: string }[];
  }[];
  createdAt: string;
}

export default function PlansPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('wizfood_plans');
    if (saved) {
      setPlans(JSON.parse(saved));
    }
  }, []);

  const generatePlan = async () => {
    if (!user?.profileComplete) {
      toast({
        variant: "destructive",
        title: "Perfil Incompleto",
        description: "Completa tu perfil nutricional primero."
      });
      setLocation('/profile');
      return;
    }

    setIsGenerating(true);

    // MOCK GENERATOR LOGIC
    // En un MVP real esto iría al endpoint Node/Express.
    // Aquí usamos un timeout para simular y agregamos lógica anti-cuelgues
    
    setTimeout(() => {
      try {
        const profileStr = localStorage.getItem('wizfood_profile_data');
        const profile = profileStr ? JSON.parse(profileStr) : null;
        
        let availableRecipes = [...MOCK_RECIPES];

        if (profile) {
          // Filtrar por patologías contraindicadas
          availableRecipes = availableRecipes.filter(r => 
            !r.contraindicatedConditionIds.some(c => profile.conditions.includes(c))
          );
        }

        if (availableRecipes.length === 0) {
          toast({
            variant: "destructive",
            title: "Aviso",
            description: "No hay recetas compatibles con tus patologías actuales."
          });
          setIsGenerating(false);
          return;
        }

        // Priorizar por Macro Type
        if (profile?.macroType) {
          const matchingMacros = availableRecipes.filter(r => r.macroType === profile.macroType);
          if (matchingMacros.length > 0) {
            // Aumentar la probabilidad de estas recetas (rudimentario)
            availableRecipes = [...availableRecipes, ...matchingMacros, ...matchingMacros];
          }
        }

        const newPlan: Plan = {
          id: `plan_${Date.now()}`,
          userId: user.id,
          name: `Plan Semanal - ${profile?.macroType || 'Personalizado'}`,
          status: 'DRAFT',
          createdAt: new Date().toISOString(),
          days: Array.from({ length: 7 }).map((_, i) => ({
            day: i + 1,
            meals: [
              { type: 'Desayuno', recipeId: availableRecipes[Math.floor(Math.random() * availableRecipes.length)].id },
              { type: 'Almuerzo', recipeId: availableRecipes[Math.floor(Math.random() * availableRecipes.length)].id },
              { type: 'Cena', recipeId: availableRecipes[Math.floor(Math.random() * availableRecipes.length)].id },
            ]
          }))
        };

        const newPlans = [newPlan, ...plans];
        setPlans(newPlans);
        localStorage.setItem('wizfood_plans', JSON.stringify(newPlans));
        
        toast({
          title: "Plan Generado",
          description: "Tu nuevo plan ha sido creado en estado borrador.",
          className: "bg-primary border-primary text-primary-foreground",
        });

      } catch (e) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Ocurrió un error generando el plan."
        });
      } finally {
        setIsGenerating(false);
      }
    }, 1500);
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Planes</h2>
        <p className="text-muted-foreground">Tu historial nutricional</p>
      </div>

      <Button 
        onClick={generatePlan} 
        disabled={isGenerating}
        className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground neon-glow"
        data-testid="button-generate-plan"
      >
        {isGenerating ? (
          <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Generando...</>
        ) : (
          <><Wand2 className="mr-2 h-5 w-5" /> Generar Nuevo Plan</>
        )}
      </Button>

      <div className="space-y-4 pt-4">
        {plans.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground border border-dashed border-white/10 rounded-xl">
            No tienes planes aún. ¡Genera el primero!
          </div>
        ) : (
          plans.map(plan => (
            <Card key={plan.id} className="glass-card border-none hover-elevate cursor-pointer">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-lg">{plan.name}</h3>
                  <p className="text-sm text-muted-foreground">7 Días • {plan.status === 'DRAFT' ? 'Borrador' : 'Publicado'}</p>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-semibold ${plan.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' : 'bg-primary/20 text-primary'}`}>
                  {plan.status}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
