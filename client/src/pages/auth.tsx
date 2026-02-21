import { useState } from 'react';
import { useAuth, Role } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Loader2 } from 'lucide-react';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let result: string | null;
      if (isLogin) {
        result = await login(email, password);
      } else {
        result = await register(email, name, password, role);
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
          <div className="w-16 h-16 bg-primary/20 text-primary rounded-2xl mx-auto flex items-center justify-center mb-6 neon-glow">
            <Activity size={32} />
          </div>
          <h1 className="text-4xl font-bold tracking-tighter">Wizfood</h1>
          <p className="text-muted-foreground">Nutrición inteligente y adaptable</p>
        </div>

        <Card className="glass-card border-none">
          <CardHeader>
            <CardTitle>{isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}</CardTitle>
            <CardDescription>
              {isLogin ? 'Ingresa para ver tu plan' : 'Únete a la revolución nutricional'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              
              {!isLogin && (
                <div className="flex gap-2 p-1 bg-muted/50 rounded-xl">
                  <Button 
                    type="button" 
                    variant={role === 'B2C' ? 'default' : 'ghost'} 
                    className={`w-full rounded-lg ${role === 'B2C' ? 'bg-primary text-primary-foreground neon-glow' : ''}`}
                    onClick={() => setRole('B2C')}
                    data-testid="button-role-b2c"
                  >
                    Usuario
                  </Button>
                  <Button 
                    type="button" 
                    variant={role === 'B2B' ? 'default' : 'ghost'} 
                    className={`w-full rounded-lg ${role === 'B2B' ? 'bg-secondary text-secondary-foreground violet-glow' : ''}`}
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
                  className="h-14 bg-background/50 border-white/10 rounded-xl"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  data-testid="input-email"
                />

                {!isLogin && (
                  <Input
                    type="text"
                    placeholder="Tu nombre"
                    className="h-14 bg-background/50 border-white/10 rounded-xl"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    data-testid="input-name"
                  />
                )}

                <Input
                  type="password"
                  placeholder="Contraseña"
                  className="h-14 bg-background/50 border-white/10 rounded-xl"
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
                className="w-full h-14 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(163,230,53,0.4)]"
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
                  className="text-sm text-secondary hover:text-secondary/80 transition-colors"
                  data-testid="button-forgot-password"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <div className="mt-4 text-center">
              <button 
                onClick={() => { setIsLogin(!isLogin); setError(null); }}
                className="text-sm text-muted-foreground hover:text-primary transition-colors"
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
