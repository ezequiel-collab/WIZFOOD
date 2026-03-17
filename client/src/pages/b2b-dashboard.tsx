import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2, AlertTriangle, ChevronRight, Users, ShieldAlert,
  TrendingDown, FileText, Zap, Bell, Shield, CheckCircle2,
} from 'lucide-react';

const RISK_COLORS = {
  HIGH: { bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', badge: 'bg-red-500/20 text-red-300' },
  MEDIUM: { bg: 'bg-amber-500/10', border: 'border-amber-500/20', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300' },
  LOW: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300' },
};

export default function B2BDashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const fetchDashboard = async () => {
    try {
      const res = await apiRequest('GET', '/api/b2b/dashboard');
      setData(await res.json());
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar el dashboard.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (user?.role === 'B2B') fetchDashboard(); }, [user]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/triggers/scan');
      const result = await res.json();
      toast({
        title: 'Escaneo completado',
        description: `${result.scanned} pacientes analizados, ${result.newAlerts} alertas nuevas.`,
        className: 'bg-primary border-primary text-primary-foreground',
      });
      fetchDashboard();
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo escanear.' });
    } finally {
      setScanning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const summary = data?.summary || {};
  const clients = data?.clients || [];
  const alerts = data?.alerts || [];

  const highRiskClients = clients.filter((c: any) => c.riskLevel === 'HIGH');
  const mediumRiskClients = clients.filter((c: any) => c.riskLevel === 'MEDIUM');

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          {user?.logoUrl && (
            <img src={user.logoUrl} alt="Logo" className="w-10 h-10 object-contain" data-testid="img-dashboard-logo" />
          )}
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Panel de Control</h2>
            <p className="text-muted-foreground">Vista de riesgo y alertas de tus pacientes</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="bg-card border border-border bg-secondary/10">
          <CardContent className="p-4 text-center">
            <Users className="w-5 h-5 text-secondary mx-auto mb-1" />
            <div className="text-3xl font-bold text-secondary" data-testid="text-total-clients">{summary.totalClients || 0}</div>
            <div className="text-[10px] text-muted-foreground uppercase">Pacientes</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border bg-red-500/10">
          <CardContent className="p-4 text-center">
            <ShieldAlert className="w-5 h-5 text-red-400 mx-auto mb-1" />
            <div className="text-3xl font-bold text-red-400" data-testid="text-high-risk">{summary.highRisk || 0}</div>
            <div className="text-[10px] text-muted-foreground uppercase">Alto Riesgo</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border bg-amber-500/10">
          <CardContent className="p-4 text-center">
            <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto mb-1" />
            <div className="text-3xl font-bold text-amber-400" data-testid="text-alerts-count">{summary.totalAlerts || 0}</div>
            <div className="text-[10px] text-muted-foreground uppercase">Alertas</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border bg-primary/10">
          <CardContent className="p-4 text-center">
            <FileText className="w-5 h-5 text-primary mx-auto mb-1" />
            <div className="text-3xl font-bold text-primary" data-testid="text-templates-count">{summary.totalTemplates || 0}</div>
            <div className="text-[10px] text-muted-foreground uppercase">Plantillas</div>
          </CardContent>
        </Card>
      </div>

      <Button
        className="w-full lg:w-auto rounded-xl bg-secondary/20 text-secondary hover:bg-secondary/30 h-11 px-8"
        onClick={handleScan}
        disabled={scanning}
        data-testid="button-scan-triggers"
      >
        {scanning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
        Escanear Triggers
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {alerts.length > 0 && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" /> Alertas Recientes
              </h3>
              <Button variant="link" className="text-secondary p-0 text-xs" onClick={() => setLocation('/alerts')}>
                Ver todas
              </Button>
            </div>
            {alerts.slice(0, 5).map((a: any) => (
              <Card key={a.id} className="bg-card border border-border bg-white/[0.02]" data-testid={`card-alert-${a.id}`}>
                <CardContent className="p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${a.severity === 'warning' ? 'text-amber-400' : 'text-primary'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{a.title}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{a.message}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {highRiskClients.length > 0 && (
            <>
              <h3 className="font-semibold text-base flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400" /> Pacientes en Riesgo Alto
              </h3>
              {highRiskClients.map((c: any) => (
                <ClientRiskCard key={c.id} client={c} onNavigate={() => setLocation(`/clients/${c.id}`)} />
              ))}
            </>
          )}

          {mediumRiskClients.length > 0 && (
            <>
              <h3 className="font-semibold text-base flex items-center gap-2 mt-4">
                <Shield className="w-4 h-4 text-amber-400" /> Atención Media
              </h3>
              {mediumRiskClients.map((c: any) => (
                <ClientRiskCard key={c.id} client={c} onNavigate={() => setLocation(`/clients/${c.id}`)} />
              ))}
            </>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold text-base flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Todos los Pacientes
        </h3>
        {clients.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-4">No tienes pacientes aún.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {clients.map((c: any) => (
              <ClientRiskCard key={c.id} client={c} onNavigate={() => setLocation(`/clients/${c.id}`)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ClientRiskCard({ client, onNavigate }: { client: any; onNavigate: () => void }) {
  const colors = RISK_COLORS[client.riskLevel as keyof typeof RISK_COLORS] || RISK_COLORS.LOW;
  return (
    <Card
      className={`bg-card border border-border hover-elevate cursor-pointer ${colors.bg}`}
      onClick={onNavigate}
      data-testid={`card-risk-client-${client.id}`}
    >
      <CardContent className="p-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold text-sm`}>
            {client.name?.charAt(0)?.toUpperCase() || '?'}
          </div>
          <div className="min-w-0">
            <div className="font-medium text-sm truncate">{client.name}</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${colors.badge}`}>
                {client.riskLevel === 'HIGH' ? 'ALTO' : client.riskLevel === 'MEDIUM' ? 'MEDIO' : 'BAJO'}
              </span>
              {client.compliancePct > 0 && (
                <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                  <TrendingDown className="w-3 h-3" /> {client.compliancePct}%
                </span>
              )}
              {client.riskFactors?.length > 0 && (
                <span className="text-[10px] text-muted-foreground truncate">{client.riskFactors[0]}</span>
              )}
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
      </CardContent>
    </Card>
  );
}
