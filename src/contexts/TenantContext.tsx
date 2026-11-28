import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { User } from "@supabase/supabase-js";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  logo_url?: string;
  plan_id?: string;
  plan_status: string;
  plan_expires_at?: string | null;
  billing_method?: string | null;
  stripe_subscription_id?: string | null;
  trial_ends_at?: string;
  city?: string;
  state?: string;
  settings: Record<string, any>;
  google_calendar_enabled: boolean;
  mercadopago_enabled: boolean;
  access_blocked?: boolean;
  access_blocked_reason?: string;
}

interface Plan {
  id: string;
  name: string;
  display_name: string;
  price_monthly: number;
  features: string[];
  feature_ids: string[];
  max_users: number;
  max_users_count: number;
  color?: string;
  description?: string;
}

interface TenantContextType {
  tenant: Tenant | null;
  plan: Plan | null;
  loading: boolean;
  tenantError: string | null;
  isPlatformAdmin: boolean;
  hasFeature: (feature: string) => boolean;
  isTrialing: boolean;
  trialDaysLeft: number;
  isTrialExpiringSoon: boolean;
  isAccessBlocked: boolean;
  refreshTenant: () => Promise<void>;
  /** Função da pessoa logada nesta empresa (owner, admin, member). */
  memberRole: string | null;
  /** Telas liberadas para a pessoa (null = todas). */
  memberScreens: string[] | null;
  /** A pessoa pode ver esta tela? (agenda, visitas, clientes, orcamentos, contratos, financeiro, relatorios, site, configuracoes) */
  canScreen: (screen?: string) => boolean;
}

const TenantContext = createContext<TenantContextType | null>(null);

const PUBLIC_SLUGS = new Set([
  "",
  "auth",
  "cadastro",
  "planos",
  "sign",
  "assinar",
  "agendar-visita",
  "datas-eventos",
  "orcamento",
  "pagamento",
  "contrato",
  "termo-chaves",
  "visita",
  "p",
  "admin",
]);

function normalizeSlug(value: string | undefined) {
  if (!value || value === "null" || value === "undefined") return null;
  return value;
}

function isPublicOrReservedSlug(value: string | null) {
  return !value || PUBLIC_SLUGS.has(value);
}

function resetTenantState(
  setTenant: (tenant: Tenant | null) => void,
  setPlan: (plan: Plan | null) => void,
  setIsTrialing: (value: boolean) => void,
  setTrialDaysLeft: (value: number) => void
) {
  setTenant(null);
  setPlan(null);
  setIsTrialing(false);
  setTrialDaysLeft(0);
}

function getTrialState(tenant: Tenant | null) {
  const trialEnd = tenant?.trial_ends_at ? new Date(tenant.trial_ends_at) : null;
  const now = new Date();
  const trialDaysLeft = trialEnd
    ? Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000))
    : 0;

  return {
    isTrialing: tenant?.plan_status === "trial" && !!trialEnd && trialEnd > now,
    trialDaysLeft,
  };
}

