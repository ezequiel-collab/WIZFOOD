import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { trackEvent } from '@/lib/analytics';
import { Loader2, LogOut, CalendarHeart, Globe, Upload, Trash2, ImageIcon, Shield, Eye, EyeOff } from 'lucide-react';
import { COUNTRY_OPTIONS, MACRO_TYPES, MACRO_TYPE_LABELS } from '@shared/schema';

interface Condition {
  id: string;
  name: string;
}

export default function Profile() {
  const { user, updateProfile, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const handleLogout = () => {
    logout();
    toast({
      title: 'Sesión cerrada',
      description: 'Has cerrado sesión correctamente.',
      className: 'bg-secondary/20 border-secondary/30 text-foreground',
    });
    setLocation('/auth');
  };
  
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    age: '30',
    sex: 'M',
    height: '175',
    weight: '75',
    activityLevel: 'MODERATE',
    goal: 'LOSE_WEIGHT',
    dietStyle: 'ANY',
    macroType: 'BALANCED',
    mealsPerDay: '3',
    bmrKcal: '',
    calorieTargetKcal: '',
    proteinPct: '',
    carbsPct: '',
    fatPct: '',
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
      try {
        const [profileRes, conditionsRes] = await Promise.all([
          apiRequest('GET', '/api/profile'),
          apiRequest('GET', '/api/conditions'),
        ]);
        const conditionsData = await conditionsRes.json();
        setConditions(conditionsData);

        const profileData = await profileRes.json();
        if (profileData && profileData.age) {
          setFormData({
            age: String(profileData.age || '30'),
            sex: profileData.sex || 'M',
            height: String(profileData.height || '175'),
            weight: String(profileData.weight || '75'),
            activityLevel: profileData.activityLevel || 'MODERATE',
            goal: profileData.goal || 'LOSE_WEIGHT',
            dietStyle: profileData.dietStyle || 'ANY',
            macroType: profileData.macroType || 'BALANCED',
            mealsPerDay: String(profileData.mealsPerDay || '3'),
            bmrKcal: profileData.bmrKcal ? String(profileData.bmrKcal) : '',
            calorieTargetKcal: profileData.calorieTargetKcal ? String(profileData.calorieTargetKcal) : '',
            proteinPct: profileData.proteinPct != null ? String(profileData.proteinPct) : '',
            carbsPct: profileData.carbsPct != null ? String(profileData.carbsPct) : '',
            fatPct: profileData.fatPct != null ? String(profileData.fatPct) : '',
            conditions: profileData.conditions || [],
            lastMenstruationDate: profileData.lastMenstruationDate || '',
            noMenstruo: !!profileData.noMenstruo,
            fatMassKg: profileData.fatMassKg != null ? String(profileData.fatMassKg) : '',
            muscleMassKg: profileData.muscleMassKg != null ? String(profileData.muscleMassKg) : '',
            waistCm: profileData.waistCm != null ? String(profileData.waistCm) : '',
            hipCm: profileData.hipCm != null ? String(profileData.hipCm) : '',
            country: profileData.country || '',
            noPork: !!profileData.noPork,
            noRedMeat: !!profileData.noRedMeat,
            noLegumes: !!profileData.noLegumes,
            mate: !!profileData.mate,
            spicy: profileData.spicy !== false,
            kosherRequired: !!profileData.kosherRequired,
          });
        }
      } catch (err: any) {
        if (!err.message?.includes('404')) {
          toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los datos.' });
        }
        try {
          const conditionsRes = await apiRequest('GET', '/api/conditions');
          const conditionsData = await conditionsRes.json();
          setConditions(conditionsData);
        } catch {}
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const macroSum = (formData.proteinPct ? Number(formData.proteinPct) : 0) +
    (formData.carbsPct ? Number(formData.carbsPct) : 0) +
    (formData.fatPct ? Number(formData.fatPct) : 0);
  const hasMacros = formData.proteinPct || formData.carbsPct || formData.fatPct;
  const macroValid = !hasMacros || macroSum === 100;

  const handleSave = async () => {
    if (hasMacros && macroSum !== 100) {
      toast({ variant: 'destructive', title: 'Error', description: `Los porcentajes de macros deben sumar 100% (actual: ${macroSum}%)` });
      return;
    }
    setSaving(true);
    try {
      await apiRequest('POST', '/api/profile', {
        age: Number(formData.age),
        sex: formData.sex,
        height: Number(formData.height),
        weight: Number(formData.weight),
        activityLevel: formData.activityLevel,
        goal: formData.goal,
        dietStyle: 'ANY',
        macroType: formData.macroType,
        mealsPerDay: Number(formData.mealsPerDay) || 3,
        bmrKcal: formData.bmrKcal ? Number(formData.bmrKcal) : null,
        calorieTargetKcal: formData.calorieTargetKcal ? Number(formData.calorieTargetKcal) : null,
        proteinPct: formData.proteinPct ? Number(formData.proteinPct) : null,
        carbsPct: formData.carbsPct ? Number(formData.carbsPct) : null,
        fatPct: formData.fatPct ? Number(formData.fatPct) : null,
        conditions: formData.conditions,
        lastMenstruationDate: formData.noMenstruo ? null : (formData.lastMenstruationDate || null),
        noMenstruo: formData.noMenstruo,
        fatMassKg: formData.fatMassKg ? Number(formData.fatMassKg) : null,
        muscleMassKg: formData.muscleMassKg ? Number(formData.muscleMassKg) : null,
        waistCm: formData.waistCm ? Number(formData.waistCm) : null,
        hipCm: formData.hipCm ? Number(formData.hipCm) : null,
        country: formData.country || 'GLOBAL',
        noPork: formData.noPork,
        noRedMeat: formData.noRedMeat,
        noLegumes: formData.noLegumes,
        mate: formData.mate,
        spicy: formData.spicy,
        kosherRequired: formData.kosherRequired,
      });
      updateProfile({ profileComplete: true });
      trackEvent('profile_saved');
      
      toast({
        title: "Perfil actualizado",
        description: "Tus datos nutricionales han sido guardados.",
        className: "bg-primary border-primary text-primary-foreground",
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'No se pudo guardar el perfil.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleCondition = (id: string) => {
    setFormData(prev => {
      const current = prev.conditions;
      if (current.includes(id)) {
        return { ...prev, conditions: current.filter(c => c !== id) };
      } else {
        return { ...prev, conditions: [...current, id] };
      }
    });
  };

  if (user?.role === 'B2B') {
    return <B2BProfile user={user} handleLogout={handleLogout} />;
  }

  if (user?.role === 'ADMIN') {
    return (
      <div className="space-y-6 animate-in fade-in pb-24">
        <h2 className="text-3xl font-bold tracking-tight">Perfil Admin</h2>
        <Card className="bg-card border border-border">
          <CardContent className="p-6 space-y-2">
            <p className="text-sm text-muted-foreground">Nombre</p>
            <p className="font-medium" data-testid="text-admin-name">{user?.name}</p>
            <p className="text-sm text-muted-foreground mt-3">Email</p>
            <p className="font-medium" data-testid="text-admin-email">{user?.email}</p>
          </CardContent>
        </Card>
        <ChangePasswordSection onPasswordChanged={handleLogout} />
        <Button
          onClick={handleLogout}
          variant="outline"
          className="w-full h-14 rounded-xl text-lg font-semibold border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
          data-testid="button-logout-profile"
        >
          <LogOut className="mr-2 h-5 w-5" /> Cerrar Sesión
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando perfil...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Tu Perfil</h2>
        <p className="text-muted-foreground">Ajusta tus parámetros para obtener mejores planes.</p>
      </div>

      <Card className="bg-card border border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Globe size={20} className="text-primary" /> País</CardTitle>
          <CardDescription>Tu país determina las recetas disponibles para tus planes</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={formData.country || 'GLOBAL'} onValueChange={v => setFormData({...formData, country: v})}>
            <SelectTrigger className="bg-card border-border" data-testid="select-country">
              <SelectValue placeholder="Selecciona tu país" />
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
          <CardDescription>Necesarios para calcular tus requerimientos</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Edad</Label>
              <Input 
                type="number" 
                value={formData.age}
                onChange={e => setFormData({...formData, age: e.target.value})}
                className="bg-card border-border"
              />
            </div>
            <div className="space-y-2">
              <Label>Sexo</Label>
              <Select value={formData.sex} onValueChange={v => setFormData({...formData, sex: v})}>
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
                value={formData.height}
                onChange={e => setFormData({...formData, height: e.target.value})}
                className="bg-card border-border"
              />
            </div>
            <div className="space-y-2">
              <Label>Peso (kg)</Label>
              <Input 
                type="number" 
                value={formData.weight}
                onChange={e => setFormData({...formData, weight: e.target.value})}
                className="bg-card border-border"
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
                value={formData.fatMassKg}
                onChange={e => setFormData({...formData, fatMassKg: e.target.value})}
                className="bg-card border-border"
                data-testid="input-fat-mass"
              />
            </div>
            <div className="space-y-2">
              <Label>Masa Muscular (kg)</Label>
              <Input
                type="number"
                step="0.1"
                value={formData.muscleMassKg}
                onChange={e => setFormData({...formData, muscleMassKg: e.target.value})}
                className="bg-card border-border"
                data-testid="input-muscle-mass"
              />
            </div>
            <div className="space-y-2">
              <Label>Cintura (cm)</Label>
              <Input
                type="number"
                step="0.1"
                value={formData.waistCm}
                onChange={e => setFormData({...formData, waistCm: e.target.value})}
                className="bg-card border-border"
                data-testid="input-waist"
              />
            </div>
            <div className="space-y-2">
              <Label>Cadera (cm)</Label>
              <Input
                type="number"
                step="0.1"
                value={formData.hipCm}
                onChange={e => setFormData({...formData, hipCm: e.target.value})}
                className="bg-card border-border"
                data-testid="input-hip"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {formData.sex === 'F' && (
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarHeart size={20} className="text-pink-400" /> Ciclo Menstrual</CardTitle>
            <CardDescription>Esta información ayuda a guiar y predecir tu ciclo. Es opcional.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="noMenstruo"
                checked={formData.noMenstruo}
                onCheckedChange={(checked) => setFormData({ ...formData, noMenstruo: !!checked })}
                className=""
                data-testid="checkbox-no-menstruo"
              />
              <Label htmlFor="noMenstruo" className="font-normal cursor-pointer text-sm">No menstrúo</Label>
            </div>
            {!formData.noMenstruo && (
              <>
                <div className="space-y-2">
                  <Label>Última fecha de menstruación</Label>
                  <Input
                    type="date"
                    value={formData.lastMenstruationDate}
                    onChange={e => setFormData({ ...formData, lastMenstruationDate: e.target.value })}
                    className="bg-card border-border"
                    data-testid="input-last-menstruation"
                  />
                </div>
                {formData.lastMenstruationDate && (() => {
                  const last = new Date(formData.lastMenstruationDate);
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
          <CardTitle>Preferencias y Patologías</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Objetivo Principal</Label>
            <Select value={formData.goal} onValueChange={v => setFormData({...formData, goal: v})}>
              <SelectTrigger className="bg-card border-border">
                <SelectValue placeholder="Selecciona" />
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
            <Select value={formData.macroType} onValueChange={v => setFormData({...formData, macroType: v})}>
              <SelectTrigger className="bg-card border-border border-primary/50 text-primary">
                <SelectValue placeholder="Selecciona" />
              </SelectTrigger>
              <SelectContent>
                {MACRO_TYPES.map(mt => (
                  <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Nivel de Actividad</Label>
            <Select value={formData.activityLevel} onValueChange={v => setFormData({...formData, activityLevel: v})}>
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
            <Label>Comidas por Día</Label>
            <Select value={formData.mealsPerDay} onValueChange={v => setFormData({...formData, mealsPerDay: v})}>
              <SelectTrigger className="bg-card border-border" data-testid="select-meals-per-day">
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
                value={formData.bmrKcal}
                onChange={e => setFormData({...formData, bmrKcal: e.target.value})}
                placeholder="Auto si vacío"
                className="bg-card border-border"
                data-testid="input-bmr"
              />
            </div>
            <div className="space-y-2">
              <Label>Calorías Objetivo (kcal)</Label>
              <Input
                type="number"
                value={formData.calorieTargetKcal}
                onChange={e => setFormData({...formData, calorieTargetKcal: e.target.value})}
                placeholder="Auto si vacío"
                className="bg-card border-border"
                data-testid="input-calorie-target"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Si dejas estos campos vacíos, el sistema calculará automáticamente usando tus datos biométricos.</p>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Proteína %</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={formData.proteinPct}
                onChange={e => setFormData({...formData, proteinPct: e.target.value})}
                placeholder="30"
                className={`bg-card border-border ${!macroValid ? 'border-red-500/50' : ''}`}
                data-testid="input-protein-pct"
              />
            </div>
            <div className="space-y-2">
              <Label>Carbos %</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={formData.carbsPct}
                onChange={e => setFormData({...formData, carbsPct: e.target.value})}
                placeholder="40"
                className={`bg-card border-border ${!macroValid ? 'border-red-500/50' : ''}`}
                data-testid="input-carbs-pct"
              />
            </div>
            <div className="space-y-2">
              <Label>Grasas %</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={formData.fatPct}
                onChange={e => setFormData({...formData, fatPct: e.target.value})}
                placeholder="30"
                className={`bg-card border-border ${!macroValid ? 'border-red-500/50' : ''}`}
                data-testid="input-fat-pct"
              />
            </div>
          </div>
          {hasMacros && (
            <p className={`text-xs font-medium ${macroValid ? 'text-primary' : 'text-red-400'}`}>
              Total: {macroSum}% {macroValid ? '(correcto)' : '(debe sumar 100%)'}
            </p>
          )}

          <div className="space-y-3">
            <Label>Patologías / Contraindicaciones</Label>
            <div className="space-y-2 p-4 bg-background/30 rounded-xl border border-border">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="no-pathology"
                  checked={formData.conditions.length === 0}
                  disabled={formData.conditions.length > 0}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setFormData(prev => ({ ...prev, conditions: [] }));
                    }
                  }}
                  className=""
                  data-testid="checkbox-no-pathology"
                />
                <Label htmlFor="no-pathology" className="font-normal cursor-pointer text-sm text-primary">
                  Ninguna patología o contraindicación
                </Label>
              </div>
              <div className="border-t border-border/50 my-2" />
              {conditions.map(condition => (
                <div key={condition.id} className="flex items-center space-x-2">
                  <Checkbox 
                    id={condition.id} 
                    checked={formData.conditions.includes(condition.id)}
                    onCheckedChange={() => toggleCondition(condition.id)}
                    className=""
                    data-testid={`checkbox-condition-${condition.id}`}
                  />
                  <Label htmlFor={condition.id} className="font-normal cursor-pointer text-sm">
                    {condition.name}
                  </Label>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Las recetas marcadas como contraindicadas para estas patologías serán excluidas del generador de planes.
            </p>
          </div>

          <Card className="bg-muted/50 border-border">
            <CardContent className="p-4 space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Preferencias culturales</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'noPork', label: 'No cerdo' },
                  { key: 'noRedMeat', label: 'No carne roja' },
                  { key: 'noLegumes', label: 'No legumbres' },
                  { key: 'mate', label: 'Consumo mate' },
                  { key: 'spicy', label: 'Acepto picante' },
                  { key: 'kosherRequired', label: 'Kosher' },
                ].map(pref => (
                  <label key={pref.key} className="flex items-center gap-2 cursor-pointer" data-testid={`checkbox-${pref.key}`}>
                    <input
                      type="checkbox"
                      checked={(formData as any)[pref.key] || false}
                      onChange={e => setFormData(f => ({ ...f, [pref.key]: e.target.checked }))}
                      className="w-5 h-5 rounded border-2 border-zinc-500 bg-transparent accent-zinc-300 checked:accent-zinc-200"
                    />
                    <span className="text-sm">{pref.label}</span>
                  </label>
                ))}
              </div>
            </CardContent>
          </Card>

          <Button 
            onClick={handleSave} 
            disabled={saving}
            className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-brand-hover text-primary-foreground"
            data-testid="button-save-profile"
          >
            {saving ? (
              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Guardando...</>
            ) : (
              'Guardar Perfil'
            )}
          </Button>
        </CardContent>
      </Card>

      <ChangePasswordSection onPasswordChanged={handleLogout} />

      <Button
        onClick={handleLogout}
        variant="outline"
        className="w-full h-14 rounded-xl text-lg font-semibold border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
        data-testid="button-logout-profile"
      >
        <LogOut className="mr-2 h-5 w-5" /> Cerrar Sesión
      </Button>
    </div>
  );
}

function B2BProfile({ user, handleLogout }: { user: any; handleLogout: () => void }) {
  const { toast } = useToast();
  const [logoUrl, setLogoUrl] = useState<string | null>(user?.logoUrl || null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/svg+xml'];
    const allowedExts = ['.png', '.jpg', '.jpeg', '.svg'];
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      toast({ variant: 'destructive', title: 'Formato inválido', description: 'Solo se permite PNG, JPG o SVG.' });
      return;
    }
    if (file.size > 1 * 1024 * 1024) {
      toast({ variant: 'destructive', title: 'Archivo muy grande', description: 'Máximo 1 MB.' });
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/uploads/logo', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('wizfood_token')}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Error al subir');
      }
      const { url } = await res.json();
      setLogoUrl(url);
      toast({ title: 'Logo actualizado', description: 'Tu logo se ha guardado correctamente.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo subir el logo.' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleLogoDelete = async () => {
    setDeleting(true);
    try {
      await apiRequest('DELETE', '/api/uploads/logo');
      setLogoUrl(null);
      toast({ title: 'Logo eliminado' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar el logo.' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-24">
      <h2 className="text-3xl font-bold tracking-tight">Perfil de Coach</h2>

      <Card className="bg-card border border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon size={20} className="text-primary" /> Logo
          </CardTitle>
          <CardDescription>
            Tu logo aparecerá en invitaciones y en la vista de tus clientes. Formato PNG o JPG, máximo 1 MB.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div
              className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-secondary overflow-hidden shrink-0"
              data-testid="logo-preview"
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="w-full h-full object-contain p-1"
                  style={{ filter: 'none', mixBlendMode: 'normal' }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <ImageIcon size={28} className="text-muted-foreground" />
              )}
            </div>
            <div className="flex flex-col gap-2 flex-1">
              <label
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 cursor-pointer transition-colors"
                data-testid="button-upload-logo"
              >
                {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {uploading ? 'Subiendo...' : logoUrl ? 'Cambiar logo' : 'Subir logo'}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                  className="hidden"
                  onChange={handleLogoUpload}
                  disabled={uploading}
                  data-testid="input-logo-file"
                />
              </label>
              {logoUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogoDelete}
                  disabled={deleting}
                  className="border-red-500/30 text-red-400 hover:bg-red-500/10"
                  data-testid="button-delete-logo"
                >
                  {deleting ? <Loader2 size={14} className="animate-spin mr-1" /> : <Trash2 size={14} className="mr-1" />}
                  Eliminar
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border border-border">
        <CardContent className="p-6 space-y-2">
          <p className="text-sm text-muted-foreground">Nombre</p>
          <p className="font-medium" data-testid="text-coach-name">{user?.name}</p>
          <p className="text-sm text-muted-foreground mt-3">Email</p>
          <p className="font-medium" data-testid="text-coach-email">{user?.email}</p>
        </CardContent>
      </Card>

      <ChangePasswordSection onPasswordChanged={handleLogout} />

      <Button
        onClick={handleLogout}
        variant="outline"
        className="w-full h-14 rounded-xl text-lg font-semibold border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
        data-testid="button-logout-profile"
      >
        <LogOut className="mr-2 h-5 w-5" /> Cerrar Sesión
      </Button>
    </div>
  );
}

function ChangePasswordSection({ onPasswordChanged }: { onPasswordChanged: () => void }) {
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const handleChangePassword = async () => {
    if (!currentPassword) {
      toast({ variant: 'destructive', title: 'Error', description: 'Ingresá tu contraseña actual.' });
      return;
    }
    if (newPassword.length < 8) {
      toast({ variant: 'destructive', title: 'Error', description: 'La nueva contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    if (!/\d/.test(newPassword)) {
      toast({ variant: 'destructive', title: 'Error', description: 'La nueva contraseña debe incluir al menos un número.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Error', description: 'Las contraseñas no coinciden.' });
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('POST', '/api/auth/change-password', { currentPassword, newPassword });
      toast({ title: 'Contraseña actualizada', description: 'Se cerrará tu sesión para que inicies con la nueva contraseña.' });
      setTimeout(() => onPasswordChanged(), 1500);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo cambiar la contraseña.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="bg-card border border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield size={20} className="text-primary" /> Seguridad
        </CardTitle>
        <CardDescription>Cambiá tu contraseña. Se cerrará tu sesión después del cambio.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Contraseña actual</Label>
          <div className="relative">
            <Input
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              className="bg-card border-border pr-10"
              placeholder="••••••••"
              data-testid="input-current-password"
            />
            <button
              type="button"
              onClick={() => setShowCurrent(!showCurrent)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              data-testid="button-toggle-current-password"
            >
              {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Nueva contraseña</Label>
          <div className="relative">
            <Input
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="bg-card border-border pr-10"
              placeholder="Mín. 8 caracteres, 1 número"
              data-testid="input-new-password"
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              data-testid="button-toggle-new-password"
            >
              {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Mínimo 8 caracteres e incluir al menos un número.</p>
        </div>
        <div className="space-y-2">
          <Label>Confirmar nueva contraseña</Label>
          <Input
            type="password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            className="bg-card border-border"
            placeholder="Repetí la nueva contraseña"
            data-testid="input-confirm-new-password"
          />
        </div>
        <Button
          onClick={handleChangePassword}
          disabled={submitting}
          className="w-full rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground"
          data-testid="button-change-password"
        >
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Shield className="mr-2 h-4 w-4" />}
          {submitting ? 'Cambiando...' : 'Cambiar contraseña'}
        </Button>
      </CardContent>
    </Card>
  );
}
