import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Loader2, AlertTriangle, CheckCircle2, Trash2, ArrowLeft, Zap, Bell,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

export default function B2BAlerts() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [scanning, setScanning] = useState(false);

  const fetchAlerts = async (includeResolved = false) => {
    try {
      const res = await apiRequest('GET', `/api/b2b/alerts?resolved=${includeResolved}`);
      setAlerts(await res.json());
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { if (user?.role === 'B2B') fetchAlerts(showResolved); }, [user, showResolved]);

  const handleResolve = async (id: string) => {
    try {
      await apiRequest('POST', `/api/b2b/alerts/${id}/resolve`);
      setAlerts(prev => prev.map(a => a.id === id ? { ...a, resolved: true } : a));
      toast({ title: 'Resuelta', description: 'Alerta marcada como resuelta.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo resolver.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/alerts/${id}`);
      setAlerts(prev => prev.filter(a => a.id !== id));
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/triggers/scan');
      const result = await res.json();
      toast({
        title: 'Escaneo completado',
        description: `${result.newAlerts} alertas nuevas generadas.`,
        className: 'bg-primary text-primary-foreground border-none',
      });
      fetchAlerts(showResolved);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo escanear.' });
    } finally { setScanning(false); }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const pendingAlerts = alerts.filter(a => !a.resolved);
  const resolvedAlerts = alerts.filter(a => a.resolved);

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')}>
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bell className="w-6 h-6 text-amber-400" /> Alertas
          </h2>
          <p className="text-sm text-muted-foreground">{pendingAlerts.length} pendiente(s)</p>
        </div>
        <Button
          size="sm"
          className="rounded-full bg-secondary/20 text-secondary"
          onClick={handleScan}
          disabled={scanning}
          data-testid="button-scan-alerts"
        >
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Zap className="w-3.5 h-3.5 mr-1" />}
          Escanear
        </Button>
      </div>

      {pendingAlerts.length === 0 && !showResolved ? (
        <Card className="bg-card border border-border">
          <CardContent className="p-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400/30 mx-auto" />
            <p className="text-muted-foreground text-sm">Sin alertas pendientes</p>
            <p className="text-muted-foreground text-xs">Usa "Escanear" para buscar posibles problemas en tus pacientes.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {pendingAlerts.map(a => (
            <Card key={a.id} className={`bg-card border border-border ${a.severity === 'warning' ? 'bg-amber-500/5' : 'bg-blue-500/5'}`} data-testid={`card-alert-${a.id}`}>
              <CardContent className="p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${a.severity === 'warning' ? 'text-amber-400' : 'text-blue-400'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{a.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{a.message}</div>
                    <div className="text-[10px] text-muted-foreground/50 mt-1">
                      {new Date(a.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-emerald-400 hover:bg-emerald-500/10"
                      onClick={() => handleResolve(a.id)} data-testid={`button-resolve-${a.id}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:bg-red-500/10"
                      onClick={() => handleDelete(a.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Button
        variant="ghost"
        className="w-full text-xs text-muted-foreground"
        onClick={() => setShowResolved(!showResolved)}
      >
        {showResolved ? 'Ocultar resueltas' : `Mostrar resueltas (${resolvedAlerts.length})`}
      </Button>

      {showResolved && resolvedAlerts.length > 0 && (
        <div className="space-y-2 opacity-50">
          {resolvedAlerts.map(a => (
            <Card key={a.id} className="bg-card border border-border" data-testid={`card-resolved-${a.id}`}>
              <CardContent className="p-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="text-sm line-through text-muted-foreground truncate">{a.title}</div>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:bg-red-500/10 shrink-0"
                    onClick={() => handleDelete(a.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
