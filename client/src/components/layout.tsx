import { useAuth } from '@/hooks/use-auth';
import { Link, useLocation } from 'wouter';
import { Home, Utensils, User as UserIcon, CalendarDays, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [location] = useLocation();

  if (!user) return <>{children}</>;

  const isB2B = user.role === 'B2B';

  const navItems = isB2B ? [
    { icon: Home, label: 'Inicio', href: '/' },
    { icon: Users, label: 'Clientes', href: '/clients' },
    { icon: Utensils, label: 'Recetas', href: '/recipes' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ] : [
    { icon: Home, label: 'Inicio', href: '/' },
    { icon: CalendarDays, label: 'Planes', href: '/plans' },
    { icon: Utensils, label: 'Recetas', href: '/recipes' },
    { icon: UserIcon, label: 'Perfil', href: '/profile' },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      {/* Header */}
      <header className="sticky top-0 z-50 glass-card px-6 py-4 flex justify-between items-center">
        <div className="font-bold text-2xl tracking-tighter flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
            W
          </div>
          Wizfood
          {isB2B && <span className="text-xs bg-secondary text-secondary-foreground px-2 py-1 rounded-full ml-2">PRO</span>}
        </div>
        <button
          onClick={() => {}}
          className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary font-bold border-2 border-secondary/30"
        >
          {user.name?.charAt(0).toUpperCase() || 'U'}
        </button>
      </header>

      {/* Main Content */}
      <main className="p-4 sm:p-6 max-w-md mx-auto">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 glass-card border-t border-white/5 safe-area-bottom">
        <div className="flex justify-around items-center h-20 max-w-md mx-auto px-4">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <a className={cn(
                  "flex flex-col items-center justify-center w-16 gap-1 transition-all duration-300",
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}>
                  <div className={cn(
                    "p-2 rounded-2xl transition-all duration-300",
                    isActive ? "bg-primary/10" : ""
                  )}>
                    <item.icon className="w-6 h-6" strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                  <span className="text-[10px] font-medium">{item.label}</span>
                </a>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  );
}
