import { useState, useEffect } from 'react';
import { useAuth, Role } from '@/hooks/use-auth';
import { useLocation, useSearch } from 'wouter';
import { Loader2, UserCheck, AlertTriangle, CalendarDays, TrendingUp, Trophy, Eye, EyeOff, ChevronRight } from 'lucide-react';
import { WizfoodLogo } from '@/components/wizfood-logo';

const VALUE_PROPS = [
  {
    icon: CalendarDays,
    title: "Planes nutricionales personalizados",
    description: "Adaptados a tu estilo de vida y objetivos específicos."
  },
  {
    icon: TrendingUp,
    title: "Seguimiento en tiempo real",
    description: "Visualiza tu progreso y ajusta tus metas día a día."
  },
  {
    icon: Trophy,
    title: "Gamificación y logros",
    description: "Mantén la motivación con recompensas y desafíos."
  }
];

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('B2C');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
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

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((current) => (current + 1) % VALUE_PROPS.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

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
    <div className="min-h-screen bg-background flex flex-col text-foreground relative selection:bg-primary selection:text-background">
      <div className="relative flex-none h-[35vh] min-h-[280px] bg-gradient-to-b from-[#0D1210] to-background flex flex-col justify-center items-center px-6 overflow-hidden border-b border-border">
        <div className="flex items-center justify-center pt-6 pb-2">
          {inviteInfo?.valid && inviteInfo.nutritionistLogoUrl ? (
            <div className="h-14 w-auto max-w-[200px]" data-testid="wizfood-logo-invite">
              <img src={inviteInfo.nutritionistLogoUrl} alt="Logo" className="h-full w-auto object-contain" style={{ filter: 'none', mixBlendMode: 'normal' }} />
            </div>
          ) : (
            <WizfoodLogo size="hero" />
          )}
        </div>

        <div className="relative w-full max-w-md h-32 mt-2">
          {VALUE_PROPS.map((prop, index) => {
            const Icon = prop.icon;
            const isActive = index === activeIndex;
            return (
              <div
                key={index}
                className={`absolute inset-0 flex flex-col items-center text-center transition-all duration-700 ease-in-out ${
                  isActive
                    ? 'opacity-100 translate-y-0 pointer-events-auto z-10'
                    : 'opacity-0 translate-y-4 pointer-events-none z-0'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-elevated flex items-center justify-center mb-4 border border-border shadow-lg">
                  <Icon className="w-6 h-6 text-primary" />
                </div>
                <h2 className="text-lg font-semibold text-foreground mb-1">{prop.title}</h2>
                <p className="text-sm text-muted-foreground max-w-[280px] leading-relaxed">{prop.description}</p>
              </div>
            );
          })}
        </div>

        <div className="absolute bottom-6 flex gap-2">
          {VALUE_PROPS.map((_, index) => (
            <div
              key={index}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                index === activeIndex ? 'w-6 bg-primary' : 'w-1.5 bg-surface'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col px-6 py-8 sm:px-12 sm:justify-center max-w-md w-full mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-foreground mb-2">
            {isLogin ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}
          </h1>
          <p className="text-muted-foreground text-sm">
            {inviteToken && inviteInfo?.valid
              ? `Registrate con ${inviteInfo.nutritionistName || 'tu nutricionista'}`
              : 'Nutrición inteligente y adaptable'}
          </p>
        </div>

        {inviteToken && inviteInfo && !inviteLoading && (
          <div className={`mb-6 rounded-xl border p-4 flex items-start gap-3 ${inviteInfo.valid ? 'border-primary/30 bg-primary/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
            {inviteInfo.valid ? (
              <>
                {inviteInfo.nutritionistLogoUrl ? (
                  <img src={inviteInfo.nutritionistLogoUrl} alt="Logo" className="w-10 h-10 shrink-0 object-contain" style={{ filter: 'none', mixBlendMode: 'normal' }} data-testid="img-invite-logo" />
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
          </div>
        )}

        <div className="bg-secondary rounded-xl border border-border p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!isLogin && !inviteToken && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div className="flex p-1 bg-background rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setRole('B2C')}
                    className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
                      role === 'B2C'
                        ? 'bg-surface text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    data-testid="button-role-b2c"
                  >
                    Usuario
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('B2B')}
                    className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
                      role === 'B2B'
                        ? 'bg-surface text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    data-testid="button-role-b2b"
                  >
                    Nutricionista
                  </button>
                </div>
              </div>
            )}

            {!isLogin && (
              <div className="space-y-1.5 animate-in fade-in slide-in-from-top-4 duration-300">
                <label className="text-xs font-medium text-muted-foreground ml-1">Nombre completo</label>
                <input
                  type="text"
                  placeholder="Tu nombre"
                  className="w-full h-14 bg-elevated border border-border rounded-xl px-4 text-foreground placeholder:text-text-disabled focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  data-testid="input-name"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground ml-1">Correo electrónico</label>
              <input
                type="email"
                placeholder="tu@email.com"
                className={`w-full h-14 bg-elevated border border-border rounded-xl px-4 text-foreground placeholder:text-text-disabled focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all ${inviteInfo?.valid && inviteInfo.clientEmail ? 'opacity-70' : ''}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={!!(inviteInfo?.valid && inviteInfo.clientEmail)}
                required
                data-testid="input-email"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center ml-1">
                <label className="text-xs font-medium text-muted-foreground">Contraseña</label>
                {isLogin && (
                  <button
                    type="button"
                    onClick={() => setLocation('/auth/forgot')}
                    className="text-xs text-primary hover:text-brand-hover transition-colors"
                    data-testid="button-forgot-password"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="w-full h-14 bg-elevated border border-border rounded-xl pl-4 pr-12 text-foreground placeholder:text-text-disabled focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  data-testid="input-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-foreground transition-colors"
                  data-testid="button-toggle-password"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-500 text-center" data-testid="text-auth-error">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-14 mt-2 bg-primary hover:bg-brand-hover active:bg-brand-pressed text-primary-foreground font-semibold rounded-xl transition-all flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
              data-testid="button-submit-auth"
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  {isLogin ? 'Entrar' : 'Registrarme'}
                  <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-8 text-center pb-8">
          <button
            onClick={() => { setIsLogin(!isLogin); setError(null); }}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-toggle-auth"
          >
            {isLogin ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
          </button>
        </div>
      </div>
    </div>
  );
}
