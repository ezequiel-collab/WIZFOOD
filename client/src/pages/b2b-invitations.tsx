import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Loader2, Plus, Copy, Link2, QrCode, Send, Check,
  Clock, UserCheck, AlertTriangle, ChevronDown, ChevronUp,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function B2BInvitationsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [clientEmail, setClientEmail] = useState('');
  const [clientName, setClientName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [newInviteResult, setNewInviteResult] = useState<{ invitation: any; inviteLink: string } | null>(null);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [qrLink, setQrLink] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchInvitations = async () => {
    try {
      const res = await apiRequest('GET', '/api/b2b/invitations');
      const data = await res.json();
      setInvitations(data);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las invitaciones.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'B2B') fetchInvitations();
  }, [user]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/invitations', {
        clientEmail: clientEmail.trim() || undefined,
        clientName: clientName.trim() || undefined,
        expiresInDays,
      });
      const data = await res.json();
      setNewInviteResult(data);
      setClientEmail('');
      setClientName('');
      fetchInvitations();
      if (data.emailSent) {
        toast({ title: 'Invitación creada', description: 'Email enviado al cliente.' });
      } else if (data.emailError) {
        toast({ title: 'Invitación creada', description: 'No se pudo enviar email. Compartí el link manualmente.' });
      } else {
        toast({ title: 'Invitación creada', description: 'Compartí el link o QR con tu cliente.' });
      }
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear la invitación.' });
    } finally {
      setCreating(false);
    }
  };

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link).then(() => {
      toast({ title: 'Link copiado', description: 'Pegalo en un mensaje para tu cliente.' });
    });
  };

  const handleResend = async (inv: any) => {
    try {
      const res = await apiRequest('POST', `/api/b2b/invitations/${inv.id}/resend`);
      const data = await res.json();
      if (data.emailSent) {
        toast({ title: 'Email reenviado', description: `Se envió el email a ${inv.clientEmail}.` });
      } else if (data.copyText) {
        navigator.clipboard.writeText(data.copyText).then(() => {
          toast({ title: 'Mensaje copiado', description: data.emailError || 'Pegalo en WhatsApp o email.' });
        });
      }
      fetchInvitations();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo reenviar.' });
    }
  };

  const showQr = (link: string) => {
    setQrLink(link);
    setQrDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Cargando invitaciones...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Invitaciones</h2>
          <p className="text-muted-foreground text-sm">Invitá clientes con link o QR</p>
        </div>
        <Button
          onClick={() => { setCreateOpen(true); setNewInviteResult(null); }}
          className="rounded-xl bg-primary text-primary-foreground"
          data-testid="button-create-invitation"
        >
          <Plus className="w-4 h-4 mr-1" /> Nueva
        </Button>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle>Crear invitación</DialogTitle>
          </DialogHeader>

          {!newInviteResult ? (
            <div className="space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground">Nombre del cliente (opcional)</Label>
                <Input
                  placeholder="Ej: María López"
                  className="bg-muted border-border rounded-xl mt-1"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  data-testid="input-invite-name"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Email del cliente (opcional)</Label>
                <Input
                  type="email"
                  placeholder="cliente@email.com"
                  className="bg-muted border-border rounded-xl mt-1"
                  value={clientEmail}
                  onChange={e => setClientEmail(e.target.value)}
                  data-testid="input-invite-email"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Expira en (días)</Label>
                <div className="flex gap-2 mt-1">
                  {[3, 7, 14, 30].map(d => (
                    <button
                      key={d}
                      onClick={() => setExpiresInDays(d)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        expiresInDays === d
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-muted border-border text-muted-foreground hover:text-foreground'
                      }`}
                      data-testid={`button-expire-${d}`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
              <Button
                onClick={handleCreate}
                disabled={creating}
                className="w-full rounded-xl bg-primary text-primary-foreground"
                data-testid="button-confirm-create-invite"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Crear invitación'}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {newInviteResult.emailSent ? (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-primary/10 border border-primary/20">
                  <Check className="w-4 h-4 text-primary shrink-0" />
                  <p className="text-sm text-primary">Email de invitación enviado.</p>
                </div>
              ) : newInviteResult.emailError ? (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <p className="text-sm text-amber-300">{newInviteResult.emailError}</p>
                </div>
              ) : null}
              <div className="flex justify-center">
                <div className="bg-white p-3 rounded-xl">
                  <QRCodeSVG value={newInviteResult.inviteLink} size={180} />
                </div>
              </div>
              <div className="bg-muted rounded-xl p-3">
                <p className="text-[11px] text-muted-foreground mb-1">Link de invitación</p>
                <p className="text-xs font-mono break-all text-foreground" data-testid="text-invite-link">
                  {newInviteResult.inviteLink}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl border-border"
                  onClick={() => copyLink(newInviteResult.inviteLink)}
                  data-testid="button-copy-invite-link"
                >
                  <Copy className="w-4 h-4 mr-1" /> Copiar link
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl border-border"
                  onClick={() => setCreateOpen(false)}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={qrDialogOpen} onOpenChange={setQrDialogOpen}>
        <DialogContent className="max-w-xs rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle>Código QR</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center py-4">
            <div className="bg-white p-4 rounded-xl">
              <QRCodeSVG value={qrLink} size={220} />
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full rounded-xl border-border"
            onClick={() => copyLink(qrLink)}
          >
            <Copy className="w-4 h-4 mr-1" /> Copiar link
          </Button>
        </DialogContent>
      </Dialog>

      {invitations.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl">
          No has creado invitaciones aún.
        </div>
      ) : (
        <div className="space-y-3">
          {invitations.map(inv => {
            const isExpanded = expandedId === inv.id;
            return (
              <Card
                key={inv.id}
                className={`bg-card border ${inv.isUsed ? 'border-primary/30' : inv.isExpired ? 'border-destructive/20' : 'border-border'}`}
                data-testid={`card-invitation-${inv.id}`}
              >
                <CardContent className="p-4">
                  <div
                    className="flex items-center justify-between cursor-pointer"
                    onClick={() => setExpandedId(isExpanded ? null : inv.id)}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {inv.isUsed ? (
                        <UserCheck className="w-4 h-4 text-primary shrink-0" />
                      ) : inv.isExpired ? (
                        <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
                      ) : (
                        <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {inv.clientName || inv.clientEmail || 'Sin nombre'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(inv.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                          {inv.sentCount > 0 && ` · Enviada ${inv.sentCount}x`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {inv.isUsed ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">Usada</span>
                      ) : inv.isExpired ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-destructive/15 text-destructive font-semibold">Expirada</span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 font-semibold">Activa</span>
                      )}
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-border space-y-3">
                      <div className="bg-muted rounded-lg p-2.5">
                        <p className="text-[10px] text-muted-foreground mb-1">Link</p>
                        <p className="text-[11px] font-mono break-all">{inv.inviteLink}</p>
                      </div>
                      {!inv.isUsed && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 rounded-lg border-border text-xs"
                            onClick={e => { e.stopPropagation(); copyLink(inv.inviteLink); }}
                            data-testid={`button-copy-${inv.id}`}
                          >
                            <Copy className="w-3 h-3 mr-1" /> Copiar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 rounded-lg border-border text-xs"
                            onClick={e => { e.stopPropagation(); showQr(inv.inviteLink); }}
                            data-testid={`button-qr-${inv.id}`}
                          >
                            <QrCode className="w-3 h-3 mr-1" /> QR
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 rounded-lg border-border text-xs"
                            onClick={e => { e.stopPropagation(); handleResend(inv); }}
                            data-testid={`button-resend-${inv.id}`}
                          >
                            <Send className="w-3 h-3 mr-1" /> Reenviar
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
