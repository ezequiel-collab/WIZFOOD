import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Layout } from "@/components/layout";
import React, { useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { trackPageView } from "@/lib/analytics";

import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/auth";
import ForgotPassword from "@/pages/forgot-password";
import ResetPassword from "@/pages/reset-password";
import Dashboard from "@/pages/dashboard";
import TodayPage from "@/pages/today";
import InsightsPage from "@/pages/insights";
import SettingsPage from "@/pages/settings";
import Profile from "@/pages/profile";
import PlansPage from "@/pages/plans";
import RecipesPage from "@/pages/recipes";
import RecipeNew from "@/pages/recipe-new";
import RecipeEdit from "@/pages/recipe-edit";
import RecipeImport from "@/pages/recipe-import";
import IngredientsPage from "@/pages/ingredients";
import ClientsPage from "@/pages/clients";
import ClientDetail from "@/pages/client-detail";
import PlanFromTextPage from "@/pages/plan-from-text";
import CoachPlanDetail from "@/pages/coach-plan-detail";
import PlanDetail from "@/pages/plan-detail";
import CheckInsPage from "@/pages/check-ins";
import ShoppingListPage from "@/pages/shopping-list";
import B2BDashboard from "@/pages/b2b-dashboard";
import B2BTemplates from "@/pages/b2b-templates";
import B2BAlerts from "@/pages/b2b-alerts";
import B2BReports from "@/pages/b2b-reports";
import B2BChallenges from "@/pages/b2b-challenges";
import B2BReviews from "@/pages/b2b-reviews";
import B2BAgenda from "@/pages/b2b-agenda";
import B2BInvitations from "@/pages/b2b-invitations";
import FridgeScanPage from "@/pages/fridge-scan";
import MealPhotoPage from "@/pages/meal-photo";
import TrainingPage from "@/pages/training";
import AdminPanel from "@/pages/admin";


function BlockedScreen() {
  const { user, logout } = useAuth();
  const handleLogout = () => {
    logout();
    window.location.href = '/auth';
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6" data-testid="blocked-screen">
      <div className="bg-card border border-border rounded-xl p-8 max-w-md w-full text-center space-y-5">
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-amber-500" />
          </div>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground" data-testid="text-blocked-title">
            Acceso en espera de validación
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="text-blocked-message">
            Tu período de prueba finalizó. Un nutricionista debe validar tu cuenta para continuar.
          </p>
        </div>
        {user?.coachId && (
          <p className="text-sm text-muted-foreground bg-muted rounded-lg px-4 py-3" data-testid="text-blocked-coach-info">
            Contactá a tu nutricionista para solicitar la validación de tu cuenta.
          </p>
        )}
        <button
          onClick={handleLogout}
          className="w-full px-4 py-2.5 bg-muted hover:bg-muted/80 text-foreground rounded-xl text-sm font-medium transition-colors"
          data-testid="button-blocked-logout"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

function B2BPendingScreen() {
  const { logout } = useAuth();
  const handleLogout = () => {
    logout();
    window.location.href = '/auth';
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6" data-testid="b2b-pending-screen">
      <div className="bg-card border border-border rounded-xl p-8 max-w-md w-full text-center space-y-5">
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-primary" />
          </div>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground" data-testid="text-b2b-pending-title">
            Cuenta pendiente de aprobación
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="text-b2b-pending-message">
            Tu cuenta de nutricionista está siendo revisada por un administrador. Recibirás acceso una vez que sea aprobada.
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full px-4 py-2.5 bg-muted hover:bg-muted/80 text-foreground rounded-xl text-sm font-medium transition-colors"
          data-testid="button-b2b-pending-logout"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

// Protected Route Component
function ProtectedRoute({ component: Component, ...rest }: any) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return <div className="min-h-screen flex items-center justify-center">Cargando...</div>;
  if (!user) return <Redirect to="/auth" />;
  
  return <Component {...rest} />;
}

function B2CHome() {
  return <TodayPage />;
}

function B2BHome() {
  return <B2BDashboard />;
}

function HomeRouter() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') return <Redirect to="/admin" />;
  if (user?.role === 'B2B') return <B2BHome />;
  return <B2CHome />;
}

function Router() {
  const { user, isLoading, updateProfile } = useAuth();
  const [location] = useLocation();

  useEffect(() => {
    trackPageView(location);
  }, [location]);

  useEffect(() => {
    const handleAccessExpired = () => {
      if (user && user.role === 'B2C') {
        updateProfile({ accessExpired: true });
      }
    };
    window.addEventListener('access-expired', handleAccessExpired);
    return () => window.removeEventListener('access-expired', handleAccessExpired);
  }, [user, updateProfile]);

  if (isLoading) return null;

  if (user && user.role === 'B2C' && user.accessExpired) {
    return <BlockedScreen />;
  }

  if (user && user.role === 'B2B' && user.adminVerified === false) {
    return <B2BPendingScreen />;
  }

  return (
    <Layout>
      <Switch>
        <Route path="/auth/forgot">
          {user ? <Redirect to="/" /> : <ForgotPassword />}
        </Route>
        <Route path="/auth/reset">
          {user ? <Redirect to="/" /> : <ResetPassword />}
        </Route>
        <Route path="/auth">
          {user ? <Redirect to="/" /> : <AuthPage />}
        </Route>
        
        <Route path="/">
          <ProtectedRoute component={HomeRouter} />
        </Route>

        <Route path="/profile">
          <ProtectedRoute component={Profile} />
        </Route>

        <Route path="/insights">
          <ProtectedRoute component={InsightsPage} />
        </Route>

        <Route path="/settings">
          <ProtectedRoute component={SettingsPage} />
        </Route>

        <Route path="/clients">
          <ProtectedRoute component={ClientsPage} />
        </Route>
        <Route path="/clients/:id">
          <ProtectedRoute component={ClientDetail} />
        </Route>
        <Route path="/clients/:clientId/plan-from-text">
          <ProtectedRoute component={PlanFromTextPage} />
        </Route>
        <Route path="/templates">
          <ProtectedRoute component={B2BTemplates} />
        </Route>
        <Route path="/alerts">
          <ProtectedRoute component={B2BAlerts} />
        </Route>
        <Route path="/reports">
          <ProtectedRoute component={B2BReports} />
        </Route>
        <Route path="/reports/:clientId">
          <ProtectedRoute component={B2BReports} />
        </Route>
        <Route path="/b2b/agenda">
          <ProtectedRoute component={B2BAgenda} />
        </Route>
        <Route path="/b2b/challenges">
          <ProtectedRoute component={B2BChallenges} />
        </Route>
        <Route path="/b2b/reviews">
          <ProtectedRoute component={B2BReviews} />
        </Route>
        <Route path="/b2b/invitations">
          <ProtectedRoute component={B2BInvitations} />
        </Route>
        <Route path="/b2b/plans/:id">
          <ProtectedRoute component={CoachPlanDetail} />
        </Route>
        <Route path="/shopping-list">
          <ProtectedRoute component={ShoppingListPage} />
        </Route>
        <Route path="/plans/:planId/shopping-list">
          <ProtectedRoute component={ShoppingListPage} />
        </Route>
        <Route path="/plans/:id">
          <ProtectedRoute component={PlanDetail} />
        </Route>
        <Route path="/plans">
          <ProtectedRoute component={PlansPage} />
        </Route>
        <Route path="/check-ins">
          <ProtectedRoute component={CheckInsPage} />
        </Route>
        <Route path="/recipes">
          <ProtectedRoute component={RecipesPage} />
        </Route>
        <Route path="/recipes/new">
          <ProtectedRoute component={RecipeNew} />
        </Route>
        <Route path="/recipes/import">
          <ProtectedRoute component={RecipeImport} />
        </Route>
        <Route path="/recipes/:id/edit">
          <ProtectedRoute component={RecipeEdit} />
        </Route>
        <Route path="/ingredients">
          <ProtectedRoute component={IngredientsPage} />
        </Route>

        <Route path="/fridge-scan">
          <ProtectedRoute component={FridgeScanPage} />
        </Route>
        <Route path="/meal-photo">
          <ProtectedRoute component={MealPhotoPage} />
        </Route>
        <Route path="/training">
          <ProtectedRoute component={TrainingPage} />
        </Route>

        <Route path="/admin">
          <ProtectedRoute component={AdminPanel} />
        </Route>

        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    import('./lib/analytics').then(({ captureError }) => {
      captureError(error, { componentStack: errorInfo.componentStack || '' });
    }).catch(() => {});
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6" data-testid="error-boundary-fallback">
          <div className="bg-card border border-border rounded-xl p-8 max-w-md w-full text-center space-y-4">
            <h2 className="text-lg font-semibold text-foreground">Algo salió mal</h2>
            <p className="text-sm text-muted-foreground">
              Ocurrió un error inesperado. Podés recargar la página o volver al inicio.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.href = '/';
                }}
                data-testid="button-reload"
              >
                Volver al inicio
              </button>
              <button
                className="px-4 py-2 bg-muted text-muted-foreground rounded-xl text-sm font-medium"
                onClick={() => {
                  localStorage.removeItem('wizfood_token');
                  window.location.href = '/auth';
                }}
                data-testid="button-logout-error"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <AuthProvider>
            <Router />
          </AuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
