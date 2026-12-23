import Payments from "@/pages/admin/Payments";
import { lazy, Suspense, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { CheckoutMount } from "@/components/billing/CheckoutMount";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { useContractNotifications } from "@/hooks/useContractNotifications";
import { PushNotificationPrompt } from "@/components/PushNotificationPrompt";
import { captureUtmParams } from "@/lib/utmTracker";
import { TenantProvider, useTenant } from "@/contexts/TenantContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { supabase } from "@/integrations/supabase/client";
import { FirstAccessPassword } from "@/components/onboarding/FirstAccessPassword";
import LegalAcceptanceGate from "@/components/legal/LegalAcceptanceGate";
import { PageSkeleton } from "@/components/kit";
import AppUpdateNotifier from "@/components/pwa/AppUpdateNotifier";
import ScrollToTop from "@/components/ScrollToTop";
import { APP_ORIGIN, SITE_ORIGIN, crossTo, hostKind } from "@/lib/hosts";
import { hasSignupPending, trackSignupComplete } from "@/lib/metaPixel";

const Dashboard = lazy(() => import("@/pages/Dashboard"));
import { SEO_LINKS } from "@/pages/seo/slugs";
const Landing = lazy(() => import("@/pages/landing/Landing"));
const MarketingTags = lazy(() => import("@/components/MarketingTags"));
const Clients = lazy(() => import("@/pages/Clients"));
const Contracts = lazy(() => import("@/pages/Contracts"));
const Financial = lazy(() => import("@/pages/Financial"));
const Advisor = lazy(() => import("@/pages/Advisor"));
const Agenda = lazy(() => import("@/pages/Agenda"));
const Reports = lazy(() => import("@/pages/Reports"));
const Settings = lazy(() => import("@/pages/Settings"));
const Visits = lazy(() => import("@/pages/Visits"));
const Budgets = lazy(() => import("@/pages/Budgets"));
const SiteBuilder = lazy(() => import("@/pages/SiteBuilder"));
const SiteMetrics = lazy(() => import("@/pages/SiteMetrics"));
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
const AcceptInvite = lazy(() => import("@/pages/AcceptInvite"));
const AdminPanel = lazy(() => import("@/pages/AdminPanel"));
const PublicVisitBooking = lazy(() => import("@/pages/public/PublicVisitBooking"));
const Plans = lazy(() => import("@/pages/Plans"));
const SegmentPage = lazy(() => import("@/pages/landing/SegmentPage"));
const SeoPage = lazy(() => import("@/pages/seo/SeoPage"));
const GuidesHub = lazy(() => import("@/pages/seo/SeoPage").then((m) => ({ default: m.GuidesHub })));
const CitiesHub = lazy(() => import("@/pages/seo/SeoPage").then((m) => ({ default: m.CitiesHub })));
const SecurityPage = lazy(() => import("@/pages/landing/SecurityPage"));
const LegalPage = lazy(() => import("@/pages/legal/LegalPage"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const TenantPrivacy = lazy(() => import("@/pages/public/TenantPrivacy"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: "always",
      retry: (failureCount, error: any) => {
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 2;
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
      networkMode: "online",
    },
    mutations: {
      retry: 1,
    },
  },
});

if (import.meta.env.DEV) {
  queryClient.getQueryCache().subscribe((event) => {
    if (event?.type !== "updated") return;
    const query = event.query;
    if (query.state.status === "error") {
      console.error("[ReactQuery]", query.queryKey, query.state.error);
    }
  });
}

function PageLoader(_props: { label?: string }) {
  // Enquanto carrega, a tela de abertura (index.html) continua visível por cima.
  // Este bloco tem a mesma cara e só aparece se a abertura já tiver sumido (ex.: troca de empresa).
  return (
    <div data-fc-loader role="status" aria-label="Carregando" className="fixed inset-0 grid place-items-center" style={{ background: "var(--fc-bg)" }}>
      <span className="relative grid h-16 w-16 place-items-center">
        <span className="absolute -inset-6 rounded-full fc-loader-glow" />
        <img src="/brand/festcore-mark-160.png" alt="" className="relative h-16 w-16 object-contain fc-loader-mark" />
      </span>
    </div>
  );
}

/** No site (apresentação e páginas dos espaços): só o fundo, sem logo nem texto de carregamento. */
function SiteFallback() {
  return <div data-fc-loader aria-hidden className="fixed inset-0" style={{ background: "#FBFAFF" }} />;
}

function PageChunkFallback() {
  return <PageSkeleton />;
}

function SlugRedirect() {
  const slug = localStorage.getItem("tenant_slug");

  if (!slug || slug === "null" || slug === "undefined") {
    localStorage.removeItem("tenant_slug");
    // App instalado abre direto no login; visitantes do site veem a página de apresentação
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (standalone || hostKind() === "app") return <Navigate to="/auth" replace />;
    return <Landing />;
  }

  // Atalhos do app instalado (manifest "shortcuts"): /?go=agenda etc.
  const go = new URLSearchParams(window.location.search).get("go");
  const shortcuts: Record<string, string> = {
    agenda: "/agenda",
    visitas: "/visits",
    "novo-contrato": "/contracts?new=1",
  };
  return <Navigate to={`/${slug}${(go && shortcuts[go]) || "/dashboard"}`} replace />;
}

/** Endereço do sistema aberto no site principal (ou o contrário): leva para o endereço certo. */
function CrossHost({ to }: { to: "app" | "site" }) {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (to === "app") crossTo(APP_ORIGIN, pathname, search, hash);
    else crossTo(SITE_ORIGIN, pathname.replace(/^\/p\//, "/"), search, hash);
  }, [to, pathname, search, hash]);
  return <PageLoader label="Abrindo..." />;
}

/** Links antigos /p/nome-do-espaco/... no site principal viram /nome-do-espaco/... */
function LegacyPublicPath() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/p\//, "/")}${search}${hash}`} replace />;
}

/** festcore.com.br: apresentação, páginas legais e o site público de cada espaço. */
function SiteRoutes() {
  return (
    <Suspense fallback={<SiteFallback />}>
      <Suspense fallback={null}><MarketingTags /></Suspense>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/termos" element={<LegalPage kind="termos" />} />
        <Route path="/privacidade" element={<LegalPage kind="privacidade" />} />
        <Route path="/planos" element={<Plans />} />
        <Route path="/para/:segmento" element={<SegmentPage />} />
        {SEO_LINKS.map(({ slug }) => <Route key={slug} path={`/${slug}`} element={<SeoPage slug={slug} />} />)}
        <Route path="/guias" element={<GuidesHub />} />
        <Route path="/cidades" element={<CitiesHub />} />
        <Route path="/seguranca" element={<SecurityPage />} />
        {/* Sistema: vai para app.festcore.com.br */}
        {["/auth", "/cadastro", "/convite/:token", "/redefinir-senha", "/admin", "/admin/*"].map((p) => <Route key={p} path={p} element={<CrossHost to="app" />} />)}
        {/* Links antigos sem o nome do espaço continuam funcionando */}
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
        <Route path="/p/*" element={<LegacyPublicPath />} />
        {/* Site público do espaço: festcore.com.br/nome-do-espaco */}
        <Route path="/:tenantSlug" element={<EventDates />} />
        <Route path="/:tenantSlug/datas-eventos" element={<EventDates />} />
        <Route path="/:tenantSlug/agendar-visita" element={<BookVisit />} />
        <Route path="/:tenantSlug/assinar/:slug" element={<SignContract />} />
        <Route path="/:tenantSlug/orcamento/:token" element={<BudgetPublicView />} />
        <Route path="/:tenantSlug/contrato/:slug" element={<ClientContractView />} />
        <Route path="/:tenantSlug/termo-chaves" element={<KeyDeliverySign />} />
        <Route path="/:tenantSlug/visita/:slug" element={<VisitConfirmation />} />
        <Route path="/:tenantSlug/privacidade" element={<TenantPrivacy />} />
        {/* Telas do sistema abertas no site principal (ex.: retorno da Stripe, favoritos antigos) */}
        <Route path="/:tenantSlug/*" element={<CrossHost to="app" />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function NoTenantFallback() {
  // Empresa ainda não criada (ex.: confirmou o e-mail agora): conclui o cadastro no servidor
  useEffect(() => {
    let cancelled = false;
    (supabase as any).rpc("complete_signup", { p_company: null }).then(({ data }: { data: string | null }) => {
      if (!cancelled && data) {
        localStorage.setItem("tenant_slug", data);
        window.location.href = `/${data}/dashboard`;
      }
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
      <div>
        <p className="font-semibold text-foreground">Configurando sua conta...</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Se sua empresa ainda não existe, finalize o cadastro.
        </p>
        <a href="/cadastro" className="mt-3 inline-block text-sm font-semibold text-indigo-600 underline">
          Finalizar cadastro
        </a>
      </div>
    </div>
  );
}

function TenantErrorFallback({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <div>
        <p className="font-semibold text-foreground">{message}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Entre novamente ou selecione uma empresa vinculada à sua conta.
        </p>
      </div>
      <a href="/auth" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
        Ir para login
      </a>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { tenant, loading: tenantLoading, isPlatformAdmin, tenantError } = useTenant();

  const [passwordChanged, setPasswordChanged] = useState(false);

  useContractNotifications();

  if (authLoading || tenantLoading) {
    return <PageLoader />;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Primeiro acesso com senha provisória: obriga a criar a própria senha
  if (user.user_metadata?.must_change_password && !passwordChanged) {
    return <FirstAccessPassword email={user.email} onDone={() => setPasswordChanged(true)} />;
  }

  if (tenantError) {
    return <TenantErrorFallback message={tenantError} />;
  }

  if (!tenant && !isPlatformAdmin) {
    return <NoTenantFallback />;
  }

  return (
    <LegalAcceptanceGate userId={user.id} skip={isPlatformAdmin}>
      {children}
    </LegalAcceptanceGate>
  );
}

function AuthRoute() {
  const { user, loading } = useAuth();
  const [target, setTarget] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function resolveTarget() {
      if (!user) {
        setTarget(null);
        return;
      }

      setResolving(true);

      const storedSlug = localStorage.getItem("tenant_slug");
      if (storedSlug && storedSlug !== "null" && storedSlug !== "undefined") {
        if (hasSignupPending()) trackSignupComplete(user.id);
        if (!cancelled) {
          setTarget(`/${storedSlug}/dashboard`);
          setResolving(false);
        }
        return;
      }

      const { data: adminData } = await (supabase as any)
        .from("platform_admins")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (adminData) {
        if (!cancelled) {
          setTarget("/admin");
          setResolving(false);
        }
        return;
      }

      const { data: membership } = await (supabase as any)
        .from("tenant_members")
        .select("tenant_id, tenants(slug)")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

      let tenantSlug = (membership as any)?.tenants?.slug;
      if (!tenantSlug) {
        // Cadastro feito com confirmação de e-mail: cria a empresa pendente agora
        const { data: createdSlug } = await (supabase as any).rpc("complete_signup", { p_company: null });
        if (createdSlug) tenantSlug = createdSlug;
      }
      if (tenantSlug && hasSignupPending()) trackSignupComplete(user.id);
      if (tenantSlug) {
        localStorage.setItem("tenant_slug", tenantSlug);
      }

      if (!cancelled) {
        setTarget(tenantSlug ? `/${tenantSlug}/dashboard` : "/cadastro");
        setResolving(false);
      }
    }

    resolveTarget();

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading || resolving) {
    return <PageLoader label="Carregando..." />;
  }

  if (user && target) {
    return <Navigate to={target} replace />;
  }

  return <Auth />;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <TenantProvider>
      <ProtectedRoute>{children}</ProtectedRoute>
    </TenantProvider>
  );
}

function PrivateTenantShell() {
  return (
    <TenantProvider>
      <ProtectedRoute>
        <ErrorBoundary>
          <Layout>
            <Suspense fallback={<PageChunkFallback />}>
              <Outlet />
            </Suspense>
          </Layout>
        </ErrorBoundary>
        <PushNotificationPrompt />
      </ProtectedRoute>
    </TenantProvider>
  );
}

function AppRoutes() {
  const kind = hostKind();
  if (kind === "site") return <SiteRoutes />;
  const onApp = kind === "app";
  return (
    <Suspense fallback={<PageLoader label="Carregando módulo..." />}>
      {/* Aviso de cookies e Pixel: só aparece na tela de cadastro (destino dos anúncios). */}
      <Suspense fallback={null}><MarketingTags /></Suspense>
      <Routes>
        <Route path="/" element={<SlugRedirect />} />
        <Route path="/auth" element={<AuthRoute />} />
        <Route path="/cadastro" element={<RegisterCompany />} />
        <Route path="/convite/:token" element={<AcceptInvite />} />
        <Route path="/redefinir-senha" element={<ResetPassword />} />
        <Route path="/termos" element={<LegalPage kind="termos" />} />
        <Route path="/privacidade" element={<LegalPage kind="privacidade" />} />
        <Route path="/planos" element={<Plans />} />
        <Route path="/para/:segmento" element={<SegmentPage />} />
        {SEO_LINKS.map(({ slug }) => <Route key={slug} path={`/${slug}`} element={<SeoPage slug={slug} />} />)}
        <Route path="/guias" element={<GuidesHub />} />
        <Route path="/cidades" element={<CitiesHub />} />
        <Route path="/seguranca" element={<SecurityPage />} />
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

        {onApp && <Route path="/p/*" element={<CrossHost to="site" />} />}
        {!onApp && (
          <>
            <Route path="/p/:tenantSlug" element={<EventDates />} />
            <Route path="/p/:tenantSlug/assinar/:slug" element={<SignContract />} />
            <Route path="/p/:tenantSlug/agendar-visita" element={<BookVisit />} />
            <Route path="/p/:tenantSlug/datas-eventos" element={<EventDates />} />
            <Route path="/p/:tenantSlug/orcamento/:token" element={<BudgetPublicView />} />
            <Route path="/p/:tenantSlug/contrato/:slug" element={<ClientContractView />} />
            <Route path="/p/:tenantSlug/termo-chaves" element={<KeyDeliverySign />} />
            <Route path="/p/:tenantSlug/visita/:slug" element={<VisitConfirmation />} />
            <Route path="/p/:tenantSlug/privacidade" element={<TenantPrivacy />} />
            <Route path="/p/:tenantSlug/*" element={<PublicVisitBooking />} />
          </>
        )}

        <Route path="/admin" element={<AdminRoute><AdminPanel /></AdminRoute>} />
        <Route path="/admin/payments" element={<AdminRoute><Payments /></AdminRoute>} />

        <Route path="/:slug" element={<PrivateTenantShell />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="clients" element={<Clients />} />
          <Route path="contracts" element={<Contracts />} />
          <Route path="financial" element={<Financial />} />
          <Route path="financial-ai" element={<Advisor />} />
          <Route path="consultor" element={<Advisor />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="reports" element={<Reports />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="visits" element={<Visits />} />
          <Route path="site" element={<SiteBuilder />} />
          <Route path="site-metrics" element={<SiteMetrics />} />
          <Route path="marketing" element={<Navigate to="../dashboard" replace />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

const App = () => {
  useEffect(() => {
    captureUtmParams();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <CheckoutMount />
          <Sonner />
          <AppUpdateNotifier />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <ScrollToTop />
            <AppRoutes />
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
  );
};

export default App;
