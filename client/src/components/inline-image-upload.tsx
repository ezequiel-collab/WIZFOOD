import { useState, useRef } from 'react';
import { Upload, Loader2, Check, ImageIcon, Replace } from 'lucide-react';
import { compressImage, uploadRecipeImage } from '@/lib/image-utils';
import { useToast } from '@/hooks/use-toast';

interface Props {
  recipeId: string;
  recipeName: string;
  hasImage: boolean;
  onImageUpdated: (recipeId: string, objectPath: string) => void;
  compact?: boolean;
}

export function InlineImageUpload({ recipeId, recipeName, hasImage, onImageUpdated, compact = false }: Props) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (hasImage) {
      setPendingFile(file);
      setShowConfirm(true);
      return;
    }

    await doUpload(file);
  };

  const doUpload = async (file: File) => {
    setUploading(true);
    setShowConfirm(false);
    try {
      const compressed = await compressImage(file, 800, 0.80, 'image/webp');
      const objectPath = await uploadRecipeImage(compressed);

      const token = localStorage.getItem('wizfood_token');
      const resp = await fetch(`/api/recipes/${recipeId}/image`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: objectPath }),
      });
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({ message: 'Error del servidor' }));
        throw new Error(errBody.message || `HTTP ${resp.status}`);
      }

      onImageUpdated(recipeId, objectPath);
      setDone(true);
      toast({ title: 'Imagen subida', description: `"${recipeName}" actualizada.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message || 'No se pudo subir la imagen.' });
    } finally {
      setUploading(false);
      setPendingFile(null);
    }
  };

  if (done) {
    return (
      <span className="inline-flex items-center gap-1 text-green-400 text-[10px]">
        <Check className="w-3 h-3" /> Listo
      </span>
    );
  }

  if (showConfirm && pendingFile) {
    return (
      <div className="flex items-center gap-1">
        <span className="text-[9px] text-amber-400">¿Reemplazar?</span>
        <button
          onClick={() => doUpload(pendingFile)}
          className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] hover:bg-amber-500/30"
          data-testid={`button-confirm-inline-${recipeId}`}
        >
          Sí
        </button>
        <button
          onClick={() => { setShowConfirm(false); setPendingFile(null); }}
          className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] hover:bg-muted/80"
        >
          No
        </button>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        className={`inline-flex items-center gap-1 rounded transition-colors ${
          compact
            ? 'p-1 hover:bg-muted text-muted-foreground hover:text-foreground'
            : 'px-2 py-1 bg-primary/10 hover:bg-primary/20 text-primary text-[10px]'
        }`}
        title={hasImage ? 'Reemplazar imagen' : 'Subir imagen'}
        data-testid={`button-inline-upload-${recipeId}`}
      >
        {uploading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : hasImage ? (
          <Replace className="w-3 h-3" />
        ) : (
          <Upload className="w-3 h-3" />
        )}
        {!compact && <span>{hasImage ? 'Cambiar' : 'Imagen'}</span>}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />
    </>
  );
}
