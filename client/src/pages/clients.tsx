import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, UserPlus, ChevronRight } from 'lucide-react';

const MOCK_CLIENTS = [
  { id: '1', name: 'Ana Silva', email: 'ana@ejemplo.com', plan: 'Plan de Definición KETO', status: 'Activo' },
  { id: '2', name: 'Carlos Mendoza', email: 'carlos@ejemplo.com', plan: 'Volumen Muscular', status: 'Activo' },
  { id: '3', name: 'Laura Gómez', email: 'laura@ejemplo.com', plan: 'Mantenimiento', status: 'Pendiente' },
  { id: '4', name: 'Miguel Rojas', email: 'miguel@ejemplo.com', plan: 'Sin plan', status: 'Inactivo' },
];

export default function ClientsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  if (user?.role !== 'B2B') {
    return (
      <div className="p-6 text-center text-muted-foreground animate-in fade-in">
        No tienes acceso a esta sección.
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Clientes</h2>
          <p className="text-muted-foreground">Gestión de tus pacientes</p>
        </div>
        <Button size="sm" className="rounded-full bg-secondary text-secondary-foreground violet-glow">
          <UserPlus size={16} className="mr-1" /> Nuevo
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
        <Input 
          placeholder="Buscar pacientes..." 
          className="pl-10 bg-background/50 border-white/10 rounded-xl"
        />
      </div>

      <div className="space-y-3">
        {MOCK_CLIENTS.map(client => (
          <Card key={client.id} className="glass-card border-none hover-elevate cursor-pointer group" onClick={() => setLocation(`/clients/${client.id}`)}>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold group-hover:bg-secondary/30 transition-colors">
                  {client.name.charAt(0)}
                </div>
                <div>
                  <div className="font-semibold text-foreground group-hover:text-secondary transition-colors">{client.name}</div>
                  <div className="text-xs text-muted-foreground line-clamp-1">{client.plan}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  client.status === 'Activo' ? 'bg-primary/20 text-primary' : 
                  client.status === 'Pendiente' ? 'bg-yellow-500/20 text-yellow-500' : 
                  'bg-muted text-muted-foreground'
                }`}>
                  {client.status}
                </div>
                <ChevronRight size={18} className="text-muted-foreground group-hover:text-secondary transition-colors" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
