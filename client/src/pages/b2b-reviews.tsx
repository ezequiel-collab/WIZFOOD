import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';
import { trackEvent } from '@/lib/analytics';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2, ArrowLeft, ClipboardCheck, ChevronDown, ChevronUp,
  CheckCircle2, XCircle, Calendar, User, Utensils,
} from 'lucide-react';
import { getMacroTypeLabel } from '@shared/schema';

export default function B2BReviews() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const [planDetail, setPlanDetail] = useState<Record<string, any>>({});
  const [loadingDetail, setLoadingDetail] = useState<string | null>(null);

  const [actionPlanId, setActionPlanId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPlans = async () => {
    try {
      const res = await apiRequest('GET', '/api/b2b/plan-reviews');
      setPlans(await res.json());
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las revisiones.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'B2B') fetchPlans();
  }, [user]);

  const toggleExpand = async (planId: string) => {
    if (expandedPlan === planId) {
      setExpandedPlan(null);
      return;
    }
    setExpandedPlan(planId);
    if (!planDetail[planId]) {
      setLoadingDetail(planId);
      try {
        const res = await apiRequest('GET', `/api/b2b/plan-reviews/${planId}`);
        const data = await res.json();
        setPlanDetail(prev => ({ ...prev, [planId]: data }));
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar el detalle del plan.' });
      } finally {
        setLoadingDetail(null);
      }
    }
  };

  const openAction = (planId: string, type: 'approve' | 'reject') => {
    setActionPlanId(planId);
    setActionType(type);
    setNotes('');
  };

  const cancelAction = () => {
    setActionPlanId(null);
    setActionType(null);
    setNotes('');
  };

  const submitAction = async () => {
    if (!actionPlanId || !actionType) return;
    if (actionType === 'reject' && !notes.trim()) {
      toast({ variant: 'destructive', title: 'Notas requeridas', description: 'Debes ingresar el motivo del rechazo.' });
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('POST', `/api/b2b/plan-reviews/${actionPlanId}/${actionType}`, { notes: notes.trim() || undefined });
      trackEvent(`b2b_plan_${actionType}d`);
      toast({
        title: actionType === 'approve' ? 'Plan aprobado' : 'Plan rechazado',
        description: actionType === 'approve' ? 'El plan fue aprobado exitosamente.' : 'El plan fue rechazado.',
        className: actionType === 'approve' ? 'bg-emerald-600 text-white border-none' : undefined,
      });
      cancelAction();
      setExpandedPlan(null);
      setPlanDetail({});
      await fetchPlans();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo completar la acción.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button
        variant="ghost"
        className="pl-0 -ml-2 text-muted-foreground hover:text-foreground"
        onClick={() => setLocation('/')}
        data-testid="button-back-reviews"
      >
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ClipboardCheck className="w-6 h-6 text-primary" /> Revisiones
        </h2>
        <p className="text-sm text-muted-foreground">
          {plans.length} plan{plans.length !== 1 ? 'es' : ''} pendiente{plans.length !== 1 ? 's' : ''} de revisión
        </p>
      </div>

      {plans.length === 0 ? (
        <Card className="bg-card border border-border">
          <CardContent className="p-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400/30 mx-auto" />
            <p className="text-muted-foreground text-sm">Sin planes pendientes de revisión</p>
            <p className="text-muted-foreground text-xs">Cuando tus pacientes envíen planes a supervisión aparecerán aquí.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {plans.map((plan: any) => (
            <Card
              key={plan.id}
              className="bg-card border border-border bg-primary/5"
              data-testid={`card-review-${plan.id}`}
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate" data-testid={`text-plan-name-${plan.id}`}>{plan.name}</div>
                    <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                      <User className="w-3 h-3 shrink-0" />
                      <span data-testid={`text-client-name-${plan.id}`}>{plan.clientName || plan.clientEmail || 'Cliente'}</span>
                    </div>
                    {plan.macroType && (
                      <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                        <Utensils className="w-3 h-3 shrink-0" />
                        <span>{getMacroTypeLabel(plan.macroType)}</span>
                      </div>
                    )}
                    {plan.submittedAt && (
                      <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span data-testid={`text-submitted-${plan.id}`}>
                          {new Date(plan.submittedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">En revisión</span>
                    <button
                      onClick={() => toggleExpand(plan.id)}
                      className="text-muted-foreground hover:text-foreground transition-colors"
                      data-testid={`button-expand-${plan.id}`}
                    >
                      {expandedPlan === plan.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>
                </div>

                {expandedPlan === plan.id && (
                  <div className="border-t border-border pt-3 space-y-3">
                    {loadingDetail === plan.id ? (
                      <div className="flex justify-center py-4">
                        <Loader2 className="w-5 h-5 animate-spin text-primary" />
                      </div>
                    ) : planDetail[plan.id] ? (
                      <PlanDetailView plan={planDetail[plan.id]} />
                    ) : null}

                    {actionPlanId === plan.id ? (
                      <div className="space-y-3 bg-muted/50 rounded-xl p-3">
                        <p className="text-sm font-medium">
                          {actionType === 'approve' ? 'Aprobar plan' : 'Rechazar plan'}
                          {actionType === 'reject' && <span className="text-red-400 ml-1">*</span>}
                        </p>
                        <textarea
                          className="w-full text-sm bg-background border border-border rounded-lg p-2.5 resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                          rows={3}
                          placeholder={actionType === 'approve' ? 'Notas opcionales para el paciente...' : 'Motivo del rechazo (requerido)...'}
                          value={notes}
                          onChange={e => setNotes(e.target.value)}
                          data-testid="input-review-notes"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="flex-1"
                            onClick={cancelAction}
                            disabled={submitting}
                            data-testid="button-cancel-action"
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            className={`flex-1 ${actionType === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}`}
                            onClick={submitAction}
                            disabled={submitting}
                            data-testid={`button-confirm-${actionType}`}
                          >
                            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                            {actionType === 'approve' ? 'Confirmar aprobación' : 'Confirmar rechazo'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => openAction(plan.id, 'approve')}
                          data-testid={`button-approve-${plan.id}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Aprobar
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="flex-1"
                          onClick={() => openAction(plan.id, 'reject')}
                          data-testid={`button-reject-${plan.id}`}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Rechazar
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function PlanDetailView({ plan }: { plan: any }) {
  const days: Record<number, any[]> = {};
  const latestVersion = plan.versions?.[plan.versions.length - 1];
  const meals = latestVersion?.meals || [];

  for (const meal of meals) {
    if (!days[meal.day]) days[meal.day] = [];
    days[meal.day].push(meal);
  }

  const dayNumbers = Object.keys(days).map(Number).sort((a, b) => a - b);

  if (dayNumbers.length === 0) {
    return <p className="text-xs text-muted-foreground text-center py-2">Sin comidas registradas.</p>;
  }

  return (
    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
      {dayNumbers.map(day => (
        <div key={day} className="space-y-1">
          <div className="text-xs font-semibold text-primary">Día {day}</div>
          {days[day].map((meal: any, i: number) => (
            <div key={i} className="flex items-center justify-between text-xs text-muted-foreground pl-2">
              <span className="font-medium text-foreground/80">{meal.type}</span>
              <span className="truncate max-w-[60%] text-right">{meal.recipeName || meal.recipeId}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
