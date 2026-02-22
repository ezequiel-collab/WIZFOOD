import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Wand2, AlertTriangle } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

interface Plan {
  id: string;
  name: string;
  status: string;
  macroType: string;
  createdAt: string;
}

export default function PlansPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [plansRes, profileRes] = await Promise.all([
          apiRequest('GET', '/api/plans'),
          apiRequest('GET', '/api/profile'),
        ]);
        const plansData = await plansRes.json();
        const profileData = await profileRes.json();
        setPlans(plansData);
        setProfile(profileData);
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los planes.' });
      } finally {
        setLoading(false);
      }
    };
    fetchData();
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

    try {
      const res = await apiRequest('POST', '/api/plans/generate');
      const data = await res.json();

      if (data.warnings && data.warnings.length > 0) {
        data.warnings.forEach((warning: string) => {
          toast({
            variant: "destructive",
            title: "Aviso",
            description: warning,
          });
        });
      }

      if (data.plan) {
        setPlans(prev => [data.plan, ...prev]);
      }

      toast({
        title: "Plan Generado",
        description: "Tu nuevo plan ha sido creado en estado borrador.",
        className: "bg-primary border-primary text-primary-foreground",
      });
    } catch (err: any) {
      let errorData: any = null;
      try { errorData = typeof err?.body === 'object' ? err.body : JSON.parse(err?.message || '{}'); } catch {}
      if (errorData?.requiresCountry) {
        toast({
          variant: "destructive",
          title: "País no configurado",
          description: "Selecciona tu país en tu perfil antes de generar un plan.",
        });
        setLocation('/profile');
        return;
      }
      toast({
        variant: "destructive",
        title: "Error",
        description: "Ocurrió un error generando el plan."
      });
    } finally {
      setIsGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando planes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Planes</h2>
        <p className="text-muted-foreground">Tu historial nutricional</p>
      </div>

      {!profile?.country && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-300">País no configurado</p>
              <p className="text-xs text-muted-foreground mt-1">
                Selecciona tu país en tu perfil para generar planes con recetas locales.
              </p>
              <Button 
                size="sm" 
                variant="outline" 
                className="mt-2 text-xs border-amber-500/30 hover:bg-amber-500/20"
                onClick={() => setLocation('/profile')}
                data-testid="button-go-to-profile-country"
              >
                Ir a Perfil
              </Button>
            </div>
          </div>
        </div>
      )}

      <Button 
        onClick={generatePlan} 
        disabled={!profile?.country || isGenerating}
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
            <Card
              key={plan.id}
              className="glass-card border-none hover-elevate cursor-pointer group"
              onClick={() => setLocation(`/plans/${plan.id}`)}
              data-testid={`card-plan-${plan.id}`}
            >
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-lg group-hover:text-primary transition-colors">{plan.name}</h3>
                  <p className="text-sm text-muted-foreground">7 Días • {plan.status === 'DRAFT' ? 'Borrador' : 'Publicado'}</p>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-semibold ${plan.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' : 'bg-primary/20 text-primary'}`}>
                  {plan.status === 'DRAFT' ? 'Borrador' : 'Publicado'}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
