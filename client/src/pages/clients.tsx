import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { trackEvent } from '@/lib/analytics';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Search, UserPlus, ChevronRight, Loader2, Copy, Check, Link2, QrCode,
  Mail, AlertTriangle, Ban, Upload, FileSpreadsheet, X, CheckCircle2,
  AlertCircle, Users, UserX, ClipboardList,
} from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';

interface BatchRow {
  nombre: string;
  apellido: string;
  email: string;
  valid: boolean;
  error?: string;
}

interface BatchResult {
  email: string;
  name: string;
  status: 'created' | 'duplicate' | 'error';
  inviteLink?: string;
  emailSent?: boolean;
  error?: string;
}

interface BatchSummary {
  total: number;
  created: number;
  duplicates: number;
  errors: number;
  emailsSent: number;
}

type BatchStep = 'upload' | 'preview' | 'importing' | 'results';

const HEADER_ALIASES: Record<string, string[]> = {
  nombre: ['nombre', 'name', 'first_name', 'firstname', 'primer nombre', 'nombres'],
  apellido: ['apellido', 'lastname', 'last_name', 'surname', 'segundo nombre', 'apellidos'],
  email: ['email', 'correo', 'mail', 'e-mail', 'correo electronico', 'correo electrónico'],
};

function matchHeader(raw: string): string | null {
  const h = raw.toLowerCase().trim().replace(/['"]/g, '');
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(h)) return field;
  }
  return null;
}

function rowsFromRecords(records: Record<string, any>[]): BatchRow[] {
  if (records.length === 0) return [];
  const keys = Object.keys(records[0]);
  const mapping: Record<string, string | null> = {};
  for (const k of keys) {
    mapping[k] = matchHeader(k);
  }

  const nameKey = keys.find(k => mapping[k] === 'nombre');
  const lastKey = keys.find(k => mapping[k] === 'apellido');
  const emailKey = keys.find(k => mapping[k] === 'email');

  if (!nameKey || !emailKey) return [];

  return records.map(rec => {
    const nombre = String(rec[nameKey] ?? '').trim();
    const apellido = lastKey ? String(rec[lastKey] ?? '').trim() : '';
    const email = String(rec[emailKey] ?? '').trim();

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    let error: string | undefined;
    if (!nombre) error = 'Nombre vacío';
    else if (!email) error = 'Email vacío';
    else if (!emailValid) error = 'Email inválido';

    return { nombre, apellido, email, valid: !error, error };
  }).filter(r => r.nombre || r.email);
}

function parseExcelBuffer(buffer: ArrayBuffer): BatchRow[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const records = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[sheetName]);
  return rowsFromRecords(records);
}

