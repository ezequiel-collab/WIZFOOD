import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, UserPlus, ChevronRight, Loader2, Copy, Check, Link2, QrCode, Mail, AlertTriangle, Ban } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { QRCodeSVG } from 'qrcode.react';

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
  const [resultData, setResultData] = useState<{
    inviteLink: string;
    emailSent: boolean;
    emailError?: string;
    copyText: string;
    fallbackHtml?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showFallback, setShowFallback] = useState(false);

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
      setResultData({
        inviteLink: data.inviteLink,
        emailSent: data.emailSent,
        emailError: data.emailError,
        copyText: data.copyText,
        fallbackHtml: data.fallbackHtml,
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

  const handleCopyLink = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: 'Copiado', description: 'Link copiado al portapapeles.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo copiar.' });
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
        <Button size="sm" className="rounded-full bg-secondary text-secondary-foreground" onClick={() => setDialogOpen(true)} data-testid="button-new-client">
          <UserPlus size={16} className="mr-1" /> Nuevo
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
        <Input 
          placeholder="Buscar pacientes..." 
          className="pl-10 bg-card border-border rounded-xl"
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
                <Card key={client.id} className={`bg-card border hover-elevate cursor-pointer group ${client.disabled ? 'border-red-500/30 opacity-75' : 'border-border'}`} onClick={() => setLocation(`/clients/${client.id}`)} data-testid={`card-client-${client.id}`}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-colors ${client.disabled ? 'bg-red-500/20 text-red-400' : 'bg-secondary/20 text-secondary group-hover:bg-secondary/30'}`}>
                        {client.disabled ? <Ban size={16} /> : client.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground group-hover:text-secondary transition-colors">{client.name}</span>
                          {client.disabled && <span className="text-[9px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full font-medium">Deshabilitado</span>}
                        </div>
                        <div className="text-xs text-muted-foreground line-clamp-1">{client.email}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        client.disabled ? 'bg-red-500/20 text-red-400' :
                        status === 'Activo' ? 'bg-primary/20 text-primary' : 
                        'bg-muted text-muted-foreground'
                      }`}>
                        {client.disabled ? 'Deshabilitado' : status}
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
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Nuevo Paciente</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Se enviará una invitación por email. El paciente creará su propia contraseña.
          </p>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="client-email">Email *</Label>
              <Input
                id="client-email"
                type="email"
                placeholder="paciente@email.com"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                className="bg-card border-border rounded-xl"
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
                className="bg-card border-border rounded-xl"
                data-testid="input-client-name"
              />
            </div>
            <Button
              className="w-full rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/90"
              onClick={handleCreateClient}
              disabled={creating}
              data-testid="button-create-client"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Mail size={16} className="mr-2" />}
              Enviar Invitación
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resultData} onOpenChange={(open) => { if (!open) { setResultData(null); setShowQr(false); setShowFallback(false); } }}>
        <DialogContent className="bg-background border-border max-w-md">
          <DialogHeader>
            <DialogTitle>Invitación creada</DialogTitle>
          </DialogHeader>
          {resultData && (
            <div className="space-y-4">
              {resultData.emailSent ? (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-primary/10 border border-primary/20">
                  <Check size={18} className="text-primary shrink-0" />
                  <p className="text-sm text-primary">Email enviado correctamente.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <AlertTriangle size={18} className="text-amber-400 shrink-0" />
                    <p className="text-sm text-amber-300">
                      {resultData.emailError || 'No se pudo enviar el email.'}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Compartí el link manualmente con tu paciente.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Link de invitación</p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={resultData.inviteLink}
                    className="bg-card border-border rounded-xl text-xs"
                    data-testid="input-invite-link"
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    className="shrink-0 rounded-xl border-border"
                    onClick={() => handleCopyLink(resultData.inviteLink)}
                    data-testid="button-copy-link"
                  >
                    {copied ? <Check size={16} className="text-primary" /> : <Copy size={16} />}
                  </Button>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl border-border text-sm"
                  onClick={() => handleCopyLink(resultData.copyText)}
                  data-testid="button-copy-message"
                >
                  <Link2 size={14} className="mr-1" /> Copiar mensaje
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl border-border text-sm"
                  onClick={() => setShowQr(!showQr)}
                  data-testid="button-show-qr"
                >
                  <QrCode size={14} className="mr-1" /> {showQr ? 'Ocultar' : 'Ver'} QR
                </Button>
              </div>

              {showQr && (
                <div className="flex justify-center p-4 bg-white rounded-xl">
                  <QRCodeSVG value={resultData.inviteLink} size={200} data-testid="qr-invite" />
                </div>
              )}

              {!resultData.emailSent && resultData.fallbackHtml && (
                <div className="space-y-2">
                  <Button
                    variant="ghost"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setShowFallback(!showFallback)}
                    data-testid="button-show-email-preview"
                  >
                    {showFallback ? 'Ocultar' : 'Ver'} contenido del email
                  </Button>
                  {showFallback && (
                    <div className="border border-border rounded-xl p-3 max-h-48 overflow-auto">
                      <div dangerouslySetInnerHTML={{ __html: resultData.fallbackHtml }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
