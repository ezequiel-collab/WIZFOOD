import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation, useParams } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { ArrowLeft, FileText, ChevronRight, Loader2, Pencil, Save, X, Wand2, CalendarHeart, MessageSquare, Plus, Trash2, Phone, Flag, Star, Settings2, BarChart3, Globe, AlertTriangle, Trophy, ChevronDown, ShieldCheck, ShieldAlert, CalendarPlus, UserCheck, Target, TrendingDown, TrendingUp, Minus, History, Zap, Utensils, Mic, LayoutTemplate, Ban, Power } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { COUNTRY_OPTIONS, CHALLENGE_RULE_LABELS, MACRO_TYPES, MACRO_TYPE_LABELS, RECOMMENDATION_TEMPLATES } from '@shared/schema';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

const TASK_LABELS: Record<string, string> = {
  FOLLOW_UP: 'Seguimiento',
  CALL: 'Llamada',
  ADJUSTMENT: 'Ajuste',
};

const FIELD_LABELS: Record<string, string> = {
  country: 'País',
  sex: 'Sexo',
  age: 'Edad',
  height: 'Estatura',
  weight: 'Peso',
  goal: 'Objetivo',
  activityLevel: 'Nivel de actividad',
  mealsPerDay: 'Comidas por día',
};

const VALID_GOALS = ['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_MUSCLE', 'fat_loss', 'maintenance', 'muscle_gain', 'recomposition'];
const VALID_ACTIVITY = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE', 'sedentary', 'light', 'moderate', 'active', 'high'];

function getClientProfileMissingFields(pd: any): string[] {
  if (!pd) return Object.values(FIELD_LABELS);
  const missing: string[] = [];
  if (!pd.country || (typeof pd.country === 'string' && !pd.country.trim())) missing.push(FIELD_LABELS.country);
  if (pd.sex !== 'M' && pd.sex !== 'F') missing.push(FIELD_LABELS.sex);
  const age = Number(pd.age);
  if (!pd.age || !Number.isInteger(age) || age <= 0) missing.push(FIELD_LABELS.age);
  const height = Number(pd.height);
  if (!pd.height || !Number.isInteger(height) || height <= 0) missing.push(FIELD_LABELS.height);
  const weight = Number(pd.weight);
  if (!pd.weight || !Number.isInteger(weight) || weight <= 0) missing.push(FIELD_LABELS.weight);
  if (!pd.goal || !VALID_GOALS.includes(pd.goal)) missing.push(FIELD_LABELS.goal);
  if (!pd.activityLevel || !VALID_ACTIVITY.includes(pd.activityLevel)) missing.push(FIELD_LABELS.activityLevel);
  const mealsPerDay = Number(pd.mealsPerDay);
  if (!pd.mealsPerDay || !Number.isInteger(mealsPerDay) || mealsPerDay <= 0) missing.push(FIELD_LABELS.mealsPerDay);
  return missing;
}

interface ConditionItem {
  id: string;
  name: string;
}

