import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import { Redirect } from 'wouter';
import {
  Users, ClipboardCheck, Settings, LogOut, Check, X,
  Loader2, ChevronDown, ChevronUp, MessageSquare, Eye,
  ShieldCheck, ShieldX, Clock, KeyRound, Search, UserPlus,
  AlertTriangle, UserCheck, Wrench, Upload, Trash2, ImageIcon, RotateCcw, Copy, ScrollText,
  BookOpen, Download, ExternalLink, Filter, Ban, Power, Sliders, Zap, Carrot, Edit2, ArrowRight, AlertOctagon,
  LogIn, ArrowUpDown,
} from 'lucide-react';
import { WizfoodLogo } from '@/components/wizfood-logo';
import {
  COUNTRY_OPTIONS, getCountryFlag,
  FEATURE_FLAG_PRESETS, FEATURE_FLAG_PRESET_KEYS,
  FEATURE_FLAG_LABELS, FEATURE_LIMIT_LABELS,
  type FeatureFlagPreset, type NutritionistFeatureFlags,
} from '@shared/schema';
import { BatchImageUploadModal } from '@/components/batch-image-upload';
import { InlineImageUpload } from '@/components/inline-image-upload';

type Tab = 'nutritionists' | 'clients' | 'reviews' | 'acceptances' | 'access' | 'config' | 'logs' | 'library' | 'ingredients';

interface Nutritionist {
  id: string;
  email: string;
  name: string;
  adminVerified: boolean;
  adminVerifiedAt: string | null;
  createdAt: string | null;
  disabled?: boolean;
  disabledAt?: string | null;
  disabledReason?: string | null;
}

interface PendingPlan {
  id: string;
  name: string;
  status: string;
  clientName: string;
  clientEmail: string;
  submittedAt: string | null;
  createdAt: string | null;
}

export default function AdminPanel() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('nutritionists');

  if (!user || user.role !== 'ADMIN') {
    return <Redirect to="/auth" />;
  }

  const handleLogout = () => {
    logout();
    window.location.href = '/auth';
  };

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'nutritionists', label: 'Nutricionistas', icon: Users },
    { key: 'clients', label: 'Clientes', icon: UserCheck },
    { key: 'acceptances', label: 'Altas', icon: UserPlus },
    { key: 'reviews', label: 'Validaciones', icon: ClipboardCheck },
    { key: 'access', label: 'Accesos', icon: LogIn },
    { key: 'config', label: 'Config', icon: Settings },
    { key: 'logs', label: 'Logs', icon: ScrollText },
    { key: 'library', label: 'Biblioteca', icon: BookOpen },
    { key: 'ingredients', label: 'Ingredientes', icon: Carrot },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground" data-testid="admin-panel">
      <header className="sticky top-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border px-6 py-4 flex justify-between items-center">
        <div className="font-bold text-xl tracking-tight flex items-center gap-2.5">
          <WizfoodLogo size="sm" />
          <span className="text-[10px] bg-red-500/15 text-red-400 px-2 py-0.5 rounded-full font-semibold">ADMIN</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground hidden sm:inline">{user.email}</span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-sm text-red-400 hover:text-red-300 transition-colors"
            data-testid="button-admin-logout"
          >
            <LogOut size={16} />
            Salir
          </button>
        </div>
      </header>

      <div className="flex border-b border-border bg-card">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
              tab === t.key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            data-testid={`tab-admin-${t.key}`}
          >
            <t.icon size={16} />
            {t.label}
          </button>
        ))}
      </div>

      <main className={`p-4 sm:p-6 mx-auto ${(tab === 'library' || tab === 'ingredients' || tab === 'access') ? 'max-w-7xl' : 'max-w-3xl'}`}>
        {tab === 'nutritionists' && <NutritionistsTab />}
        {tab === 'clients' && <ClientsTab />}
        {tab === 'reviews' && <ReviewsTab />}
        {tab === 'acceptances' && <AcceptancesTab />}
        {tab === 'access' && <AccessReportTab />}
        {tab === 'config' && <ConfigTab />}
        {tab === 'logs' && <LogsTab />}
        {tab === 'library' && <LibraryTab />}
        {tab === 'ingredients' && <IngredientsAuditTab />}
      </main>
    </div>
  );
}

interface AdminClient {
  id: string;
  email: string;
  name: string;
  role: string;
  staffVerified: boolean;
  coachId: string | null;
  coachName: string | null;
  createdAt: string | null;
  hoursRemaining: number | null;
  expired: boolean;
  disabled?: boolean;
  disabledReason?: string | null;
}

interface B2BOption {
  id: string;
  name: string;
  email: string;
}

