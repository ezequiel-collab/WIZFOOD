import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Link, useLocation } from 'wouter';
import { Home, Utensils, User as UserIcon, CalendarDays, Users, LogOut, Scale, BarChart3, Settings, Bell, FileText, MoreHorizontal, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

const B2B_MORE_ITEMS = [
  { icon: FileText, label: 'Plantillas', href: '/templates' },
  { icon: Bell, label: 'Alertas', href: '/alerts' },
  { icon: BarChart3, label: 'Reportes', href: '/reports' },
  { icon: Trophy, label: 'Retos', href: '/b2b/challenges' },
  { icon: Settings, label: 'Ajustes', href: '/settings' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const [showMenu, setShowMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const handleLogout = () => {
    logout();
    setShowMenu(false);
    toast({
      title: 'Sesión cerrada',
      description: 'Has cerrado sesión correctamente.',
      className: 'bg-secondary/20 border-secondary/30 text-foreground',
    });
    setLocation('/auth');
  };

  if (!user) return <>{children}</>;

  const isB2B = user.role === 'B2B';

  const navItems = isB2B ? [
    { icon: Home, label: 'Panel', href: '/' },
    { icon: Users, label: 'Clientes', href: '/clients' },
    { icon: Utensils, label: 'Recetas', href: '/recipes' },
    { icon: MoreHorizontal, label: 'Más', href: '__more__' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ] : [
    { icon: Home, label: 'Hoy', href: '/' },
    { icon: BarChart3, label: 'Progreso', href: '/insights' },
    { icon: CalendarDays, label: 'Planes', href: '/plans' },
    { icon: Scale, label: 'Evolución', href: '/check-ins' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ];

  const isMoreActive = isB2B && B2B_MORE_ITEMS.some(m => location === m.href || location.startsWith(m.href));

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      <header className="sticky top-0 z-50 glass-card px-6 py-4 flex justify-between items-center">
        <div className="font-bold text-2xl tracking-tighter flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
            W
          </div>
          Wizfood
          {isB2B && <span className="text-xs bg-secondary text-secondary-foreground px-2 py-1 rounded-full ml-2">PRO</span>}
        </div>
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold border-2 border-secondary/30 transition-all hover:border-secondary/60"
            data-testid="button-avatar-menu"
          >
            {user.name?.charAt(0).toUpperCase() || 'U'}
          </button>
          {showMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 top-12 z-50 w-48 glass-card rounded-xl border border-white/10 shadow-xl animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-white/5">
                  <p className="text-sm font-semibold truncate">{user.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
                {isB2B && (
                  <button
                    onClick={() => { setShowMenu(false); setLocation('/recipes'); }}
                    className="w-full px-4 py-3 flex items-center gap-2 text-sm text-foreground hover:bg-white/5 transition-colors border-b border-white/5"
                    data-testid="button-manage-recipes"
                  >
                    <Utensils size={16} />
                    Administrar recetas
                  </button>
                )}
                {isB2B && (
                  <button
                    onClick={() => { setShowMenu(false); setLocation('/settings'); }}
                    className="w-full px-4 py-3 flex items-center gap-2 text-sm text-foreground hover:bg-white/5 transition-colors border-b border-white/5"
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

      <main className="p-4 sm:p-6 max-w-md mx-auto">
        {children}
      </main>

      {showMoreMenu && isB2B && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setShowMoreMenu(false)} />
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-56 glass-card rounded-2xl border border-white/10 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200 overflow-hidden">
            {B2B_MORE_ITEMS.map((item) => {
              const active = location === item.href || location.startsWith(item.href);
              return (
                <button
                  key={item.href}
                  onClick={() => { setShowMoreMenu(false); setLocation(item.href); }}
                  className={cn(
                    "w-full px-4 py-3.5 flex items-center gap-3 text-sm transition-colors border-b border-white/5 last:border-b-0",
                    active ? "text-primary bg-primary/10" : "text-foreground hover:bg-white/5"
                  )}
                  data-testid={`button-more-${item.label.toLowerCase()}`}
                >
                  <item.icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      <nav className="fixed bottom-0 left-0 right-0 glass-card border-t border-white/5 safe-area-bottom z-30">
        <div className="flex justify-around items-center h-20 max-w-md mx-auto px-4">
          {navItems.map((item) => {
            if (item.href === '__more__') {
              return (
                <button
                  key="more"
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className={cn(
                    "flex flex-col items-center justify-center w-16 gap-1 transition-all duration-300",
                    isMoreActive || showMoreMenu ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid="button-nav-more"
                >
                  <div className={cn(
                    "p-2 rounded-2xl transition-all duration-300",
                    isMoreActive || showMoreMenu ? "bg-primary/10" : ""
                  )}>
                    <MoreHorizontal className="w-6 h-6" strokeWidth={isMoreActive || showMoreMenu ? 2.5 : 2} />
                  </div>
                  <span className="text-[10px] font-medium">Más</span>
                </button>
              );
            }
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className={cn(
                "flex flex-col items-center justify-center w-16 gap-1 transition-all duration-300",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )} onClick={() => setShowMoreMenu(false)}>
                <div className={cn(
                  "p-2 rounded-2xl transition-all duration-300",
                  isActive ? "bg-primary/10" : ""
                )}>
                  <item.icon className="w-6 h-6" strokeWidth={isActive ? 2.5 : 2} />
                </div>
                <span className="text-[10px] font-medium">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  );
}
