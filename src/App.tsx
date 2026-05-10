import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { useContractNotifications } from "@/hooks/useContractNotifications";
import { PushNotificationPrompt } from "@/components/PushNotificationPrompt";
import { captureUtmParams } from "@/lib/utmTracker";
import { TenantProvider, useTenant } from "@/contexts/TenantContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";

// Lazy-loaded pages
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Clients = lazy(() => import("@/pages/Clients"));
const Contracts = lazy(() => import("@/pages/Contracts"));
const Financial = lazy(() => import("@/pages/Financial"));
const FinancialAI = lazy(() => import("@/pages/FinancialAI"));
const Agenda = lazy(() => import("@/pages/Agenda"));
const Reports = lazy(() => import("@/pages/Reports"));
const Settings = lazy(() => import("@/pages/Settings"));
const Visits = lazy(() => import("@/pages/Visits"));
const Budgets = lazy(() => import("@/pages/Budgets"));
const Marketing = lazy(() => import("@/pages/Marketing"));
const SignContract = lazy(() => import("@/pages/SignContract"));
const BookVisit = lazy(() => import("@/pages/BookVisit"));
const EventDates = lazy(() => import("@/pages/EventDates"));
const BudgetPublicView = lazy(() => import("@/pages/BudgetPublicView"));
const PaymentSuccess = lazy(() => import("@/pages/PaymentSuccess"));
const PaymentPending = lazy(() => import("@/pages/PaymentPending"));
const PaymentFailure = lazy(() => import("@/pages/PaymentFailure"));
const ClientContractView = lazy(() => import("@/pages/ClientContractView"));
const KeyDeliverySign = lazy(() => import("@/pages/KeyDeliverySign"));
const VisitConfirmation = lazy(() => import("@/pages/VisitConfirmation"));
const Auth = lazy(() => import("@/pages/Auth"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const RegisterCompany = lazy(() => import("@/pages/RegisterCompany"));
const AdminPanel = lazy(() => import("@/pages/AdminPanel"));
const PublicVisitBooking = lazy(() => import("@/pages/public/PublicVisitBooking"));
const Plans = lazy(() => import("@/pages/Plans"));

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
}

const queryClient = new QueryClient({
  
  defaultOptions: {
    queries: {

      // Cache por 5 minutos
      staleTime: 1000 * 60 * 5,

      // Garbage collection em 30 minutos
      gcTime: 1000 * 60 * 30,

      // NÃO recarrega ao trocar aba
      refetchOnWindowFocus: false,

      // NÃO recarrega ao reconectar internet
      refetchOnReconnect: true,

      // Sempre valida cache ao montar
      refetchOnMount: "always",

      // Evita retry infinito visual
      retry: (failureCount, error: any) => {

  // Não tentar novamente erros 4xx
  if (
    error?.status >= 400 &&
    error?.status < 500
  ) {
    return false;
  }

  // Máximo 2 tentativas
  return failureCount < 2;
},

retryDelay: (attempt) =>
  Math.min(1000 * 2 ** attempt, 5000),

      // Timeout real
      networkMode: "online",
    },

    mutations: {
      retry: 1,
    },
  },
});

if (import.meta.env.DEV) {

  queryClient.getQueryCache().subscribe((event) => {

    if (event?.type === 'updated') {

      const query = event.query;

      if (query.state.status === 'error') {

        console.error(
          '[ReactQuery]',
          query.queryKey,
          query.state.error
        );
      }
    }

  });

}

/** Redirect /p/:tenantSlug (no sub-path) to the booking page */
function PublicTenantRedirect() {
  const { tenantSlug } = useParams<{ tenantSlug: string }>();
  return <Navigate to={`/p/${tenantSlug}/agendar-visita`} replace />;
}

function NoTenantFallback() {
  // User is authenticated but has no company linked yet → prompt to complete signup
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 text-center gap-4">
      <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      <div>
        <p className="font-semibold text-foreground">Configurando sua conta...</p>
        <p className="text-sm text-muted-foreground mt-1">Se demorar mais de 10s, <a href="/cadastro" className="underline text-indigo-600">clique aqui</a> para finalizar o cadastro.</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { tenant, loading: tenantLoading, isPlatformAdmin } = useTenant();

  // Push notifications only when authenticated
  useContractNotifications();

  // Still resolving session — show skeleton, not blank
  if (authLoading || tenantLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground font-medium">Carregando...</p>
        </div>
      </div>
    );
  }

  // Definitively no session → login page
  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Authenticated but no tenant yet — show info, don't auto-redirect to /cadastro
  // (avoids false-positive redirect when loadTenant timed out temporarily)
  if (!tenant && !isPlatformAdmin) {
    return <NoTenantFallback />;
  }

  return <>{children}</>;
}

function AuthRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <Auth />;
}

const App = () => {
  useEffect(() => { captureUtmParams(); }, []);
  return (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TenantProvider>
          <Suspense
  fallback={
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />

        <p className="text-sm text-muted-foreground font-medium">
          Carregando módulo...
        </p>
      </div>
    </div>
  }
>
            <Routes>
              <Route path="/auth" element={<AuthRoute />} />
              <Route path="/cadastro" element={<RegisterCompany />} />
              <Route path="/planos" element={<Plans />} />
              <Route path="/sign" element={<SignContract />} />
              <Route path="/assinar/:slug" element={<SignContract />} />
              <Route path="/agendar-visita" element={<BookVisit />} />
              <Route path="/datas-eventos" element={<EventDates />} />
              <Route path="/orcamento/:token" element={<BudgetPublicView />} />
              <Route path="/pagamento/sucesso" element={<PaymentSuccess />} />
              <Route path="/pagamento/pendente" element={<PaymentPending />} />
              <Route path="/pagamento/falha" element={<PaymentFailure />} />
              <Route path="/contrato/acesso" element={<ClientContractView />} />
              <Route path="/contrato/:slug" element={<ClientContractView />} />
              <Route path="/termo-chaves" element={<KeyDeliverySign />} />
              <Route path="/visita/:slug" element={<VisitConfirmation />} />
              {/* Rotas públicas multi-tenant: /p/:tenantSlug/... */}
              {/* BUG-003: /p/:slug sem sub-path → redireciona para agendar-visita */}
              <Route path="/p/:tenantSlug" element={<PublicTenantRedirect />} />
              <Route path="/p/:tenantSlug/assinar/:slug" element={<SignContract />} />
              <Route path="/p/:tenantSlug/agendar-visita" element={<BookVisit />} />
              <Route path="/p/:tenantSlug/datas-eventos" element={<EventDates />} />
              <Route path="/p/:tenantSlug/orcamento/:token" element={<BudgetPublicView />} />
              <Route path="/p/:tenantSlug/contrato/:slug" element={<ClientContractView />} />
              <Route path="/p/:tenantSlug/termo-chaves" element={<KeyDeliverySign />} />
              <Route path="/p/:tenantSlug/visita/:slug" element={<VisitConfirmation />} />
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute>
                    <AdminPanel />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <ErrorBoundary>
                      <Layout>
                        <Suspense
  fallback={
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">
          Carregando página...
        </p>
      </div>
    </div>
  }
>
                          <Routes>
                            <Route path="/" element={<Dashboard />} />
                            <Route path="/clients" element={<Clients />} />
                            <Route path="/contracts" element={<Contracts />} />
                            <Route path="/financial" element={<Financial />} />
                            <Route path="/financial-ai" element={<FinancialAI />} />
                            <Route path="/agenda" element={<Agenda />} />
                            <Route path="/reports" element={<Reports />} />
                            <Route path="/budgets" element={<Budgets />} />
                            <Route path="/visits" element={<Visits />} />
                            <Route path="/marketing" element={<Marketing />} />
                            <Route path="/settings" element={<Settings />} />
                            <Route path="*" element={<NotFound />} />
                          </Routes>
                        </Suspense>
                      </Layout>
                    </ErrorBoundary>
                    <PushNotificationPrompt />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Suspense>
        </TenantProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  );
};

export default App;