function parseCsvText(text: string): BatchRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];

  const headerLine = lines[0].replace(/['"]/g, '');
  const separators = [',', ';', '\t'];
  let sep = ',';
  for (const s of separators) {
    if (headerLine.includes(s)) { sep = s; break; }
  }

  const headers = headerLine.split(sep).map(h => h.trim());
  const records: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map(c => c.trim().replace(/^["']|["']$/g, ''));
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => { rec[h] = cols[idx] || ''; });
    records.push(rec);
  }
  return rowsFromRecords(records);
}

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
  const [filterMode, setFilterMode] = useState<'all' | 'incomplete' | 'disabled'>('all');

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchStep, setBatchStep] = useState<BatchStep>('upload');
  const [batchRows, setBatchRows] = useState<BatchRow[]>([]);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [batchSummary, setBatchSummary] = useState<BatchSummary | null>(null);
  const [batchParseError, setBatchParseError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      trackEvent('client_invited', { emailSent: data.emailSent });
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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isExcel = /\.(xlsx?|xls)$/i.test(file.name);
    const isCsv = /\.(csv|txt|tsv)$/i.test(file.name);

    if (!isExcel && !isCsv) {
      setBatchParseError('Formato no soportado. Usá archivos CSV, XLS o XLSX.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        let rows: BatchRow[];
        if (isExcel) {
          rows = parseExcelBuffer(ev.target?.result as ArrayBuffer);
        } else {
          rows = parseCsvText(ev.target?.result as string);
        }
        if (rows.length === 0) {
          setBatchParseError('No se detectaron datos válidos. Verificá que el archivo tenga columnas "nombre" y "email" (y opcionalmente "apellido").');
          return;
        }
        setBatchParseError(null);
        setBatchRows(rows);
        setBatchStep('preview');
      } catch (err) {
        setBatchParseError('No se pudo leer el archivo. Verificá que no esté dañado o protegido.');
      }
    };

    if (isExcel) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleBatchConfirm = async () => {
    const validRows = batchRows.filter(r => r.valid);
    if (validRows.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'No hay filas válidas para importar.' });
      return;
    }
    setBatchStep('importing');
    try {
      const res = await apiRequest('POST', '/api/b2b/clients/batch', {
        clients: validRows.map(r => ({ nombre: r.nombre, apellido: r.apellido, email: r.email })),
      });
      const data = await res.json();
      trackEvent('batch_import_clients', { total: validRows.length, created: data.summary?.created, duplicates: data.summary?.duplicates });
      setBatchResults(data.results);
      setBatchSummary(data.summary);
      setBatchStep('results');
      fetchClients();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'Error al importar.' });
      setBatchStep('preview');
    }
  };

  const resetBatch = () => {
    setBatchStep('upload');
    setBatchRows([]);
    setBatchResults([]);
    setBatchSummary(null);
    setBatchParseError(null);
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
    const matchesSearch = !q || c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterMode === 'incomplete') return !c.profileComplete;
    if (filterMode === 'disabled') return c.disabled;
    return true;
  });

  const incompleteCount = clients.filter(c => !c.profileComplete).length;
  const disabledCount = clients.filter(c => c.disabled).length;

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Clientes</h2>
          <p className="text-muted-foreground">Gestión de tus pacientes</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="rounded-full border-border" onClick={() => { resetBatch(); setBatchOpen(true); }} data-testid="button-batch-import">
            <Upload size={14} className="mr-1" /> Importar
          </Button>
          <Button size="sm" className="rounded-full bg-secondary text-secondary-foreground" onClick={() => setDialogOpen(true)} data-testid="button-new-client">
            <UserPlus size={16} className="mr-1" /> Nuevo
          </Button>
        </div>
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

      {(incompleteCount > 0 || disabledCount > 0) && (
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilterMode(filterMode === 'all' ? 'all' : 'all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              filterMode === 'all' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'
            }`}
            data-testid="filter-all"
          >
            <Users size={12} className="inline mr-1" /> Todos ({clients.length})
          </button>
          {incompleteCount > 0 && (
            <button
              onClick={() => setFilterMode(filterMode === 'incomplete' ? 'all' : 'incomplete')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                filterMode === 'incomplete' ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-border text-muted-foreground hover:text-foreground'
              }`}
              data-testid="filter-incomplete"
            >
              <ClipboardList size={12} className="inline mr-1" /> Perfil pendiente ({incompleteCount})
            </button>
          )}
          {disabledCount > 0 && (
            <button
              onClick={() => setFilterMode(filterMode === 'disabled' ? 'all' : 'disabled')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                filterMode === 'disabled' ? 'border-red-500 bg-red-500/10 text-red-400' : 'border-border text-muted-foreground hover:text-foreground'
              }`}
              data-testid="filter-disabled"
            >
              <UserX size={12} className="inline mr-1" /> Deshabilitados ({disabledCount})
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Cargando clientes...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8 col-span-full">No se encontraron clientes.</p>
          ) : (
            filtered.map(client => {
              const hasNoPlan = client.planCount === 0;
              const isIncomplete = !client.profileComplete;
              return (
                <Card key={client.id} className={`bg-card border hover-elevate cursor-pointer group ${client.disabled ? 'border-red-500/30 opacity-75' : 'border-border'}`} onClick={() => setLocation(`/clients/${client.id}`)} data-testid={`card-client-${client.id}`}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-colors shrink-0 ${client.disabled ? 'bg-red-500/20 text-red-400' : isIncomplete ? 'bg-amber-500/20 text-amber-400' : 'bg-secondary/20 text-secondary group-hover:bg-secondary/30'}`}>
                        {client.disabled ? <Ban size={16} /> : client.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground group-hover:text-secondary transition-colors truncate">{client.name}</span>
                          {client.disabled && <span className="text-[9px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full font-medium shrink-0">Deshabilitado</span>}
                          {!client.disabled && isIncomplete && <span className="text-[9px] bg-amber-500/15 text-amber-400 px-1.5 py-0.5 rounded-full font-medium shrink-0">Perfil pendiente</span>}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">{client.email}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 ml-2">
                      <div className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        client.disabled ? 'bg-red-500/20 text-red-400' :
                        isIncomplete ? 'bg-amber-500/20 text-amber-400' :
                        !hasNoPlan ? 'bg-primary/20 text-primary' : 
                        'bg-muted text-muted-foreground'
                      }`}>
                        {client.disabled ? 'Deshabilitado' : isIncomplete ? 'Pendiente' : !hasNoPlan ? 'Activo' : 'Sin plan'}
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

      <Dialog open={batchOpen} onOpenChange={(open) => { if (!open) { setBatchOpen(false); resetBatch(); } }}>
        <DialogContent className="bg-background border-border max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet size={18} className="text-primary" /> Importar pacientes
            </DialogTitle>
          </DialogHeader>

          {batchStep === 'upload' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Subí un archivo Excel o CSV con tus pacientes. Solo necesitás 3 columnas: <strong>nombre</strong>, <strong>apellido</strong> y <strong>email</strong>. 
                Cada paciente recibirá una invitación para registrarse y completar sus datos.
              </p>

              <div className="border-2 border-dashed border-border rounded-xl p-6 text-center hover:border-primary/40 transition-colors">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.tsv,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={handleFileUpload}
                  data-testid="input-batch-file"
                />
                <Upload size={32} className="mx-auto text-muted-foreground mb-3" />
                <Button
                  variant="outline"
                  className="rounded-xl border-border"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="button-select-file"
                >
                  Seleccionar archivo
                </Button>
                <p className="text-[11px] text-muted-foreground mt-2">
                  Formatos: Excel (XLS, XLSX), CSV, TSV o TXT
                </p>
              </div>

              {batchParseError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <p className="text-sm text-red-400">{batchParseError}</p>
                </div>
              )}

              <div className="bg-muted/30 rounded-xl p-4">
                <p className="text-xs font-semibold text-foreground mb-2">Formato esperado:</p>
                <div className="font-mono text-[11px] text-muted-foreground space-y-0.5 bg-background rounded-lg p-3 border border-border">
                  <p className="font-semibold text-foreground/70">nombre | apellido | email</p>
                  <p>María | López | maria@email.com</p>
                  <p>Juan | Pérez | juan@email.com</p>
                  <p>Ana | | ana@email.com</p>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  El apellido es opcional. Funciona con Excel (XLS/XLSX) y CSV. Los encabezados pueden ser: nombre/name, apellido/lastname, email/correo.
                </p>
              </div>
            </div>
          )}

          {batchStep === 'preview' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {batchRows.length} filas detectadas · {batchRows.filter(r => r.valid).length} válidas · {batchRows.filter(r => !r.valid).length} con errores
                </p>
                <Button size="sm" variant="ghost" onClick={resetBatch} className="text-xs">
                  <X size={12} className="mr-1" /> Cambiar archivo
                </Button>
              </div>

              <div className="border border-border rounded-xl overflow-hidden max-h-[300px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left p-2 font-semibold text-foreground">#</th>
                      <th className="text-left p-2 font-semibold text-foreground">Nombre</th>
                      <th className="text-left p-2 font-semibold text-foreground">Apellido</th>
                      <th className="text-left p-2 font-semibold text-foreground">Email</th>
                      <th className="text-left p-2 font-semibold text-foreground">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchRows.map((row, i) => (
                      <tr key={i} className={`border-b border-border/50 ${!row.valid ? 'bg-red-500/5' : ''}`}>
                        <td className="p-2 text-muted-foreground">{i + 1}</td>
                        <td className="p-2">{row.nombre || <span className="text-red-400">—</span>}</td>
                        <td className="p-2">{row.apellido || <span className="text-muted-foreground">—</span>}</td>
                        <td className="p-2 font-mono">{row.email || <span className="text-red-400">—</span>}</td>
                        <td className="p-2">
                          {row.valid ? (
                            <CheckCircle2 size={14} className="text-primary" />
                          ) : (
                            <span className="text-[10px] text-red-400">{row.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl border-border"
                  onClick={() => { setBatchOpen(false); resetBatch(); }}
                >
                  Cancelar
                </Button>
                <Button
                  className="flex-1 rounded-xl bg-primary text-primary-foreground"
                  onClick={handleBatchConfirm}
                  disabled={batchRows.filter(r => r.valid).length === 0}
                  data-testid="button-confirm-batch"
                >
                  <Mail size={14} className="mr-1" /> Importar {batchRows.filter(r => r.valid).length} pacientes
                </Button>
              </div>
            </div>
          )}

          {batchStep === 'importing' && (
            <div className="flex flex-col items-center py-8 space-y-4">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Importando pacientes y enviando invitaciones...</p>
              <p className="text-xs text-muted-foreground">Esto puede tardar unos segundos.</p>
            </div>
          )}

          {batchStep === 'results' && batchSummary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 text-center">
                  <p className="text-2xl font-bold text-primary">{batchSummary.created}</p>
                  <p className="text-[11px] text-primary/80">Creados</p>
                </div>
                <div className="bg-muted/30 border border-border rounded-xl p-3 text-center">
                  <p className="text-2xl font-bold text-muted-foreground">{batchSummary.emailsSent}</p>
                  <p className="text-[11px] text-muted-foreground">Emails enviados</p>
                </div>
                {batchSummary.duplicates > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-amber-400">{batchSummary.duplicates}</p>
                    <p className="text-[11px] text-amber-400/80">Duplicados</p>
                  </div>
                )}
                {batchSummary.errors > 0 && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-red-400">{batchSummary.errors}</p>
                    <p className="text-[11px] text-red-400/80">Errores</p>
                  </div>
                )}
              </div>

              <div className="border border-border rounded-xl overflow-hidden max-h-[250px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left p-2 font-semibold text-foreground">Nombre</th>
                      <th className="text-left p-2 font-semibold text-foreground">Email</th>
                      <th className="text-left p-2 font-semibold text-foreground">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResults.map((r, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="p-2">{r.name}</td>
                        <td className="p-2 font-mono">{r.email}</td>
                        <td className="p-2">
                          {r.status === 'created' ? (
                            <span className="flex items-center gap-1 text-primary">
                              <CheckCircle2 size={12} /> {r.emailSent ? 'Invitado' : 'Creado'}
                            </span>
                          ) : r.status === 'duplicate' ? (
                            <span className="text-amber-400">Ya existe</span>
                          ) : (
                            <span className="text-red-400">{r.error || 'Error'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {batchSummary.created > 0 && batchSummary.emailsSent === 0 && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-300">
                    No se enviaron emails (proveedor no configurado). Los pacientes fueron creados como invitaciones pendientes. 
                    Podés compartir los links desde la sección de Invitaciones.
                  </p>
                </div>
              )}

              <Button
                className="w-full rounded-xl bg-primary text-primary-foreground"
                onClick={() => { setBatchOpen(false); resetBatch(); }}
                data-testid="button-close-batch"
              >
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
