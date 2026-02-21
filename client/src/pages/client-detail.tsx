import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, FileText, ChevronRight, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

export default function ClientDetail() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { toast } = useToast();
  
  const [client, setClient] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(false);
      try {
        if (!id) throw new Error('ID no proporcionado');

        const [clientsRes, plansRes] = await Promise.all([
          apiRequest('GET', '/api/b2b/clients'),
          apiRequest('GET', `/api/b2b/clients/${id}/plans`),
        ]);

        const clientsData = await clientsRes.json();
        const plansData = await plansRes.json();

        const found = clientsData.find((c: any) => String(c.id) === String(id));
        if (!found) throw new Error('Cliente no encontrado');

        setClient(found);
        setPlans(plansData);
      } catch (err: any) {
        setError(true);
        toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo cargar el cliente.' });
      } finally {
        setLoading(false);
      }
    };
    if (id) {
      fetchData();
    } else {
      setError(true);
      setLoading(false);
    }
  }, [id, toast]);

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-muted-foreground">Cargando perfil del cliente...</p>
    </div>
  );

  if (error || !client) return (
    <div className="p-6 text-center space-y-4 animate-in fade-in">
      <p className="text-destructive">Ocurrió un error o el cliente no existe.</p>
      <Button variant="outline" className="border-white/10" onClick={() => setLocation('/clients')}>Volver a Clientes</Button>
    </div>
  );

  const status = client.planCount > 0 ? 'Activo' : 'Sin plan';

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/clients')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Clientes
      </Button>

      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">{client.name}</h2>
        <p className="text-muted-foreground">{client.email}</p>
        <div className="inline-block mt-2 px-3 py-1 rounded-full text-[10px] font-bold bg-primary/20 text-primary">
          {status.toUpperCase()}
        </div>
      </div>

      <div className="space-y-4 pt-4">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <FileText size={20} className="text-secondary" /> Planes Nutricionales
        </h3>
        
        {plans.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-4">Este cliente no tiene planes aún.</p>
        ) : (
          plans.map(plan => (
            <Card key={plan.id} className="glass-card border-none hover-elevate cursor-pointer group" onClick={() => setLocation(`/b2b/plans/${plan.id}`)}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-foreground group-hover:text-primary transition-colors">{plan.name}</div>
                  <div className="text-xs text-muted-foreground mt-1">{plan.createdAt ? new Date(plan.createdAt).toLocaleDateString() : ''}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${plan.status === 'DRAFT' ? 'bg-secondary/20 text-secondary' : 'bg-primary/20 text-primary'}`}>
                    {plan.status}
                  </div>
                  <ChevronRight size={18} className="text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
              </CardContent>
            </Card>
          ))
        )}

        <Button className="w-full mt-4 bg-background border border-white/10 hover:bg-white/5" variant="outline" onClick={() => setLocation(`/plans?clientId=${id}`)}>
          Generar Plan para Cliente
        </Button>
      </div>
    </div>
  );
}
