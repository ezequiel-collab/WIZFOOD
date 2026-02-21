import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, UserPlus, ChevronRight, Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export default function ClientsPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchClients = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('GET', '/api/b2b/clients');
      const data = await res.json();
      setClients(data);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los clientes.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'B2B') fetchClients();
  }, [user]);

  const handleCreateClient = async () => {
    if (!newEmail.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El email es requerido.' });
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/clients', { email: newEmail.trim(), name: newName.trim() || undefined });
      const data = await res.json();
      toast({
        title: 'Cliente creado',
        description: `Contraseña temporal: ${data.tempPassword}`,
        className: 'bg-primary text-primary-foreground border-none',
        duration: 15000,
      });
      setDialogOpen(false);
      setNewEmail('');
      setNewName('');
      fetchClients();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo crear el cliente.' });
    } finally {
      setCreating(false);
    }
  };

  if (user?.role !== 'B2B') {
    return (
      <div className="p-6 text-center text-muted-foreground animate-in fade-in">
        No tienes acceso a esta sección.
      </div>
    );
  }

  const filtered = clients.filter(c => {
    const q = search.toLowerCase();
    if (!q) return true;
    return c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Clientes</h2>
          <p className="text-muted-foreground">Gestión de tus pacientes</p>
        </div>
        <Button size="sm" className="rounded-full bg-secondary text-secondary-foreground violet-glow" onClick={() => setDialogOpen(true)} data-testid="button-new-client">
          <UserPlus size={16} className="mr-1" /> Nuevo
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
        <Input 
          placeholder="Buscar pacientes..." 
          className="pl-10 bg-background/50 border-white/10 rounded-xl"
          value={search}
          onChange={e => setSearch(e.target.value)}
          data-testid="input-search-clients"
        />
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Cargando clientes...</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">No se encontraron clientes.</p>
          ) : (
            filtered.map(client => {
              const status = client.planCount > 0 ? 'Activo' : 'Sin plan';
              return (
                <Card key={client.id} className="glass-card border-none hover-elevate cursor-pointer group" onClick={() => setLocation(`/clients/${client.id}`)} data-testid={`card-client-${client.id}`}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold group-hover:bg-secondary/30 transition-colors">
                        {client.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground group-hover:text-secondary transition-colors">{client.name}</div>
                        <div className="text-xs text-muted-foreground line-clamp-1">{client.email}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        status === 'Activo' ? 'bg-primary/20 text-primary' : 
                        'bg-muted text-muted-foreground'
                      }`}>
                        {status}
                      </div>
                      <ChevronRight size={18} className="text-muted-foreground group-hover:text-secondary transition-colors" />
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-background border-white/10">
          <DialogHeader>
            <DialogTitle>Nuevo Paciente</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="client-email">Email *</Label>
              <Input
                id="client-email"
                type="email"
                placeholder="paciente@email.com"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                className="bg-background/50 border-white/10 rounded-xl"
                data-testid="input-client-email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="client-name">Nombre</Label>
              <Input
                id="client-name"
                placeholder="Nombre del paciente"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                className="bg-background/50 border-white/10 rounded-xl"
                data-testid="input-client-name"
              />
            </div>
            <Button
              className="w-full rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/90"
              onClick={handleCreateClient}
              disabled={creating}
              data-testid="button-create-client"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Crear Paciente
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
