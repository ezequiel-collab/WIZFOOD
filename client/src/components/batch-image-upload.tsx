import { useState, useRef, useCallback } from 'react';
import { X, Upload, ImageIcon, Check, AlertTriangle, Loader2, Link2, Replace, Trash2 } from 'lucide-react';
import { compressImage, uploadRecipeImage, normalizeForMatch, matchScore } from '@/lib/image-utils';
import { useToast } from '@/hooks/use-toast';

interface RecipeMinimal {
  id: string;
  name: string;
  image?: string | null;
}

interface FileMatch {
  file: File;
  preview: string;
  compressed?: File;
  recipeId: string | null;
  recipeName: string | null;
  recipeHasImage: boolean;
  score: number;
  status: 'pending' | 'uploading' | 'done' | 'error' | 'skipped';
  confirmReplace: boolean;
  errorMsg?: string;
}

interface Props {
  recipes: RecipeMinimal[];
  onClose: () => void;
  onImageUpdated: (recipeId: string, objectPath: string) => void;
}

export function BatchImageUploadModal({ recipes, onClose, onImageUpdated }: Props) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [matches, setMatches] = useState<FileMatch[]>([]);
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchQueries, setSearchQueries] = useState<Record<number, string>>({});

  const recipesWithoutImage = recipes.filter(r => !r.image);

  const handleFilesSelected = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setProcessing(true);

    const imageFiles = files.filter(f => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type));
    if (imageFiles.length === 0) {
      toast({ variant: 'destructive', title: 'Sin imágenes', description: 'Seleccioná archivos JPEG, PNG o WebP.' });
      setProcessing(false);
      return;
    }

    const newMatches: FileMatch[] = [];

    for (const file of imageFiles) {
      let bestMatch: { recipe: RecipeMinimal; score: number } | null = null;
      const fileName = normalizeForMatch(file.name);

      for (const recipe of recipes) {
        const s = matchScore(file.name, recipe.name);
        if (s > 0.5 && (!bestMatch || s > bestMatch.score)) {
          bestMatch = { recipe, score: s };
        }
      }

      let compressed: File | undefined;
      try {
        compressed = await compressImage(file, 800, 0.80, 'image/webp');
      } catch {
        compressed = file;
      }

      newMatches.push({
        file,
        preview: URL.createObjectURL(compressed || file),
        compressed,
        recipeId: bestMatch?.recipe.id || null,
        recipeName: bestMatch?.recipe.name || null,
        recipeHasImage: bestMatch ? !!bestMatch.recipe.image : false,
        score: bestMatch?.score || 0,
        status: 'pending',
        confirmReplace: false,
      });
    }

    setMatches(prev => [...prev, ...newMatches]);
    setProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [recipes, toast]);

  const assignRecipe = (idx: number, recipeId: string) => {
    const recipe = recipes.find(r => r.id === recipeId);
    if (!recipe) return;
    setMatches(prev => prev.map((m, i) => i === idx ? {
      ...m,
      recipeId: recipe.id,
      recipeName: recipe.name,
      recipeHasImage: !!recipe.image,
      score: 1,
      confirmReplace: false,
    } : m));
    setSearchQueries(prev => { const n = { ...prev }; delete n[idx]; return n; });
  };

  const unassign = (idx: number) => {
    setMatches(prev => prev.map((m, i) => i === idx ? {
      ...m, recipeId: null, recipeName: null, recipeHasImage: false, score: 0, confirmReplace: false,
    } : m));
  };

  const toggleReplace = (idx: number) => {
    setMatches(prev => prev.map((m, i) => i === idx ? { ...m, confirmReplace: !m.confirmReplace } : m));
  };

  const removeFile = (idx: number) => {
    setMatches(prev => {
      const m = prev[idx];
      if (m) URL.revokeObjectURL(m.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const [summary, setSummary] = useState<{ assigned: number; replaced: number; skippedNoMatch: number; skippedNoConfirm: number; errors: number } | null>(null);

  const handleUploadAll = async () => {
    setUploading(true);
    setSummary(null);
    let assigned = 0;
    let replaced = 0;
    let skippedNoMatch = 0;
    let skippedNoConfirm = 0;
    let errors = 0;
    const uploadedRecipeIds = new Set<string>();

    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      if (m.status === 'done') continue;
      if (!m.recipeId) {
        setMatches(prev => prev.map((item, j) => j === i ? { ...item, status: 'skipped', errorMsg: 'Sin receta asignada' } : item));
        skippedNoMatch++;
        continue;
      }

      const alreadyUploaded = uploadedRecipeIds.has(m.recipeId);
      const effectiveHasImage = m.recipeHasImage || alreadyUploaded;
      if (effectiveHasImage && !m.confirmReplace) {
        setMatches(prev => prev.map((item, j) => j === i ? { ...item, status: 'skipped', errorMsg: alreadyUploaded ? 'Otra imagen ya subida para esta receta en este lote' : 'Tiene imagen, no se confirmó reemplazo' } : item));
        skippedNoConfirm++;
        continue;
      }

      setMatches(prev => prev.map((item, j) => j === i ? { ...item, status: 'uploading' } : item));
      try {
        const fileToUpload = m.compressed || m.file;
        const objectPath = await uploadRecipeImage(fileToUpload);

        const token = localStorage.getItem('wizfood_token');
        const patchResp = await fetch(`/api/recipes/${m.recipeId}/image`, {
          method: 'PATCH',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: objectPath }),
        });
        if (!patchResp.ok) {
          const errBody = await patchResp.json().catch(() => ({ message: 'Error del servidor' }));
          throw new Error(errBody.message || `HTTP ${patchResp.status}`);
        }

        uploadedRecipeIds.add(m.recipeId);
        setMatches(prev => prev.map((item, j) => j === i ? { ...item, status: 'done' } : item));
        onImageUpdated(m.recipeId, objectPath);
        if (m.recipeHasImage) {
          replaced++;
        } else {
          assigned++;
        }
      } catch (err: any) {
        setMatches(prev => prev.map((item, j) => j === i ? { ...item, status: 'error', errorMsg: err.message } : item));
        errors++;
      }
    }

    setUploading(false);
    setSummary({ assigned, replaced, skippedNoMatch, skippedNoConfirm, errors });
  };

  const pendingCount = matches.filter(m => m.status === 'pending' && m.recipeId && (!m.recipeHasImage || m.confirmReplace)).length;
  const unassignedCount = matches.filter(m => !m.recipeId && m.status !== 'done').length;

  const getFilteredRecipes = (idx: number) => {
    const q = (searchQueries[idx] || '').toLowerCase();
    if (!q) return recipes.slice(0, 20);
    return recipes.filter(r => r.name.toLowerCase().includes(q)).slice(0, 20);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid="modal-batch-upload">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-3xl max-h-[85vh] bg-card border border-border rounded-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Upload className="w-5 h-5 text-primary" />
              Carga masiva de imágenes
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {recipesWithoutImage.length} recetas sin imagen · {matches.length} archivos cargados
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted" data-testid="button-close-batch">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={processing || uploading}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              data-testid="button-select-files"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              {processing ? 'Procesando...' : 'Seleccionar imágenes'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFilesSelected}
            />
          </div>

          {matches.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Seleccioná imágenes para empezar.</p>
              <p className="text-xs mt-1">El sistema intentará asociar cada archivo con una receta por nombre.</p>
            </div>
          )}

          {matches.map((m, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                m.status === 'done' ? 'border-green-500/30 bg-green-500/5' :
                m.status === 'error' ? 'border-red-500/30 bg-red-500/5' :
                m.status === 'uploading' ? 'border-primary/30 bg-primary/5' :
                m.status === 'skipped' ? 'border-border/30 bg-muted/30 opacity-60' :
                'border-border'
              }`}
              data-testid={`batch-item-${idx}`}
            >
              <div className="w-14 h-14 rounded-lg overflow-hidden bg-muted/50 shrink-0">
                <img src={m.preview} alt="" className="w-full h-full object-cover" />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground truncate max-w-[180px]" title={m.file.name}>
                    {m.file.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {m.compressed ? `${Math.round(m.compressed.size / 1024)} KB` : `${Math.round(m.file.size / 1024)} KB`}
                  </span>
                  {m.status === 'done' && <Check className="w-3.5 h-3.5 text-green-400" />}
                  {m.status === 'uploading' && <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />}
                  {m.status === 'error' && <span className="text-[10px] text-red-400">{m.errorMsg}</span>}
                </div>

                {m.recipeId && m.status !== 'done' ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Link2 className="w-3 h-3 text-primary" />
                      <span className="text-xs font-medium truncate max-w-[200px]">{m.recipeName}</span>
                      {m.score < 1 && <span className="text-[9px] text-muted-foreground">({Math.round(m.score * 100)}%)</span>}
                    </div>
                    {m.recipeHasImage && !m.confirmReplace && (
                      <button
                        onClick={() => toggleReplace(idx)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] hover:bg-amber-500/25"
                        data-testid={`button-confirm-replace-${idx}`}
                      >
                        <Replace className="w-3 h-3" /> Reemplazar existente
                      </button>
                    )}
                    {m.recipeHasImage && m.confirmReplace && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                        <Check className="w-3 h-3" /> Se reemplazará
                        <button onClick={() => toggleReplace(idx)} className="ml-1 underline text-[9px]">cancelar</button>
                      </span>
                    )}
                    <button
                      onClick={() => unassign(idx)}
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      cambiar
                    </button>
                  </div>
                ) : m.status !== 'done' ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 text-amber-400" />
                      <span className="text-[10px] text-amber-400">Sin receta asignada</span>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Buscar receta..."
                        value={searchQueries[idx] || ''}
                        onChange={e => setSearchQueries(prev => ({ ...prev, [idx]: e.target.value }))}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1 text-[11px]"
                        data-testid={`input-search-match-${idx}`}
                      />
                      {(searchQueries[idx] || '').length > 0 && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg z-10 max-h-32 overflow-y-auto">
                          {getFilteredRecipes(idx).map(r => (
                            <button
                              key={r.id}
                              onClick={() => assignRecipe(idx, r.id)}
                              className="w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-muted/60 flex items-center gap-2"
                              data-testid={`option-recipe-${r.id}-${idx}`}
                            >
                              <span className="truncate flex-1">{r.name}</span>
                              {r.image && <ImageIcon className="w-3 h-3 text-green-400 shrink-0" />}
                            </button>
                          ))}
                          {getFilteredRecipes(idx).length === 0 && (
                            <div className="px-2.5 py-2 text-[11px] text-muted-foreground">Sin resultados</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              {m.status !== 'done' && m.status !== 'uploading' && (
                <button
                  onClick={() => removeFile(idx)}
                  className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground shrink-0"
                  data-testid={`button-remove-${idx}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {summary && (
          <div className="p-4 border-t border-border bg-muted/30 space-y-2" data-testid="batch-summary">
            <h3 className="text-sm font-bold text-foreground">Resumen de carga masiva</h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              {summary.assigned > 0 && (
                <div className="flex items-center gap-1.5 text-green-400">
                  <Check className="w-3.5 h-3.5" />
                  <span>{summary.assigned} imagen(es) asignada(s)</span>
                </div>
              )}
              {summary.replaced > 0 && (
                <div className="flex items-center gap-1.5 text-amber-400">
                  <Replace className="w-3.5 h-3.5" />
                  <span>{summary.replaced} imagen(es) reemplazada(s)</span>
                </div>
              )}
              {summary.skippedNoMatch > 0 && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{summary.skippedNoMatch} sin receta asignada</span>
                </div>
              )}
              {summary.skippedNoConfirm > 0 && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{summary.skippedNoConfirm} omitida(s) (imagen existente, sin confirmar reemplazo)</span>
                </div>
              )}
              {summary.errors > 0 && (
                <div className="flex items-center gap-1.5 text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{summary.errors} error(es)</span>
                </div>
              )}
              {summary.assigned === 0 && summary.replaced === 0 && summary.errors === 0 && (
                <div className="col-span-2 text-muted-foreground">No se subieron imágenes.</div>
              )}
            </div>
          </div>
        )}

        {matches.length > 0 && (
          <div className="flex items-center justify-between p-4 border-t border-border bg-muted/30">
            <div className="text-xs text-muted-foreground">
              {pendingCount} lista(s) para subir
              {unassignedCount > 0 && ` · ${unassignedCount} sin asignar`}
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-muted text-muted-foreground rounded-xl text-sm hover:bg-muted/80"
              >
                Cerrar
              </button>
              <button
                onClick={handleUploadAll}
                disabled={uploading || pendingCount === 0}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                data-testid="button-upload-all"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Subiendo...' : `Subir ${pendingCount} imagen(es)`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
