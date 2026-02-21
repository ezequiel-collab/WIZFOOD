import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Pencil, Loader2, Scale, Calendar, X, Save, TrendingUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import type { CheckIn } from '@shared/schema';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  date: today(),
  weight: '',
  fatMassKg: '',
  muscleMassKg: '',
  waistCm: '',
  hipCm: '',
  notes: '',
};

export default function CheckInsPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const fetchCheckIns = async () => {
    try {
      const res = await apiRequest('GET', '/api/check-ins');
      const data: CheckIn[] = await res.json();
      setCheckIns(data.sort((a, b) => b.date.localeCompare(a.date)));
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar los check-ins.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCheckIns();
  }, []);

  const resetForm = () => {
    setFormData(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const payload: Record<string, unknown> = {
      date: formData.date,
      userId: user!.id,
      weight: formData.weight ? parseFloat(formData.weight) : null,
      fatMassKg: formData.fatMassKg ? parseFloat(formData.fatMassKg) : null,
      muscleMassKg: formData.muscleMassKg ? parseFloat(formData.muscleMassKg) : null,
      waistCm: formData.waistCm ? parseFloat(formData.waistCm) : null,
      hipCm: formData.hipCm ? parseFloat(formData.hipCm) : null,
      notes: formData.notes || null,
    };

    try {
      if (editingId) {
        await apiRequest('PUT', `/api/check-ins/${editingId}`, payload);
        toast({ title: 'Actualizado', description: 'Check-in actualizado correctamente.' });
      } else {
        await apiRequest('POST', '/api/check-ins', payload);
        toast({ title: 'Guardado', description: 'Check-in registrado correctamente.' });
      }
      resetForm();
      await fetchCheckIns();
    } catch {
      toast({ title: 'Error', description: 'No se pudo guardar el check-in.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (ci: CheckIn) => {
    setFormData({
      date: ci.date,
      weight: ci.weight?.toString() ?? '',
      fatMassKg: ci.fatMassKg?.toString() ?? '',
      muscleMassKg: ci.muscleMassKg?.toString() ?? '',
      waistCm: ci.waistCm?.toString() ?? '',
      hipCm: ci.hipCm?.toString() ?? '',
      notes: ci.notes ?? '',
    });
    setEditingId(ci.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/check-ins/${id}`);
      toast({ title: 'Eliminado', description: 'Check-in eliminado correctamente.' });
      await fetchCheckIns();
    } catch {
      toast({ title: 'Error', description: 'No se pudo eliminar el check-in.', variant: 'destructive' });
    }
  };

  const formatDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const setField = (key: string, value: string) => setFormData((p) => ({ ...p, [key]: value }));

  const [chartView, setChartView] = useState<'peso' | 'composicion' | 'medidas'>('peso');
  const [showCharts, setShowCharts] = useState(true);

  const chartData = useMemo(() => {
    const sorted = [...checkIns].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.map((ci) => ({
      date: ci.date.slice(5),
      fullDate: ci.date,
      peso: ci.weight ?? undefined,
      grasa: ci.fatMassKg ?? undefined,
      musculo: ci.muscleMassKg ?? undefined,
      cintura: ci.waistCm ?? undefined,
      cadera: ci.hipCm ?? undefined,
    }));
  }, [checkIns]);

  const hasChartData = checkIns.length >= 2;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20" data-testid="loading-checkins">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="heading-checkins">
            <Scale className="w-7 h-7 text-primary" />
            Evolución Corporal
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Registra tus mediciones para seguir tu progreso</p>
        </div>
        {!showForm && (
          <Button
            size="sm"
            onClick={() => { resetForm(); setShowForm(true); }}
            data-testid="button-new-checkin"
          >
            <Plus className="w-4 h-4 mr-1" /> Nuevo
          </Button>
        )}
      </div>

      {showForm && (
        <Card className="glass-card border-primary/20" data-testid="form-checkin">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Calendar className="w-5 h-5 text-secondary" />
              {editingId ? 'Editar Check-in' : 'Nuevo Check-in'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="ci-date">Fecha</Label>
                <Input
                  id="ci-date"
                  type="date"
                  required
                  value={formData.date}
                  onChange={(e) => setField('date', e.target.value)}
                  data-testid="input-checkin-date"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ci-weight">Peso (kg)</Label>
                  <Input id="ci-weight" type="number" step="0.1" placeholder="0.0" value={formData.weight} onChange={(e) => setField('weight', e.target.value)} data-testid="input-checkin-weight" />
                </div>
                <div>
                  <Label htmlFor="ci-fat">Masa Grasa (kg)</Label>
                  <Input id="ci-fat" type="number" step="0.1" placeholder="0.0" value={formData.fatMassKg} onChange={(e) => setField('fatMassKg', e.target.value)} data-testid="input-checkin-fatMassKg" />
                </div>
                <div>
                  <Label htmlFor="ci-muscle">Masa Muscular (kg)</Label>
                  <Input id="ci-muscle" type="number" step="0.1" placeholder="0.0" value={formData.muscleMassKg} onChange={(e) => setField('muscleMassKg', e.target.value)} data-testid="input-checkin-muscleMassKg" />
                </div>
                <div>
                  <Label htmlFor="ci-waist">Cintura (cm)</Label>
                  <Input id="ci-waist" type="number" step="0.1" placeholder="0.0" value={formData.waistCm} onChange={(e) => setField('waistCm', e.target.value)} data-testid="input-checkin-waistCm" />
                </div>
                <div>
                  <Label htmlFor="ci-hip">Cadera (cm)</Label>
                  <Input id="ci-hip" type="number" step="0.1" placeholder="0.0" value={formData.hipCm} onChange={(e) => setField('hipCm', e.target.value)} data-testid="input-checkin-hipCm" />
                </div>
              </div>

              <div>
                <Label htmlFor="ci-notes">Notas</Label>
                <Textarea
                  id="ci-notes"
                  placeholder="Observaciones..."
                  value={formData.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  data-testid="input-checkin-notes"
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={saving} data-testid="button-save-checkin">
                  {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
                  {editingId ? 'Actualizar' : 'Guardar'}
                </Button>
                <Button type="button" variant="ghost" onClick={resetForm} data-testid="button-cancel-checkin">
                  <X className="w-4 h-4 mr-1" /> Cancelar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {hasChartData && (
        <Card className="glass-card border-white/5" data-testid="charts-checkins">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-secondary" />
                Gráficas de Progreso
              </CardTitle>
              <div className="flex items-center gap-2">
                <Select value={chartView} onValueChange={(v) => setChartView(v as typeof chartView)}>
                  <SelectTrigger className="w-[140px] h-8 text-xs bg-background/50 border-white/10" data-testid="select-chart-view">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="peso">Peso</SelectItem>
                    <SelectItem value="composicion">Composición</SelectItem>
                    <SelectItem value="medidas">Medidas</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setShowCharts(!showCharts)} data-testid="button-toggle-charts">
                  {showCharts ? 'Ocultar' : 'Mostrar'}
                </Button>
              </div>
            </div>
          </CardHeader>
          {showCharts && (
            <CardContent className="pt-0">
              <div className="h-[220px] w-full" data-testid="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#888' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#888' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.75rem', fontSize: '12px' }}
                      labelFormatter={(label, payload) => {
                        const item = payload?.[0]?.payload;
                        return item?.fullDate || label;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {chartView === 'peso' && (
                      <Line type="monotone" dataKey="peso" name="Peso (kg)" stroke="#a3e635" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    )}
                    {chartView === 'composicion' && (
                      <>
                        <Line type="monotone" dataKey="grasa" name="Grasa (kg)" stroke="#f87171" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                        <Line type="monotone" dataKey="musculo" name="Músculo (kg)" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                      </>
                    )}
                    {chartView === 'medidas' && (
                      <>
                        <Line type="monotone" dataKey="cintura" name="Cintura (cm)" stroke="#a855f7" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                        <Line type="monotone" dataKey="cadera" name="Cadera (cm)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                      </>
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {checkIns.length === 0 && !showForm ? (
        <Card className="glass-card border-white/5" data-testid="empty-checkins">
          <CardContent className="py-12 text-center">
            <Scale className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No hay check-ins registrados.</p>
            <p className="text-muted-foreground text-sm">Agrega tu primer registro.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {checkIns.map((ci) => (
            <Card key={ci.id} className="glass-card border-white/5" data-testid={`card-checkin-${ci.id}`}>
              <CardContent className="py-4">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <Calendar className="w-4 h-4" />
                    {formatDate(ci.date)}
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleEdit(ci)} data-testid={`button-edit-checkin-${ci.id}`}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:text-red-300" onClick={() => handleDelete(ci.id)} data-testid={`button-delete-checkin-${ci.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {ci.weight != null && (
                    <div><span className="text-muted-foreground">Peso:</span> <span className="font-medium">{ci.weight} kg</span></div>
                  )}
                  {ci.fatMassKg != null && (
                    <div><span className="text-muted-foreground">Grasa:</span> <span className="font-medium">{ci.fatMassKg} kg</span></div>
                  )}
                  {ci.muscleMassKg != null && (
                    <div><span className="text-muted-foreground">Músculo:</span> <span className="font-medium">{ci.muscleMassKg} kg</span></div>
                  )}
                  {ci.waistCm != null && (
                    <div><span className="text-muted-foreground">Cintura:</span> <span className="font-medium">{ci.waistCm} cm</span></div>
                  )}
                  {ci.hipCm != null && (
                    <div><span className="text-muted-foreground">Cadera:</span> <span className="font-medium">{ci.hipCm} cm</span></div>
                  )}
                </div>

                {ci.notes && (
                  <p className="text-xs text-muted-foreground mt-2 italic">{ci.notes}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
