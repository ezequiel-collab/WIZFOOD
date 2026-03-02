import { useState, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, FileText, CheckCircle2, AlertTriangle, XCircle, ArrowLeft, Loader2, Download, Info } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import { COUNTRY_OPTIONS, getCountryFlag, MACRO_TYPE_LABELS } from '@shared/schema';

interface RowResult {
  rowNumber: number;
  title: string;
  mealSlot: string | null;
  warnings: string[];
  errors: string[];
  nutritionIncomplete: boolean;
  microsIncomplete: boolean;
  ingredientsNormalized: boolean;
}

interface PreviewResult {
  rows: RowResult[];
  globalWarnings: string[];
  globalErrors: string[];
  totalRecipes: number;
  validRecipes: number;
}

interface CommitResult {
  imported: number;
  total: number;
  skipped: number;
  skippedRows: { rowNumber: number; title: string; reason: string }[];
  created: { rowNumber: number; title: string; id: string }[];
  errors: string[];
  warnings: string[];
}

const MEAL_SLOT_LABELS: Record<string, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  cena: 'Cena',
  merienda: 'Merienda',
};

const MEAL_SLOT_COLORS: Record<string, string> = {
  desayuno: 'bg-amber-500/20 text-amber-400',
  almuerzo: 'bg-blue-500/20 text-blue-400',
  cena: 'bg-purple-500/20 text-purple-400',
  merienda: 'bg-green-500/20 text-green-400',
};

