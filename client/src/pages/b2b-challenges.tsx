import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Trophy, Users, User, Play, RefreshCw, ChevronDown, ChevronUp, X } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { CHALLENGE_RULE_TYPES, CHALLENGE_RULE_LABELS, type ChallengeRuleType } from '@shared/schema';

interface ChallengeRule {
  id?: string;
  challengeId?: string;
  ruleType: ChallengeRuleType;
  operator: string;
  value: number;
  durationDays?: number | null;
}

interface Challenge {
  id: string;
  name: string;
  description: string;
  audience: string;
  audienceUserIds: string[];
  durationDays: number;
  xpReward: number;
  status: string;
  createdAt: string;
  rules?: ChallengeRule[];
  assignmentCount?: number;
  completionCount?: number;
}

const OPERATORS = ['>=', '<=', '=', '>', '<'];

const DEFAULT_RULE: Omit<ChallengeRule, 'id' | 'challengeId'> = {
  ruleType: 'adherence_pct',
  operator: '>=',
  value: 80,
  durationDays: null,
};

export default function B2BChallenges() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    audience: 'all',
    durationDays: 7,
    xpReward: 100,
  });
  const [rules, setRules] = useState<Omit<ChallengeRule, 'id' | 'challengeId'>[]>([{ ...DEFAULT_RULE }]);

  const fetchChallenges = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('GET', '/api/b2b/challenges');
      setChallenges(await res.json());
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los retos.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'B2B') fetchChallenges();
  }, [user]);

  const handleCreate = async () => {
    if (!form.name.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El nombre es requerido.' });
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/challenges', {
        ...form,
        rules,
      });
      const created = await res.json();
      setChallenges(prev => [created, ...prev]);
      setCreateOpen(false);
      resetForm();
      toast({ title: 'Reto creado', description: `"${created.name}" listo.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo crear.' });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/challenges/${id}`);
      setChallenges(prev => prev.filter(c => c.id !== id));
      toast({ title: 'Eliminado', description: 'Reto eliminado correctamente.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  const handleEvaluateAll = async () => {
    setEvaluating(true);
    try {
      await apiRequest('POST', '/api/b2b/challenges/evaluate-all');
      toast({ title: 'Evaluación completada', description: 'Todos los retos han sido evaluados.' });
      fetchChallenges();
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo evaluar.' });
    } finally {
      setEvaluating(false);
    }
  };

  const resetForm = () => {
    setForm({ name: '', description: '', audience: 'all', durationDays: 7, xpReward: 100 });
    setRules([{ ...DEFAULT_RULE }]);
  };

  const addRule = () => {
    setRules(prev => [...prev, { ...DEFAULT_RULE }]);
  };

  const removeRule = (index: number) => {
    setRules(prev => prev.filter((_, i) => i !== index));
  };

  const updateRule = (index: number, field: keyof Omit<ChallengeRule, 'id' | 'challengeId'>, value: any) => {
    setRules(prev => prev.map((r, i) => i === index ? { ...r, [field]: value } : r));
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground text-sm">Cargando retos...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="w-6 h-6 text-primary" />
            Retos
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Constructor de desafíos para tus clientes</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleEvaluateAll}
            disabled={evaluating}
            data-testid="button-evaluate-all"
            className="border-white/10 hover:bg-white/5"
          >
            {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span className="hidden sm:inline ml-1">Evaluar todo</span>
          </Button>
          <Button
            size="sm"
            onClick={() => { resetForm(); setCreateOpen(true); }}
            data-testid="button-create-challenge"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline ml-1">Nuevo reto</span>
          </Button>
        </div>
      </div>

      {challenges.length === 0 ? (
        <Card className="glass-card border-white/10">
          <CardContent className="py-12 text-center">
            <Trophy className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Aún no tienes retos creados.</p>
            <Button
              className="mt-4"
              size="sm"
              onClick={() => { resetForm(); setCreateOpen(true); }}
              data-testid="button-create-first-challenge"
            >
              <Plus className="w-4 h-4 mr-1" />
              Crear primer reto
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {challenges.map((challenge) => (
            <Card key={challenge.id} className="glass-card border-white/10" data-testid={`card-challenge-${challenge.id}`}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-sm" data-testid={`text-challenge-name-${challenge.id}`}>{challenge.name}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        challenge.status === 'active' ? 'bg-green-500/20 text-green-400' : 'bg-muted/30 text-muted-foreground'
                      }`} data-testid={`status-challenge-${challenge.id}`}>
                        {challenge.status === 'active' ? 'Activo' : challenge.status}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium" data-testid={`xp-challenge-${challenge.id}`}>
                        +{challenge.xpReward} XP
                      </span>
                    </div>
                    {challenge.description && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2" data-testid={`text-challenge-desc-${challenge.id}`}>{challenge.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        {challenge.audience === 'all' ? <Users className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        {challenge.audience === 'all' ? 'Todos' : 'Individual'}
                      </span>
                      <span data-testid={`text-challenge-duration-${challenge.id}`}>
                        {challenge.durationDays} días
                      </span>
                      {typeof challenge.assignmentCount === 'number' && (
                        <span data-testid={`text-challenge-assignments-${challenge.id}`}>
                          {challenge.assignmentCount} asignaciones
                        </span>
                      )}
                      {typeof challenge.completionCount === 'number' && (
                        <span data-testid={`text-challenge-completions-${challenge.id}`}>
                          {challenge.completionCount} completadas
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setExpandedId(expandedId === challenge.id ? null : challenge.id)}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground transition-colors"
                      data-testid={`button-expand-challenge-${challenge.id}`}
                    >
                      {expandedId === challenge.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => handleDelete(challenge.id)}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400 transition-colors"
                      data-testid={`button-delete-challenge-${challenge.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expandedId === challenge.id && challenge.rules && challenge.rules.length > 0 && (
                  <div className="pt-2 border-t border-white/5 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Reglas</p>
                    {challenge.rules.map((rule, idx) => (
                      <div key={rule.id || idx} className="bg-white/5 rounded-lg px-3 py-2 text-xs" data-testid={`rule-item-${challenge.id}-${idx}`}>
                        <span className="font-medium text-primary">{CHALLENGE_RULE_LABELS[rule.ruleType as ChallengeRuleType] || rule.ruleType}</span>
                        <span className="text-muted-foreground ml-2">{rule.operator} {rule.value}</span>
                        {rule.durationDays && <span className="text-muted-foreground ml-2">({rule.durationDays}d)</span>}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="bg-background border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-primary" />
              Crear nuevo reto
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="challenge-name">Nombre *</Label>
              <Input
                id="challenge-name"
                placeholder="Ej: Semana perfecta"
                value={form.name}
                onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                data-testid="input-challenge-name"
                className="bg-white/5 border-white/10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="challenge-description">Descripción</Label>
              <Input
                id="challenge-description"
                placeholder="Descripción del reto..."
                value={form.description}
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                data-testid="input-challenge-description"
                className="bg-white/5 border-white/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="challenge-audience">Audiencia</Label>
                <select
                  id="challenge-audience"
                  value={form.audience}
                  onChange={e => setForm(prev => ({ ...prev, audience: e.target.value }))}
                  data-testid="select-challenge-audience"
                  className="w-full h-10 rounded-md bg-white/5 border border-white/10 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="all">Todos</option>
                  <option value="individual">Individual</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="challenge-duration">Duración (días)</Label>
                <Input
                  id="challenge-duration"
                  type="number"
                  min={1}
                  max={365}
                  value={form.durationDays}
                  onChange={e => setForm(prev => ({ ...prev, durationDays: Number(e.target.value) }))}
                  data-testid="input-challenge-duration"
                  className="bg-white/5 border-white/10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="challenge-xp">Recompensa XP</Label>
              <Input
                id="challenge-xp"
                type="number"
                min={0}
                step={10}
                value={form.xpReward}
                onChange={e => setForm(prev => ({ ...prev, xpReward: Number(e.target.value) }))}
                data-testid="input-challenge-xp"
                className="bg-white/5 border-white/10"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Reglas del reto</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addRule}
                  data-testid="button-add-rule"
                  className="border-white/10 hover:bg-white/5 h-7 text-xs"
                >
                  <Plus className="w-3 h-3 mr-1" />
                  Agregar regla
                </Button>
              </div>

              {rules.map((rule, idx) => (
                <div key={idx} className="bg-white/5 rounded-xl p-3 space-y-3 relative" data-testid={`rule-editor-${idx}`}>
                  {rules.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRule(idx)}
                      className="absolute top-2 right-2 p-1 rounded hover:bg-red-500/10 text-red-400 transition-colors"
                      data-testid={`button-remove-rule-${idx}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Tipo de regla</Label>
                    <select
                      value={rule.ruleType}
                      onChange={e => updateRule(idx, 'ruleType', e.target.value as ChallengeRuleType)}
                      data-testid={`select-rule-type-${idx}`}
                      className="w-full h-9 rounded-md bg-white/5 border border-white/10 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    >
                      {CHALLENGE_RULE_TYPES.map(type => (
                        <option key={type} value={type}>{CHALLENGE_RULE_LABELS[type]}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Operador</Label>
                      <select
                        value={rule.operator}
                        onChange={e => updateRule(idx, 'operator', e.target.value)}
                        data-testid={`select-rule-operator-${idx}`}
                        className="w-full h-9 rounded-md bg-white/5 border border-white/10 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                      >
                        {OPERATORS.map(op => (
                          <option key={op} value={op}>{op}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Valor</Label>
                      <Input
                        type="number"
                        min={0}
                        value={rule.value}
                        onChange={e => updateRule(idx, 'value', Number(e.target.value))}
                        data-testid={`input-rule-value-${idx}`}
                        className="bg-white/5 border-white/10 h-9 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Días (opc)</Label>
                      <Input
                        type="number"
                        min={0}
                        placeholder="—"
                        value={rule.durationDays ?? ''}
                        onChange={e => updateRule(idx, 'durationDays', e.target.value ? Number(e.target.value) : null)}
                        data-testid={`input-rule-duration-${idx}`}
                        className="bg-white/5 border-white/10 h-9 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 border-white/10 hover:bg-white/5"
                onClick={() => { setCreateOpen(false); resetForm(); }}
                data-testid="button-cancel-create"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={handleCreate}
                disabled={creating}
                data-testid="button-confirm-create"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Play className="w-4 h-4 mr-1" />}
                Crear reto
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
