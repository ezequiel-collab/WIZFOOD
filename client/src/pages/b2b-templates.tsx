import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Loader2, Plus, Trash2, Copy, Users, FileText,
  ChevronRight, ArrowLeft, Tag, Utensils,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { getMacroTypeLabel, MACRO_TYPES, MACRO_TYPE_LABELS } from '@shared/schema';

export default function B2BTemplates() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [applying, setApplying] = useState(false);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({ name: '', description: '', macroType: 'BALANCED', tags: '' });

  const fetchTemplates = async () => {
    try {
      const res = await apiRequest('GET', '/api/b2b/templates');
      setTemplates(await res.json());
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { if (user?.role === 'B2B') fetchTemplates(); }, [user]);

  const handleCreate = async () => {
    if (!form.name.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El nombre es requerido.' });
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest('POST', '/api/b2b/templates', {
        name: form.name,
        description: form.description,
        macroType: form.macroType,
        meals: [],
        tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      });
      const t = await res.json();
      setTemplates(prev => [...prev, t]);
      setCreateOpen(false);
      setForm({ name: '', description: '', macroType: 'BALANCED', tags: '' });
      toast({ title: 'Plantilla creada', description: `"${t.name}" lista para usar.` });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear.' });
    } finally { setCreating(false); }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/b2b/templates/${id}`);
      setTemplates(prev => prev.filter(t => t.id !== id));
      toast({ title: 'Eliminada', description: 'Plantilla eliminada.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar.' });
    }
  };

  const openApplyDialog = async (template: any) => {
    setSelectedTemplate(template);
    setApplyOpen(true);
    if (clients.length === 0) {
      setLoadingClients(true);
      try {
        const res = await apiRequest('GET', '/api/b2b/clients');
        setClients(await res.json());
      } catch {} finally { setLoadingClients(false); }
    }
  };

  const handleApply = async (clientId: string) => {
    if (!selectedTemplate) return;
    setApplying(true);
    try {
      await apiRequest('POST', `/api/b2b/templates/${selectedTemplate.id}/apply/${clientId}`);
      toast({
        title: 'Plantilla aplicada',
        description: `Plan creado para el paciente a partir de "${selectedTemplate.name}".`,
        className: 'bg-primary text-primary-foreground border-none',
      });
      setApplyOpen(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo aplicar.' });
    } finally { setApplying(false); }
  };

  if (user?.role !== 'B2B') return <div className="p-6 text-center">No tienes acceso.</div>;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <Button variant="ghost" className="pl-0 -ml-2 text-muted-foreground hover:text-foreground" onClick={() => setLocation('/')}>
        <ArrowLeft className="mr-2" size={18} /> Volver
      </Button>

      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">Plantillas de Plan</h2>
          <p className="text-sm text-muted-foreground">Planes reutilizables para tus pacientes</p>
        </div>
        <Button size="sm" className="rounded-full bg-primary text-primary-foreground" onClick={() => setCreateOpen(true)} data-testid="button-new-template">
          <Plus size={16} className="mr-1" /> Nueva
        </Button>
      </div>

      {templates.length === 0 ? (
        <Card className="bg-card border border-border">
          <CardContent className="p-8 text-center space-y-3">
            <FileText className="w-10 h-10 text-muted-foreground/30 mx-auto" />
            <p className="text-muted-foreground text-sm">No tienes plantillas aún.</p>
            <p className="text-muted-foreground text-xs">Crea una plantilla vacía o guarda un plan existente como plantilla desde la vista de plan.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {templates.map(t => (
            <Card key={t.id} className="bg-card border border-border" data-testid={`card-template-${t.id}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="font-semibold">{t.name}</div>
                    {t.description && <div className="text-xs text-muted-foreground mt-0.5">{t.description}</div>}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold">
                      {getMacroTypeLabel(t.macroType)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 text-[10px] text-muted-foreground">
                  <Utensils className="w-3 h-3" />
                  <span>{(t.meals as any[])?.length || 0} comidas</span>
                  {t.tags?.length > 0 && (
                    <>
                      <Tag className="w-3 h-3 ml-2" />
                      <span>{(t.tags as string[]).join(', ')}</span>
                    </>
                  )}
                </div>
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 border-secondary/30 text-secondary hover:bg-secondary/10 rounded-xl"
                    onClick={() => openApplyDialog(t)}
                    data-testid={`button-apply-template-${t.id}`}
                  >
                    <Users className="w-3.5 h-3.5 mr-1" /> Aplicar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-400 hover:bg-red-500/10 rounded-xl"
                    onClick={() => handleDelete(t.id)}
                    data-testid={`button-delete-template-${t.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Nueva Plantilla</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Nombre *</Label>
              <Input
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="Ej: Keto Estándar"
                className="bg-card border-border rounded-xl"
                data-testid="input-template-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Descripción</Label>
              <Input
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Descripción breve"
                className="bg-card border-border rounded-xl"
                data-testid="input-template-desc"
              />
            </div>
            <div className="space-y-2">
              <Label>Tipo de Macros</Label>
              <Select value={form.macroType} onValueChange={v => setForm({ ...form, macroType: v })}>
                <SelectTrigger className="bg-card border-border rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MACRO_TYPES.map(mt => (
                    <SelectItem key={mt} value={mt}>{MACRO_TYPE_LABELS[mt]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tags (separados por coma)</Label>
              <Input
                value={form.tags}
                onChange={e => setForm({ ...form, tags: e.target.value })}
                placeholder="keto, bajar peso, mujer"
                className="bg-card border-border rounded-xl"
                data-testid="input-template-tags"
              />
            </div>
            <Button
              className="w-full rounded-xl bg-primary hover:bg-primary/90"
              onClick={handleCreate}
              disabled={creating}
              data-testid="button-create-template"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Crear Plantilla
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="bg-background border-border">
          <DialogHeader>
            <DialogTitle>Aplicar "{selectedTemplate?.name}" a paciente</DialogTitle>
          </DialogHeader>
          {loadingClients ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : clients.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">No tienes pacientes.</p>
          ) : (
            <div className="space-y-2 pt-2 max-h-[50vh] overflow-y-auto">
              {clients.map((c: any) => (
                <Card
                  key={c.id}
                  className="bg-card border border-border hover-elevate cursor-pointer"
                  onClick={() => !applying && handleApply(c.id)}
                  data-testid={`button-apply-to-${c.id}`}
                >
                  <CardContent className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-secondary/20 flex items-center justify-center text-secondary text-sm font-bold">
                        {c.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <div className="font-medium text-sm">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground">{c.email}</div>
                      </div>
                    </div>
                    {applying ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