export default function RecipeImportPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [country, setCountry] = useState('MX');
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setCommitResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setCsvText(text);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePreview = async () => {
    if (!csvText.trim()) {
      toast({ title: 'Error', description: 'Seleccioná un archivo CSV primero', variant: 'destructive' });
      return;
    }
    setLoading(true);
    setPreview(null);
    setCommitResult(null);
    trackEvent('recipe_import_started', { country });
    try {
      const res = await apiRequest('POST', '/api/recipes/import-csv/preview', { csvText, country });
      const data: PreviewResult = await res.json();
      setPreview(data);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Error al previsualizar', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!csvText.trim()) return;
    setCommitting(true);
    try {
      const res = await apiRequest('POST', '/api/recipes/import-csv/commit', { csvText, country });
      const data: CommitResult = await res.json();
      setCommitResult(data);
      const skippedMsg = data.skipped > 0 ? ` (${data.skipped} omitidas)` : '';
      toast({ title: 'Importación completa', description: `${data.imported} de ${data.total} recetas importadas${skippedMsg}` });
      trackEvent('recipe_import_completed', { imported: data.imported, total: data.total, skipped: data.skipped, warnings: data.warnings?.length || 0 });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Error al importar', variant: 'destructive' });
    } finally {
      setCommitting(false);
    }
  };

  const handleReset = () => {
    setCsvText('');
    setFileName('');
    setPreview(null);
    setCommitResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadSample = () => {
    const macroValues = Object.entries(MACRO_TYPE_LABELS).map(([k, v]) => `${v} (${k})`).join(', ');
    const headers = [
      'Nombre', 'Tipo', 'Kcal', 'Proteina_g', 'Carbos_g', 'Grasas_g', 'Fibra_g',
      'Hierro_mg', 'Calcio_mg', 'Potasio_mg', 'Magnesio_mg', 'Zinc_mg', 'Sodio_mg',
      'Vit_A_UI', 'Vit_C_mg', 'Vit_D_mcg', 'Vit_E_mg', 'Vit_K_mcg',
      'B1_mg', 'B2_mg', 'B3_mg', 'B6_mg', 'B12_mcg', 'Folato_mcg', 'Omega_3_g', 'Colesterol_mg',
      'Sin_gluten', 'Sin_lactosa', 'Es_pescado', 'Es_marisco',
      'No_apto_diverticulos', 'Contiene_cerdo', 'Es_pollo', 'Carne_roja',
      'Legumbres', 'Picante', 'Es_kosher',
      'No_apta_para_diabetes_tipo2', 'No_apta_para_hipertension',
      'No_apta_para_celiaquia', 'No_apta_para_intolerancia_lactosa', 'No_apta_para_hiperuricemia_gota',
      'Ingredientes_grupo', 'Pasos', 'Tiempo', 'Dificultad', 'Batch_cooking', 'Reemplazos',
      'Pais', 'Tipo de Macros',
    ];
    const sampleRow = [
      'Pollo a la plancha con brócoli', 'Almuerzo', '250', '40', '10', '5', '3.5',
      '1.2', '55', '520', '40', '2.5', '85',
      '300', '45', '0.1', '1.5', '50',
      '0.08', '0.1', '5', '0.5', '0.4', '25', '0.1', '60',
      'SI', 'SI', 'NO', 'NO',
      'NO', 'NO', 'SI', 'NO',
      'NO', 'NO', 'SI',
      'NO', 'NO',
      'NO', 'NO', 'NO',
      '150g pechuga de pollo (Proteínas); 100g brócoli (Verduras)', '1. Grillar el pollo. 2. Cocinar el brócoli al vapor.', '15 min', 'Fácil', '', '',
      'AR', 'Equilibrado',
    ];
    const csv = headers.join(',') + '\n' + sampleRow.join(',');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_recetas_v2.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (user?.role !== 'B2B' && user?.role !== 'ADMIN') {
    return (
      <div className="p-6 text-center text-muted-foreground">
        Solo disponible para nutricionistas y administradores.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setLocation('/recipes')} data-testid="button-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-xl font-bold text-white">Importar Recetas CSV</h1>
        </div>

        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-white">1. Descargar plantilla</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="outline"
              className="w-full border-border bg-muted text-muted-foreground hover:bg-muted"
              onClick={handleDownloadSample}
              data-testid="button-download-sample"
            >
              <Download className="w-4 h-4 mr-2" />
              Descargar plantilla CSV V2
            </Button>
            <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-1">
              <div className="flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
                <span><strong>Formato V2:</strong> Incluye columnas "Pais" y "Tipo de Macros" al final de cada fila.</span>
              </div>
              <div className="flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
                <span><strong>Pais:</strong> Código de país (AR, MX, CL, etc.) o nombre completo. Obligatorio en V2.</span>
              </div>
              <div className="flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
                <span><strong>Tipo de Macros:</strong> Keto, Low Carb, Equilibrado, Alto en Proteína, Vegetariano, Vegano, etc. Si falta se usa "Equilibrado".</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-white">2. País por defecto (CSV sin columna "Pais")</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Select value={country} onValueChange={setCountry} data-testid="select-country">
              <SelectTrigger className="bg-muted border-border text-white" data-testid="select-country-trigger">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTRY_OPTIONS.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.flag} {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">Se usa solo si el CSV no tiene columna "Pais". En formato V2, cada fila define su propio país.</p>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-white">3. Seleccionar archivo CSV</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              className="hidden"
              data-testid="input-csv-file"
            />
            <Button
              variant="outline"
              className="w-full border-dashed border-border bg-muted text-muted-foreground hover:bg-muted h-24 flex flex-col gap-2"
              onClick={() => fileInputRef.current?.click()}
              data-testid="button-select-file"
            >
              <Upload className="w-6 h-6" />
              {fileName ? (
                <span className="text-sm">{fileName}</span>
              ) : (
                <span className="text-sm">Seleccionar archivo .csv</span>
              )}
            </Button>

            {csvText && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="w-4 h-4" />
                <span>{csvText.split('\n').length - 1} filas detectadas</span>
              </div>
            )}
          </CardContent>
        </Card>

        {csvText && !commitResult && (
          <div className="flex gap-2">
            <Button
              onClick={handlePreview}
              disabled={loading}
              className="flex-1 bg-lime-400 text-black font-semibold hover:bg-lime-300"
              data-testid="button-preview"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Previsualizar
            </Button>
            <Button variant="outline" onClick={handleReset} className="border-border" data-testid="button-reset">
              Limpiar
            </Button>
          </div>
        )}

        {preview && !commitResult && (
          <>
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-base text-white">
                  4. Preview — {preview.validRecipes}/{preview.totalRecipes} recetas válidas
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {preview.globalWarnings.length > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 space-y-1">
                    {preview.globalWarnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-amber-400">
                        <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {preview.rows.some(r => r.ingredientsNormalized) && (
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-2">
                    <div className="flex items-center gap-2 text-xs text-blue-400">
                      <Info className="w-3 h-3 shrink-0" />
                      <span>{preview.rows.filter(r => r.ingredientsNormalized).length} receta(s) con ingredientes separados automáticamente (estaban en una sola celda)</span>
                    </div>
                  </div>
                )}

                {preview.globalErrors.length > 0 && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 space-y-1">
                    {preview.globalErrors.map((e, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-red-400">
                        <XCircle className="w-3 h-3 mt-0.5 shrink-0" />
                        <span>{e}</span>
                      </div>
                    ))}
                  </div>
                )}

                {preview.rows.map((row) => (
                  <div
                    key={row.rowNumber}
                    className="bg-muted border border-border rounded-lg p-3 space-y-2"
                    data-testid={`preview-row-${row.rowNumber}`}
                  >
                    <div className="flex items-center gap-2 justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">#{row.rowNumber}</span>
                        <span className="text-sm font-medium text-white">{row.title}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {row.mealSlot && (
                          <Badge className={`text-[10px] ${MEAL_SLOT_COLORS[row.mealSlot] || 'bg-zinc-700 text-muted-foreground'}`}>
                            {MEAL_SLOT_LABELS[row.mealSlot] || row.mealSlot}
                          </Badge>
                        )}
                        {row.nutritionIncomplete && (
                          <Badge className="text-[10px] bg-red-500/20 text-red-400">
                            Macros incompletos
                          </Badge>
                        )}
                        {row.microsIncomplete && (
                          <Badge className="text-[10px] bg-amber-500/20 text-amber-400">
                            Micros incompletos
                          </Badge>
                        )}
                        {row.ingredientsNormalized && (
                          <Badge className="text-[10px] bg-blue-500/20 text-blue-400" data-testid={`badge-normalized-${row.rowNumber}`}>
                            Ingredientes separados
                          </Badge>
                        )}
                        {!row.nutritionIncomplete && !row.microsIncomplete && row.errors.length === 0 && (
                          <CheckCircle2 className="w-4 h-4 text-lime-400" />
                        )}
                      </div>
                    </div>

                    {row.warnings.length > 0 && (
                      <div className="space-y-0.5">
                        {row.warnings.map((w, i) => (
                          <div key={i} className="text-[11px] text-amber-400/80 flex items-start gap-1">
                            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {row.errors.length > 0 && (
                      <div className="space-y-0.5">
                        {row.errors.map((e, i) => (
                          <div key={i} className="text-[11px] text-red-400 flex items-start gap-1">
                            <XCircle className="w-3 h-3 mt-0.5 shrink-0" />
                            <span>{e}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Button
              onClick={handleCommit}
              disabled={committing || preview.validRecipes === 0}
              className="w-full bg-lime-400 text-black font-semibold hover:bg-lime-300 h-12"
              data-testid="button-commit-import"
            >
              {committing ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              Importar {preview.validRecipes} recetas
            </Button>
          </>
        )}

        {commitResult && (
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-lime-400" />
                Importación completada
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm text-muted-foreground">
                {commitResult.imported} de {commitResult.total} recetas importadas exitosamente al país {getCountryFlag(country)} {country}.
                {commitResult.skipped > 0 && (
                  <span className="text-amber-400"> ({commitResult.skipped} omitidas)</span>
                )}
              </div>

              {commitResult.created.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-xs text-lime-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>#{c.rowNumber} {c.title}</span>
                </div>
              ))}

              {commitResult.skippedRows && commitResult.skippedRows.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 space-y-1">
                  <div className="text-xs font-medium text-amber-400 mb-1">Filas omitidas:</div>
                  {commitResult.skippedRows.map((s, i) => (
                    <div key={i} className="flex items-start gap-2 text-[11px] text-amber-400/80">
                      <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                      <span>#{s.rowNumber} {s.title}: {s.reason}</span>
                    </div>
                  ))}
                </div>
              )}

              {commitResult.errors.length > 0 && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 space-y-1">
                  {commitResult.errors.map((e, i) => (
                    <div key={i} className="text-[11px] text-red-400">{e}</div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  onClick={() => setLocation('/recipes')}
                  className="flex-1 bg-lime-400 text-black font-semibold hover:bg-lime-300"
                  data-testid="button-go-recipes"
                >
                  Ver recetas
                </Button>
                <Button
                  variant="outline"
                  onClick={handleReset}
                  className="border-border"
                  data-testid="button-import-more"
                >
                  Importar más
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
