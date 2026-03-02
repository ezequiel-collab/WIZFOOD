import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Wand2, AlertTriangle, Clock, User, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { getMacroTypeLabel } from '@shared/schema';
import { trackEvent } from '@/lib/analytics';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';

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

function getProfileMissingFields(profile: any): string[] {
  if (!profile) return Object.values(FIELD_LABELS);
  const missing: string[] = [];
  if (!profile.country || typeof profile.country !== 'string' || !profile.country.trim()) missing.push(FIELD_LABELS.country);
  if (profile.sex !== 'M' && profile.sex !== 'F') missing.push(FIELD_LABELS.sex);
  if (!profile.age || !Number.isInteger(Number(profile.age)) || Number(profile.age) <= 0) missing.push(FIELD_LABELS.age);
  if (!profile.height || !Number.isInteger(Number(profile.height)) || Number(profile.height) <= 0) missing.push(FIELD_LABELS.height);
  if (!profile.weight || !Number.isInteger(Number(profile.weight)) || Number(profile.weight) <= 0) missing.push(FIELD_LABELS.weight);
  if (!profile.goal || !VALID_GOALS.includes(profile.goal)) missing.push(FIELD_LABELS.goal);
  if (!profile.activityLevel || !VALID_ACTIVITY.includes(profile.activityLevel)) missing.push(FIELD_LABELS.activityLevel);
  if (!profile.mealsPerDay || !Number.isInteger(Number(profile.mealsPerDay)) || Number(profile.mealsPerDay) <= 0) missing.push(FIELD_LABELS.mealsPerDay);
  return missing;
}

interface Plan {
  id: string;
  name: string;
  status: string;
  macroType: string;
  createdAt: string;
  submittedAt?: string;
  reviewNotes?: string;
}

function getPlanStatusBadge(status: string) {
  switch (status) {
    case 'APPROVED':
    case 'PUBLISHED':
      return { label: 'Activo', className: 'bg-primary/20 text-primary' };
    case 'PENDING_REVIEW':
      return { label: 'En revisión', className: 'bg-amber-500/20 text-amber-400' };
    case 'REJECTED':
      return { label: 'Rechazado', className: 'bg-destructive/20 text-destructive' };
    case 'DRAFT':
    default:
      return { label: 'Borrador', className: 'bg-secondary/20 text-secondary' };
  }
}

