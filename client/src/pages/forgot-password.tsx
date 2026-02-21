import { useState } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Loader2, ArrowLeft, Copy, Check } from 'lucide-react';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message);
        return;
      }
      setSent(true);
      if (data.resetLink) {
        setResetLink(data.resetLink);
      }
    } catch {
      setError('Error de conexión. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (resetLink) {
      await navigator.clipboard.writeText(resetLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-8 animate-in fade-in zoom-in duration-500">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-primary/20 text-primary rounded-2xl mx-auto flex items-center justify-center mb-6 neon-glow">
            <Activity size={32} />
          </div>
          <h1 className="text-4xl font-bold tracking-tighter">Wizfood</h1>
          <p className="text-muted-foreground">Recupera tu acceso</p>
        </div>

        <Card className="glass-card border-none">
          <CardHeader>
            <CardTitle>Restablecer Contraseña</CardTitle>
            <CardDescription>
              {sent
                ? 'Hemos procesado tu solicitud'
                : 'Ingresa tu email para recibir un enlace de restablecimiento'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!sent ? (
              <form onSubmit={handleSubmit} className="space-y-6">
                <Input
                  type="email"
                  placeholder="tu@email.com"
                  className="h-14 bg-background/50 border-white/10 rounded-xl"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  data-testid="input-forgot-email"
                />

                {error && (
                  <div className="text-sm text-red-500 text-center" data-testid="text-forgot-error">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
                  disabled={submitting}
                  data-testid="button-forgot-submit"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    'Enviar enlace'
                  )}
                </Button>
              </form>
            ) : (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-primary/10 border border-primary/20">
                  <p className="text-sm text-primary" data-testid="text-forgot-success">
                    Si existe una cuenta con ese email, recibirás un enlace para restablecer tu contraseña.
                  </p>
                </div>

                {resetLink && (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      (MVP) Enlace de restablecimiento:
                    </p>
                    <div className="p-3 rounded-xl bg-background/50 border border-white/10 break-all">
                      <code className="text-xs text-secondary" data-testid="text-reset-link">
                        {resetLink}
                      </code>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-lg border-white/10"
                        onClick={handleCopy}
                        data-testid="button-copy-link"
                      >
                        {copied ? <Check size={14} className="mr-1" /> : <Copy size={14} className="mr-1" />}
                        {copied ? 'Copiado' : 'Copiar'}
                      </Button>
                      <Button
                        size="sm"
                        className="rounded-lg bg-secondary hover:bg-secondary/90"
                        onClick={() => {
                          const url = new URL(resetLink);
                          setLocation(url.pathname + url.search);
                        }}
                        data-testid="button-go-reset"
                      >
                        Ir al enlace
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 text-center">
              <button
                onClick={() => setLocation('/auth')}
                className="text-sm text-muted-foreground hover:text-primary transition-colors inline-flex items-center gap-1"
                data-testid="button-back-login"
              >
                <ArrowLeft size={14} /> Volver al login
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
