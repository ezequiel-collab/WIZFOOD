import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Layout } from "@/components/layout";
import React from "react";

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
import ClientsPage from "@/pages/clients";
import ClientDetail from "@/pages/client-detail";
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
import FridgeScanPage from "@/pages/fridge-scan";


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
  if (user?.role === 'B2B') return <B2BHome />;
  return <B2CHome />;
}

function Router() {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;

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
        <Route path="/b2b/challenges">
          <ProtectedRoute component={B2BChallenges} />
        </Route>
        <Route path="/b2b/reviews">
          <ProtectedRoute component={B2BReviews} />
        </Route>
        <Route path="/b2b/plans/:id">
          <ProtectedRoute component={CoachPlanDetail} />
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

        <Route path="/fridge-scan">
          <ProtectedRoute component={FridgeScanPage} />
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

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6" data-testid="error-boundary-fallback">
          <div className="bg-card border border-border rounded-xl p-8 max-w-md w-full text-center space-y-4">
            <h2 className="text-lg font-semibold text-foreground">Algo salió mal</h2>
            <p className="text-sm text-muted-foreground">
              Ocurrió un error inesperado. Por favor recarga la página.
            </p>
            <p className="text-xs text-muted-foreground/60 font-mono break-all">
              {this.state.error?.message}
            </p>
            <button
              className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = '/';
              }}
              data-testid="button-reload"
            >
              Recargar
            </button>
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
