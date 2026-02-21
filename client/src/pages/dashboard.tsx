import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Activity, Flame, ChevronRight, AlertCircle, Calendar } from 'lucide-react';
import { useLocation } from 'wouter';

export default function Dashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  if (user?.role === 'B2B') {
    // Coach Dashboard
    return (
      <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
        <div className="space-y-2">
          <h2 className="text-3xl font-bold tracking-tight">Hola, {user?.name} 👋</h2>
          <p className="text-muted-foreground">Aquí está el resumen de tus pacientes.</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Card className="glass-card border-none bg-secondary/10">
            <CardContent className="p-6">
              <div className="text-4xl font-bold text-secondary mb-2">12</div>
              <div className="text-sm text-muted-foreground">Pacientes Activos</div>
            </CardContent>
          </Card>
          <Card className="glass-card border-none bg-primary/10">
            <CardContent className="p-6">
              <div className="text-4xl font-bold text-primary mb-2">4</div>
              <div className="text-sm text-muted-foreground">Planes Pendientes</div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-lg">Próximas Revisiones</h3>
          </div>
          {[1, 2, 3].map((i) => (
            <Card key={i} className="glass-card border-none hover-elevate cursor-pointer">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary">
                    {String.fromCharCode(64 + i)}
                  </div>
                  <div>
                    <div className="font-medium">Paciente {i}</div>
                    <div className="text-xs text-muted-foreground">Plan KETO semanal</div>
                  </div>
                </div>
                <ChevronRight size={20} className="text-muted-foreground" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // B2C Dashboard
  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Hola, {user?.name} 👋</h2>
        <p className="text-muted-foreground">Tu progreso nutricional de hoy.</p>
      </div>

      {!user?.profileComplete && (
        <Card className="glass-card border-none bg-destructive/10 border-destructive/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <AlertCircle size={100} />
          </div>
          <CardContent className="p-6 relative z-10">
            <h3 className="font-bold text-destructive mb-2 flex items-center gap-2">
              <AlertCircle size={18} /> Perfil Incompleto
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Para generar tu plan personalizado necesitamos conocer tus datos físicos, patologías y preferencias.
            </p>
            <Button 
              className="w-full bg-destructive hover:bg-destructive/90 text-white rounded-xl"
              onClick={() => setLocation('/profile')}
              data-testid="button-complete-profile"
            >
              Completar Perfil
            </Button>
          </CardContent>
        </Card>
      )}

      {user?.profileComplete && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Card className="glass-card border-none bg-primary/5 neon-glow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                    <Activity size={20} />
                  </div>
                </div>
                <div className="text-3xl font-bold mb-1">1,850</div>
                <div className="text-sm text-muted-foreground">Kcal consumidas</div>
                
                <div className="mt-4 h-2 bg-background rounded-full overflow-hidden">
                  <div className="h-full bg-primary w-[75%] rounded-full"></div>
                </div>
              </CardContent>
            </Card>
            
            <Card className="glass-card border-none bg-secondary/5 violet-glow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary">
                    <Flame size={20} />
                  </div>
                </div>
                <div className="text-3xl font-bold mb-1">120g</div>
                <div className="text-sm text-muted-foreground">Proteína</div>
                
                <div className="mt-4 h-2 bg-background rounded-full overflow-hidden">
                  <div className="h-full bg-secondary w-[85%] rounded-full"></div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Calendar size={20} className="text-primary" /> Mi Plan Actual
              </h3>
              <Button variant="link" className="text-primary p-0" onClick={() => setLocation('/plans')}>Ver todos</Button>
            </div>
            
            <Card className="glass-card border-none hover-elevate cursor-pointer" onClick={() => setLocation('/plans/current')}>
              <CardContent className="p-0">
                <div className="h-32 bg-muted relative rounded-t-xl overflow-hidden">
                  <img src="https://images.unsplash.com/photo-1543362906-acfc16c67564?auto=format&fit=crop&q=80&w=800" alt="Plan cover" className="w-full h-full object-cover opacity-60" />
                  <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end">
                    <div>
                      <div className="text-xs font-semibold text-primary mb-1">SEMANA 1</div>
                      <div className="font-bold text-lg leading-tight">Plan de Definición KETO</div>
                    </div>
                  </div>
                </div>
                <div className="p-4 flex justify-between items-center">
                  <div className="text-sm text-muted-foreground">Día 3 de 7</div>
                  <Button size="sm" className="rounded-full bg-primary/20 text-primary hover:bg-primary/30">
                    Continuar
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
