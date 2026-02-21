import { useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Loader2, CheckCircle2 } from 'lucide-react';

export default function ResetPassword() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const token = params.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message);
        return;
      }
      setSuccess(true);
      setTimeout(() => setLocation('/auth'), 3000);
    } catch {
      setError('Error de conexión. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="glass-card border-none w-full max-w-md">
          <CardContent className="p-6 text-center space-y-4">
            <p className="text-red-400">Enlace inválido. No se encontró el token de restablecimiento.</p>
            <Button
              onClick={() => setLocation('/auth/forgot')}
              className="rounded-xl bg-primary hover:bg-primary/90"
              data-testid="button-request-new"
            >
              Solicitar nuevo enlace
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-8 animate-in fade-in zoom-in duration-500">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-primary/20 text-primary rounded-2xl mx-auto flex items-center justify-center mb-6 neon-glow">
            <Activity size={32} />
          </div>
          <h1 className="text-4xl font-bold tracking-tighter">Wizfood</h1>
          <p className="text-muted-foreground">Nueva contraseña</p>
        </div>

        <Card className="glass-card border-none">
          <CardHeader>
            <CardTitle>
              {success ? 'Contraseña Actualizada' : 'Nueva Contraseña'}
            </CardTitle>
            <CardDescription>
              {success
                ? 'Tu contraseña ha sido actualizada exitosamente'
                : 'Ingresa tu nueva contraseña'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {success ? (
              <div className="space-y-6">
                <div className="flex flex-col items-center gap-3 py-4">
                  <CheckCircle2 size={48} className="text-primary" />
                  <p className="text-sm text-muted-foreground text-center" data-testid="text-reset-success">
                    Redirigiendo al login en 3 segundos...
                  </p>
                </div>
                <Button
                  onClick={() => setLocation('/auth')}
                  className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
                  data-testid="button-go-login"
                >
                  Ir al Login
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-4">
                  <Input
                    type="password"
                    placeholder="Nueva contraseña"
                    className="h-14 bg-background/50 border-white/10 rounded-xl"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    data-testid="input-new-password"
                  />
                  <Input
                    type="password"
                    placeholder="Confirmar contraseña"
                    className="h-14 bg-background/50 border-white/10 rounded-xl"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    data-testid="input-confirm-password"
                  />
                </div>

                {error && (
                  <div className="text-sm text-red-500 text-center" data-testid="text-reset-error">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
                  disabled={submitting}
                  data-testid="button-reset-submit"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    'Actualizar Contraseña'
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
