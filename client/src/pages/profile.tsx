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
import { Loader2, LogOut } from 'lucide-react';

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
    conditions: [] as string[]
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
            conditions: profileData.conditions || [],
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

  const handleSave = async () => {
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
        conditions: formData.conditions,
      });
      updateProfile({ profileComplete: true });
      
      toast({
        title: "Perfil actualizado",
        description: "Tus datos nutricionales han sido guardados.",
        className: "bg-primary border-primary text-primary-foreground",
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo guardar el perfil.' });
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
    return (
      <div className="space-y-6 animate-in fade-in pb-24">
        <h2 className="text-3xl font-bold tracking-tight">Perfil de Coach</h2>
        <Card className="glass-card border-none">
          <CardContent className="p-6">
            <p className="text-muted-foreground">Configuración de perfil para nutricionistas (próximamente).</p>
          </CardContent>
        </Card>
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

      <Card className="glass-card border-none">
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
                className="bg-background/50 border-white/10"
              />
            </div>
            <div className="space-y-2">
              <Label>Sexo</Label>
              <Select value={formData.sex} onValueChange={v => setFormData({...formData, sex: v})}>
                <SelectTrigger className="bg-background/50 border-white/10">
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
                className="bg-background/50 border-white/10"
              />
            </div>
            <div className="space-y-2">
              <Label>Peso (kg)</Label>
              <Input 
                type="number" 
                value={formData.weight}
                onChange={e => setFormData({...formData, weight: e.target.value})}
                className="bg-background/50 border-white/10"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card border-none">
        <CardHeader>
          <CardTitle>Preferencias y Patologías</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Objetivo Principal</Label>
            <Select value={formData.goal} onValueChange={v => setFormData({...formData, goal: v})}>
              <SelectTrigger className="bg-background/50 border-white/10">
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
              <SelectTrigger className="bg-background/50 border-white/10 border-primary/50 text-primary">
                <SelectValue placeholder="Selecciona" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="KETO">Keto (Alto en grasas, bajo en carbos)</SelectItem>
                <SelectItem value="LOW_CARB">Low Carb</SelectItem>
                <SelectItem value="BALANCED">Equilibrado</SelectItem>
                <SelectItem value="HIGH_CARB">Alto en Carbohidratos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label>Patologías / Contraindicaciones</Label>
            <div className="space-y-2 p-4 bg-background/30 rounded-xl border border-white/5">
              {conditions.map(condition => (
                <div key={condition.id} className="flex items-center space-x-2">
                  <Checkbox 
                    id={condition.id} 
                    checked={formData.conditions.includes(condition.id)}
                    onCheckedChange={() => toggleCondition(condition.id)}
                    className="border-white/20 data-[state=checked]:bg-secondary"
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

          <Button 
            onClick={handleSave} 
            disabled={saving}
            className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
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