function ClientsTab() {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [clients, setClients] = useState<AdminClient[]>([]);
  const [b2bList, setB2bList] = useState<B2BOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [selectedCoachId, setSelectedCoachId] = useState<string>('');
  const [resetId, setResetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchClients = async () => {
    try {
      setLoading(true);
      const url = debouncedQuery
        ? `/api/admin/clients/search?q=${encodeURIComponent(debouncedQuery)}`
        : '/api/admin/clients/search';
      const res = await apiRequest('GET', url);
      setClients(await res.json());
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar los clientes', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const fetchB2BList = async () => {
    try {
      const res = await apiRequest('GET', '/api/admin/b2b-list');
      setB2bList(await res.json());
    } catch {}
  };

  useEffect(() => { fetchClients(); }, [debouncedQuery]);
  useEffect(() => { fetchB2BList(); }, []);

  const handleVerify = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/clients/${id}/verify`);
      toast({ title: 'Verificado', description: 'Cliente verificado correctamente.' });
      fetchClients();
    } catch {
      toast({ title: 'Error', description: 'No se pudo verificar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevoke = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/clients/${id}/revoke`);
      toast({ title: 'Revocado', description: 'Verificación revocada.' });
      fetchClients();
    } catch {
      toast({ title: 'Error', description: 'No se pudo revocar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleAssign = async (clientId: string) => {
    if (!selectedCoachId) return;
    setActionLoading(clientId);
    try {
      await apiRequest('PATCH', `/api/admin/clients/${clientId}/assign`, { coachId: selectedCoachId });
      toast({ title: 'Asignado', description: 'Nutricionista asignado correctamente.' });
      setAssigningId(null);
      setSelectedCoachId('');
      fetchClients();
    } catch {
      toast({ title: 'Error', description: 'No se pudo asignar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const [disableClientId, setDisableClientId] = useState<string | null>(null);
  const [disableClientReason, setDisableClientReason] = useState('');

  const handleDisableClient = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/users/${id}/disable`, { reason: disableClientReason || 'Deshabilitado por administrador' });
      trackEvent('admin_disable_user', { targetRole: 'client' });
      toast({ title: 'Deshabilitado', description: 'Cliente deshabilitado correctamente.' });
      setDisableClientId(null);
      setDisableClientReason('');
      fetchClients();
    } catch {
      toast({ title: 'Error', description: 'No se pudo deshabilitar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnableClient = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/users/${id}/enable`);
      trackEvent('admin_enable_user', { targetRole: 'client' });
      toast({ title: 'Habilitado', description: 'Cliente habilitado correctamente.' });
      fetchClients();
    } catch {
      toast({ title: 'Error', description: 'No se pudo habilitar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const [lastResetResult, setLastResetResult] = useState<{ email: string; password: string } | null>(null);

  const generateTempPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let pwd = '';
    for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    return pwd + '!';
  };

  const handleResetPassword = async (id: string, autoGenerate = false) => {
    const pwd = autoGenerate ? generateTempPassword() : newPassword;
    if (!pwd || pwd.length < 6) {
      toast({ title: 'Error', description: 'Mínimo 6 caracteres', variant: 'destructive' });
      return;
    }
    setResetting(true);
    try {
      await apiRequest('POST', `/api/admin/users/${id}/reset-password`, { password: pwd });
      const client = clients.find(c => c.id === id);
      setLastResetResult({ email: client?.email || '', password: pwd });
      toast({ title: 'Contraseña reseteada', description: `Nueva contraseña asignada a ${client?.email}` });
      setNewPassword('');
    } catch {
      toast({ title: 'Error', description: 'No se pudo resetear', variant: 'destructive' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold" data-testid="text-clients-title">Clientes B2C</h2>
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Buscar por email o nombre..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-card border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          data-testid="input-search-clients"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : clients.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm" data-testid="text-no-clients">
          {debouncedQuery ? `Sin resultados para "${debouncedQuery}"` : 'No hay clientes B2C registrados'}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{clients.length} cliente{clients.length !== 1 ? 's' : ''}</p>
          {clients.map(c => (
            <div key={c.id} className={`bg-card border rounded-xl p-4 space-y-3 ${c.disabled ? 'border-red-500/30 opacity-75' : 'border-border'}`} data-testid={`card-client-${c.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${
                    c.disabled ? 'bg-red-500/10 text-red-400' : c.staffVerified ? 'bg-primary/10 text-primary' : c.expired ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-500'
                  }`}>
                    {c.disabled ? <Ban size={16} /> : c.name?.charAt(0).toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate" data-testid={`text-client-name-${c.id}`}>{c.name || '—'}</p>
                      {c.disabled && <span className="text-[10px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full font-medium">Deshabilitado</span>}
                    </div>
                    <p className="text-xs text-muted-foreground truncate" data-testid={`text-client-email-${c.id}`}>{c.email}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {c.staffVerified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium" data-testid={`badge-verified-${c.id}`}>
                          <ShieldCheck size={10} /> Verificado
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          c.expired ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-400'
                        }`} data-testid={`badge-pending-${c.id}`}>
                          {c.expired ? <><AlertTriangle size={10} /> Expirado</> : <><Clock size={10} /> Pendiente</>}
                        </span>
                      )}
                      {c.coachName ? (
                        <span className="text-[10px] text-muted-foreground" data-testid={`text-coach-${c.id}`}>
                          Nutri: {c.coachName}
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-400" data-testid={`text-no-coach-${c.id}`}>
                          Sin asignar
                        </span>
                      )}
                      {c.createdAt && (
                        <span className="text-[10px] text-muted-foreground/60 flex items-center gap-0.5">
                          <Clock size={9} /> {new Date(c.createdAt).toLocaleDateString('es')}
                        </span>
                      )}
                      {!c.staffVerified && c.hoursRemaining !== null && (
                        <span className={`text-[10px] ${c.expired ? 'text-red-400' : c.hoursRemaining < 12 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                          {c.expired ? 'Plazo vencido' : `${Math.floor(c.hoursRemaining)}h ${Math.round((c.hoursRemaining % 1) * 60)}m restantes`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => { setResetId(resetId === c.id ? null : c.id); setAssigningId(null); }}
                    className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors"
                    title="Resetear contraseña"
                    data-testid={`button-client-reset-toggle-${c.id}`}
                  >
                    <KeyRound size={13} />
                  </button>
                  <button
                    onClick={() => { setAssigningId(assigningId === c.id ? null : c.id); setResetId(null); }}
                    className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors"
                    title="Asignar nutricionista"
                    data-testid={`button-client-assign-toggle-${c.id}`}
                  >
                    <UserPlus size={13} />
                  </button>
                  {c.staffVerified ? (
                    <button
                      onClick={() => handleRevoke(c.id)}
                      disabled={actionLoading === c.id}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50"
                      data-testid={`button-revoke-${c.id}`}
                    >
                      {actionLoading === c.id ? <Loader2 size={11} className="animate-spin" /> : <ShieldX size={11} />}
                      Revocar
                    </button>
                  ) : (
                    <button
                      onClick={() => handleVerify(c.id)}
                      disabled={actionLoading === c.id}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                      data-testid={`button-verify-${c.id}`}
                    >
                      {actionLoading === c.id ? <Loader2 size={11} className="animate-spin" /> : <ShieldCheck size={11} />}
                      Validar
                    </button>
                  )}
                  {c.disabled ? (
                    <button
                      onClick={() => handleEnableClient(c.id)}
                      disabled={actionLoading === c.id}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500/20 transition-colors disabled:opacity-50"
                      data-testid={`button-enable-client-${c.id}`}
                    >
                      {actionLoading === c.id ? <Loader2 size={11} className="animate-spin" /> : <Power size={11} />}
                      Habilitar
                    </button>
                  ) : (
                    <button
                      onClick={() => setDisableClientId(disableClientId === c.id ? null : c.id)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors"
                      data-testid={`button-disable-client-toggle-${c.id}`}
                    >
                      <Ban size={11} /> Deshabilitar
                    </button>
                  )}
                </div>
              </div>

              {disableClientId === c.id && (
                <div className="flex items-center gap-2 pt-2 border-t border-red-500/20" data-testid={`disable-form-${c.id}`}>
                  <input
                    type="text"
                    placeholder="Razón (opcional)..."
                    value={disableClientReason}
                    onChange={e => setDisableClientReason(e.target.value)}
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                    data-testid={`input-disable-reason-${c.id}`}
                  />
                  <button
                    onClick={() => handleDisableClient(c.id)}
                    disabled={actionLoading === c.id}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 transition-colors"
                    data-testid={`button-confirm-disable-client-${c.id}`}
                  >
                    {actionLoading === c.id ? <Loader2 size={11} className="animate-spin" /> : <Ban size={11} />}
                    Confirmar
                  </button>
                </div>
              )}

              {c.disabled && c.disabledReason && (
                <p className="text-[10px] text-red-400/70 italic pt-1">Razón: {c.disabledReason}</p>
              )}

              {assigningId === c.id && (
                <div className="flex items-center gap-2 pt-2 border-t border-border" data-testid={`assign-form-${c.id}`}>
                  <select
                    value={selectedCoachId}
                    onChange={e => setSelectedCoachId(e.target.value)}
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    data-testid={`select-coach-${c.id}`}
                  >
                    <option value="">Seleccionar nutricionista...</option>
                    {b2bList.map(b => (
                      <option key={b.id} value={b.id}>{b.name} ({b.email})</option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleAssign(c.id)}
                    disabled={!selectedCoachId || actionLoading === c.id}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                    data-testid={`button-assign-${c.id}`}
                  >
                    {actionLoading === c.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                    Asignar
                  </button>
                </div>
              )}

              {resetId === c.id && (
                <div className="space-y-2 pt-2 border-t border-border" data-testid={`reset-pwd-form-client-${c.id}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Nueva contraseña (mín. 6)"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      data-testid={`input-client-reset-pwd-${c.id}`}
                    />
                    <button
                      onClick={() => handleResetPassword(c.id)}
                      disabled={resetting}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                      data-testid={`button-client-reset-pwd-${c.id}`}
                    >
                      {resetting ? <Loader2 size={12} className="animate-spin" /> : <KeyRound size={12} />}
                      Resetear
                    </button>
                  </div>
                  <button
                    onClick={() => handleResetPassword(c.id, true)}
                    disabled={resetting}
                    className="text-xs text-primary hover:text-primary/80 transition-colors"
                    data-testid={`button-generate-temp-pwd-${c.id}`}
                  >
                    Generar contraseña temporal automática
                  </button>
                  {lastResetResult && lastResetResult.email === c.email && (
                    <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 space-y-1.5">
                      <p className="text-[11px] text-muted-foreground">Contraseña asignada:</p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs font-mono text-primary bg-background px-2 py-1 rounded" data-testid={`text-temp-pwd-${c.id}`}>
                          {lastResetResult.password}
                        </code>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(lastResetResult.password);
                            toast({ title: 'Copiada', description: 'Contraseña copiada al portapapeles' });
                          }}
                          className="p-1.5 rounded bg-primary/20 text-primary hover:bg-primary/30 transition-colors"
                          data-testid={`button-copy-temp-pwd-${c.id}`}
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NutritionistsTab() {
  const { toast } = useToast();
  const [nutritionists, setNutritionists] = useState<Nutritionist[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const url = filter === 'all' ? '/api/admin/nutritionists' : `/api/admin/nutritionists?status=${filter}`;
      const res = await apiRequest('GET', url);
      const data = await res.json();
      setNutritionists(data);
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar los nutricionistas', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [filter]);

  const approve = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/nutritionists/${id}/approve`);
      toast({ title: 'Aprobado', description: 'Nutricionista verificado correctamente.' });
      fetchData();
    } catch {
      toast({ title: 'Error', description: 'No se pudo aprobar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const reject = async (id: string) => {
    setActionLoading(id);
    try {
      await apiRequest('POST', `/api/admin/nutritionists/${id}/reject`);
      toast({ title: 'Rechazado', description: 'Nutricionista rechazado.' });
      fetchData();
    } catch {
      toast({ title: 'Error', description: 'No se pudo rechazar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const pending = nutritionists.filter(n => !n.adminVerified);
  const approved = nutritionists.filter(n => n.adminVerified);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold" data-testid="text-nutritionists-title">Nutricionistas</h2>
        <div className="flex gap-1 bg-muted rounded-lg p-0.5">
          {(['all', 'pending', 'approved'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid={`button-filter-${f}`}
            >
              {f === 'all' ? 'Todos' : f === 'pending' ? 'Pendientes' : 'Aprobados'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : nutritionists.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm" data-testid="text-no-nutritionists">
          No hay nutricionistas {filter === 'pending' ? 'pendientes' : filter === 'approved' ? 'aprobados' : ''}
        </div>
      ) : (
        <div className="space-y-3">
          {filter === 'all' && pending.length > 0 && (
            <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Pendientes ({pending.length})</p>
          )}
          {(filter === 'all' ? pending : nutritionists.filter(n => filter === 'pending' ? !n.adminVerified : n.adminVerified)).map(n => (
            <NutritionistCard
              key={n.id}
              nutritionist={n}
              onApprove={() => approve(n.id)}
              onReject={() => reject(n.id)}
              loading={actionLoading === n.id}
              onRefresh={fetchData}
            />
          ))}
          {filter === 'all' && approved.length > 0 && (
            <>
              <p className="text-xs font-semibold text-primary uppercase tracking-wider mt-6">Aprobados ({approved.length})</p>
              {approved.map(n => (
                <NutritionistCard
                  key={n.id}
                  nutritionist={n}
                  onApprove={() => approve(n.id)}
                  onReject={() => reject(n.id)}
                  loading={actionLoading === n.id}
                  onRefresh={fetchData}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NutritionistCard({ nutritionist: n, onApprove, onReject, loading, onRefresh }: {
  nutritionist: Nutritionist;
  onApprove: () => void;
  onReject: () => void;
  loading: boolean;
  onRefresh: () => void;
}) {
  const { toast } = useToast();
  const [showReset, setShowReset] = useState(false);
  const [showFlags, setShowFlags] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [disableReason, setDisableReason] = useState('');
  const [showDisableInput, setShowDisableInput] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [lastResetPwd, setLastResetPwd] = useState<string | null>(null);

  const generateTempPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let pwd = '';
    for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    return pwd + '!';
  };

  const handleResetPassword = async (autoGenerate = false) => {
    const pwd = autoGenerate ? generateTempPassword() : newPassword;
    if (!pwd || pwd.length < 6) {
      toast({ title: 'Error', description: 'Mínimo 6 caracteres', variant: 'destructive' });
      return;
    }
    setResetting(true);
    try {
      await apiRequest('POST', `/api/admin/users/${n.id}/reset-password`, { password: pwd });
      setLastResetPwd(pwd);
      toast({ title: 'Contraseña reseteada', description: `Nueva contraseña asignada a ${n.email}` });
      setNewPassword('');
    } catch {
      toast({ title: 'Error', description: 'No se pudo resetear la contraseña', variant: 'destructive' });
    } finally {
      setResetting(false);
    }
  };

  const handleToggleDisable = async () => {
    setToggling(true);
    try {
      if (n.disabled) {
        await apiRequest('POST', `/api/admin/users/${n.id}/enable`);
        toast({ title: 'Habilitado', description: `${n.name} fue habilitado.` });
      } else {
        await apiRequest('POST', `/api/admin/users/${n.id}/disable`, { reason: disableReason || undefined });
        toast({ title: 'Deshabilitado', description: `${n.name} fue deshabilitado.` });
      }
      setShowDisableInput(false);
      setDisableReason('');
      onRefresh();
    } catch {
      toast({ title: 'Error', description: 'No se pudo cambiar el estado', variant: 'destructive' });
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className={`bg-card border rounded-xl p-4 space-y-3 ${n.disabled ? 'border-red-500/30 opacity-75' : 'border-border'}`} data-testid={`card-nutritionist-${n.id}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${
            n.disabled ? 'bg-red-500/10 text-red-400' : n.adminVerified ? 'bg-primary/10 text-primary' : 'bg-amber-500/10 text-amber-500'
          }`}>
            {n.disabled ? <Ban size={16} /> : n.name?.charAt(0).toUpperCase() || 'N'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium truncate" data-testid={`text-nutritionist-name-${n.id}`}>{n.name}</p>
              {n.disabled && (
                <span className="text-[10px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full font-medium" data-testid={`badge-disabled-${n.id}`}>
                  Deshabilitado
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{n.email}</p>
            {n.disabledReason && <p className="text-[11px] text-red-400/80 truncate">{n.disabledReason}</p>}
            {n.createdAt && (
              <p className="text-[11px] text-muted-foreground/60 flex items-center gap-1 mt-0.5">
                <Clock size={10} />
                {new Date(n.createdAt).toLocaleDateString('es')}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => { setShowFlags(!showFlags); setShowReset(false); }}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs rounded-lg transition-colors ${
              showFlags ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
            title="Funciones y límites"
            data-testid={`button-flags-toggle-${n.id}`}
          >
            <Sliders size={12} />
          </button>
          <button
            onClick={() => { setShowReset(!showReset); setShowFlags(false); }}
            className="flex items-center gap-1 px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors"
            title="Resetear contraseña"
            data-testid={`button-reset-pwd-toggle-${n.id}`}
          >
            <KeyRound size={12} />
          </button>
          {n.disabled ? (
            <button
              onClick={handleToggleDisable}
              disabled={toggling}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors disabled:opacity-50"
              data-testid={`button-enable-${n.id}`}
            >
              {toggling ? <Loader2 size={12} className="animate-spin" /> : <Power size={12} />}
              Habilitar
            </button>
          ) : (
            <button
              onClick={() => setShowDisableInput(!showDisableInput)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors"
              title="Deshabilitar"
              data-testid={`button-disable-toggle-${n.id}`}
            >
              <Ban size={12} />
            </button>
          )}
          {n.adminVerified ? (
            <span className="flex items-center gap-1 text-xs text-primary bg-primary/10 px-2.5 py-1 rounded-full font-medium" data-testid={`badge-verified-${n.id}`}>
              <ShieldCheck size={12} />
              Verificado
            </span>
          ) : (
            <>
              <button
                onClick={onApprove}
                disabled={loading}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                data-testid={`button-approve-${n.id}`}
            >
              {loading ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              Aprobar
            </button>
            <button
              onClick={onReject}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50"
              data-testid={`button-reject-${n.id}`}
            >
              <X size={12} />
            </button>
          </>
        )}
        </div>
      </div>

      {showDisableInput && !n.disabled && (
        <div className="flex items-center gap-2 pt-2 border-t border-border">
          <input
            type="text"
            placeholder="Motivo (opcional, ej: falta de pago)"
            value={disableReason}
            onChange={e => setDisableReason(e.target.value)}
            className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-red-400"
            data-testid={`input-disable-reason-${n.id}`}
          />
          <button
            onClick={handleToggleDisable}
            disabled={toggling}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
            data-testid={`button-confirm-disable-${n.id}`}
          >
            {toggling ? <Loader2 size={12} className="animate-spin" /> : <Ban size={12} />}
            Confirmar
          </button>
        </div>
      )}

      {showFlags && <FeatureFlagsPanel nutritionistId={n.id} />}

      {showReset && (
        <div className="space-y-2 pt-2 border-t border-border" data-testid={`reset-pwd-form-${n.id}`}>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Nueva contraseña (mín. 6)"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              data-testid={`input-reset-pwd-${n.id}`}
            />
            <button
              onClick={() => handleResetPassword()}
              disabled={resetting}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              data-testid={`button-reset-pwd-${n.id}`}
            >
              {resetting ? <Loader2 size={12} className="animate-spin" /> : <KeyRound size={12} />}
              Resetear
            </button>
          </div>
          <button
            onClick={() => handleResetPassword(true)}
            disabled={resetting}
            className="text-xs text-primary hover:text-primary/80 transition-colors"
            data-testid={`button-generate-temp-pwd-${n.id}`}
          >
            Generar contraseña temporal automática
          </button>
          {lastResetPwd && (
            <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 space-y-1.5">
              <p className="text-[11px] text-muted-foreground">Contraseña asignada:</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs font-mono text-primary bg-background px-2 py-1 rounded" data-testid={`text-temp-pwd-${n.id}`}>
                  {lastResetPwd}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(lastResetPwd);
                    toast({ title: 'Copiada', description: 'Contraseña copiada al portapapeles' });
                  }}
                  className="p-1.5 rounded bg-primary/20 text-primary hover:bg-primary/30 transition-colors"
                  data-testid={`button-copy-temp-pwd-${n.id}`}
                >
                  <Copy size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FeatureFlagsPanel({ nutritionistId }: { nutritionistId: string }) {
  const { toast } = useToast();
  const [flags, setFlags] = useState<NutritionistFeatureFlags | null>(null);
  const [usage, setUsage] = useState<{ clients: number; recipes: number; templates: number; plansWeek: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchFlags = async () => {
    try {
      setLoading(true);
      const [flagsRes, usageRes] = await Promise.all([
        apiRequest('GET', `/api/admin/feature-flags/${nutritionistId}`),
        apiRequest('GET', `/api/admin/usage/${nutritionistId}`),
      ]);
      const f = await flagsRes.json();
      setFlags(f);
      setUsage(await usageRes.json());
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchFlags(); }, [nutritionistId]);

  const handleToggleFlag = async (key: string, value: boolean) => {
    setSaving(true);
    try {
      const res = await apiRequest('PUT', `/api/admin/feature-flags/${nutritionistId}`, { [key]: value, preset: null });
      setFlags(await res.json());
    } catch {
      toast({ title: 'Error', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleLimitChange = async (key: string, value: number) => {
    setSaving(true);
    try {
      const res = await apiRequest('PUT', `/api/admin/feature-flags/${nutritionistId}`, { [key]: value, preset: null });
      setFlags(await res.json());
    } catch {
      toast({ title: 'Error', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handlePreset = async (preset: string) => {
    setSaving(true);
    try {
      const res = await apiRequest('POST', `/api/admin/feature-flags/${nutritionistId}/preset`, { preset });
      setFlags(await res.json());
      toast({ title: 'Preset aplicado', description: `Se aplicó el preset ${FEATURE_FLAG_PRESETS[preset as FeatureFlagPreset]?.label}` });
    } catch {
      toast({ title: 'Error', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-4 border-t border-border"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>;
  }

  const boolFlags = Object.entries(FEATURE_FLAG_LABELS);
  const limits = Object.entries(FEATURE_LIMIT_LABELS);

  return (
    <div className="pt-3 border-t border-border space-y-4" data-testid={`flags-panel-${nutritionistId}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5"><Sliders size={12} /> Funciones y límites</p>
        {flags?.preset && (() => {
          const presetDef = FEATURE_FLAG_PRESETS[flags.preset as FeatureFlagPreset];
          const label = presetDef?.label || flags.preset;
          const isInternal = presetDef && !presetDef.commercial;
          return (
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${isInternal ? 'bg-orange-500/10 text-orange-400' : 'bg-primary/10 text-primary'}`}>
              {label}
            </span>
          );
        })()}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FEATURE_FLAG_PRESET_KEYS.map(preset => {
          const p = FEATURE_FLAG_PRESETS[preset];
          const isActive = flags?.preset === preset;
          const isInternal = !p.commercial;
          return (
            <button
              key={preset}
              onClick={() => handlePreset(preset)}
              disabled={saving}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors border ${
                isActive
                  ? isInternal ? 'border-orange-500/50 bg-orange-500/10 text-orange-400' : 'border-primary bg-primary/10 text-primary'
                  : isInternal ? 'border-dashed border-orange-500/30 bg-background text-orange-400/60 hover:text-orange-400 hover:border-orange-500/50' : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/40'
              } disabled:opacity-50`}
              data-testid={`button-preset-${preset}-${nutritionistId}`}
            >
              <Zap size={10} className="inline mr-1" />
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {boolFlags.map(([key, label]) => {
          const val = flags ? (flags as any)[key] : true;
          return (
            <button
              key={key}
              onClick={() => handleToggleFlag(key, !val)}
              disabled={saving}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors border ${
                val
                  ? 'border-primary/30 bg-primary/10 text-primary'
                  : 'border-border bg-muted/30 text-muted-foreground'
              } disabled:opacity-50`}
              data-testid={`flag-${key}-${nutritionistId}`}
            >
              <div className={`w-3 h-3 rounded-full ${val ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {limits.map(([key, label]) => {
          const val = flags ? (flags as any)[key] : 10;
          const usageKey = key === 'maxClients' ? 'clients' : key === 'maxRecipes' ? 'recipes' : key === 'maxTemplates' ? 'templates' : key === 'maxPlansPerWeek' ? 'plansWeek' : null;
          const usageVal = usageKey && usage ? (usage as any)[usageKey] : null;
          return (
            <div key={key} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-muted/20 border border-border">
              <div>
                <p className="text-xs font-medium text-foreground">{label}</p>
                {usageVal !== null && (
                  <p className={`text-[10px] ${usageVal >= val ? 'text-red-400' : 'text-muted-foreground'}`}>
                    Uso: {usageVal} / {val}
                  </p>
                )}
              </div>
              <input
                type="number"
                min={0}
                value={val}
                onChange={e => handleLimitChange(key, Math.max(0, parseInt(e.target.value) || 0))}
                className="w-16 bg-background border border-border rounded-lg px-2 py-1 text-xs text-right text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                data-testid={`limit-${key}-${nutritionistId}`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewsTab() {
  const { toast } = useToast();
  const [plans, setPlans] = useState<PendingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [commentPlanId, setCommentPlanId] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  const fetchPlans = async () => {
    try {
      setLoading(true);
      const res = await apiRequest('GET', '/api/admin/reviews');
      setPlans(await res.json());
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar las revisiones', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPlans(); }, []);

  const approvePlan = async (planId: string) => {
    setActionLoading(planId);
    try {
      await apiRequest('POST', `/api/admin/reviews/${planId}/approve`);
      trackEvent('admin_approve_plan');
      toast({ title: 'Plan aprobado', description: 'El plan fue aprobado exitosamente.' });
      fetchPlans();
    } catch {
      toast({ title: 'Error', description: 'No se pudo aprobar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const requestChanges = async (planId: string) => {
    if (!comment.trim()) {
      toast({ title: 'Error', description: 'Escribí un comentario', variant: 'destructive' });
      return;
    }
    setActionLoading(planId);
    try {
      await apiRequest('POST', `/api/admin/reviews/${planId}/request-changes`, { comment: comment.trim() });
      toast({ title: 'Cambios solicitados', description: 'Se notificó al cliente.' });
      setCommentPlanId(null);
      setComment('');
      fetchPlans();
    } catch {
      toast({ title: 'Error', description: 'No se pudo enviar', variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold" data-testid="text-reviews-title">Planes pendientes de revisión</h2>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : plans.length === 0 ? (
        <div className="text-center py-12" data-testid="text-no-reviews">
          <ClipboardCheck className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No hay planes pendientes de revisión</p>
        </div>
      ) : (
        <div className="space-y-3">
          {plans.map(plan => (
            <div key={plan.id} className="bg-card border border-border rounded-xl overflow-hidden" data-testid={`card-review-${plan.id}`}>
              <div
                className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => setExpandedId(expandedId === plan.id ? null : plan.id)}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate" data-testid={`text-plan-name-${plan.id}`}>{plan.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {plan.clientName} · {plan.clientEmail}
                  </p>
                  {plan.submittedAt && (
                    <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                      Enviado: {new Date(plan.submittedAt).toLocaleDateString('es')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-full font-medium">PENDIENTE</span>
                  {expandedId === plan.id ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
                </div>
              </div>

              {expandedId === plan.id && (
                <div className="border-t border-border p-4 space-y-3">
                  <div className="flex gap-2">
                    <button
                      onClick={() => approvePlan(plan.id)}
                      disabled={actionLoading === plan.id}
                      className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                      data-testid={`button-approve-plan-${plan.id}`}
                    >
                      {actionLoading === plan.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      Aprobar plan
                    </button>
                    <button
                      onClick={() => setCommentPlanId(commentPlanId === plan.id ? null : plan.id)}
                      className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-amber-500/10 text-amber-500 rounded-lg hover:bg-amber-500/20 transition-colors"
                      data-testid={`button-request-changes-${plan.id}`}
                    >
                      <MessageSquare size={12} />
                      Pedir cambios
                    </button>
                  </div>

                  {commentPlanId === plan.id && (
                    <div className="space-y-2">
                      <textarea
                        value={comment}
                        onChange={e => setComment(e.target.value)}
                        placeholder="Describí los cambios necesarios..."
                        className="w-full bg-muted border border-border rounded-lg p-3 text-sm resize-none h-24 focus:outline-none focus:ring-1 focus:ring-primary"
                        data-testid={`input-comment-${plan.id}`}
                      />
                      <button
                        onClick={() => requestChanges(plan.id)}
                        disabled={actionLoading === plan.id || !comment.trim()}
                        className="px-4 py-2 text-xs font-medium bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50"
                        data-testid={`button-send-changes-${plan.id}`}
                      >
                        {actionLoading === plan.id ? <Loader2 size={12} className="animate-spin inline mr-1" /> : null}
                        Enviar comentario
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AcceptancesTab() {
  const { toast } = useToast();
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [nutritionists, setNutritionists] = useState<any[]>([]);
  const [selectedCoach, setSelectedCoach] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [pendingRes, b2bRes] = await Promise.all([
          apiRequest('GET', '/api/admin/pending-acceptances'),
          apiRequest('GET', '/api/admin/b2b-list'),
        ]);
        const pendingData = await pendingRes.json();
        const b2bData = await b2bRes.json();
        setPending(pendingData);
        setNutritionists(b2bData.filter((n: any) => n.adminVerified));
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const approve = async (userId: string) => {
    setProcessing(userId);
    try {
      const coachId = selectedCoach[userId] || undefined;
      await apiRequest('POST', `/api/admin/pending-acceptances/${userId}/approve`, { nutritionistId: coachId });
      trackEvent('admin_approve_user', { assigned: !!coachId });
      setPending(prev => prev.filter(u => u.id !== userId));
      toast({ title: 'Alta aprobada', description: coachId ? 'Usuario aprobado y asignado.' : 'Usuario aprobado sin asignar.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo aprobar.' });
    } finally {
      setProcessing(null);
    }
  };

  const reject = async (userId: string) => {
    setProcessing(userId);
    try {
      await apiRequest('POST', `/api/admin/pending-acceptances/${userId}/reject`);
      setPending(prev => prev.filter(u => u.id !== userId));
      toast({ title: 'Alta rechazada' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo rechazar.' });
    } finally {
      setProcessing(null);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold" data-testid="text-acceptances-title">Altas sin invitación</h2>
      <p className="text-xs text-muted-foreground -mt-4">
        Usuarios que se registraron sin link de invitación. Requieren aprobación manual.
      </p>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : pending.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl" data-testid="text-no-pending">
          No hay altas pendientes.
        </div>
      ) : (
        <div className="space-y-3">
          {pending.map(u => (
            <div
              key={u.id}
              className="bg-card border border-border rounded-xl p-4 space-y-3"
              data-testid={`card-acceptance-${u.id}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </div>
                <span className="text-[10px] text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-full font-semibold">
                  Pendiente
                </span>
              </div>

              <div>
                <label className="text-[11px] text-muted-foreground">Asignar nutricionista (opcional)</label>
                <select
                  value={selectedCoach[u.id] || ''}
                  onChange={e => setSelectedCoach(prev => ({ ...prev, [u.id]: e.target.value }))}
                  className="w-full mt-1 bg-muted border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  data-testid={`select-coach-${u.id}`}
                >
                  <option value="">Sin asignar</option>
                  {nutritionists.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.email})</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => approve(u.id)}
                  disabled={processing === u.id}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                  data-testid={`button-approve-${u.id}`}
                >
                  {processing === u.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Aprobar
                </button>
                <button
                  onClick={() => reject(u.id)}
                  disabled={processing === u.id}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 disabled:opacity-50"
                  data-testid={`button-reject-${u.id}`}
                >
                  <X size={14} />
                  Rechazar
                </button>
              </div>

              {u.createdAt && (
                <p className="text-[10px] text-muted-foreground">
                  Registrado {new Date(u.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BrandingSection() {
  const { toast } = useToast();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest('GET', '/api/admin/branding');
        const data = await res.json();
        setLogoUrl(data.logoUrl || null);
        setUpdatedAt(data.updatedAt || null);
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.svg')) {
      toast({ variant: 'destructive', title: 'Formato inválido', description: 'Solo se permite SVG.' });
      return;
    }
    if (file.size > 256 * 1024) {
      toast({ variant: 'destructive', title: 'Archivo muy grande', description: 'Máximo 256 KB.' });
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('wizfood_token')}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }
      const data = await res.json();
      setLogoUrl(data.logoUrl);
      setUpdatedAt(new Date().toISOString());
      const { invalidateBrandingCache } = await import('@/hooks/use-branding');
      invalidateBrandingCache();
      toast({ title: 'Logo global actualizado', description: 'El nuevo logo ya está visible en toda la app.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo subir.' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await apiRequest('POST', '/api/admin/branding/reset');
      setLogoUrl(null);
      setUpdatedAt(new Date().toISOString());
      const { invalidateBrandingCache } = await import('@/hooks/use-branding');
      invalidateBrandingCache();
      toast({ title: 'Logo restaurado', description: 'Se restauró el logo por defecto.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo restaurar.' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-4" data-testid="card-branding">
      <div>
        <h3 className="text-sm font-semibold flex items-center gap-2"><ImageIcon size={16} className="text-primary" /> Branding — Logo global</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Logo principal de Wizfood. Se muestra en login, barra superior y todas las pantallas (excepto invitaciones con logo de nutricionista).
        </p>
      </div>

      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      ) : (
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-muted/50 overflow-hidden shrink-0"
            data-testid="branding-logo-preview"
          >
            {logoUrl ? (
              <img src={logoUrl} alt="Logo Wizfood" className="w-full h-full object-contain p-1" />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm">W</div>
            )}
          </div>
          <div className="flex flex-col gap-2 flex-1">
            <label
              className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 cursor-pointer transition-colors"
              data-testid="button-upload-branding"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {uploading ? 'Subiendo...' : logoUrl ? 'Cambiar logo' : 'Subir logo SVG'}
              <input
                type="file"
                accept=".svg,image/svg+xml"
                className="hidden"
                onChange={handleUpload}
                disabled={uploading}
                data-testid="input-branding-file"
              />
            </label>
            {logoUrl && (
              <button
                onClick={handleReset}
                disabled={resetting}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border text-muted-foreground rounded-lg hover:text-foreground hover:border-foreground/30 transition-colors disabled:opacity-50"
                data-testid="button-reset-branding"
              >
                {resetting ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
                Restaurar logo por defecto
              </button>
            )}
            {updatedAt && (
              <p className="text-[10px] text-muted-foreground">
                Actualizado {new Date(updatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ConfigTab() {
  const { toast } = useToast();
  const [hours, setHours] = useState<number>(24);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest('GET', '/api/admin/config');
        const data = await res.json();
        setHours(data.unverifiedAccessHours ?? 24);
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest('PUT', '/api/admin/config', { unverifiedAccessHours: hours });
      toast({ title: 'Guardado', description: `Ventana de acceso: ${hours} horas.` });
    } catch {
      toast({ title: 'Error', description: 'No se pudo guardar', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const presets = [12, 24, 48, 72];

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold" data-testid="text-config-title">Configuración global</h2>

      <BrandingSection />

      <div className="bg-card border border-border rounded-xl p-5 space-y-4" data-testid="card-config-access-hours">
        <div>
          <h3 className="text-sm font-semibold">Ventana sin validación staff (horas)</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Tiempo que un usuario B2C puede usar la app sin ser verificado por un nutricionista.
          </p>
        </div>

        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="flex gap-2 flex-wrap">
              {presets.map(p => (
                <button
                  key={p}
                  onClick={() => setHours(p)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    hours === p
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted border-border text-muted-foreground hover:text-foreground'
                  }`}
                  data-testid={`button-preset-${p}`}
                >
                  {p}h
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs text-muted-foreground shrink-0">Personalizado:</label>
              <input
                type="number"
                value={hours}
                onChange={e => setHours(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-24 bg-muted border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                data-testid="input-custom-hours"
              />
              <span className="text-xs text-muted-foreground">horas</span>
            </div>

            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
              data-testid="button-save-config"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Guardar
            </button>
          </>
        )}
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-4" data-testid="card-repair-plans">
        <div>
          <h3 className="text-sm font-semibold">Reparar planes duplicados</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Corrige usuarios con más de 1 plan activo. Deja solo el más reciente como APPROVED y pasa el resto a DRAFT.
          </p>
        </div>
        <RepairPlansButton />
      </div>
    </div>
  );
}

function RepairPlansButton() {
  const { toast } = useToast();
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      const res = await apiRequest('POST', '/api/admin/repair-plans');
      const data = await res.json();
      toast({
        title: 'Reparación completada',
        description: `${data.usersFixed} usuario(s) corregidos, ${data.plansDeactivated} plan(es) desactivados.`,
      });
    } catch {
      toast({ title: 'Error', description: 'No se pudo ejecutar la reparación', variant: 'destructive' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <button
      onClick={run}
      disabled={running}
      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg hover:bg-amber-500/30 transition-colors disabled:opacity-50"
      data-testid="button-repair-plans"
    >
      {running ? <Loader2 size={14} className="animate-spin" /> : <Wrench size={14} />}
      Ejecutar reparación
    </button>
  );
}

function LogsTab() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [levelFilter, setLevelFilter] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const { toast } = useToast();

  const fetchLogs = async () => {
    try {
      const url = levelFilter ? `/api/admin/logs?level=${levelFilter}&limit=200` : '/api/admin/logs?limit=200';
      const res = await apiRequest('GET', url);
      const data = await res.json();
      setLogs(data);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los logs' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [levelFilter]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(fetchLogs, 5000);
    return () => clearInterval(interval);
  }, [autoRefresh, levelFilter]);

  const levelColors: Record<string, string> = {
    info: 'text-primary',
    warn: 'text-yellow-400',
    error: 'text-red-400',
  };

  return (
    <div className="space-y-4" data-testid="admin-logs-tab">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Logs del servidor</h2>
        <div className="flex items-center gap-2">
          <select
            value={levelFilter}
            onChange={e => setLevelFilter(e.target.value)}
            className="bg-card border border-border rounded-lg px-2 py-1 text-sm text-foreground"
            data-testid="select-log-level"
          >
            <option value="">Todos</option>
            <option value="info">Info</option>
            <option value="warn">Warn</option>
            <option value="error">Error</option>
          </select>
          <label className="flex items-center gap-1 text-xs text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} className="rounded" />
            Auto
          </label>
          <button onClick={fetchLogs} className="text-xs text-primary hover:underline" data-testid="button-refresh-logs">
            Actualizar
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{logs.length} entradas (últimas 200, en memoria)</p>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : logs.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">Sin logs disponibles</p>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="max-h-[600px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">Hora</th>
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">Nivel</th>
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">RID</th>
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">Mensaje</th>
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">ms</th>
                </tr>
              </thead>
              <tbody>
                {[...logs].reverse().map((log, i) => (
                  <tr key={i} className="border-t border-border/30 hover:bg-muted/10">
                    <td className="px-3 py-1.5 text-muted-foreground whitespace-nowrap font-mono">{log.ts?.slice(11, 19)}</td>
                    <td className={`px-3 py-1.5 font-semibold uppercase ${levelColors[log.level] || ''}`}>{log.level}</td>
                    <td className="px-3 py-1.5 text-muted-foreground font-mono">{log.requestId || '-'}</td>
                    <td className="px-3 py-1.5 text-foreground max-w-[400px] truncate">{log.message}</td>
                    <td className="px-3 py-1.5 text-muted-foreground font-mono">{log.durationMs ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface LibRecipe {
  id: string;
  name: string;
  country: string | null;
  mealSlot: string | null;
  macroType: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: any[];
  ownerName: string;
  ownerEmail: string | null;
  ownerRole: string;
  createdBy: string | null;
  ownerNutritionistId: string | null;
  dataComplete: boolean | null;
  image?: string | null;
  active?: boolean;
}

function getIngredientWarnings(ingredients: any[]): string[] {
  const w: string[] = [];
  if (!ingredients || ingredients.length === 0) {
    w.push('Sin ingredientes');
    return w;
  }
  for (const ing of ingredients) {
    const name = (ing.name || '').trim();
    if (/ y /i.test(name) || /\+/.test(name) || /&/.test(name)) {
      w.push(`Compuesto: "${name}"`);
    }
    if (/\d+\s*(g|ml|kg|ud|piezas?|cucharada)/i.test(name)) {
      w.push(`Cantidad en nombre: "${name}"`);
    }
    if (!ing.canonicalId) {
      w.push(`Sin ID canónico: "${name}"`);
    }
  }
  return w;
}

const PAGE_SIZE = 30;

function LibraryTab() {
  const { toast } = useToast();
  const [recipes, setRecipes] = useState<LibRecipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [ownerFilter, setOwnerFilter] = useState<'ALL' | 'ADMIN' | 'B2B'>('ALL');
  const [warningsOnly, setWarningsOnly] = useState(false);
  const [noImageOnly, setNoImageOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [detailRecipe, setDetailRecipe] = useState<LibRecipe | null>(null);
  const [showBatchUpload, setShowBatchUpload] = useState(false);
  const [inactiveOnly, setInactiveOnly] = useState(false);
  const [togglingActive, setTogglingActive] = useState<string | null>(null);

  const handleImageUpdated = (recipeId: string, objectPath: string) => {
    setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, image: objectPath } : r));
  };

  const handleToggleRecipeActive = async (recipeId: string, currentActive: boolean) => {
    setTogglingActive(recipeId);
    try {
      await apiRequest('PATCH', `/api/admin/recipes/${recipeId}/toggle-active`);
      setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, active: !currentActive } : r));
      toast({ title: currentActive ? 'Receta desactivada' : 'Receta activada' });
    } catch {
      toast({ title: 'Error', description: 'No se pudo cambiar el estado', variant: 'destructive' });
    } finally {
      setTogglingActive(null);
    }
  };

  useEffect(() => {
    setLoading(true);
    apiRequest('GET', '/api/admin/recipes-library')
      .then(r => r.json())
      .then(data => setRecipes(Array.isArray(data) ? data : []))
      .catch(() => toast({ title: 'Error', description: 'No se pudieron cargar las recetas', variant: 'destructive' }))
      .finally(() => setLoading(false));
  }, []);

  const filtered = recipes.filter(r => {
    if (countryFilter !== 'ALL' && (r.country || 'GLOBAL') !== countryFilter) return false;
    if (ownerFilter !== 'ALL' && r.ownerRole !== ownerFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!r.name.toLowerCase().includes(q)) return false;
    }
    if (warningsOnly) {
      const w = getIngredientWarnings(r.ingredients || []);
      if (w.length === 0) return false;
    }
    if (noImageOnly && r.image) return false;
    if (inactiveOnly && r.active !== false) return false;
    return true;
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  useEffect(() => { setPage(0); }, [searchQuery, countryFilter, ownerFilter, warningsOnly, noImageOnly, inactiveOnly]);

  const noImageCount = recipes.filter(r => !r.image).length;

  const countryCounts = recipes.reduce<Record<string, number>>((acc, r) => {
    const c = r.country || 'GLOBAL';
    acc[c] = (acc[c] || 0) + 1;
    return acc;
  }, {});

  const handleExportCsv = () => {
    const headers = ['País', 'Tipo comida', 'Nombre', 'Owner', 'Rol', 'Calorías', 'Proteína', 'Carbos', 'Grasa', 'Ing. 1', 'Ing. 2', 'Ing. 3', 'Ing. 4', 'Ing. 5', 'Ing. 6', '# Ingredientes', 'Warnings'];
    const rows = filtered.map(r => {
      const ings = (r.ingredients || []) as any[];
      const warnings = getIngredientWarnings(ings);
      return [
        r.country || 'GLOBAL',
        r.mealSlot || '',
        `"${r.name.replace(/"/g, '""')}"`,
        `"${r.ownerName.replace(/"/g, '""')}"`,
        r.ownerRole,
        r.calories,
        r.protein,
        r.carbs,
        r.fat,
        ...Array.from({ length: 6 }, (_, i) => ings[i] ? `"${ings[i].name?.replace(/"/g, '""') || ''}"` : ''),
        ings.length,
        warnings.length > 0 ? `"${warnings.join('; ').replace(/"/g, '""')}"` : '',
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wizfood_library_${countryFilter}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'CSV exportado', description: `${filtered.length} recetas exportadas.` });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <span className="ml-2 text-muted-foreground text-sm">Cargando biblioteca...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="admin-library-tab">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" />
            Biblioteca de Recetas
          </h2>
          <p className="text-xs text-muted-foreground">{recipes.length} recetas totales · QA de ingredientes por país</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowBatchUpload(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary text-sm rounded-xl transition-colors"
            data-testid="button-batch-upload"
          >
            <ImageIcon className="w-4 h-4" /> Imágenes ({noImageCount} sin)
          </button>
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary text-sm rounded-xl transition-colors"
            data-testid="button-export-csv"
          >
            <Download className="w-4 h-4" /> CSV ({filtered.length})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center bg-card border border-border rounded-xl p-3">
        <div className="flex items-center gap-1.5">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Filtros:</span>
        </div>

        <select
          value={countryFilter}
          onChange={e => setCountryFilter(e.target.value)}
          className="bg-muted border border-border rounded-lg px-2 py-1.5 text-xs"
          data-testid="select-country-filter"
        >
          <option value="ALL">Todos los países ({recipes.length})</option>
          {COUNTRY_OPTIONS.map(c => (
            <option key={c.code} value={c.code}>{c.flag} {c.label} ({countryCounts[c.code] || 0})</option>
          ))}
          {Object.keys(countryCounts).filter(k => !COUNTRY_OPTIONS.some(c => c.code === k) && k !== 'GLOBAL').map(k => (
            <option key={k} value={k}>{k} ({countryCounts[k]})</option>
          ))}
        </select>

        <select
          value={ownerFilter}
          onChange={e => setOwnerFilter(e.target.value as any)}
          className="bg-muted border border-border rounded-lg px-2 py-1.5 text-xs"
          data-testid="select-owner-filter"
        >
          <option value="ALL">Todos los owners</option>
          <option value="ADMIN">Admin / Sistema</option>
          <option value="B2B">Nutricionistas</option>
        </select>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={warningsOnly}
            onChange={e => setWarningsOnly(e.target.checked)}
            className="rounded accent-primary"
            data-testid="checkbox-warnings-only"
          />
          <span className="text-xs text-amber-400 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Solo con warnings
          </span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={noImageOnly}
            onChange={e => setNoImageOnly(e.target.checked)}
            className="rounded accent-primary"
            data-testid="checkbox-no-image-only"
          />
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <ImageIcon className="w-3 h-3" /> Sin imagen ({noImageCount})
          </span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={inactiveOnly}
            onChange={e => setInactiveOnly(e.target.checked)}
            className="rounded accent-primary"
            data-testid="checkbox-inactive-only"
          />
          <span className="text-xs text-red-400 flex items-center gap-1">
            <Ban className="w-3 h-3" /> Inactivas ({recipes.filter(r => r.active === false).length})
          </span>
        </label>

        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre..."
            className="w-full bg-muted border border-border rounded-lg pl-8 pr-3 py-1.5 text-xs"
            data-testid="input-search-recipes"
          />
        </div>
      </div>

      <div className="text-xs text-muted-foreground">
        Mostrando {paginated.length} de {filtered.length} recetas
        {totalPages > 1 && ` · Página ${page + 1} de ${totalPages}`}
      </div>

      <div className="overflow-x-auto border border-border rounded-xl">
        <table className="w-full text-xs" data-testid="table-recipes-library">
          <thead>
            <tr className="bg-muted/50 border-b border-border">
              <th className="text-center px-2 py-2 font-medium text-muted-foreground whitespace-nowrap w-8">📷</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">País</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Tipo</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap min-w-[200px]">Receta</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Owner</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 1</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 2</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 3</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 4</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 5</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Ing. 6</th>
              <th className="text-center px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">#</th>
              <th className="text-center px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Warnings</th>
              <th className="text-center px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Acción</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map(r => {
              const ings = (r.ingredients || []) as any[];
              const warnings = getIngredientWarnings(ings);
              const hasWarnings = warnings.length > 0;
              return (
                <tr key={r.id} className={`border-b border-border/50 hover:bg-muted/30 transition-colors ${hasWarnings ? 'bg-amber-500/5' : ''}`} data-testid={`row-recipe-${r.id}`}>
                  <td className="px-2 py-2 text-center">
                    {r.image ? (
                      <span className="text-green-400 text-[10px]" title="Tiene imagen">✓</span>
                    ) : (
                      <InlineImageUpload
                        recipeId={r.id}
                        recipeName={r.name}
                        hasImage={!!r.image}
                        onImageUpdated={handleImageUpdated}
                        compact
                      />
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span title={r.country || 'GLOBAL'}>{getCountryFlag(r.country)}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground capitalize">{r.mealSlot || '—'}</td>
                  <td className="px-3 py-2 font-medium max-w-[220px] truncate" title={r.name}>
                    <span className={r.active === false ? 'line-through text-muted-foreground' : ''}>{r.name}</span>
                    {r.active === false && <span className="ml-1.5 text-[9px] bg-red-500/15 text-red-400 px-1 py-0.5 rounded font-medium">Inactiva</span>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${r.ownerRole === 'ADMIN' ? 'bg-red-500/10 text-red-400' : 'bg-primary/10 text-primary'}`}>
                      {r.ownerRole === 'ADMIN' ? 'Admin' : r.ownerName}
                    </span>
                  </td>
                  {Array.from({ length: 6 }, (_, i) => (
                    <td key={i} className="px-3 py-2 whitespace-nowrap max-w-[120px] truncate text-muted-foreground" title={ings[i]?.name}>
                      {ings[i] ? (
                        <span className={!ings[i].canonicalId ? 'text-amber-400' : ''}>
                          {ings[i].name}{ings[i].quantity ? ` (${ings[i].quantity}${ings[i].unit || ''})` : ''}
                        </span>
                      ) : '—'}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center">
                    <span className="text-muted-foreground">{ings.length}</span>
                    {ings.length > 6 && <span className="text-[10px] text-primary ml-0.5">+{ings.length - 6}</span>}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {hasWarnings ? (
                      <button
                        onClick={() => setDetailRecipe(r)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] hover:bg-amber-500/25 transition-colors"
                        title={warnings.join('\n')}
                        data-testid={`badge-warnings-${r.id}`}
                      >
                        <AlertTriangle className="w-3 h-3" /> {warnings.length}
                      </button>
                    ) : (
                      <span className="text-green-400 text-[10px]">✓</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="flex items-center gap-1 justify-center">
                      <button
                        onClick={() => handleToggleRecipeActive(r.id, r.active !== false)}
                        disabled={togglingActive === r.id}
                        className={`p-1 rounded transition-colors ${r.active === false ? 'text-green-400 hover:bg-green-500/10' : 'text-red-400 hover:bg-red-500/10'}`}
                        title={r.active === false ? 'Activar receta' : 'Desactivar receta'}
                        data-testid={`button-toggle-active-${r.id}`}
                      >
                        {togglingActive === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : r.active === false ? <Power className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                      {r.image && (
                        <InlineImageUpload
                          recipeId={r.id}
                          recipeName={r.name}
                          hasImage={!!r.image}
                          onImageUpdated={handleImageUpdated}
                          compact
                        />
                      )}
                      <button
                        onClick={() => setDetailRecipe(r)}
                        className="p-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                        title="Ver detalle"
                        data-testid={`button-view-${r.id}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={`/recipes/${r.id}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                        title="Editar receta"
                        data-testid={`button-edit-${r.id}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 py-2">
          <button
            onClick={() => setPage(p => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-3 py-1.5 bg-muted rounded-lg text-xs disabled:opacity-40 hover:bg-muted/80 transition-colors"
            data-testid="button-prev-page"
          >
            Anterior
          </button>
          <span className="text-xs text-muted-foreground">
            {page + 1} / {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="px-3 py-1.5 bg-muted rounded-lg text-xs disabled:opacity-40 hover:bg-muted/80 transition-colors"
            data-testid="button-next-page"
          >
            Siguiente
          </button>
        </div>
      )}

      {filtered.length === 0 && (
        <div className="text-center text-muted-foreground text-sm py-10">
          No se encontraron recetas con los filtros seleccionados.
        </div>
      )}

      {detailRecipe && (
        <RecipeDetailDrawer recipe={detailRecipe} onClose={() => setDetailRecipe(null)} />
      )}

      {showBatchUpload && (
        <BatchImageUploadModal
          recipes={recipes.map(r => ({ id: r.id, name: r.name, image: r.image }))}
          onClose={() => setShowBatchUpload(false)}
          onImageUpdated={handleImageUpdated}
        />
      )}
    </div>
  );
}

function RecipeDetailDrawer({ recipe, onClose }: { recipe: LibRecipe; onClose: () => void }) {
  const ings = (recipe.ingredients || []) as any[];
  const warnings = getIngredientWarnings(ings);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" data-testid="drawer-recipe-detail">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-card border-l border-border overflow-y-auto p-6 space-y-5 animate-in slide-in-from-right duration-300">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold">{recipe.name}</h3>
            <p className="text-xs text-muted-foreground mt-1">
              {getCountryFlag(recipe.country)} {recipe.country || 'GLOBAL'} · {recipe.mealSlot || 'Sin tipo'} · {recipe.calories} kcal
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted" data-testid="button-close-drawer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 flex-wrap">
          <span className={`text-[10px] px-2 py-0.5 rounded-full ${recipe.ownerRole === 'ADMIN' ? 'bg-red-500/10 text-red-400' : 'bg-primary/10 text-primary'}`}>
            {recipe.ownerRole === 'ADMIN' ? 'Admin / Sistema' : `B2B: ${recipe.ownerName}`}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
            P:{recipe.protein}g C:{recipe.carbs}g G:{recipe.fat}g
          </span>
        </div>

        {warnings.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 space-y-1">
            <p className="text-xs font-medium text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> {warnings.length} warning(s)
            </p>
            {warnings.map((w, i) => (
              <p key={i} className="text-[11px] text-amber-300/80 pl-5">• {w}</p>
            ))}
          </div>
        )}

        <div>
          <h4 className="text-sm font-semibold mb-2">Ingredientes ({ings.length})</h4>
          <div className="space-y-1.5">
            {ings.map((ing: any, i: number) => {
              const hasCompound = / y /i.test(ing.name) || /\+/.test(ing.name) || /&/.test(ing.name);
              const hasQtyInName = /\d+\s*(g|ml|kg|ud|piezas?|cucharada)/i.test(ing.name);
              const noCanonical = !ing.canonicalId;
              const hasIssue = hasCompound || hasQtyInName || noCanonical;
              return (
                <div key={i} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${hasIssue ? 'bg-amber-500/10 border border-amber-500/20' : 'bg-muted/50'}`} data-testid={`detail-ing-${i}`}>
                  <span className="text-muted-foreground w-5 text-right shrink-0">{i + 1}.</span>
                  <span className={`flex-1 ${hasIssue ? 'text-amber-300' : 'text-foreground'}`}>
                    {ing.name}
                  </span>
                  <span className="text-muted-foreground shrink-0">{ing.quantity} {ing.unit}</span>
                  <div className="flex gap-1 shrink-0">
                    {noCanonical && <span className="px-1 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[9px]">sin ID</span>}
                    {hasCompound && <span className="px-1 py-0.5 rounded bg-red-500/20 text-red-400 text-[9px]">compuesto</span>}
                    {hasQtyInName && <span className="px-1 py-0.5 rounded bg-orange-500/20 text-orange-400 text-[9px]">qty en nombre</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <a
            href={`/recipes/${recipe.id}/edit`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors"
            data-testid="button-edit-recipe-drawer"
          >
            <ExternalLink className="w-4 h-4" /> Editar receta
          </a>
          <button
            onClick={onClose}
            className="px-4 py-2.5 bg-muted text-muted-foreground rounded-xl text-sm hover:bg-muted/80 transition-colors"
            data-testid="button-close-detail"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuditIngredient {
  name: string;
  normalizedName: string;
  count: number;
  recipeCount: number;
  recipes: { id: string; name: string; country: string | null }[];
  countries: string[];
}

function findSimilarIngredients(ingredients: AuditIngredient[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  const normalized = ingredients.map(i => i.normalizedName);

  for (let i = 0; i < normalized.length; i++) {
    const base = normalized[i];
    const words = base.split(/\s+/);
    if (words.length === 0) continue;
    const root = words[0];
    if (root.length < 3) continue;

    if (!groups.has(root)) groups.set(root, []);
    const group = groups.get(root)!;
    if (!group.includes(base)) group.push(base);
  }

  const result = new Map<string, string[]>();
  for (const [root, members] of groups) {
    if (members.length > 1) result.set(root, members);
  }
  return result;
}

function IngredientsAuditTab() {
  const { toast } = useToast();
  const [ingredients, setIngredients] = useState<AuditIngredient[]>([]);
  const [totalRecipes, setTotalRecipes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'frequency' | 'name'>('frequency');
  const [showDuplicatesOnly, setShowDuplicatesOnly] = useState(false);
  const [expandedIngredient, setExpandedIngredient] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ oldName: string; newName: string } | null>(null);
  const [renameLoading, setRenameLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest('GET', '/api/admin/ingredients');
        const data = await res.json();
        setIngredients(data.ingredients || []);
        setTotalRecipes(data.totalRecipes || 0);
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los ingredientes.' });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const similarGroups = findSimilarIngredients(ingredients);
  const duplicateNormalized = new Set<string>();
  for (const members of similarGroups.values()) {
    for (const m of members) duplicateNormalized.add(m);
  }

  const filtered = ingredients.filter(ing => {
    if (search && !ing.normalizedName.includes(search.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) return false;
    if (countryFilter !== 'ALL' && !ing.countries.includes(countryFilter)) return false;
    if (showDuplicatesOnly && !duplicateNormalized.has(ing.normalizedName)) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'frequency') return b.recipeCount - a.recipeCount;
    return a.name.localeCompare(b.name, 'es');
  });

  const reloadIngredients = async () => {
    try {
      const res = await fetch('/api/admin/ingredients', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('wizfood_token')}` },
      });
      if (res.ok) {
        const data = await res.json();
        setIngredients(data.ingredients || []);
        setTotalRecipes(data.totalRecipes || 0);
      }
    } catch {}
  };

  const handleRename = async () => {
    if (!renaming || !renaming.newName.trim()) return;
    setRenameLoading(true);
    try {
      const token = localStorage.getItem('wizfood_token');
      const res = await fetch('/api/admin/ingredients/rename', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ oldName: renaming.oldName, newName: renaming.newName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Error', description: data.message || 'No se pudo renombrar.' });
        return;
      }
      const mergeNote = data.merged > 0 ? ` (${data.merged} unificada${data.merged !== 1 ? 's' : ''})` : '';
      toast({ title: data.merged > 0 ? 'Ingredientes unificados' : 'Ingrediente renombrado', description: `"${renaming.oldName}" → "${renaming.newName.trim()}" en ${data.updated} receta${data.updated !== 1 ? 's' : ''}${mergeNote}.` });
      setRenaming(null);
      setExpandedIngredient(null);
      await reloadIngredients();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'No se pudo renombrar el ingrediente.' });
    } finally {
      setRenameLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Analizando ingredientes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="admin-ingredients-tab">
      <div>
        <h3 className="font-bold text-lg">Auditoría de Ingredientes</h3>
        <p className="text-sm text-muted-foreground">
          {ingredients.length} ingredientes únicos en {totalRecipes} recetas
          {showDuplicatesOnly && ` · ${filtered.length} posibles duplicados`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <input
            type="text"
            placeholder="Buscar ingrediente..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            data-testid="input-ingredient-search"
          />
        </div>

        <select
          value={countryFilter}
          onChange={e => setCountryFilter(e.target.value)}
          className="px-3 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          data-testid="select-ingredient-country"
        >
          <option value="ALL">Todos los países</option>
          {COUNTRY_OPTIONS.map(c => (
            <option key={c.code} value={c.code}>{c.flag} {c.label}</option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value as 'frequency' | 'name')}
          className="px-3 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          data-testid="select-ingredient-sort"
        >
          <option value="frequency">Por frecuencia</option>
          <option value="name">Por nombre</option>
        </select>

        <button
          onClick={() => setShowDuplicatesOnly(!showDuplicatesOnly)}
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm border transition-colors ${
            showDuplicatesOnly
              ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
              : 'border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
          data-testid="button-toggle-duplicates"
        >
          <AlertOctagon size={14} />
          Duplicados
        </button>
      </div>

      <div className="max-h-[70vh] overflow-y-auto space-y-1.5">
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm border border-border rounded-xl">
            No se encontraron ingredientes con estos filtros.
          </div>
        ) : sorted.map(ing => {
          const isDuplicate = duplicateNormalized.has(ing.normalizedName);
          const isExpanded = expandedIngredient === ing.normalizedName;

          return (
            <div
              key={ing.normalizedName}
              className={`border rounded-xl overflow-hidden transition-colors ${
                isDuplicate ? 'border-amber-500/30 bg-amber-500/5' : 'border-border bg-card'
              }`}
            >
              <div
                className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/20 transition-colors"
                onClick={() => setExpandedIngredient(isExpanded ? null : ing.normalizedName)}
                data-testid={`row-ingredient-${ing.normalizedName}`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isDuplicate && <AlertTriangle size={14} className="text-amber-400 shrink-0" />}
                    <span className="text-sm font-medium break-words">{ing.name}</span>
                    {ing.countries.length > 0 && (
                      <span className="text-xs text-muted-foreground shrink-0">
                        {ing.countries.map(c => getCountryFlag(c)).join(' ')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    <span>{ing.recipeCount} receta{ing.recipeCount !== 1 ? 's' : ''}</span>
                    <span className="w-px h-3 bg-border" />
                    <span>{ing.count} uso{ing.count !== 1 ? 's' : ''}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenaming({ oldName: ing.name, newName: ing.name });
                    }}
                    className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                    title="Renombrar ingrediente"
                    data-testid={`button-rename-${ing.normalizedName}`}
                  >
                    <Edit2 size={16} />
                  </button>
                  <ChevronDown size={16} className={`text-muted-foreground transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </div>
              </div>

              {isExpanded && (
                <div className="px-4 pb-3 pt-0 space-y-2 border-t border-border/50">
                  {isDuplicate && (
                    <div className="flex items-center gap-2 px-3 py-2 mt-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                      <AlertTriangle size={12} className="text-amber-400 shrink-0" />
                      <span className="text-xs text-amber-300">Posible duplicado — variantes similares con la misma raíz.</span>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider pt-2">
                    Aparece en {ing.recipeCount} receta{ing.recipeCount !== 1 ? 's' : ''}:
                  </p>
                  <div className="space-y-1">
                    {ing.recipes.map(r => (
                      <a
                        key={r.id}
                        href={`/recipes/${r.id}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-foreground/80 hover:text-primary hover:bg-muted/30 transition-colors group"
                        data-testid={`link-recipe-${r.id}-${ing.normalizedName}`}
                      >
                        <ArrowRight size={12} className="text-muted-foreground group-hover:text-primary shrink-0" />
                        <span className="break-words flex-1">{r.name}</span>
                        {r.country && (
                          <span className="text-xs text-muted-foreground shrink-0">{getCountryFlag(r.country)}</span>
                        )}
                        <ExternalLink size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {renaming && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setRenaming(null)}>
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full space-y-4" onClick={e => e.stopPropagation()} data-testid="dialog-rename-ingredient">
            {(() => {
              const normFn = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
              const newNorm = normFn(renaming.newName);
              const oldNorm = normFn(renaming.oldName);
              const existingTarget = newNorm && newNorm !== oldNorm
                ? ingredients.find(i => normFn(i.name) === newNorm)
                : null;
              const willMerge = !!existingTarget;

              return (
                <>
                  <h3 className="font-bold text-lg">{willMerge ? 'Unificar ingredientes' : 'Renombrar ingrediente'}</h3>
                  <p className="text-sm text-muted-foreground">
                    {willMerge
                      ? <>Se unificará <strong>"{renaming.oldName}"</strong> con <strong>"{existingTarget!.name}"</strong>. Las recetas que tengan ambos quedarán solo con <strong>"{renaming.newName.trim()}"</strong>.</>
                      : <>Esto renombrará <strong>"{renaming.oldName}"</strong> en todas las recetas donde aparece.</>
                    }
                  </p>
                  {willMerge && (
                    <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                      <AlertTriangle size={14} className="text-amber-400 shrink-0" />
                      <span className="text-xs text-amber-300">
                        "{existingTarget!.name}" ya existe ({existingTarget!.recipeCount} receta{existingTarget!.recipeCount !== 1 ? 's' : ''}). Ambos se fusionarán en uno solo.
                      </span>
                    </div>
                  )}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">Nombre actual</label>
                    <input
                      type="text"
                      value={renaming.oldName}
                      disabled
                      className="w-full px-3 py-2 bg-muted/50 border border-border rounded-xl text-sm opacity-60"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">Nuevo nombre</label>
                    <input
                      type="text"
                      value={renaming.newName}
                      onChange={e => setRenaming(prev => prev ? { ...prev, newName: e.target.value } : null)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                      autoFocus
                      data-testid="input-rename-new-name"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={() => setRenaming(null)}
                      className="flex-1 px-4 py-2.5 bg-muted text-muted-foreground rounded-xl text-sm hover:bg-muted/80 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleRename}
                      disabled={renameLoading || !renaming.newName.trim() || renaming.newName.trim() === renaming.oldName}
                      className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 ${
                        willMerge
                          ? 'bg-amber-500 text-black hover:bg-amber-400'
                          : 'bg-primary text-primary-foreground hover:bg-primary/90'
                      }`}
                      data-testid="button-confirm-rename"
                    >
                      {renameLoading
                        ? <Loader2 size={14} className="animate-spin mx-auto" />
                        : willMerge ? 'Unificar ingredientes' : 'Renombrar en todas las recetas'
                      }
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

function formatRelativeTime(iso: string | null): string {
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

function AccessReportTab() {
  const { toast } = useToast();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<'logins30d' | 'lastLoginAt'>('lastLoginAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'B2C' | 'B2B' | 'ADMIN'>('ALL');

  useEffect(() => {
    apiRequest('GET', '/api/admin/access-report')
      .then(r => r.json())
      .then(setData)
      .catch(() => toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar accesos.' }))
      .finally(() => setLoading(false));
  }, []);

  const filtered = data.filter(r => roleFilter === 'ALL' || r.role === roleFilter);
  const sorted = [...filtered].sort((a, b) => {
    if (sortField === 'logins30d') {
      return sortDir === 'desc' ? b.logins30d - a.logins30d : a.logins30d - b.logins30d;
    }
    const aTime = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
    const bTime = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
    return sortDir === 'desc' ? bTime - aTime : aTime - bTime;
  });

  const toggleSort = (field: 'logins30d' | 'lastLoginAt') => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const ROLE_LABELS: Record<string, string> = { B2C: 'Paciente', B2B: 'Nutricionista', ADMIN: 'Admin' };
  const ROLE_COLORS: Record<string, string> = {
    B2C: 'bg-primary/10 text-primary',
    B2B: 'bg-blue-500/10 text-blue-400',
    ADMIN: 'bg-red-500/10 text-red-400',
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const totalUsers = data.length;
  const activeUsers = data.filter(r => r.logins30d > 0).length;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <LogIn size={20} className="text-primary" /> Reporte de accesos
        </h2>
        <p className="text-sm text-muted-foreground">Actividad de todos los usuarios en los últimos 30 días</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-foreground">{totalUsers}</div>
          <div className="text-[10px] text-muted-foreground">Total usuarios</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-primary">{activeUsers}</div>
          <div className="text-[10px] text-muted-foreground">Activos (30d)</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-muted-foreground">{totalUsers - activeUsers}</div>
          <div className="text-[10px] text-muted-foreground">Inactivos</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-foreground">{totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0}%</div>
          <div className="text-[10px] text-muted-foreground">Tasa actividad</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {(['ALL', 'B2C', 'B2B', 'ADMIN'] as const).map(r => (
          <button
            key={r}
            onClick={() => setRoleFilter(r)}
            className={`px-3 py-1.5 text-xs rounded-full font-medium transition-colors ${
              roleFilter === r
                ? 'bg-primary text-primary-foreground'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
            data-testid={`filter-role-${r.toLowerCase()}`}
          >
            {r === 'ALL' ? 'Todos' : ROLE_LABELS[r]}
          </button>
        ))}
        <div className="flex-1" />
        <button
          onClick={() => toggleSort('lastLoginAt')}
          className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-full font-medium transition-colors ${
            sortField === 'lastLoginAt' ? 'bg-primary/10 text-primary border border-primary/30' : 'bg-card border border-border text-muted-foreground'
          }`}
          data-testid="sort-admin-last-access"
        >
          <ArrowUpDown size={12} />
          Último acceso {sortField === 'lastLoginAt' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
        </button>
        <button
          onClick={() => toggleSort('logins30d')}
          className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-full font-medium transition-colors ${
            sortField === 'logins30d' ? 'bg-primary/10 text-primary border border-primary/30' : 'bg-card border border-border text-muted-foreground'
          }`}
          data-testid="sort-admin-logins-30d"
        >
          <ArrowUpDown size={12} />
          Accesos 30d {sortField === 'logins30d' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">
          <Clock className="w-8 h-8 mx-auto mb-3 opacity-40" />
          <p>Sin datos de acceso aún.</p>
          <p className="text-xs mt-1">Los accesos se registran automáticamente en cada inicio de sesión.</p>
        </div>
      ) : (
        <>
          <div className="hidden md:grid md:grid-cols-[1fr_100px_100px_140px] gap-4 px-4 text-[10px] text-muted-foreground uppercase tracking-wider font-semibold border-b border-border pb-2">
            <span>Usuario</span>
            <span className="text-center">Rol</span>
            <span className="text-center">30 días</span>
            <span className="text-right">Último acceso</span>
          </div>

          <div className="space-y-2">
            {sorted.map((row) => (
              <div
                key={row.userId}
                className="bg-card border border-border rounded-xl p-3 sm:p-4 md:grid md:grid-cols-[1fr_100px_100px_140px] md:items-center md:gap-4"
                data-testid={`admin-access-row-${row.userId}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                    {row.name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{row.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{row.email}</div>
                  </div>
                </div>
                <div className="flex md:justify-center mt-2 md:mt-0 pl-11 md:pl-0">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${ROLE_COLORS[row.role] || 'bg-muted text-muted-foreground'}`}>
                    {ROLE_LABELS[row.role] || row.role}
                  </span>
                </div>
                <div className="flex md:justify-center items-center gap-1 mt-1 md:mt-0 pl-11 md:pl-0">
                  <span className={`text-lg font-bold ${row.logins30d > 0 ? 'text-primary' : 'text-muted-foreground'}`} data-testid={`admin-logins30d-${row.userId}`}>
                    {row.logins30d}
                  </span>
                  <span className="text-[10px] text-muted-foreground md:hidden">accesos (30d)</span>
                </div>
                <div className="md:text-right pl-11 md:pl-0 mt-1 md:mt-0">
                  <span className={`text-xs ${row.lastLoginAt ? 'text-muted-foreground' : 'text-muted-foreground/50 italic'}`} data-testid={`admin-last-login-${row.userId}`}>
                    {formatRelativeTime(row.lastLoginAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
