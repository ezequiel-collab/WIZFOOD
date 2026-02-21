import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { MOCK_CONDITIONS } from '@/lib/mock-data';

export default function Profile() {
  const { user, updateProfile } = useAuth();
  const { toast } = useToast();
  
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

  // Load existing data from localStorage if available
  useEffect(() => {
    const saved = localStorage.getItem('wizfood_profile_data');
    if (saved) {
      try {
        setFormData(JSON.parse(saved));
      } catch (e) {}
    }
  }, []);

  const handleSave = () => {
    // Save to localStorage (MOCKing DB save)
    localStorage.setItem('wizfood_profile_data', JSON.stringify(formData));
    updateProfile({ profileComplete: true });
    
    toast({
      title: "Perfil actualizado",
      description: "Tus datos nutricionales han sido guardados.",
      className: "bg-primary border-primary text-primary-foreground",
    });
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
              {MOCK_CONDITIONS.map(condition => (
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
            className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
            data-testid="button-save-profile"
          >
            Guardar Perfil
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