function PlanRecommendationsBox({ planId, initialRecommendations }: { planId: string; initialRecommendations: string }) {
  const { toast } = useToast();
  const [text, setText] = useState(initialRecommendations);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(!!initialRecommendations);
  const hasChanges = text !== initialRecommendations;

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('PATCH', `/api/b2b/plans/${planId}/recommendations`, { recommendations: text });
      toast({ title: 'Guardado', description: 'Recomendaciones actualizadas.' });
    } catch {
      toast({ title: 'Error', description: 'No se pudieron guardar', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-t border-border pt-3 mt-1" onClick={e => e.stopPropagation()}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors w-full text-left"
        data-testid={`button-toggle-recommendations-${planId}`}
      >
        <MessageSquare size={14} className={text ? 'text-primary' : ''} />
        <span>Pautas generales {text ? '' : '(sin completar)'}</span>
        {text && !expanded && (
          <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">con pautas</span>
        )}
        <ChevronDown size={14} className={`ml-auto transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && (
        <div className="mt-3 space-y-3">
          {text && !hasChanges && (
            <div className="bg-primary/5 border border-primary/15 rounded-xl p-3">
              <p className="text-xs text-foreground whitespace-pre-line leading-relaxed">{text}</p>
            </div>
          )}
          <div>
            <p className="text-[10px] text-muted-foreground mb-1.5">Plantillas rápidas:</p>
            <div className="flex flex-wrap gap-1.5">
              {RECOMMENDATION_TEMPLATES.map(t => (
                <button
                  key={t.key}
                  onClick={() => setText(prev => prev ? prev + '\n\n' + t.text : t.text)}
                  className="text-[10px] px-2.5 py-1 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors border border-primary/15"
                  data-testid={`button-template-${t.key}-${planId}`}
                >
                  + {t.label}
                </button>
              ))}
            </div>
          </div>
          <Textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Escribí pautas generales para este plan: horarios, hidratación, sugerencias de adherencia, equivalencias, observaciones..."
            className="min-h-[100px] text-xs bg-background border-border rounded-xl"
            data-testid={`textarea-recommendations-${planId}`}
          />
          <div className="flex items-center justify-between">
            <div>
              {text && (
                <button
                  onClick={() => setText('')}
                  className="text-[10px] text-muted-foreground hover:text-red-400 transition-colors"
                >
                  Limpiar todo
                </button>
              )}
            </div>
            <Button
              size="sm"
              disabled={!hasChanges || saving}
              onClick={handleSave}
              className="h-8 text-xs rounded-xl px-4"
              data-testid={`button-save-recommendations-${planId}`}
            >
              {saving ? <Loader2 size={12} className="animate-spin mr-1" /> : <Save size={12} className="mr-1" />}
              Guardar pautas
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileField({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex flex-col" data-testid={testId}>
      <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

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

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templatesList, setTemplatesList] = useState<any[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [clientProfileComplete, setClientProfileComplete] = useState(false);
  const [conditionsList, setConditionsList] = useState<ConditionItem[]>([]);

  const [disablingClient, setDisablingClient] = useState(false);

  const handleToggleDisable = async () => {
    setDisablingClient(true);
    try {
      const isDisabled = client?.disabled;
      if (isDisabled) {
        await apiRequest('POST', `/api/b2b/clients/${id}/enable`);
        setClient((prev: any) => prev ? { ...prev, disabled: false, disabledReason: null } : prev);
        toast({ title: 'Habilitado', description: 'Paciente habilitado correctamente.' });
      } else {
        await apiRequest('POST', `/api/b2b/clients/${id}/disable`, { reason: 'Deshabilitado por nutricionista' });
        setClient((prev: any) => prev ? { ...prev, disabled: true, disabledReason: 'Deshabilitado por nutricionista' } : prev);
        toast({ title: 'Deshabilitado', description: 'Paciente deshabilitado correctamente.' });
      }
    } catch {
      toast({ title: 'Error', description: 'No se pudo cambiar el estado', variant: 'destructive' });
    } finally {
      setDisablingClient(false);
    }
  };

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskType, setTaskType] = useState<'FOLLOW_UP' | 'CALL' | 'ADJUSTMENT'>('FOLLOW_UP');
  const [taskDate, setTaskDate] = useState('');
  const [taskTime, setTaskTime] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  const [basicData, setBasicData] = useState({ name: '', email: '' });
  const [profileData, setProfileData] = useState({
    age: '', sex: 'M', height: '', weight: '',
    activityLevel: 'MODERATE', goal: 'LOSE_WEIGHT',
    dietStyle: 'ANY', macroType: 'BALANCED',
    mealsPerDay: '3',
    bmrKcal: '',
    calorieTargetKcal: '',
    proteinPct: '',
    carbsPct: '',
    fatPct: '',
    restrictions: '' as string,
    allergies: '' as string,
    conditions: [] as string[],
    lastMenstruationDate: '',
    noMenstruo: false,
    fatMassKg: '',
    muscleMassKg: '',
    waistCm: '',
    hipCm: '',
    country: '',
    noPork: false,
    noRedMeat: false,
    noLegumes: false,
    mate: false,
    spicy: true,
    kosherRequired: false,
  });

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(false);
      try {
        if (!id) throw new Error('ID no proporcionado');

        const [clientsRes, plansRes, conditionsRes, profileRes] = await Promise.all([
          apiRequest('GET', '/api/b2b/clients'),
          apiRequest('GET', `/api/b2b/clients/${id}/plans`),
          apiRequest('GET', '/api/conditions'),
          apiRequest('GET', `/api/b2b/clients/${id}/profile`),
        ]);

        const clientsData = await clientsRes.json();
        const plansData = await plansRes.json();
        const conditionsData = await conditionsRes.json();
        const profileInfo = await profileRes.json();

        const found = clientsData.find((c: any) => String(c.id) === String(id));
        if (!found) throw new Error('Cliente no encontrado');

        setClient(found);
        setPlans(plansData);
        setConditionsList(conditionsData);

        const hasProfile = !!(profileInfo && profileInfo.age);
        setClientProfileComplete(hasProfile);

        setBasicData({ name: found.name || '', email: found.email || '' });
        if (profileInfo && profileInfo.age) {
          setProfileData({
            age: String(profileInfo.age || ''),
            sex: profileInfo.sex || 'M',
            height: String(profileInfo.height || ''),
            weight: String(profileInfo.weight || ''),
            activityLevel: profileInfo.activityLevel || 'MODERATE',
            goal: profileInfo.goal || 'LOSE_WEIGHT',
            dietStyle: profileInfo.dietStyle || 'ANY',
            macroType: profileInfo.macroType || 'BALANCED',
            mealsPerDay: String(profileInfo.mealsPerDay || '3'),
            bmrKcal: profileInfo.bmrKcal ? String(profileInfo.bmrKcal) : '',
            calorieTargetKcal: profileInfo.calorieTargetKcal ? String(profileInfo.calorieTargetKcal) : '',
            proteinPct: profileInfo.proteinPct != null ? String(profileInfo.proteinPct) : '',
            carbsPct: profileInfo.carbsPct != null ? String(profileInfo.carbsPct) : '',
            fatPct: profileInfo.fatPct != null ? String(profileInfo.fatPct) : '',
            restrictions: Array.isArray(profileInfo.restrictions) ? profileInfo.restrictions.join(', ') : '',
            allergies: Array.isArray(profileInfo.allergies) ? profileInfo.allergies.join(', ') : '',
            conditions: profileInfo.conditions || [],
            lastMenstruationDate: profileInfo.lastMenstruationDate || '',
            noMenstruo: !!profileInfo.noMenstruo,
            fatMassKg: profileInfo.fatMassKg != null ? String(profileInfo.fatMassKg) : '',
            muscleMassKg: profileInfo.muscleMassKg != null ? String(profileInfo.muscleMassKg) : '',
            waistCm: profileInfo.waistCm != null ? String(profileInfo.waistCm) : '',
            hipCm: profileInfo.hipCm != null ? String(profileInfo.hipCm) : '',
            country: profileInfo.country || '',
            noPork: !!profileInfo.noPork,
            noRedMeat: !!profileInfo.noRedMeat,
            noLegumes: !!profileInfo.noLegumes,
            mate: !!profileInfo.mate,
            spicy: profileInfo.spicy !== false,
            kosherRequired: !!profileInfo.kosherRequired,
          });
        }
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

  const toggleCondition = (condId: string) => {
    setProfileData(prev => {
      const current = prev.conditions;
      if (current.includes(condId)) {
        return { ...prev, conditions: current.filter(c => c !== condId) };
      }
      return { ...prev, conditions: [...current, condId] };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('PUT', `/api/b2b/clients/${id}`, {
        name: basicData.name,
        email: basicData.email,
      });

      await apiRequest('PUT', `/api/b2b/clients/${id}/profile`, {
        age: Number(profileData.age) || null,
        sex: profileData.sex,
        height: Number(profileData.height) || null,
        weight: Number(profileData.weight) || null,
        activityLevel: profileData.activityLevel,
        goal: profileData.goal,
        dietStyle: profileData.dietStyle,
        macroType: profileData.macroType,
        mealsPerDay: profileData.mealsPerDay ? Number(profileData.mealsPerDay) : 3,
        bmrKcal: profileData.bmrKcal ? Number(profileData.bmrKcal) : null,
        calorieTargetKcal: profileData.calorieTargetKcal ? Number(profileData.calorieTargetKcal) : null,
        proteinPct: profileData.proteinPct ? Number(profileData.proteinPct) : null,
        carbsPct: profileData.carbsPct ? Number(profileData.carbsPct) : null,
        fatPct: profileData.fatPct ? Number(profileData.fatPct) : null,
        restrictions: profileData.restrictions ? profileData.restrictions.split(',').map(s => s.trim()).filter(Boolean) : [],
        allergies: profileData.allergies ? profileData.allergies.split(',').map(s => s.trim()).filter(Boolean) : [],
        conditions: Array.isArray(profileData.conditions) ? profileData.conditions : [],
        lastMenstruationDate: profileData.noMenstruo ? null : (profileData.lastMenstruationDate || null),
        noMenstruo: profileData.noMenstruo,
        fatMassKg: profileData.fatMassKg ? Number(profileData.fatMassKg) : null,
        muscleMassKg: profileData.muscleMassKg ? Number(profileData.muscleMassKg) : null,
        waistCm: profileData.waistCm ? Number(profileData.waistCm) : null,
        hipCm: profileData.hipCm ? Number(profileData.hipCm) : null,
        country: profileData.country || null,
        noPork: profileData.noPork,
        noRedMeat: profileData.noRedMeat,
        noLegumes: profileData.noLegumes,
        mate: profileData.mate,
        spicy: profileData.spicy,
        kosherRequired: profileData.kosherRequired,
      });

      const reloadRes = await apiRequest('GET', `/api/b2b/clients/${id}/profile`);
      const reloaded = await reloadRes.json();
      if (reloaded && Object.keys(reloaded).length > 0) {
        setProfileData({
          age: String(reloaded.age || ''),
          sex: reloaded.sex || 'M',
          height: String(reloaded.height || ''),
          weight: String(reloaded.weight || ''),
          activityLevel: reloaded.activityLevel || 'MODERATE',
          goal: reloaded.goal || 'LOSE_WEIGHT',
          dietStyle: reloaded.dietStyle || 'ANY',
          macroType: reloaded.macroType || 'BALANCED',
          mealsPerDay: String(reloaded.mealsPerDay || '3'),
          bmrKcal: reloaded.bmrKcal ? String(reloaded.bmrKcal) : '',
          calorieTargetKcal: reloaded.calorieTargetKcal ? String(reloaded.calorieTargetKcal) : '',
          proteinPct: reloaded.proteinPct != null ? String(reloaded.proteinPct) : '',
          carbsPct: reloaded.carbsPct != null ? String(reloaded.carbsPct) : '',
          fatPct: reloaded.fatPct != null ? String(reloaded.fatPct) : '',
          restrictions: Array.isArray(reloaded.restrictions) ? reloaded.restrictions.join(', ') : '',
          allergies: Array.isArray(reloaded.allergies) ? reloaded.allergies.join(', ') : '',
          conditions: reloaded.conditions || [],
          lastMenstruationDate: reloaded.lastMenstruationDate || '',
          noMenstruo: !!reloaded.noMenstruo,
          fatMassKg: reloaded.fatMassKg != null ? String(reloaded.fatMassKg) : '',
          muscleMassKg: reloaded.muscleMassKg != null ? String(reloaded.muscleMassKg) : '',
          waistCm: reloaded.waistCm != null ? String(reloaded.waistCm) : '',
          hipCm: reloaded.hipCm != null ? String(reloaded.hipCm) : '',
          country: reloaded.country || '',
          noPork: !!reloaded.noPork,
          noRedMeat: !!reloaded.noRedMeat,
          noLegumes: !!reloaded.noLegumes,
          mate: !!reloaded.mate,
          spicy: reloaded.spicy !== false,
          kosherRequired: !!reloaded.kosherRequired,
        });
      }

      setClient((prev: any) => ({ ...prev, name: basicData.name, email: basicData.email, profileComplete: true }));
      setClientProfileComplete(true);
      setEditing(false);
      toast({
        title: 'Cambios guardados',
        description: 'El perfil del paciente ha sido actualizado.',
        className: 'bg-primary border-primary text-primary-foreground',
      });
    } catch (err: any) {
      const status = err?.status;
      const msg = err?.message || 'No se pudo guardar los cambios.';
      if (status === 401 || status === 403) {
        toast({ variant: 'destructive', title: 'Sesión expirada / sin permisos', description: 'Por favor, vuelve a iniciar sesión.' });
      } else {
        toast({ variant: 'destructive', title: `Error${status ? ` (${status})` : ''}`, description: msg });
      }
      console.error('[B2B Save Error]', status, msg);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${id}/verify`);
      const updated = await res.json();
      setClient((prev: any) => ({ ...prev, staffVerified: updated.staffVerified ?? true }));
      toast({
        title: 'Usuario verificado',
        description: 'El cliente ha sido validado correctamente.',
        className: 'bg-primary border-primary text-primary-foreground',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo verificar el usuario.' });
    } finally {
      setVerifying(false);
    }
  };

  const openTaskModal = () => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 3600000);
    setTaskDate(tomorrow.toISOString().slice(0, 10));
    setTaskTime('10:00');
    setTaskNotes('');
    setTaskType('FOLLOW_UP');
    setShowTaskModal(true);
  };

  const handleScheduleTask = async () => {
    if (!taskDate || !taskTime) {
      toast({ variant: 'destructive', title: 'Error', description: 'Seleccioná fecha y hora.' });
      return;
    }
    const scheduledAt = new Date(`${taskDate}T${taskTime}`);
    if (scheduledAt <= new Date()) {
      toast({ variant: 'destructive', title: 'Error', description: 'La fecha debe ser en el futuro.' });
      return;
    }
    setSavingTask(true);
    try {
      await apiRequest('POST', '/api/b2b/tasks', {
        clientId: id,
        type: taskType,
        scheduledAt: scheduledAt.toISOString(),
        notes: taskNotes.trim() || null,
      });
      toast({ title: 'Tarea agendada', description: `${TASK_LABELS[taskType]} programada para ${scheduledAt.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` });
      setShowTaskModal(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo agendar la tarea.' });
    } finally {
      setSavingTask(false);
    }
  };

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
      <Button variant="outline" className="border-border" onClick={() => setLocation('/clients')}>Volver a Clientes</Button>
    </div>
  );

  const status = client.planCount > 0 ? 'Activo' : 'Sin plan';

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/clients')}>
        <ArrowLeft className="mr-2" size={18} /> Volver a Clientes
      </Button>

      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">{client.name}</h2>
          <p className="text-muted-foreground">{client.email}</p>
          <div className="flex flex-wrap gap-2 mt-2">
            <span className="inline-block px-3 py-1 rounded-full text-[10px] font-bold bg-primary/20 text-primary">
              {status.toUpperCase()}
            </span>
            {client.profileComplete && (
              <span className="inline-block px-3 py-1 rounded-full text-[10px] font-bold bg-secondary/20 text-secondary">
                PERFIL COMPLETO
              </span>
            )}
            {client.staffVerified ? (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold bg-green-500/20 text-green-400" data-testid="badge-verified">
                <ShieldCheck size={10} /> VERIFICADO
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400" data-testid="badge-unverified">
                <ShieldAlert size={10} /> SIN VERIFICAR
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 items-end">
          {!editing && (
            <Button
              variant="outline"
              size="sm"
              className="border-primary/30 text-primary hover:bg-primary/10"
              onClick={() => setEditing(true)}
              data-testid="button-edit-client"
            >
              <Pencil size={14} className="mr-1" /> Editar
            </Button>
          )}
          {!client.staffVerified && !editing && (
            <Button
              variant="outline"
              size="sm"
              className="border-green-500/30 text-green-400 hover:bg-green-500/10"
              onClick={handleVerify}
              disabled={verifying}
              data-testid="button-verify-client"
            >
              {verifying ? <Loader2 size={14} className="mr-1 animate-spin" /> : <ShieldCheck size={14} className="mr-1" />}
              Validar usuario
            </Button>
          )}
          {!editing && (
            <Button
              variant="outline"
              size="sm"
              className="border-primary/30 text-primary hover:bg-primary/10"
              onClick={openTaskModal}
              data-testid="button-new-task"
            >
              <CalendarPlus size={14} className="mr-1" /> Nueva tarea
            </Button>
          )}
          {!editing && (
            <Button
              variant="outline"
              size="sm"
              className={client?.disabled
                ? "border-green-500/30 text-green-400 hover:bg-green-500/10"
                : "border-red-500/30 text-red-400 hover:bg-red-500/10"
              }
              onClick={handleToggleDisable}
              disabled={disablingClient}
              data-testid="button-toggle-disable-client"
            >
              {disablingClient ? <Loader2 size={14} className="mr-1 animate-spin" /> : client?.disabled ? <Power size={14} className="mr-1" /> : <Ban size={14} className="mr-1" />}
              {client?.disabled ? 'Habilitar' : 'Deshabilitar'}
            </Button>
          )}
        </div>
      </div>

      {client?.disabled && (
        <Card className="bg-red-500/5 border border-red-500/20" data-testid="card-client-disabled">
          <CardContent className="p-4 flex items-start gap-3">
            <Ban className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-400">Paciente deshabilitado</p>
              {client.disabledReason && <p className="text-xs text-muted-foreground mt-1">{client.disabledReason}</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {editing && (
        <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Datos del Paciente</CardTitle>
              <CardDescription>Nombre y contacto</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Nombre</Label>
                <Input
                  value={basicData.name}
                  onChange={e => setBasicData({ ...basicData, name: e.target.value })}
                  className="bg-card border-border"
                  data-testid="input-client-name"
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  value={basicData.email}
                  onChange={e => setBasicData({ ...basicData, email: e.target.value })}
                  className="bg-card border-border"
                  data-testid="input-client-email"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Globe size={18} className="text-primary" /> País</CardTitle>
              <CardDescription>Determina las recetas disponibles para este paciente</CardDescription>
            </CardHeader>
            <CardContent>
              <Select value={profileData.country || 'GLOBAL'} onValueChange={v => setProfileData({ ...profileData, country: v })}>
                <SelectTrigger className="bg-card border-border" data-testid="select-client-country">
                  <SelectValue placeholder="Selecciona país" />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRY_OPTIONS.map(c => (
                    <SelectItem key={c.code} value={c.code}>{c.flag} {c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Datos Biométricos</CardTitle>
              <CardDescription>Parámetros para calcular requerimientos</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Edad</Label>
                  <Input
                    type="number"
                    value={profileData.age}
                    onChange={e => setProfileData({ ...profileData, age: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-age"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Sexo</Label>
                  <Select value={profileData.sex} onValueChange={v => setProfileData({ ...profileData, sex: v })}>
                    <SelectTrigger className="bg-card border-border">
                      <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M">Masculino</SelectItem>
                      <SelectItem value="F">Femenino</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Altura (cm)</Label>
                  <Input
                    type="number"
                    value={profileData.height}
                    onChange={e => setProfileData({ ...profileData, height: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-height"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Peso (kg)</Label>
                  <Input
                    type="number"
                    value={profileData.weight}
                    onChange={e => setProfileData({ ...profileData, weight: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-weight"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Composición Corporal</CardTitle>
              <CardDescription>Medidas actuales para seguimiento</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Masa Grasa (kg)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={profileData.fatMassKg}
                    onChange={e => setProfileData({ ...profileData, fatMassKg: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-fat-mass"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Masa Muscular (kg)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={profileData.muscleMassKg}
                    onChange={e => setProfileData({ ...profileData, muscleMassKg: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-muscle-mass"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cintura (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={profileData.waistCm}
                    onChange={e => setProfileData({ ...profileData, waistCm: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-waist"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cadera (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={profileData.hipCm}
                    onChange={e => setProfileData({ ...profileData, hipCm: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-client-hip"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {profileData.sex === 'F' && (
            <Card className="bg-card border border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><CalendarHeart size={20} className="text-pink-400" /> Ciclo Menstrual</CardTitle>
                <CardDescription>Esta información ayuda a guiar y predecir el ciclo de la paciente. Es opcional.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="client-noMenstruo"
                    checked={profileData.noMenstruo}
                    onCheckedChange={(checked) => setProfileData({ ...profileData, noMenstruo: !!checked })}
                    className=""
                    data-testid="checkbox-client-no-menstruo"
                  />
                  <Label htmlFor="client-noMenstruo" className="font-normal cursor-pointer text-sm">No menstrúa</Label>
                </div>
                {!profileData.noMenstruo && (
                  <>
                    <div className="space-y-2">
                      <Label>Última fecha de menstruación</Label>
                      <Input
                        type="date"
                        value={profileData.lastMenstruationDate}
                        onChange={e => setProfileData({ ...profileData, lastMenstruationDate: e.target.value })}
                        className="bg-card border-border"
                        data-testid="input-client-last-menstruation"
                      />
                    </div>
                    {profileData.lastMenstruationDate && (() => {
                      const last = new Date(profileData.lastMenstruationDate);
                      const next = new Date(last.getTime() + 28 * 24 * 60 * 60 * 1000);
                      const today = new Date();
                      const diffDays = Math.ceil((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                      return (
                        <div className="p-3 rounded-xl bg-pink-500/10 border border-pink-500/20">
                          <p className="text-sm font-medium text-pink-300">
                            Próxima menstruación estimada: {next.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
                          </p>
                          <p className="text-xs text-pink-300/70 mt-1">
                            {diffDays > 0 ? `En ${diffDays} día${diffDays !== 1 ? 's' : ''}` : diffDays === 0 ? 'Hoy' : `Hace ${Math.abs(diffDays)} día${Math.abs(diffDays) !== 1 ? 's' : ''}`}
                            {' '}(ciclo de 28 días)
                          </p>
                        </div>
                      );
                    })()}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Preferencias Nutricionales</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Nivel de Actividad</Label>
                <Select value={profileData.activityLevel} onValueChange={v => setProfileData({ ...profileData, activityLevel: v })}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SEDENTARY">Sedentario</SelectItem>
                    <SelectItem value="LIGHT">Ligero</SelectItem>
                    <SelectItem value="MODERATE">Moderado</SelectItem>
                    <SelectItem value="ACTIVE">Activo</SelectItem>
                    <SelectItem value="VERY_ACTIVE">Muy Activo</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Objetivo Principal</Label>
                <Select value={profileData.goal} onValueChange={v => setProfileData({ ...profileData, goal: v })}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOSE_WEIGHT">Pérdida de Peso</SelectItem>
                    <SelectItem value="MAINTAIN">Mantenimiento</SelectItem>
                    <SelectItem value="GAIN_MUSCLE">Ganancia Muscular</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Tipo de Macros</Label>
                <Select value={profileData.macroType} onValueChange={v => setProfileData({ ...profileData, macroType: v })}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MACRO_TYPES.map(mt => (
                      <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Comidas por Día</Label>
                <Select value={profileData.mealsPerDay} onValueChange={v => setProfileData({ ...profileData, mealsPerDay: v })}>
                  <SelectTrigger className="bg-card border-border" data-testid="select-client-meals-per-day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3 (Desayuno, Almuerzo, Cena)</SelectItem>
                    <SelectItem value="4">4 (+Merienda)</SelectItem>
                    <SelectItem value="5">5 (+Merienda, Snack)</SelectItem>
                    <SelectItem value="6">6 (+Merienda, Snack, Colación)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Ajustes Calóricos y Macros</CardTitle>
              <CardDescription>Opcional: personaliza calorías y distribución de macronutrientes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>BMR Manual (kcal)</Label>
                  <Input
                    type="number"
                    value={profileData.bmrKcal}
                    onChange={e => setProfileData({ ...profileData, bmrKcal: e.target.value })}
                    placeholder="Auto si vacío"
                    className="bg-card border-border"
                    data-testid="input-client-bmr"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Calorías Objetivo (kcal)</Label>
                  <Input
                    type="number"
                    value={profileData.calorieTargetKcal}
                    onChange={e => setProfileData({ ...profileData, calorieTargetKcal: e.target.value })}
                    placeholder="Auto si vacío"
                    className="bg-card border-border"
                    data-testid="input-client-calorie-target"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Si dejas estos campos vacíos, el sistema calculará automáticamente.</p>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2">
                  <Label>Proteína %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={profileData.proteinPct}
                    onChange={e => setProfileData({ ...profileData, proteinPct: e.target.value })}
                    placeholder="30"
                    className="bg-card border-border"
                    data-testid="input-client-protein-pct"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Carbos %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={profileData.carbsPct}
                    onChange={e => setProfileData({ ...profileData, carbsPct: e.target.value })}
                    placeholder="40"
                    className="bg-card border-border"
                    data-testid="input-client-carbs-pct"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Grasas %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={profileData.fatPct}
                    onChange={e => setProfileData({ ...profileData, fatPct: e.target.value })}
                    placeholder="30"
                    className="bg-card border-border"
                    data-testid="input-client-fat-pct"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Restricciones (separadas por coma)</Label>
                <Input
                  value={profileData.restrictions}
                  onChange={e => setProfileData({ ...profileData, restrictions: e.target.value })}
                  placeholder="Ej: Sin gluten, Sin lactosa"
                  className="bg-card border-border"
                  data-testid="input-client-restrictions"
                />
              </div>

              <div className="space-y-2">
                <Label>Alergias (separadas por coma)</Label>
                <Input
                  value={profileData.allergies}
                  onChange={e => setProfileData({ ...profileData, allergies: e.target.value })}
                  placeholder="Ej: Maní, Mariscos"
                  className="bg-card border-border"
                  data-testid="input-client-allergies"
                />
              </div>

              <div className="space-y-3">
                <Label>Patologías / Contraindicaciones</Label>
                <div className="space-y-2 p-4 bg-background/30 rounded-xl border border-border">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="client-no-pathology"
                      checked={profileData.conditions.length === 0}
                      disabled={profileData.conditions.length > 0}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setProfileData(prev => ({ ...prev, conditions: [] }));
                        }
                      }}
                      className=""
                      data-testid="checkbox-client-no-pathology"
                    />
                    <Label htmlFor="client-no-pathology" className="font-normal cursor-pointer text-sm text-primary">
                      Ninguna patología o contraindicación
                    </Label>
                  </div>
                  <div className="border-t border-border/50 my-2" />
                  {conditionsList.map(condition => (
                    <div key={condition.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`client-${condition.id}`}
                        checked={profileData.conditions.includes(condition.id)}
                        onCheckedChange={() => toggleCondition(condition.id)}
                        className=""
                        data-testid={`checkbox-client-condition-${condition.id}`}
                      />
                      <Label htmlFor={`client-${condition.id}`} className="font-normal cursor-pointer text-sm">
                        {condition.name}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Preferencias Culturales</CardTitle>
              <CardDescription>Restricciones y preferencias culturales del paciente</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'noPork', label: 'No cerdo' },
                  { key: 'noRedMeat', label: 'No carne roja' },
                  { key: 'noLegumes', label: 'No legumbres' },
                  { key: 'mate', label: 'Consumo mate' },
                  { key: 'spicy', label: 'Acepto picante' },
                  { key: 'kosherRequired', label: 'Kosher' },
                ].map(pref => (
                  <label key={pref.key} className="flex items-center gap-2 cursor-pointer" data-testid={`checkbox-client-${pref.key}`}>
                    <input
                      type="checkbox"
                      checked={(profileData as any)?.[pref.key] || false}
                      onChange={e => setProfileData(prev => ({ ...prev, [pref.key]: e.target.checked }))}
                      className="w-5 h-5 rounded border-2 border-zinc-500 bg-transparent accent-zinc-300 checked:accent-zinc-200"
                    />
                    <span className="text-sm">{pref.label}</span>
                  </label>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
              data-testid="button-save-client"
            >
              {saving ? (
                <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Guardando...</>
              ) : (
                <><Save className="mr-2 h-5 w-5" /> Guardar Cambios</>
              )}
            </Button>
            <Button
              onClick={() => setEditing(false)}
              variant="outline"
              className="h-14 rounded-xl px-6 border-border"
              data-testid="button-cancel-edit"
            >
              <X size={18} />
            </Button>
          </div>
        </div>
      )}

      {!editing && (
        <Card className="bg-card border border-border" data-testid="card-client-profile-readonly">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <Target size={18} className="text-primary" /> Perfil del Paciente
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                className="text-primary hover:bg-primary/10 text-xs"
                onClick={() => setEditing(true)}
                data-testid="button-edit-profile-inline"
              >
                <Pencil size={12} className="mr-1" /> Editar
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!clientProfileComplete ? (
              <div className="flex items-start gap-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20">
                <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-destructive">El paciente no completó su perfil aún.</p>
                  <p className="text-xs text-muted-foreground mt-1">Podés completar los datos haciendo clic en "Editar".</p>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  <ProfileField label="País" value={profileData.country ? (COUNTRY_OPTIONS.find(c => c.code === profileData.country)?.label || profileData.country) : '—'} testId="readonly-country" />
                  <ProfileField label="Sexo" value={profileData.sex === 'M' ? 'Masculino' : profileData.sex === 'F' ? 'Femenino' : '—'} testId="readonly-sex" />
                  <ProfileField label="Edad" value={profileData.age ? `${profileData.age} años` : '—'} testId="readonly-age" />
                  <ProfileField label="Altura" value={profileData.height ? `${profileData.height} cm` : '—'} testId="readonly-height" />
                  <ProfileField label="Peso" value={profileData.weight ? `${profileData.weight} kg` : '—'} testId="readonly-weight" />
                  <ProfileField label="Comidas/día" value={profileData.mealsPerDay || '—'} testId="readonly-meals" />
                </div>

                {(profileData.fatMassKg || profileData.muscleMassKg || profileData.waistCm || profileData.hipCm) && (
                  <div className="pt-2 border-t border-border/50">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Composición Corporal</p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      {profileData.fatMassKg && <ProfileField label="Grasa" value={`${profileData.fatMassKg} kg`} testId="readonly-fat" />}
                      {profileData.muscleMassKg && <ProfileField label="Músculo" value={`${profileData.muscleMassKg} kg`} testId="readonly-muscle" />}
                      {profileData.waistCm && <ProfileField label="Cintura" value={`${profileData.waistCm} cm`} testId="readonly-waist" />}
                      {profileData.hipCm && <ProfileField label="Cadera" value={`${profileData.hipCm} cm`} testId="readonly-hip" />}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-border/50">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Objetivo y Actividad</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                    <ProfileField label="Objetivo" value={{
                      LOSE_WEIGHT: 'Pérdida de Peso', MAINTAIN: 'Mantenimiento', GAIN_MUSCLE: 'Ganancia Muscular',
                      fat_loss: 'Pérdida de Peso', maintenance: 'Mantenimiento', muscle_gain: 'Ganancia Muscular', recomposition: 'Recomposición',
                    }[profileData.goal] || profileData.goal || '—'} testId="readonly-goal" />
                    <ProfileField label="Actividad" value={{
                      SEDENTARY: 'Sedentario', LIGHT: 'Ligero', MODERATE: 'Moderado', ACTIVE: 'Activo', VERY_ACTIVE: 'Muy Activo',
                      sedentary: 'Sedentario', light: 'Ligero', moderate: 'Moderado', active: 'Activo', high: 'Muy Activo',
                    }[profileData.activityLevel] || profileData.activityLevel || '—'} testId="readonly-activity" />
                    <ProfileField label="Tipo Macros" value={MACRO_TYPE_LABELS[profileData.macroType as keyof typeof MACRO_TYPE_LABELS] || profileData.macroType || '—'} testId="readonly-macro" />
                    <ProfileField label="Estilo" value={profileData.dietStyle || '—'} testId="readonly-diet" />
                  </div>
                </div>

                {(profileData.bmrKcal || profileData.calorieTargetKcal) && (
                  <div className="pt-2 border-t border-border/50">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Targets Manuales</p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      {profileData.bmrKcal && <ProfileField label="BMR" value={`${profileData.bmrKcal} kcal`} testId="readonly-bmr" />}
                      {profileData.calorieTargetKcal && <ProfileField label="Target Calorías" value={`${profileData.calorieTargetKcal} kcal`} testId="readonly-cal-target" />}
                      {profileData.proteinPct && <ProfileField label="Proteína" value={`${profileData.proteinPct}%`} testId="readonly-prot" />}
                      {profileData.carbsPct && <ProfileField label="Carbos" value={`${profileData.carbsPct}%`} testId="readonly-carbs" />}
                      {profileData.fatPct && <ProfileField label="Grasa" value={`${profileData.fatPct}%`} testId="readonly-fat-pct" />}
                    </div>
                  </div>
                )}

                {(profileData.restrictions || profileData.allergies || (profileData.conditions && profileData.conditions.length > 0)) && (
                  <div className="pt-2 border-t border-border/50">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Restricciones y Patologías</p>
                    {profileData.restrictions && (
                      <div className="mb-2">
                        <span className="text-xs text-muted-foreground">Restricciones: </span>
                        <span className="text-sm" data-testid="readonly-restrictions">{profileData.restrictions}</span>
                      </div>
                    )}
                    {profileData.allergies && (
                      <div className="mb-2">
                        <span className="text-xs text-muted-foreground">Alergias: </span>
                        <span className="text-sm" data-testid="readonly-allergies">{profileData.allergies}</span>
                      </div>
                    )}
                    {profileData.conditions && profileData.conditions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {profileData.conditions.map(cId => {
                          const cond = conditionsList.find(c => c.id === cId);
                          return (
                            <span key={cId} className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-400" data-testid={`readonly-condition-${cId}`}>
                              {cond?.name || cId}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {(() => {
                  const prefs = [
                    { key: 'noPork', label: 'Sin cerdo' },
                    { key: 'noRedMeat', label: 'Sin carne roja' },
                    { key: 'noLegumes', label: 'Sin legumbres' },
                    { key: 'kosherRequired', label: 'Kosher' },
                    { key: 'mate', label: 'Toma mate' },
                  ].filter(p => (profileData as any)[p.key]);
                  if (prefs.length === 0) return null;
                  return (
                    <div className="pt-2 border-t border-border/50">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Preferencias Culturales</p>
                      <div className="flex flex-wrap gap-1.5">
                        {prefs.map(p => (
                          <span key={p.key} className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary/15 text-primary" data-testid={`readonly-pref-${p.key}`}>
                            {p.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <ClientTargetsPanel clientId={id!} />

      <CoachNotesPanel clientId={id!} />

      <PhotoMealLogsPanel clientId={id!} />

      <ChallengesPanel clientId={id!} />

      <div className="space-y-4 pt-2">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <FileText size={20} className="text-secondary" /> Planes Nutricionales
        </h3>

        {plans.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-4">Este cliente no tiene planes aún.</p>
        ) : (
          plans.map(plan => (
            <Card key={plan.id} className="bg-card border border-border" data-testid={`card-plan-${plan.id}`}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between cursor-pointer group" onClick={() => setLocation(`/b2b/plans/${plan.id}`)}>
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
                </div>
                <PlanRecommendationsBox planId={plan.id} initialRecommendations={plan.recommendations || ''} />
              </CardContent>
            </Card>
          ))
        )}

        {(() => {
          const missingFields = getClientProfileMissingFields(profileData);
          if (missingFields.length > 0) {
            return (
              <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="card-client-profile-incomplete">
                <CardContent className="p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-destructive mb-1" data-testid="text-client-profile-incomplete-title">Perfil incompleto</p>
                    <p className="text-xs text-muted-foreground mb-2">
                      Completa los siguientes datos antes de generar el plan:
                    </p>
                    <ul className="list-disc list-inside text-xs text-muted-foreground mb-3 space-y-0.5" data-testid="list-client-missing-fields">
                      {missingFields.map(field => (
                        <li key={field} data-testid={`text-client-missing-field-${field}`}>{field}</li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      className="bg-destructive hover:bg-destructive/90 text-white rounded-xl"
                      onClick={() => setEditing(true)}
                      data-testid="button-edit-client-profile"
                    >
                      Completar ahora
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          }
          return null;
        })()}

        <Button
          className="w-full mt-4 h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
          disabled={getClientProfileMissingFields(profileData).length > 0 || generating}
          onClick={async () => {
            setGenerating(true);
            try {
              const res = await apiRequest('POST', `/api/b2b/clients/${id}/plans/generate`);
              const data = await res.json();

              if (data.warnings && data.warnings.length > 0) {
                data.warnings.forEach((w: string) => {
                  toast({ variant: 'destructive', title: 'Aviso', description: w });
                });
              }

              if (data.plan) {
                setPlans(prev => [data.plan, ...prev]);
              }

              toast({
                title: 'Plan Generado',
                description: `El plan para ${client.name} ha sido creado como borrador.`,
                className: 'bg-primary border-primary text-primary-foreground',
              });
            } catch (err: any) {
              let errorData: any = null;
              try { errorData = typeof err?.body === 'object' ? err.body : JSON.parse(err?.message || '{}'); } catch {}
              if (errorData?.errorCode === 'PROFILE_INCOMPLETE' && errorData?.missingFields) {
                toast({
                  variant: 'destructive',
                  title: 'Perfil incompleto',
                  description: `Faltan: ${errorData.missingFields.join(', ')}`,
                });
                setEditing(true);
                return;
              }
              if (errorData?.requiresCountry) {
                toast({
                  variant: 'destructive',
                  title: 'País no configurado',
                  description: 'Selecciona el país del paciente antes de generar un plan.',
                });
                setEditing(true);
                return;
              }
              const msg = err?.message || 'Error al generar el plan.';
              toast({ variant: 'destructive', title: 'Error', description: msg });
            } finally {
              setGenerating(false);
            }
          }}
          data-testid="button-generate-client-plan"
        >
          {generating ? (
            <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Generando Plan...</>
          ) : (
            <><Wand2 className="mr-2 h-5 w-5" /> Generar Plan para Cliente</>
          )}
        </Button>

        {user?.featureFlags?.planFromText !== false && (
          <Button
            variant="outline"
            className="w-full h-11 rounded-xl border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => setLocation(`/clients/${id}/plan-from-text`)}
            data-testid="button-plan-from-text"
          >
            <Mic className="w-4 h-4 mr-2" /> Crear Plan desde Texto / Voz
          </Button>
        )}

        {user?.featureFlags?.templates !== false && (
          <Button
            variant="outline"
            className="w-full h-11 rounded-xl border-primary/30 text-primary hover:bg-primary/10"
            onClick={async () => {
              setTemplateDialogOpen(true);
              if (templatesList.length === 0) {
                setLoadingTemplates(true);
                try {
                  const res = await apiRequest('GET', '/api/b2b/templates');
                  const tData = await res.json();
                  if (Array.isArray(tData)) {
                    setTemplatesList(tData);
                  } else if (tData && tData.own) {
                    setTemplatesList([...(tData.own || []), ...(tData.assigned || [])]);
                  } else {
                    setTemplatesList([]);
                  }
                } catch {} finally { setLoadingTemplates(false); }
              }
            }}
            data-testid="button-apply-template-client"
          >
            <LayoutTemplate className="w-4 h-4 mr-2" /> Aplicar Plantilla
          </Button>
        )}

        <Button
          variant="outline"
          className="w-full h-11 rounded-xl border-secondary/20 text-secondary hover:bg-secondary/10"
          onClick={() => setLocation(`/reports/${id}`)}
          data-testid="button-view-report"
        >
          <BarChart3 className="w-4 h-4 mr-2" /> Ver Reporte Completo
        </Button>
      </div>

      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Aplicar plantilla a {client?.name}</DialogTitle>
          </DialogHeader>
          {loadingTemplates ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : templatesList.length === 0 ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-muted-foreground text-sm">No tienes plantillas.</p>
              <Button size="sm" variant="outline" onClick={() => { setTemplateDialogOpen(false); setLocation('/templates'); }}>
                Crear plantilla
              </Button>
            </div>
          ) : (
            <div className="space-y-2 pt-2 max-h-[50vh] overflow-y-auto">
              {templatesList.map((t: any) => (
                <Card
                  key={t.id}
                  className="bg-card border border-border hover-elevate cursor-pointer"
                  onClick={async () => {
                    if (applyingTemplate) return;
                    setApplyingTemplate(true);
                    try {
                      const res = await apiRequest('POST', `/api/b2b/templates/${t.id}/apply/${id}`);
                      if (!res.ok) {
                        const err = await res.json();
                        toast({ variant: 'destructive', title: 'Error', description: err.message });
                        return;
                      }
                      const plan = await res.json();
                      toast({ title: 'Plantilla aplicada', description: `Plan "${plan.name}" creado.`, className: 'bg-primary text-primary-foreground border-none' });
                      setTemplateDialogOpen(false);
                      try {
                        const pr = await apiRequest('GET', `/api/b2b/clients/${id}/plans`);
                        setPlans(await pr.json());
                      } catch {}
                    } catch (err: any) {
                      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo aplicar.' });
                    } finally { setApplyingTemplate(false); }
                  }}
                  data-testid={`template-apply-${t.id}`}
                >
                  <CardContent className="p-3 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-sm">{t.name}</div>
                      <div className="text-[10px] text-muted-foreground">{(t.meals as any[])?.length || 0} comidas · {t.macroType}</div>
                    </div>
                    {applyingTemplate ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {showTaskModal && (
        <>
          <div className="fixed inset-0 z-50 bg-black/60" onClick={() => setShowTaskModal(false)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[90%] max-w-sm bg-card border border-border rounded-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200" data-testid="modal-new-task">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <CalendarPlus size={18} className="text-primary" />
              Nueva tarea
            </h3>
            <p className="text-sm text-muted-foreground">Agendar para <span className="font-medium text-foreground">{client.name}</span></p>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Tipo de tarea</Label>
              <Select value={taskType} onValueChange={(v: any) => setTaskType(v)}>
                <SelectTrigger className="bg-background border-border" data-testid="select-task-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FOLLOW_UP">
                    <span className="flex items-center gap-2"><UserCheck size={14} className="text-emerald-400" /> Seguimiento</span>
                  </SelectItem>
                  <SelectItem value="CALL">
                    <span className="flex items-center gap-2"><Phone size={14} className="text-blue-400" /> Llamada</span>
                  </SelectItem>
                  <SelectItem value="ADJUSTMENT">
                    <span className="flex items-center gap-2"><Settings2 size={14} className="text-amber-400" /> Ajuste</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Fecha</Label>
                <Input
                  type="date"
                  value={taskDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setTaskDate(e.target.value)}
                  className="bg-background border-border"
                  data-testid="input-task-date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Hora</Label>
                <Input
                  type="time"
                  value={taskTime}
                  onChange={(e) => setTaskTime(e.target.value)}
                  className="bg-background border-border"
                  data-testid="input-task-time"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Notas (opcional)</Label>
              <Textarea
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                placeholder="Detalles de la tarea..."
                className="bg-background border-border resize-none h-20"
                data-testid="input-task-notes"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                className="flex-1 border-border"
                onClick={() => setShowTaskModal(false)}
                data-testid="button-cancel-task"
              >
                Cancelar
              </Button>
              <Button
                className="flex-1"
                onClick={handleScheduleTask}
                disabled={savingTask || !taskDate || !taskTime}
                data-testid="button-schedule-task"
              >
                {savingTask ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <CalendarPlus className="w-4 h-4 mr-1" />}
                Agendar
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ChallengesPanel({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const [assignments, setAssignments] = useState<any[]>([]);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    setLoading(true);
    Promise.all([
      apiRequest('GET', `/api/b2b/clients/${clientId}/challenges`).then(r => r.json()),
      apiRequest('GET', '/api/b2b/challenges').then(r => r.json()),
    ])
      .then(([asgns, chals]) => {
        setAssignments(asgns);
        setChallenges(chals);
      })
      .catch(() => toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los retos.' }))
      .finally(() => setLoading(false));
  }, [clientId, expanded, toast]);

  const handleAssign = async (challengeId: string) => {
    setAssigning(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/challenges/${challengeId}/assign`);
      const newAssignment = await res.json();
      setAssignments(prev => [newAssignment, ...prev]);
      setShowAssignDialog(false);
      toast({ title: 'Reto asignado', description: 'El reto fue asignado al cliente.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo asignar el reto.' });
    } finally {
      setAssigning(false);
    }
  };

  const handleUnassign = async (assignmentId: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/assignments/${assignmentId}`);
      setAssignments(prev => prev.filter(a => a.id !== assignmentId));
      toast({ title: 'Reto desasignado' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo desasignar el reto.' });
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'completed') return 'bg-primary/20 text-primary';
    if (status === 'failed') return 'bg-red-500/20 text-red-400';
    return 'bg-secondary/20 text-secondary';
  };

  const statusLabel = (status: string) => {
    if (status === 'completed') return 'Completado';
    if (status === 'failed') return 'Fallido';
    return 'Activo';
  };

  const assignedChallengeIds = new Set(assignments.map((a: any) => a.challengeId));
  const availableChallenges = challenges.filter((c: any) => !assignedChallengeIds.has(c.id));

  return (
    <div className="space-y-3 pt-2">
      <button
        className="flex justify-between items-center w-full text-left"
        onClick={() => setExpanded(v => !v)}
        data-testid="button-toggle-challenges-panel"
      >
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <Trophy size={20} className="text-primary" /> Retos
        </h3>
        <ChevronDown size={18} className={`text-muted-foreground transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              className="text-primary"
              onClick={() => setShowAssignDialog(v => !v)}
              data-testid="button-assign-challenge"
            >
              <Plus size={16} className="mr-1" /> Asignar reto
            </Button>
          </div>

          {showAssignDialog && (
            <Card className="bg-card border border-border animate-in fade-in slide-in-from-top-2 duration-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Retos disponibles</CardTitle>
                <CardDescription>Selecciona un reto para asignar a este cliente</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {availableChallenges.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-2">No hay retos disponibles para asignar.</p>
                ) : (
                  availableChallenges.map((ch: any) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-background/40 border border-border"
                      data-testid={`card-available-challenge-${ch.id}`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{ch.name}</div>
                        {ch.description && <div className="text-xs text-muted-foreground truncate">{ch.description}</div>}
                        <div className="text-xs text-primary mt-0.5">{ch.durationDays} días · {ch.xpReward} XP</div>
                      </div>
                      <Button
                        size="sm"
                        className="ml-2 shrink-0 rounded-xl bg-primary text-primary-foreground h-8 px-3"
                        disabled={assigning}
                        onClick={() => handleAssign(ch.id)}
                        data-testid={`button-confirm-assign-challenge-${ch.id}`}
                      >
                        {assigning ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Asignar'}
                      </Button>
                    </div>
                  ))
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground"
                  onClick={() => setShowAssignDialog(false)}
                  data-testid="button-close-assign-dialog"
                >
                  Cerrar
                </Button>
              </CardContent>
            </Card>
          )}

          {loading ? (
            <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : assignments.length === 0 ? (
            <p className="text-muted-foreground text-xs text-center py-3">Este cliente no tiene retos asignados.</p>
          ) : (
            <div className="space-y-2">
              {assignments.map((asgn: any) => {
                const ruleResults = asgn.progressJson?.ruleResults || [];
                const progressPct = asgn.progressJson?.progressPct ?? null;
                const endsAt = asgn.endsAt ? new Date(asgn.endsAt) : null;
                const daysRemaining = endsAt ? Math.max(0, Math.ceil((endsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : null;

                return (
                  <Card key={asgn.id} className="bg-card border border-border" data-testid={`card-challenge-assignment-${asgn.id}`}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm truncate">{asgn.challengeName || asgn.challenge?.name || 'Reto'}</div>
                          <div className="flex gap-2 mt-1 flex-wrap">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge(asgn.status)}`}>
                              {statusLabel(asgn.status)}
                            </span>
                            {daysRemaining !== null && asgn.status === 'active' && (
                              <span className="text-[10px] text-muted-foreground">{daysRemaining} días restantes</span>
                            )}
                            {progressPct !== null && (
                              <span className="text-[10px] text-primary font-medium">{Math.round(progressPct)}% progreso</span>
                            )}
                          </div>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-red-400/50 hover:text-red-400 hover:bg-red-500/10 shrink-0"
                          onClick={() => handleUnassign(asgn.id)}
                          data-testid={`button-unassign-challenge-${asgn.id}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>

                      {progressPct !== null && (
                        <div className="w-full bg-muted rounded-full h-1.5">
                          <div
                            className="bg-primary h-1.5 rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.round(progressPct))}%` }}
                          />
                        </div>
                      )}

                      {ruleResults.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {ruleResults.map((rule: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-xs text-muted-foreground" data-testid={`text-rule-result-${asgn.id}-${idx}`}>
                              <span>{(CHALLENGE_RULE_LABELS as Record<string, string>)[rule.ruleType] || rule.ruleType}</span>
                              <span className={rule.met ? 'text-primary' : 'text-muted-foreground'}>
                                {rule.current ?? '?'} / {rule.target ?? '?'} {rule.met ? '✓' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {asgn.progressJson?.partial && (
                        <p className="text-xs text-amber-400">Progreso parcial</p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ClientTargetsPanel({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const [targets, setTargets] = useState<any>(null);
  const [tolerances, setTolerances] = useState<any>(null);
  const [adjustments, setAdjustments] = useState<any[]>([]);
  const [weeklyCheckins, setWeeklyCheckins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [simplifying, setSimplifying] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [adjustForm, setAdjustForm] = useState({ targetKcal: '', proteinG: '', carbsG: '', fatG: '', reason: '' });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [targetsRes, checkinsRes] = await Promise.all([
          apiRequest('GET', `/api/b2b/clients/${clientId}/targets`),
          apiRequest('GET', `/api/b2b/clients/${clientId}/weekly-checkins`),
        ]);
        const td = await targetsRes.json();
        const wd = await checkinsRes.json();
        if (td.targets) {
          setTargets(td.targets);
          setTolerances(td.tolerances);
          setAdjustments(td.adjustments || []);
          setActivePlanId(td.activePlanId);
          setAdjustForm({
            targetKcal: String(td.targets.targetKcal || ''),
            proteinG: String(td.targets.proteinG || ''),
            carbsG: String(td.targets.carbsG || ''),
            fatG: String(td.targets.fatG || ''),
            reason: '',
          });
        }
        setWeeklyCheckins(Array.isArray(wd) ? wd : []);
      } catch {}
      setLoading(false);
    };
    load();
  }, [clientId]);

  const handleAdjust = async () => {
    if (!adjustForm.reason.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El motivo es obligatorio.' });
      return;
    }
    setAdjusting(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/adjust-target`, {
        targetKcal: Number(adjustForm.targetKcal),
        proteinG: Number(adjustForm.proteinG),
        carbsG: Number(adjustForm.carbsG),
        fatG: Number(adjustForm.fatG),
        reason: adjustForm.reason,
      });
      const data = await res.json();
      if (data.success) {
        setTargets(data.newTargets);
        if (data.adjustment) setAdjustments(prev => [data.adjustment, ...prev]);
        setShowAdjustModal(false);
        setAdjustForm(prev => ({ ...prev, reason: '' }));
        toast({ title: 'Target ajustado', description: 'Los nuevos targets han sido aplicados.' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'Error al ajustar' });
    } finally {
      setAdjusting(false);
    }
  };

  const handleSimplify = async () => {
    setSimplifying(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/simplify-plan`);
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Plan simplificado', description: 'Se repiten las mejores recetas para mayor adherencia.' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'Error al simplificar' });
    } finally {
      setSimplifying(false);
    }
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="animate-spin text-muted-foreground" /></div>;
  if (!targets) return null;

  const weightData = weeklyCheckins.filter(c => c.weightAvg != null).reverse();
  const weightTrend = weightData.length >= 2
    ? weightData[weightData.length - 1].weightAvg - weightData[weightData.length - 2].weightAvg
    : 0;

  return (
    <div className="space-y-4 pt-2" data-testid="panel-client-targets">
      <h3 className="font-semibold text-lg flex items-center gap-2">
        <Target size={20} className="text-primary" /> Targets y Adherencia
      </h3>

      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-card border border-border">
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">Kcal Objetivo</p>
            <p className="text-2xl font-bold text-primary" data-testid="text-target-kcal">{targets.targetKcal || '—'}</p>
          </CardContent>
        </Card>
        <Card className="bg-card border border-border">
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">BMR / TDEE</p>
            <p className="text-sm font-semibold" data-testid="text-bmr-tdee">{targets.bmr || '—'} / {targets.tdee || '—'}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border border-border">
        <CardContent className="p-3">
          <p className="text-xs text-muted-foreground mb-2">Distribución de macros</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-lg font-bold text-blue-400" data-testid="text-target-protein">{targets.proteinG || 0}g</p>
              <p className="text-[10px] text-muted-foreground">Proteína</p>
            </div>
            <div>
              <p className="text-lg font-bold text-amber-400" data-testid="text-target-carbs">{targets.carbsG || 0}g</p>
              <p className="text-[10px] text-muted-foreground">Carbos</p>
            </div>
            <div>
              <p className="text-lg font-bold text-rose-400" data-testid="text-target-fat">{targets.fatG || 0}g</p>
              <p className="text-[10px] text-muted-foreground">Grasas</p>
            </div>
          </div>
          {tolerances && (
            <p className="text-[10px] text-muted-foreground mt-2 text-center">
              Tolerancias: kcal ±{tolerances.kcalPct}%, prot ±{tolerances.proteinPct}%, carbs ±{tolerances.carbsPct}%, fat ±{tolerances.fatPct}%
            </p>
          )}
        </CardContent>
      </Card>

      {weightData.length > 0 && (
        <Card className="bg-card border border-border">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
              Tendencia de peso
              {weightTrend < -0.1 && <TrendingDown size={14} className="text-green-400" />}
              {weightTrend > 0.1 && <TrendingUp size={14} className="text-amber-400" />}
              {Math.abs(weightTrend) <= 0.1 && <Minus size={14} className="text-muted-foreground" />}
            </p>
            <div className="flex items-end gap-1 h-16">
              {weightData.map((w: any, i: number) => {
                const min = Math.min(...weightData.map((d: any) => d.weightAvg));
                const max = Math.max(...weightData.map((d: any) => d.weightAvg));
                const range = max - min || 1;
                const height = 20 + ((w.weightAvg - min) / range) * 80;
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                    <div
                      className="w-full bg-primary/30 rounded-t"
                      style={{ height: `${height}%` }}
                      title={`${w.weightAvg} kg - ${w.weekStart}`}
                    />
                    <span className="text-[8px] text-muted-foreground">{w.weightAvg}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground mt-1 text-center">
              Último: {weightData[weightData.length - 1]?.weightAvg} kg
              {weightTrend !== 0 && ` (${weightTrend > 0 ? '+' : ''}${weightTrend.toFixed(1)} kg)`}
            </p>
          </CardContent>
        </Card>
      )}

      {weeklyCheckins.length > 0 && weeklyCheckins[0].hunger != null && (
        <Card className="bg-card border border-border">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground mb-1">Último check-in semanal</p>
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <p className="font-semibold" data-testid="text-last-hunger">{weeklyCheckins[0].hunger}/5</p>
                <p className="text-[10px] text-muted-foreground">Hambre</p>
              </div>
              <div>
                <p className="font-semibold" data-testid="text-last-energy">{weeklyCheckins[0].energy}/5</p>
                <p className="text-[10px] text-muted-foreground">Energía</p>
              </div>
              <div>
                <p className="font-semibold" data-testid="text-last-adherence">{weeklyCheckins[0].adherencePct ?? '—'}%</p>
                <p className="text-[10px] text-muted-foreground">Adherencia</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button
          size="sm"
          className="flex-1 rounded-xl bg-primary hover:bg-primary/90"
          onClick={() => setShowAdjustModal(true)}
          data-testid="button-adjust-target"
        >
          <Settings2 size={14} className="mr-1" /> Ajustar target
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="flex-1 rounded-xl border-border"
          disabled={!activePlanId || simplifying}
          onClick={handleSimplify}
          data-testid="button-simplify-plan"
        >
          {simplifying ? <Loader2 size={14} className="mr-1 animate-spin" /> : <Utensils size={14} className="mr-1" />}
          Simplificar plan
        </Button>
      </div>

      {adjustments.length > 0 && (
        <div>
          <button
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-2"
            onClick={() => setShowHistory(!showHistory)}
            data-testid="button-toggle-adjustment-history"
          >
            <History size={12} /> Historial de ajustes ({adjustments.length})
            <ChevronDown size={12} className={`transition-transform ${showHistory ? 'rotate-180' : ''}`} />
          </button>
          {showHistory && (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {adjustments.map((a: any) => (
                <div key={a.id} className="bg-background/50 rounded-lg p-2 border border-border/50 text-xs" data-testid={`adjustment-${a.id}`}>
                  <div className="flex justify-between items-center">
                    <span className="font-medium">
                      {a.deltaKcal > 0 ? '+' : ''}{a.deltaKcal} kcal
                      {a.newTargetKcal && ` → ${a.newTargetKcal} kcal`}
                    </span>
                    <span className="text-muted-foreground text-[10px]">{a.appliedBy}</span>
                  </div>
                  <p className="text-muted-foreground mt-0.5">{a.reason}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {a.createdAt ? new Date(a.createdAt).toLocaleDateString('es') : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showAdjustModal && (
        <>
          <div className="fixed inset-0 z-50 bg-black/60" onClick={() => setShowAdjustModal(false)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[90%] max-w-sm bg-card border border-border rounded-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200" data-testid="modal-adjust-target">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Target size={18} className="text-primary" /> Ajustar Target
            </h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Calorías objetivo (kcal)</Label>
                <Input
                  type="number"
                  value={adjustForm.targetKcal}
                  onChange={(e) => setAdjustForm(f => ({ ...f, targetKcal: e.target.value }))}
                  className="bg-background border-border"
                  data-testid="input-adjust-kcal"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Proteína (g)</Label>
                  <Input
                    type="number"
                    value={adjustForm.proteinG}
                    onChange={(e) => setAdjustForm(f => ({ ...f, proteinG: e.target.value }))}
                    className="bg-background border-border"
                    data-testid="input-adjust-protein"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Carbos (g)</Label>
                  <Input
                    type="number"
                    value={adjustForm.carbsG}
                    onChange={(e) => setAdjustForm(f => ({ ...f, carbsG: e.target.value }))}
                    className="bg-background border-border"
                    data-testid="input-adjust-carbs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Grasas (g)</Label>
                  <Input
                    type="number"
                    value={adjustForm.fatG}
                    onChange={(e) => setAdjustForm(f => ({ ...f, fatG: e.target.value }))}
                    className="bg-background border-border"
                    data-testid="input-adjust-fat"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Motivo del ajuste *</Label>
                <Textarea
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm(f => ({ ...f, reason: e.target.value }))}
                  placeholder="Ej: Estancamiento de peso por 2 semanas..."
                  className="bg-background border-border min-h-[80px]"
                  data-testid="input-adjust-reason"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1 bg-primary hover:bg-primary/90 rounded-xl"
                disabled={adjusting || !adjustForm.reason.trim()}
                onClick={handleAdjust}
                data-testid="button-confirm-adjust"
              >
                {adjusting ? <Loader2 size={14} className="mr-1 animate-spin" /> : <Save size={14} className="mr-1" />}
                Aplicar ajuste
              </Button>
              <Button
                variant="outline"
                className="rounded-xl border-border"
                onClick={() => setShowAdjustModal(false)}
                data-testid="button-cancel-adjust"
              >
                Cancelar
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const NOTE_TYPES = [
  { value: 'note', label: 'Nota', icon: MessageSquare },
  { value: 'call', label: 'Llamada', icon: Phone },
  { value: 'follow_up', label: 'Seguimiento', icon: Flag },
  { value: 'milestone', label: 'Hito', icon: Star },
  { value: 'adjustment', label: 'Ajuste', icon: Settings2 },
];

function PhotoMealLogsPanel({ clientId }: { clientId: string }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    apiRequest('GET', `/api/b2b/clients/${clientId}/meal-photos`)
      .then(r => r.json())
      .then(setLogs)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [clientId]);

  if (loading) return null;
  if (logs.length === 0) return null;

  const visible = expanded ? logs : logs.slice(0, 3);
  const mealLabel = (t: string) => ({ desayuno: 'Desayuno', almuerzo: 'Almuerzo', merienda: 'Merienda', cena: 'Cena', snack: 'Snack' }[t] || t);
  const tierColor = (t: string) => ({ bajo: 'text-green-400', medio: 'text-amber-400', alto: 'text-red-400' }[t] || 'text-muted-foreground');

  return (
    <div className="space-y-3 pt-2">
      <h3 className="font-semibold text-lg flex items-center gap-2">
        <Utensils size={20} className="text-primary" /> Comidas Fotografiadas
        <span className="text-xs text-muted-foreground font-normal ml-1">({logs.length})</span>
      </h3>
      <p className="text-xs text-muted-foreground -mt-1">Registros fotográficos del paciente · Valores estimados por IA</p>

      <div className="space-y-2">
        {visible.map((log: any) => (
          <Card key={log.id} className="bg-card border border-border overflow-hidden" data-testid={`card-photo-log-${log.id}`}>
            <div className="flex">
              {log.photoUrl && (
                <div className="w-20 h-20 shrink-0">
                  <img src={log.photoUrl} alt="" className="w-full h-full object-cover" />
                </div>
              )}
              <CardContent className="p-3 flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">{mealLabel(log.mealType)}</span>
                  {log.inPlan ? (
                    <span className="text-[10px] bg-green-500/10 text-green-400 px-1.5 py-0.5 rounded-full">En plan</span>
                  ) : (
                    <span className="text-[10px] bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded-full">Fuera del plan</span>
                  )}
                </div>
                {log.description && <p className="text-xs text-foreground truncate">{log.description}</p>}
                <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground">
                  {log.estimatedCalories > 0 && (
                    <span className={tierColor(log.calorieTier)}>~{log.estimatedCalories} kcal</span>
                  )}
                  {log.estimatedProteinG > 0 && <span>P:{log.estimatedProteinG}g</span>}
                  {log.estimatedCarbsG > 0 && <span>C:{log.estimatedCarbsG}g</span>}
                  {log.estimatedFatG > 0 && <span>G:{log.estimatedFatG}g</span>}
                </div>
                {log.notes && <p className="text-[10px] text-muted-foreground mt-1 italic truncate">{log.notes}</p>}
                <p className="text-[10px] text-muted-foreground/60 mt-1">
                  {log.createdAt ? new Date(log.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                </p>
              </CardContent>
            </div>
          </Card>
        ))}
      </div>

      {logs.length > 3 && (
        <Button variant="link" size="sm" className="text-primary text-xs p-0 h-auto" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Ver menos' : `Ver todos (${logs.length})`}
        </Button>
      )}
    </div>
  );
}

function CoachNotesPanel({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [content, setContent] = useState('');
  const [noteType, setNoteType] = useState('note');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    apiRequest('GET', `/api/b2b/clients/${clientId}/notes`)
      .then(r => r.json())
      .then(setNotes)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [clientId]);

  const handleAdd = async () => {
    if (!content.trim()) return;
    setAdding(true);
    try {
      const res = await apiRequest('POST', `/api/b2b/clients/${clientId}/notes`, { type: noteType, content: content.trim() });
      const note = await res.json();
      setNotes(prev => [note, ...prev]);
      setContent('');
      setShowForm(false);
      toast({ title: 'Nota agregada' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo agregar la nota.' });
    } finally { setAdding(false); }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/notes/${noteId}`);
      setNotes(prev => prev.filter(n => n.id !== noteId));
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  const getIcon = (type: string) => {
    const found = NOTE_TYPES.find(t => t.value === type);
    return found ? found.icon : MessageSquare;
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <MessageSquare size={20} className="text-primary" /> Notas y Workflow
        </h3>
        <Button size="sm" variant="ghost" className="text-primary" onClick={() => setShowForm(!showForm)} data-testid="button-add-note">
          <Plus size={16} className="mr-1" /> Nota
        </Button>
      </div>

      {showForm && (
        <Card className="bg-card border border-border animate-in fade-in slide-in-from-top-2 duration-200">
          <CardContent className="p-3 space-y-3">
            <div className="flex gap-1 flex-wrap">
              {NOTE_TYPES.map(t => (
                <button
                  key={t.value}
                  onClick={() => setNoteType(t.value)}
                  className={`px-2 py-1 rounded-full text-[10px] font-medium transition-all ${
                    noteType === t.value ? 'bg-primary/20 text-primary' : 'bg-muted/50 text-muted-foreground'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Input
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Escribe una nota..."
              className="bg-card border-border rounded-xl"
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              data-testid="input-note-content"
            />
            <Button
              size="sm"
              className="w-full rounded-xl bg-primary"
              onClick={handleAdd}
              disabled={adding || !content.trim()}
              data-testid="button-save-note"
            >
              {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              Guardar
            </Button>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : notes.length === 0 ? (
        <p className="text-muted-foreground text-xs text-center py-3">Sin notas aún. Agrega tu primera nota de seguimiento.</p>
      ) : (
        <div className="space-y-2">
          {notes.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).map(n => {
            const Icon = getIcon(n.type);
            return (
              <Card key={n.id} className="bg-card border border-border" data-testid={`card-note-${n.id}`}>
                <CardContent className="p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm">{n.content}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      {n.createdAt ? new Date(n.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" className="h-6 w-6 text-red-400/50 hover:text-red-400 hover:bg-red-500/10 shrink-0" onClick={() => handleDelete(n.id)}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
