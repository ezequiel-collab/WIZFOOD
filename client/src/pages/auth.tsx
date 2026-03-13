import { useState, useEffect } from 'react';
import { useAuth, Role } from '@/hooks/use-auth';
import { useLocation, useSearch } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, UserCheck, AlertTriangle } from 'lucide-react';
import { WizfoodLogo } from '@/components/wizfood-logo';

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('B2C');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { login, register } = useAuth();
  const [, setLocation] = useLocation();
  const searchString = useSearch();

  const params = new URLSearchParams(searchString);
  const inviteToken = params.get('invite');

  const [inviteInfo, setInviteInfo] = useState<{
    valid: boolean; nutritionistName?: string; nutritionistLogoUrl?: string;
    clientName?: string; clientEmail?: string; country?: string; reason?: string;
  } | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);

  useEffect(() => {
    if (inviteToken) {
      setIsLogin(false);
      setRole('B2C');
      setInviteLoading(true);
      fetch(`/api/invitations/validate/${inviteToken}`)
        .then(r => r.json())
        .then(data => {
          setInviteInfo(data);
          if (data.clientName) setName(data.clientName);
          if (data.clientEmail) setEmail(data.clientEmail);
        })
        .catch(() => setInviteInfo({ valid: false, reason: 'error' }))
        .finally(() => setInviteLoading(false));
    }
  }, [inviteToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let result: string | null;
      if (isLogin) {
        result = await login(email, password);
      } else {
        result = await register(email, name, password, role, inviteToken || undefined);
      }
      if (result) {
        setError(result);
      } else {
        setLocation('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-8 animate-in fade-in zoom-in duration-500">
        <div className="text-center space-y-2">
          <div className="mb-6">
            {inviteInfo?.valid && inviteInfo.nutritionistLogoUrl ? (
              <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center overflow-hidden" data-testid="wizfood-logo-invite">
                <img src={inviteInfo.nutritionistLogoUrl} alt="Logo" className="w-full h-full object-contain" />
              </div>
            ) : (
              <WizfoodLogo size="lg" />
            )}
          </div>
          <h1 className="text-4xl font-bold tracking-tighter">Wizfood</h1>
          <p className="text-muted-foreground">Nutrición inteligente y adaptable</p>
        </div>

        {inviteToken && inviteInfo && !inviteLoading && (
          <Card className={`border ${inviteInfo.valid ? 'border-primary/30 bg-primary/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
            <CardContent className="p-4 flex items-start gap-3">
              {inviteInfo.valid ? (
                <>
                  {inviteInfo.nutritionistLogoUrl ? (
                    <img src={inviteInfo.nutritionistLogoUrl} alt="Logo" className="w-10 h-10 shrink-0 object-contain" data-testid="img-invite-logo" />
                  ) : (
                    <UserCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-primary" data-testid="text-invite-valid">Invitación de {inviteInfo.nutritionistName}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Completá tu registro para comenzar tu plan nutricional personalizado.</p>
                  </div>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-amber-300" data-testid="text-invite-invalid">Invitación no válida</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {inviteInfo.reason === 'expired' ? 'Esta invitación ha expirado.' :
                       inviteInfo.reason === 'already_used' ? 'Esta invitación ya fue utilizada.' :
                       'No se encontró esta invitación.'} Podés registrarte igualmente.
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle>{isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}</CardTitle>
            <CardDescription>
              {isLogin ? 'Ingresa para ver tu plan' : inviteToken && inviteInfo?.valid ? `Registrate con tu nutricionista` : 'Únete a la revolución nutricional'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              
              {!isLogin && !inviteToken && (
                <div className="flex gap-2 p-1 bg-muted/50 rounded-xl">
                  <Button 
                    type="button" 
                    variant={role === 'B2C' ? 'default' : 'ghost'} 
                    className={`w-full rounded-lg ${role === 'B2C' ? 'bg-primary text-primary-foreground' : ''}`}
                    onClick={() => setRole('B2C')}
                    data-testid="button-role-b2c"
                  >
                    Usuario
                  </Button>
                  <Button 
                    type="button" 
                    variant={role === 'B2B' ? 'default' : 'ghost'} 
                    className={`w-full rounded-lg ${role === 'B2B' ? 'bg-secondary text-secondary-foreground' : ''}`}
                    onClick={() => setRole('B2B')}
                    data-testid="button-role-b2b"
                  >
                    Nutricionista
                  </Button>
                </div>
              )}

              <div className="space-y-4">
                <Input
                  type="email"
                  placeholder="tu@email.com"
                  className={`h-14 bg-card border-border rounded-xl ${inviteInfo?.valid && inviteInfo.clientEmail ? 'opacity-70' : ''}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={!!(inviteInfo?.valid && inviteInfo.clientEmail)}
                  required
                  data-testid="input-email"
                />

                {!isLogin && (
                  <Input
                    type="text"
                    placeholder="Tu nombre"
                    className="h-14 bg-card border-border rounded-xl"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    data-testid="input-name"
                  />
                )}

                <Input
                  type="password"
                  placeholder="Contraseña"
                  className="h-14 bg-card border-border rounded-xl"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  data-testid="input-password"
                />
              </div>

              {error && (
                <div className="text-sm text-red-500 text-center" data-testid="text-auth-error">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-brand-hover text-primary-foreground"
                data-testid="button-submit-auth"
                disabled={submitting}
              >
                {submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  isLogin ? 'Entrar' : 'Registrarme'
                )}
              </Button>
            </form>

            {isLogin && (
              <div className="mt-4 text-center">
                <button
                  onClick={() => setLocation('/auth/forgot')}
                  className="text-sm text-muted-foreground hover:text-foreground hover:underline transition-colors"
                  data-testid="button-forgot-password"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <div className="mt-4 text-center">
              <button 
                onClick={() => { setIsLogin(!isLogin); setError(null); }}
                className="text-sm text-muted-foreground hover:text-foreground hover:underline transition-colors"
                data-testid="button-toggle-auth"
              >
                {isLogin ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
