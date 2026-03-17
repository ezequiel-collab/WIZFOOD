import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Link, useLocation } from 'wouter';
import { Home, Utensils, User as UserIcon, CalendarDays, Users, LogOut, Scale, BarChart3, Settings, Bell, FileText, MoreHorizontal, Trophy, ClipboardCheck, Clock, CalendarClock, UserPlus, Dumbbell } from 'lucide-react';
import { WizfoodLogo } from '@/components/wizfood-logo';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { InstallPrompt } from '@/components/install-prompt';

function formatRemaining(ms: number): string {
  if (ms <= 0) return '0h 0m';
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

function NutritionistLogo({ url, name }: { url: string; name?: string | null }) {
  const [error, setError] = useState(false);

  if (error) {
    return <WizfoodLogo size="sm" />;
  }

  return (
    <img
      src={url}
      alt={name || 'Nutricionista'}
      className="h-[200px] w-auto max-w-[280px] object-contain"
      style={{ filter: 'none', mixBlendMode: 'normal' }}
      onError={() => setError(true)}
      data-testid="img-nutritionist-logo"
    />
  );
}

const B2B_MORE_ITEMS = [
  { icon: CalendarClock, label: 'Agenda', href: '/b2b/agenda' },
  { icon: UserPlus, label: 'Invitaciones', href: '/b2b/invitations' },
  { icon: FileText, label: 'Plantillas', href: '/templates' },
  { icon: Bell, label: 'Alertas', href: '/alerts' },
  { icon: BarChart3, label: 'Reportes', href: '/reports' },
  { icon: Trophy, label: 'Retos', href: '/b2b/challenges' },
  { icon: ClipboardCheck, label: 'Revisiones', href: '/b2b/reviews' },
  { icon: Settings, label: 'Ajustes', href: '/settings' },
];

const B2B_SIDEBAR_ITEMS = [
  { icon: Home, label: 'Panel', href: '/' },
  { icon: Users, label: 'Clientes', href: '/clients' },
  { icon: Utensils, label: 'Recetas', href: '/recipes' },
  { icon: CalendarClock, label: 'Agenda', href: '/b2b/agenda' },
  { icon: UserPlus, label: 'Invitaciones', href: '/b2b/invitations' },
  { icon: FileText, label: 'Plantillas', href: '/templates' },
  { icon: Bell, label: 'Alertas', href: '/alerts' },
  { icon: BarChart3, label: 'Reportes', href: '/reports' },
  { icon: Trophy, label: 'Retos', href: '/b2b/challenges' },
  { icon: ClipboardCheck, label: 'Revisiones', href: '/b2b/reviews' },
  { icon: Settings, label: 'Ajustes', href: '/settings' },
  { icon: UserIcon, label: 'Perfil', href: '/profile' },
];

const ADMIN_SIDEBAR_ITEMS = [
  { icon: Home, label: 'Admin', href: '/admin' },
  { icon: Utensils, label: 'Recetas', href: '/recipes' },
  { icon: FileText, label: 'Plantillas', href: '/templates' },
  { icon: UserIcon, label: 'Perfil', href: '/profile' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const [showMenu, setShowMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const isB2CUnverified = user?.role === 'B2C' && user?.staffVerified === false && user?.trialDeadline && !user?.accessExpired;
    if (!isB2CUnverified) return;
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, [user]);

  const [alertsCount, setAlertsCount] = useState(0);

  useEffect(() => {
    if (user?.role !== 'B2B') return;
    const fetchCount = async () => {
      try {
        const res = await apiRequest('GET', '/api/b2b/notifications/count');
        const data = await res.json();
        setReviewCount(data.count || 0);
        setAlertsCount(data.alertsCount || 0);
      } catch {}
    };
    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogout = () => {
    logout();
    setShowMenu(false);
    toast({
      title: 'Sesión cerrada',
      description: 'Has cerrado sesión correctamente.',
    });
    setLocation('/auth');
  };

  if (!user) return <>{children}</>;

  const isAdmin = user.role === 'ADMIN';
  const isB2B = user.role === 'B2B';
  const isPro = isAdmin || isB2B;
  const hasNutritionistLogo = user.role === 'B2C' && !!user.nutritionistLogoUrl;

  const navItems = isAdmin ? [
    { icon: Home, label: 'Admin', href: '/admin' },
    { icon: Utensils, label: 'Recetas', href: '/recipes' },
    { icon: FileText, label: 'Plantillas', href: '/templates' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ] : isB2B ? [
    { icon: Home, label: 'Panel', href: '/' },
    { icon: Users, label: 'Clientes', href: '/clients' },
    { icon: Utensils, label: 'Recetas', href: '/recipes' },
    { icon: MoreHorizontal, label: 'Más', href: '__more__' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ] : [
    { icon: Home, label: 'Hoy', href: '/' },
    { icon: CalendarDays, label: 'Planes', href: '/plans' },
    { icon: BarChart3, label: 'Progreso', href: '/insights' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
    { icon: Dumbbell, label: 'Entrena', href: '/training' },
  ];

  const isMoreActive = isB2B && B2B_MORE_ITEMS.some(m => location === m.href || location.startsWith(m.href));

  const showTrialBanner = user?.role === 'B2C' && user?.staffVerified === false && !!user?.trialDeadline && !user?.accessExpired;
  const trialRemaining = showTrialBanner ? (new Date(user!.trialDeadline!).getTime() - now) : 0;

  const sidebarItems = isAdmin ? ADMIN_SIDEBAR_ITEMS : isB2B ? B2B_SIDEBAR_ITEMS : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {showTrialBanner && trialRemaining > 0 && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 flex items-center justify-center gap-2 text-sm text-amber-600 dark:text-amber-400" data-testid="banner-trial">
          <Clock size={14} />
          <span data-testid="text-trial-remaining">Acceso temporal: te quedan {formatRemaining(trialRemaining)}</span>
        </div>
      )}

      <header className={`sticky top-0 z-50 bg-secondary/95 backdrop-blur-sm border-b border-border px-6 flex justify-between items-center ${hasNutritionistLogo ? 'py-2' : 'py-3'}`}>
        {hasNutritionistLogo ? (
          <div className="pl-10">
            <NutritionistLogo url={user.nutritionistLogoUrl!} name={user.nutritionistName} />
          </div>
        ) : (
          <div className="font-bold text-xl tracking-tight flex items-center gap-2.5">
            <WizfoodLogo size="sm" />
            {isB2B && <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded-full font-semibold">PRO</span>}
            {isAdmin && <span className="text-[10px] bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded-full font-semibold">ADMIN</span>}
          </div>
        )}
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-semibold text-sm border border-border transition-colors hover:bg-accent"
            data-testid="button-avatar-menu"
          >
            {user.name?.charAt(0).toUpperCase() || 'U'}
          </button>
          {showMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 top-12 z-50 w-48 bg-card rounded-xl border border-border shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-border">
                  <p className="text-sm font-semibold truncate">{user.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
                {isB2B && (
                  <button
                    onClick={() => { setShowMenu(false); setLocation('/recipes'); }}
                    className="w-full px-4 py-3 flex items-center gap-2 text-sm text-foreground hover:bg-muted transition-colors border-b border-border"
                    data-testid="button-manage-recipes"
                  >
                    <Utensils size={16} />
                    Administrar recetas
                  </button>
                )}
                {isB2B && (
                  <button
                    onClick={() => { setShowMenu(false); setLocation('/settings'); }}
                    className="w-full px-4 py-3 flex items-center gap-2 text-sm text-foreground hover:bg-muted transition-colors border-b border-border"
                    data-testid="button-settings-menu"
                  >
                    <Settings size={16} />
                    Ajustes
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full px-4 py-3 flex items-center gap-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                  data-testid="button-logout-header"
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <div className={isPro ? 'flex' : ''}>
        {isPro && (
          <aside className="hidden lg:flex flex-col w-56 shrink-0 border-r border-border bg-secondary/50 sticky top-[57px] h-[calc(100vh-57px)] overflow-y-auto" data-testid="sidebar-pro">
            <nav className="flex flex-col gap-0.5 p-3 flex-1">
              {sidebarItems.map((item) => {
                const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
                const badgeCount = item.href === '/alerts' ? alertsCount : item.href === '/b2b/reviews' ? reviewCount : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                    data-testid={`sidebar-${item.label.toLowerCase()}`}
                  >
                    <item.icon size={18} strokeWidth={isActive ? 2.5 : 1.8} />
                    <span className="flex-1">{item.label}</span>
                    {badgeCount > 0 && (
                      <span className="min-w-[20px] h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-border">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
                data-testid="sidebar-logout"
              >
                <LogOut size={18} />
                Cerrar sesión
              </button>
            </div>
          </aside>
        )}

        <main className={cn(
          "flex-1 min-w-0",
          isPro
            ? "p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8"
            : "p-4 sm:p-6 max-w-md mx-auto pb-20"
        )}>
          {children}
        </main>
      </div>

      {showMoreMenu && isB2B && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setShowMoreMenu(false)} />
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-56 bg-card rounded-xl border border-border shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-200 overflow-hidden lg:hidden">
            {B2B_MORE_ITEMS.map((item) => {
              const active = location === item.href || location.startsWith(item.href);
              const badgeCount = item.href === '/alerts' ? alertsCount : 0;
              return (
                <button
                  key={item.href}
                  onClick={() => { setShowMoreMenu(false); setLocation(item.href); }}
                  className={cn(
                    "w-full px-4 py-3.5 flex items-center gap-3 text-sm transition-colors border-b border-border last:border-b-0",
                    active ? "text-primary bg-primary/10" : "text-foreground hover:bg-muted"
                  )}
                  data-testid={`button-more-${item.label.toLowerCase()}`}
                >
                  <div className="relative">
                    <item.icon size={18} />
                    {badgeCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-0.5" data-testid="badge-alerts-count">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </div>
                  {item.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      <nav className={cn(
        "fixed bottom-0 left-0 right-0 bg-secondary/95 backdrop-blur-sm border-t border-border safe-area-bottom z-30",
        isPro ? "lg:hidden" : ""
      )}>
        <div className={cn(
          "flex justify-around items-center h-[72px] px-4",
          isPro ? "" : "max-w-md mx-auto"
        )}>
          {navItems.map((item) => {
            if (item.href === '__more__') {
              return (
                <button
                  key="more"
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className={cn(
                    "flex flex-col items-center justify-center w-14 gap-0.5 transition-colors duration-200",
                    isMoreActive || showMoreMenu ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid="button-nav-more"
                >
                  <div className={cn(
                    "p-1.5 rounded-xl transition-colors duration-200 relative",
                    isMoreActive || showMoreMenu ? "bg-primary/10" : ""
                  )}>
                    <MoreHorizontal className="w-5 h-5" strokeWidth={isMoreActive || showMoreMenu ? 2.5 : 1.8} />
                    {reviewCount > 0 && (
                      <span
                        className="absolute -top-1 -right-1 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-0.5"
                        data-testid="badge-review-count"
                      >
                        {reviewCount > 99 ? '99+' : reviewCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium">Más</span>
                </button>
              );
            }
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className={cn(
                "flex flex-col items-center justify-center w-14 gap-0.5 transition-colors duration-200",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )} onClick={() => setShowMoreMenu(false)}>
                <div className={cn(
                  "p-1.5 rounded-xl transition-colors duration-200",
                  isActive ? "bg-primary/10" : ""
                )}>
                  <item.icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 1.8} />
                </div>
                <span className="text-[10px] font-medium">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
      <InstallPrompt />
    </div>
  );
}
