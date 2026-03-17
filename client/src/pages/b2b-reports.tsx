import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Loader2, ArrowLeft, FileText, Users, ChevronRight,
  Scale, TrendingDown, TrendingUp, Calendar, AlertTriangle,
  CheckCircle2, ThumbsDown, ThumbsUp, Flame, ArrowUpDown, Clock, LogIn,
} from 'lucide-react';
import { useLocation, useParams } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

type ReportTab = 'clients' | 'access';

function formatRelative(iso: string | null): string {
  if (!iso) return 'Sin datos';
  const d = new Date(iso);
  const now = Date.now();
  const diff = now - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora';
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Ayer';
  if (days < 7) return `Hace ${days} días`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export default function B2BReports() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const params = useParams<{ clientId?: string }>();
  const initialClientId = params?.clientId;

  const [tab, setTab] = useState<ReportTab>(initialClientId ? 'clients' : 'access');
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClient, setSelectedClient] = useState<string | null>(initialClientId || null);
  const [report, setReport] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const [accessData, setAccessData] = useState<any[]>([]);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessSort, setAccessSort] = useState<'logins30d' | 'lastLoginAt'>('lastLoginAt');
  const [accessSortDir, setAccessSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (user?.role === 'B2B') {
      apiRequest('GET', '/api/b2b/clients')
        .then(r => r.json())
        .then(data => {
          setClients(data);
          if (initialClientId) loadReport(initialClientId);
        })
        .finally(() => setLoading(false));
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'access' && accessData.length === 0 && !accessLoading) {
      setAccessLoading(true);
      apiRequest('GET', '/api/b2b/access-report')
        .then(r => r.json())
        .then(setAccessData)
        .catch(() => toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar accesos.' }))
        .finally(() => setAccessLoading(false));
    }
  }, [tab]);

  const loadReport = async (clientId: string) => {
    setSelectedClient(clientId);
    setReportLoading(true);
    setReport(null);
    try {
      const res = await apiRequest('GET', `/api/b2b/clients/${clientId}/report`);
      setReport(await res.json());
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo generar el reporte.' });
    } finally { setReportLoading(false); }
  };

  const sortedAccess = useMemo(() => {
    const sorted = [...accessData].sort((a, b) => {
      if (accessSort === 'logins30d') {
        return accessSortDir === 'desc' ? b.logins30d - a.logins30d : a.logins30d - b.logins30d;
      }
      const aTime = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
      const bTime = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
      return accessSortDir === 'desc' ? bTime - aTime : aTime - bTime;
    });
    return sorted;
  }, [accessData, accessSort, accessSortDir]);

  const toggleSort = (field: 'logins30d' | 'lastLoginAt') => {
    if (accessSort === field) setAccessSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setAccessSort(field); setAccessSortDir('desc'); }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      {selectedClient ? (
        <>
          <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => { setSelectedClient(null); setReport(null); }}>
            <ArrowLeft className="mr-2" size={18} /> Elegir otro paciente
          </Button>
          {reportLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[40vh] space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-muted-foreground text-sm">Generando reporte...</p>
            </div>
          ) : report ? (
            <ReportView report={report} />
          ) : null}
        </>
      ) : (
        <>
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <FileText className="w-6 h-6 text-primary" /> Reportes
            </h2>
          </div>

          <div className="flex gap-2 border-b border-border pb-0">
            <button
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === 'access' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              onClick={() => setTab('access')}
              data-testid="tab-access"
            >
              <LogIn size={14} className="inline mr-1.5 -mt-0.5" />
              Accesos
            </button>
            <button
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === 'clients' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              onClick={() => setTab('clients')}
              data-testid="tab-client-reports"
            >
              <Users size={14} className="inline mr-1.5 -mt-0.5" />
              Por paciente
            </button>
          </div>

          {tab === 'access' ? (
            accessLoading ? (
              <div className="flex flex-col items-center justify-center min-h-[30vh] space-y-4">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : accessData.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                <Clock className="w-8 h-8 mx-auto mb-3 opacity-40" />
                <p>Sin datos de acceso aún.</p>
                <p className="text-xs mt-1">Los accesos se registrarán a partir del próximo inicio de sesión.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Button
                    variant="outline" size="sm"
                    className={`text-xs rounded-full ${accessSort === 'lastLoginAt' ? 'border-primary text-primary' : 'border-border text-muted-foreground'}`}
                    onClick={() => toggleSort('lastLoginAt')}
                    data-testid="sort-last-access"
                  >
                    <ArrowUpDown size={12} className="mr-1" />
                    Último acceso {accessSort === 'lastLoginAt' ? (accessSortDir === 'desc' ? '↓' : '↑') : ''}
                  </Button>
                  <Button
                    variant="outline" size="sm"
                    className={`text-xs rounded-full ${accessSort === 'logins30d' ? 'border-primary text-primary' : 'border-border text-muted-foreground'}`}
                    onClick={() => toggleSort('logins30d')}
                    data-testid="sort-logins-30d"
                  >
                    <ArrowUpDown size={12} className="mr-1" />
                    Accesos 30d {accessSort === 'logins30d' ? (accessSortDir === 'desc' ? '↓' : '↑') : ''}
                  </Button>
                </div>

                <div className="hidden sm:grid sm:grid-cols-[1fr_100px_120px] gap-2 px-4 text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  <span>Cliente</span>
                  <span className="text-center">30 días</span>
                  <span className="text-right">Último acceso</span>
                </div>

                {sortedAccess.map((row) => (
                  <Card key={row.userId} className="bg-card border border-border" data-testid={`access-row-${row.userId}`}>
                    <CardContent className="p-3 sm:p-4">
                      <div className="sm:grid sm:grid-cols-[1fr_100px_120px] sm:items-center sm:gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                            {row.name?.charAt(0)?.toUpperCase() || '?'}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-sm truncate">{row.name}</div>
                            <div className="text-[10px] text-muted-foreground truncate">{row.email}</div>
                          </div>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-center gap-3 sm:gap-0 mt-2 sm:mt-0 pl-11 sm:pl-0">
                          <div className="flex items-center gap-1 sm:justify-center">
                            <span className={`text-lg font-bold ${row.logins30d > 0 ? 'text-primary' : 'text-muted-foreground'}`} data-testid={`logins30d-${row.userId}`}>
                              {row.logins30d}
                            </span>
                            <span className="text-[10px] text-muted-foreground sm:hidden">accesos (30d)</span>
                          </div>
                        </div>
                        <div className="sm:text-right pl-11 sm:pl-0 mt-1 sm:mt-0">
                          <span className={`text-xs ${row.lastLoginAt ? 'text-muted-foreground' : 'text-muted-foreground/50 italic'}`} data-testid={`last-login-${row.userId}`}>
                            {formatRelative(row.lastLoginAt)}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : (
            <>
              {clients.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">No tienes pacientes.</p>
              ) : (
                <div className="space-y-2">
                  {clients.map((c: any) => (
                    <Card key={c.id} className="bg-card border border-border hover-elevate cursor-pointer" onClick={() => loadReport(c.id)} data-testid={`button-report-${c.id}`}>
                      <CardContent className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold text-sm">
                            {c.name?.charAt(0)?.toUpperCase() || '?'}
                          </div>
                          <div>
                            <div className="font-medium text-sm">{c.name}</div>
                            <div className="text-[10px] text-muted-foreground">{c.email}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function ReportView({ report }: { report: any }) {
  const { client, profile, planAnalysis, weightProgression, weightChange, checkInCount, planCount, notes, alerts } = report;

  const goalLabels: Record<string, string> = {
    LOSE_WEIGHT: 'Pérdida de peso', MAINTAIN: 'Mantenimiento', GAIN_MUSCLE: 'Ganancia muscular',
  };

  return (
    <div className="space-y-4">
      <div className="text-center mb-2">
        <div className="w-14 h-14 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold text-xl mx-auto mb-2">
          {client.name?.charAt(0)?.toUpperCase() || '?'}
        </div>
        <h2 className="text-xl font-bold">{client.name}</h2>
        <p className="text-xs text-muted-foreground">{client.email}</p>
        <p className="text-[10px] text-muted-foreground/50 mt-1">
          Generado: {new Date(report.generatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>

      {profile && (
        <Card className="bg-card border border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Users className="w-4 h-4 text-secondary" /> Perfil</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between"><span className="text-muted-foreground">Edad</span><span>{profile.age}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Sexo</span><span>{profile.sex === 'M' ? 'Masculino' : 'Femenino'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Altura</span><span>{profile.height} cm</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Peso</span><span>{profile.weight} kg</span></div>
              <div className="flex justify-between col-span-2"><span className="text-muted-foreground">Objetivo</span><span>{goalLabels[profile.goal] || profile.goal}</span></div>
              {profile.calorieTargetKcal && (
                <div className="flex justify-between col-span-2"><span className="text-muted-foreground">Calorías objetivo</span><span>{profile.calorieTargetKcal} kcal</span></div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {planAnalysis && (
        <Card className="bg-card border border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Calendar className="w-4 h-4 text-primary" /> Plan Actual: {planAnalysis.planName}</h3>
            <div className="grid grid-cols-3 gap-3 text-center mb-4">
              <div>
                <div className="text-2xl font-bold text-primary">{planAnalysis.compliancePct}%</div>
                <div className="text-[10px] text-muted-foreground">Adherencia</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-400 flex items-center justify-center gap-1">
                  <ThumbsUp className="w-4 h-4" /> {planAnalysis.likes}
                </div>
                <div className="text-[10px] text-muted-foreground">Likes</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-400 flex items-center justify-center gap-1">
                  <ThumbsDown className="w-4 h-4" /> {planAnalysis.dislikes}
                </div>
                <div className="text-[10px] text-muted-foreground">Dislikes</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-muted-foreground mb-1">Cumplimiento por día</div>
              <div className="flex gap-1">
                {planAnalysis.dailyData?.map((d: any, i: number) => (
                  <div key={i} className="flex-1 text-center">
                    <div className="relative h-16 bg-muted/50 rounded-lg overflow-hidden mb-1">
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-primary/30 transition-all"
                        style={{ height: `${d.completionPct}%` }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold">
                        {d.completionPct}%
                      </div>
                    </div>
                    <div className="text-[9px] text-muted-foreground">D{d.day}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between text-xs mt-3 pt-3 border-t border-border">
              <span className="text-muted-foreground">Comidas completadas</span>
              <span className="font-medium">{planAnalysis.completed} / {planAnalysis.totalMeals}</span>
            </div>
            <div className="flex justify-between text-xs mt-1">
              <span className="text-muted-foreground">Versiones del plan</span>
              <span className="font-medium">{planAnalysis.versionCount}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {weightProgression.length > 0 && (
        <Card className="bg-card border border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Scale className="w-4 h-4 text-primary" /> Evolución de Peso</h3>
            <div className="grid grid-cols-3 gap-3 text-center mb-3">
              <div>
                <div className="text-lg font-bold">{weightProgression[0]?.weight} kg</div>
                <div className="text-[10px] text-muted-foreground">Inicial</div>
              </div>
              <div>
                <div className="text-lg font-bold">{weightProgression[weightProgression.length - 1]?.weight} kg</div>
                <div className="text-[10px] text-muted-foreground">Actual</div>
              </div>
              <div>
                <div className={`text-lg font-bold flex items-center justify-center gap-1 ${
                  weightChange && weightChange < 0 ? 'text-emerald-400' : weightChange && weightChange > 0 ? 'text-red-400' : ''
                }`}>
                  {weightChange ? (
                    <>
                      {weightChange > 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      {Math.abs(weightChange).toFixed(1)}
                    </>
                  ) : '—'}
                </div>
                <div className="text-[10px] text-muted-foreground">Cambio (kg)</div>
              </div>
            </div>

            <div className="space-y-1">
              {weightProgression.slice(-5).map((w: any, i: number) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-muted-foreground">{w.date}</span>
                  <span>{w.weight} kg</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-card border border-border">
          <CardContent className="p-4 text-center">
            <CheckCircle2 className="w-5 h-5 text-secondary mx-auto mb-1" />
            <div className="text-2xl font-bold text-secondary">{checkInCount}</div>
            <div className="text-[10px] text-muted-foreground">Check-ins</div>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border">
          <CardContent className="p-4 text-center">
            <Flame className="w-5 h-5 text-primary mx-auto mb-1" />
            <div className="text-2xl font-bold text-primary">{planCount}</div>
            <div className="text-[10px] text-muted-foreground">Planes</div>
          </CardContent>
        </Card>
      </div>

      {notes?.length > 0 && (
        <Card className="bg-card border border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-3">Notas del profesional</h3>
            <div className="space-y-2">
              {notes.slice(0, 5).map((n: any) => (
                <div key={n.id} className="text-xs border-l-2 border-secondary/30 pl-3">
                  <div className="text-muted-foreground/50">{new Date(n.createdAt).toLocaleDateString('es-ES')}</div>
                  <div className="mt-0.5">{n.content}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {alerts?.length > 0 && (
        <Card className="bg-card border border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-3">Alertas históricas</h3>
            <div className="space-y-1">
              {alerts.map((a: any) => (
                <div key={a.id} className="flex items-center gap-2 text-xs">
                  {a.resolved ? <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
                  <span className={a.resolved ? 'text-muted-foreground line-through' : ''}>{a.title}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