export default function PlansPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const prevPlansRef = useRef<Plan[]>([]);

  const fetchPlans = async () => {
    const plansRes = await apiRequest('GET', '/api/plans');
    const plansData = await plansRes.json();
    return plansData as Plan[];
  };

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
        prevPlansRef.current = plansData;
        setProfile(profileData);
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los planes.' });
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const newPlans = await fetchPlans();
        const prev = prevPlansRef.current;
        for (const newPlan of newPlans) {
          const oldPlan = prev.find(p => p.id === newPlan.id);
          if (oldPlan && oldPlan.status !== 'APPROVED' && newPlan.status === 'APPROVED') {
            toast({
              title: '✅ Plan aprobado',
              description: `Tu plan "${newPlan.name}" fue aprobado por tu nutricionista.`,
              className: 'bg-primary border-primary text-primary-foreground',
            });
          }
        }
        prevPlansRef.current = newPlans;
        setPlans(newPlans);
      } catch {}
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const generatePlan = async (mode: 'instant' | 'supervised') => {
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
    setModalOpen(false);
    trackEvent('plan_generate_clicked', { mode });

    try {
      const res = await apiRequest('POST', '/api/plans/generate', { mode });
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
        prevPlansRef.current = [data.plan, ...prevPlansRef.current];
        trackEvent('plan_generate_success', { mode });
      }

      if (mode === 'supervised') {
        trackEvent('plan_sent_for_review');
        toast({
          title: "Plan enviado a revisión",
          description: "Tu nutricionista revisará el plan en las próximas 24h.",
          className: "bg-amber-600 border-amber-600 text-white",
        });
      } else {
        toast({
          title: "Plan Generado",
          description: "Tu nuevo plan ha sido creado.",
          className: "bg-primary border-primary text-primary-foreground",
        });
      }
    } catch (err: any) {
      let errorData: any = null;
      try { errorData = typeof err?.body === 'object' ? err.body : JSON.parse(err?.message || '{}'); } catch {}
      if (errorData?.errorCode === 'PROFILE_INCOMPLETE' && errorData?.missingFields) {
        toast({
          variant: "destructive",
          title: "Perfil incompleto",
          description: `Faltan: ${errorData.missingFields.join(', ')}`,
        });
        setLocation('/profile');
        return;
      }
      if (errorData?.errorCode === 'DAILY_PLAN_LIMIT') {
        toast({
          variant: "destructive",
          title: "Límite diario alcanzado",
          description: "Alcanzaste el máximo de 2 planes para tu primer día. Probá mañana.",
        });
        return;
      }
      if (errorData?.errorCode === 'WEEKLY_PLAN_LIMIT') {
        toast({
          variant: "destructive",
          title: "Límite semanal alcanzado",
          description: "Solo podés generar 1 plan por semana. Esperá 7 días desde tu último plan.",
        });
        return;
      }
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
        description: err?.message || "Ocurrió un error generando el plan."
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

  const hasCoach = true;

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Planes</h2>
        <p className="text-muted-foreground">Tu historial nutricional</p>
      </div>

      {(() => {
        const missingFields = getProfileMissingFields(profile);
        if (missingFields.length > 0) {
          return (
            <Card className="bg-destructive/10 border border-destructive/20 rounded-xl" data-testid="card-profile-incomplete">
              <CardContent className="p-4 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-destructive mb-1" data-testid="text-profile-incomplete-title">Perfil incompleto</p>
                  <p className="text-xs text-muted-foreground mb-2">
                    Completa los siguientes datos antes de generar tu plan:
                  </p>
                  <ul className="list-disc list-inside text-xs text-muted-foreground mb-3 space-y-0.5" data-testid="list-missing-fields">
                    {missingFields.map(field => (
                      <li key={field} data-testid={`text-missing-field-${field}`}>{field}</li>
                    ))}
                  </ul>
                  <Button
                    size="sm"
                    className="bg-destructive hover:bg-destructive/90 text-white rounded-xl"
                    onClick={() => setLocation('/profile')}
                    data-testid="button-complete-profile"
                  >
                    Completar ahora
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        }
        return (
          <Button
            onClick={() => setModalOpen(true)}
            disabled={isGenerating}
            className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
            data-testid="button-generate-plan"
          >
            {isGenerating ? (
              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Generando...</>
            ) : (
              <><Wand2 className="mr-2 h-5 w-5" /> Generar Nuevo Plan</>
            )}
          </Button>
        );
      })()}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-sm rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">¿Cómo quieres generar tu plan?</DialogTitle>
            <DialogDescription className="text-muted-foreground text-sm">
              Elige entre generación instantánea con IA o envío a tu nutricionista para supervisión.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 mt-2">
            <button
              className="flex items-start gap-4 p-4 rounded-xl border border-border bg-muted/30 hover:bg-muted/60 transition-colors text-left"
              onClick={() => generatePlan('instant')}
              data-testid="button-mode-instant"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <Wand2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="font-semibold text-sm text-foreground">Generar ahora (IA)</div>
                <div className="text-xs text-muted-foreground mt-0.5">Plan listo al instante, generado automáticamente por inteligencia artificial.</div>
              </div>
            </button>
            {hasCoach && (
              <button
                className="flex items-start gap-4 p-4 rounded-xl border border-border bg-muted/30 hover:bg-muted/60 transition-colors text-left"
                onClick={() => generatePlan('supervised')}
                data-testid="button-mode-supervised"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-foreground">Enviar a supervisión</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Tu nutricionista revisará y aprobará el plan. Tiempo estimado: ~24h.</div>
                </div>
              </button>
            )}
            <Button
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={() => setModalOpen(false)}
              data-testid="button-cancel-modal"
            >
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="space-y-4 pt-4">
        {plans.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl">
            No tienes planes aún. ¡Genera el primero!
          </div>
        ) : (
          (() => {
            const activePlanId = plans.find(p => p.status === 'APPROVED' || p.status === 'PUBLISHED')?.id;
            return plans.map(plan => {
            const badge = getPlanStatusBadge(plan.status);
            const isPending = plan.status === 'PENDING_REVIEW';
            const isRejected = plan.status === 'REJECTED';
            const isActive = plan.id === activePlanId;

            if (isPending) {
              return (
                <Card
                  key={plan.id}
                  className="bg-card border border-amber-500/30"
                  data-testid={`card-plan-${plan.id}`}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400" />
                        <h3 className="font-semibold text-base">{plan.name}</h3>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-semibold ${badge.className}`} data-testid={`badge-status-${plan.id}`}>
                        {badge.label}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mb-1">
                      Enviado para revisión · Tiempo estimado: ~24h
                    </p>
                    {plan.submittedAt && (
                      <p className="text-[11px] text-muted-foreground">
                        Enviado el {new Date(plan.submittedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card
                key={plan.id}
                className={`bg-card border hover-elevate cursor-pointer group ${isActive ? 'border-primary/40' : isRejected ? 'border-destructive/20' : 'border-border'}`}
                onClick={() => !isPending && setLocation(`/plans/${plan.id}`)}
                data-testid={`card-plan-${plan.id}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-semibold text-lg group-hover:text-primary transition-colors truncate">{plan.name}</h3>
                      {isActive && (
                        <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30" data-testid={`badge-active-${plan.id}`}>
                          Activo
                        </span>
                      )}
                    </div>
                    <div className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${badge.className}`} data-testid={`badge-status-${plan.id}`}>
                      {badge.label}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">7 Días · {getMacroTypeLabel(plan.macroType)}</p>
                  {isRejected && plan.reviewNotes && (
                    <div className="mt-2 p-2 rounded-lg bg-destructive/10 text-xs text-destructive" data-testid={`text-review-notes-${plan.id}`}>
                      <span className="font-semibold">Motivo: </span>{plan.reviewNotes}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          });
          })()
        )}
      </div>
    </div>
  );
}