export function TenantProvider({ children }: { children: ReactNode }) {
  const { slug: rawSlug } = useParams<{ slug?: string }>();
  const slug = normalizeSlug(rawSlug);

  const [user, setUser] = useState<User | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isTrialing, setIsTrialing] = useState(false);
  const [trialDaysLeft, setTrialDaysLeft] = useState(0);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [memberRole, setMemberRole] = useState<string | null>(null);
  const [memberScreens, setMemberScreens] = useState<string[] | null>(null);

  const tenantRef = useRef<Tenant | null>(null);
  const userRef = useRef<User | null>(null);
  const requestSeqRef = useRef(0);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  tenantRef.current = tenant;
  userRef.current = user;

  const loadTenant = useCallback(async (currentUser: User, silent = false) => {
    const requestId = ++requestSeqRef.current;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    if (!silent) setLoading(true);
    setTenantError(null);

    fallbackTimer = setTimeout(() => {
      if (requestSeqRef.current !== requestId) return;
      console.warn("[TenantContext] loadTenant timeout");
      setLoading(false);
    }, 12000);

    try {
      const { data: adminData, error: adminErr } = await (supabase as any)
        .from("platform_admins")
        .select("id")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (adminErr) {
        console.error("[TenantContext] platform_admins:", adminErr);
      }

      if (requestSeqRef.current !== requestId) return;
      setIsPlatformAdmin(!!adminData);

      if (isPublicOrReservedSlug(slug)) {
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        return;
      }

      const { data: tenantData, error: tenantErr } = await (supabase as any)
        .from("tenants")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (requestSeqRef.current !== requestId) return;

      if (tenantErr) {
        console.error("[TenantContext] tenants:", tenantErr);
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setTenantError("Erro ao carregar empresa.");
        return;
      }

      if (!tenantData) {
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setTenantError("Empresa não encontrada.");
        return;
      }

      const { data: memberData, error: memberErr } = await (supabase as any)
        .from("tenant_members")
        .select("id, role, permissions")
        .eq("tenant_id", tenantData.id)
        .eq("user_id", currentUser.id)
        .eq("is_active", true)
        .maybeSingle();

      if (requestSeqRef.current !== requestId) return;

      if (memberErr) {
        console.error("[TenantContext] tenant_members:", memberErr);
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setTenantError("Erro ao verificar acesso à empresa.");
        return;
      }

      if (!memberData && !adminData) {
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setTenantError("Você não pertence a esta empresa.");
        return;
      }

      setMemberRole((memberData as any)?.role ?? (adminData ? "owner" : null));
      setMemberScreens(Array.isArray((memberData as any)?.permissions) ? (memberData as any).permissions : null);
      const loadedTenant = tenantData as Tenant;
      setTenant(loadedTenant);
      tenantRef.current = loadedTenant;
      localStorage.setItem("tenant_slug", loadedTenant.slug);

      const trialState = getTrialState(loadedTenant);
      setIsTrialing(trialState.isTrialing);
      setTrialDaysLeft(trialState.trialDaysLeft);

      if (!loadedTenant.plan_id) {
        setPlan(null);
        return;
      }

      const { data: planData, error: planErr } = await (supabase as any)
        .from("plans")
        .select("id, name, display_name, price_monthly, features, feature_ids, max_users, max_users_count, max_contracts_month, color, description")
        .eq("id", loadedTenant.plan_id)
        .maybeSingle();

      if (requestSeqRef.current !== requestId) return;

      if (planErr) {
        console.error("[TenantContext] plans:", planErr);
      }

      setPlan(
        planData
          ? {
              ...planData,
              feature_ids: planData.feature_ids ?? [],
              features: planData.features ?? [],
            } as Plan
          : null
      );
    } catch (err) {
      if (requestSeqRef.current === requestId) {
        console.error("[TenantContext] loadTenant exception:", err);
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setTenantError("Erro inesperado ao carregar empresa.");
      }
    } finally {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (requestSeqRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [slug]);

  const refreshTenant = useCallback(async () => {
    if (!userRef.current) return;
    await loadTenant(userRef.current, true);
  }, [loadTenant]);

  const debouncedRefreshTenant = useCallback(() => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    refreshTimeoutRef.current = setTimeout(() => {
      refreshTenant();
    }, 500);
  }, [refreshTenant]);

  useEffect(() => {
    let mounted = true;
    const authFallback = setTimeout(() => {
      if (mounted) {
        setLoading(false);
      }
    }, 12000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      clearTimeout(authFallback);

      const currentUser = session?.user ?? null;
      setUser(currentUser);

      if (!currentUser) {
        resetTenantState(setTenant, setPlan, setIsTrialing, setTrialDaysLeft);
        setIsPlatformAdmin(false);
        setTenantError(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      clearTimeout(authFallback);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    loadTenant(user);
  }, [user?.id, loadTenant]);

  useEffect(() => {
    if (!user?.id || !tenant?.id) return;

    const channel = supabase
      .channel(`tenant_ctx_${user.id}_${tenant.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tenants", filter: `id=eq.${tenant.id}` },
        () => debouncedRefreshTenant()
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "tenant_members", filter: `user_id=eq.${user.id}` },
        () => debouncedRefreshTenant()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, tenant?.id, debouncedRefreshTenant]);

  useEffect(() => {
    if (!tenant) return;

    const updateTrialCountdown = () => {
      const trialState = getTrialState(tenantRef.current);
      setIsTrialing(trialState.isTrialing);
      setTrialDaysLeft(trialState.trialDaysLeft);
    };

    updateTrialCountdown();
    const interval = window.setInterval(updateTrialCountdown, 60 * 1000);
    window.addEventListener("focus", updateTrialCountdown);
    document.addEventListener("visibilitychange", updateTrialCountdown);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", updateTrialCountdown);
      document.removeEventListener("visibilitychange", updateTrialCountdown);
    };
  }, [tenant?.id, tenant?.trial_ends_at, tenant?.plan_status]);

  useEffect(() => {
    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, []);

  const isTrialExpiringSoon = isTrialing && trialDaysLeft <= 2 && trialDaysLeft > 0;
  const isAccessBlocked = tenant?.access_blocked === true;

  const hasFeature = useCallback((feature: string): boolean => {
    if (isPlatformAdmin) return true;
    if (isAccessBlocked) return false;
    if (!tenant) return false;

    // Teste grátis de 14 dias: tudo liberado para conhecer a plataforma
    if (isTrialing && trialDaysLeft > 0) return true;

    // Depois do teste é obrigatório ter um plano pago ativo
    if (!plan || !["active", "past_due"].includes(tenant.plan_status)) return false;
    if (tenant.plan_expires_at && new Date(tenant.plan_expires_at) < new Date()) return false;

    const featureIds: string[] = (plan as any).feature_ids ?? [];
    if (featureIds.length > 0) return featureIds.includes(feature);
    return (plan.features as string[]).includes(feature);
  }, [isPlatformAdmin, isAccessBlocked, tenant, isTrialing, trialDaysLeft, plan]);

  const canScreen = useCallback((screen?: string): boolean => {
    if (!screen || isPlatformAdmin) return true;
    if (memberRole === "owner" || memberRole === "admin") return true;
    return memberScreens === null || memberScreens.includes(screen);
  }, [isPlatformAdmin, memberRole, memberScreens]);

  const contextValue = useMemo<TenantContextType>(() => ({
    tenant,
    plan,
    loading,
    tenantError,
    isPlatformAdmin,
    hasFeature,
    isTrialing,
    trialDaysLeft,
    isTrialExpiringSoon,
    isAccessBlocked,
    refreshTenant,
    memberRole,
    memberScreens,
    canScreen,
  }), [
    memberRole,
    memberScreens,
    canScreen,
    tenant,
    plan,
    loading,
    tenantError,
    isPlatformAdmin,
    hasFeature,
    isTrialing,
    trialDaysLeft,
    isTrialExpiringSoon,
    isAccessBlocked,
    refreshTenant,
  ]);

  return (
    <TenantContext.Provider value={contextValue}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant(): TenantContextType {
  const ctx = useContext(TenantContext);
  if (!ctx) {
    throw new Error("useTenant must be used within TenantProvider");
  }

  return ctx;
}
