import {
  createContext, useContext, useEffect, useState,
  ReactNode, useCallback, useRef, useMemo,
} from 'react';
import { supabase } from '@/integrations/supabase/client';
import { User } from '@supabase/supabase-js';

interface Tenant {
  id: string;
  name: string;
  slug: string;
  logo_url?: string;
  plan_id?: string;
  plan_status: string;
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
}

const TenantContext = createContext<TenantContextType | null>(null);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [user, setUser]                     = useState<User | null>(null);
  const [tenant, setTenant]                 = useState<Tenant | null>(null);
  const [plan, setPlan]                     = useState<Plan | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading]               = useState(true);
  const [isTrialing, setIsTrialing]         = useState(false);
  const [trialDaysLeft, setTrialDaysLeft]   = useState(0);
  const [tenantError, setTenantError] = useState<string | null>(null);

  // Refs — stable across renders, safe in async closures
  const inFlightRef  = useRef(false);
  const tenantRef    = useRef<Tenant | null>(null);
  const userRef      = useRef<User | null>(null);
  tenantRef.current  = tenant;
  userRef.current    = user;

  /**
   * loadTenant — receives `currentUser` directly from the auth event.
   * NEVER calls getSafeSession() internally → eliminates the race condition
   * where the session isn't available yet when the auth callback fires.
   *
   * silent=true → no loading spinner (used for background refreshes)
   */
  const loadTenant = useCallback(async (currentUser: User, silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (!silent) setLoading(true);

    const fallbackTimer = setTimeout(() => {

  console.warn(
    '[TenantContext] loadTenant timeout'
  );

  setTenant(null);
  setPlan(null);

  setTenantError(
    'Não foi possível carregar sua empresa.'
  );

  inFlightRef.current = false;

  setLoading(false);

}, 12000);

    try {
      // 1. Platform admin check
      const { data: adminData, error: adminErr } = await (supabase as any)
        .from('platform_admins')
        .select('id')
        .eq('user_id', currentUser.id)
        .maybeSingle();
      if (adminErr) {
  console.error(
    '[TenantContext] platform_admins:',
    JSON.stringify(adminErr, null, 2)
  );
}
      setIsPlatformAdmin(!!adminData);

      // 2. Tenant membership
      const { data: memberData, error: memberErr } = await (supabase as any)
        .from('tenant_members')
        .select('tenant_id, role')
        .eq('user_id', currentUser.id)
        .eq('is_active', true)
        .limit(1);

      if (memberErr) {
       console.error(
  '[TenantContext] tenant_members:',
  JSON.stringify(memberErr, null, 2)
);
        return;
      }

      const membership = memberData?.[0] ?? null;
      if (!membership) {
  setTenantError(
    'Nenhuma empresa encontrada para esta conta.'
  );
  return;
}

      // 3. Tenant data
      const { data: tenantData, error: tenantErr } = await (supabase as any)
        .from('tenants')
        .select('*')
        .eq('id', membership.tenant_id)
        .maybeSingle();

      if (tenantErr) {
  console.error(
    '[TenantContext] tenants:',
    JSON.stringify(tenantErr, null, 2)
  );

  return;
}
     if (!tenantData) {
  setTenantError(
    'Empresa não encontrada.'
  );
  return;
}

      setTenant(tenantData as any);
      setTenantError(null);

      // 4. Trial calculation
      const trialEnd = tenantData.trial_ends_at ? new Date(tenantData.trial_ends_at) : null;
      const now = new Date();
      const trialing = tenantData.plan_status === 'trial' && !!trialEnd && trialEnd > now;
      setIsTrialing(trialing);
      setTrialDaysLeft(
        trialEnd ? Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000)) : 0
      );

      // 5. Plan
      if (tenantData.plan_id) {
        const { data: planData, error: planErr } = await (supabase as any)
          .from('plans')
          .select('id, name, display_name, price_monthly, features, feature_ids, max_users, max_users_count, color, description')
          .eq('id', tenantData.plan_id)
          .maybeSingle();
        if (planErr) console.error(
  '[TenantContext] plans:',
  JSON.stringify(planErr, null, 2)
);
        setPlan(planData
          ? { ...planData, feature_ids: planData.feature_ids ?? [], features: planData.features ?? [] } as any
          : null
        );
      } else {
        setPlan(null);
      }
    } catch (err) {
      console.error(
  '[TenantContext] loadTenant exception:',
  err instanceof Error
    ? err.message
    : JSON.stringify(err, null, 2)
);
    } finally {
      clearTimeout(fallbackTimer);
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  // refreshTenant: silent (no loading spinner) — prevents wizard step reset
  const refreshTenant = useCallback(async () => {

  if (!userRef.current) return;

  if (inFlightRef.current) return;

  await loadTenant(
    userRef.current,
    true
  );

}, [loadTenant]);

  // Single auth subscription — no getSafeSession() race condition
  const refreshTimeoutRef = useRef<NodeJS.Timeout | null>(null);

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

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;

        const currentUser = session?.user ?? null;

        if (currentUser) {
          setUser(currentUser);

          if (
  event === 'INITIAL_SESSION' ||
  (event === 'SIGNED_IN' &&
    tenantRef.current === null) ||
  event === 'USER_UPDATED'
) {
  await loadTenant(currentUser);
}
          // TOKEN_REFRESHED: do nothing — session stays valid, tenant data unchanged
        } else {
          // SIGNED_OUT or no session on INITIAL_SESSION
          setUser(null);
          setTenant(null);
          setPlan(null);
          setIsTrialing(false);
          setTrialDaysLeft(0);
          setIsPlatformAdmin(false);
          setLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Realtime: refresh tenant data on DB changes (silent — no loading flash)
  useEffect(() => {
    if (!user?.id || !tenant?.id) return;
    const channel = supabase
      .channel(`tenant_ctx_${user.id}_${tenant.id}`)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tenants', filter: `id=eq.${tenant.id}` },
        (payload) => {

  if (
    payload.eventType === 'UPDATE'
  ) {
    debouncedRefreshTenant();
  }

}
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tenant_members', filter: `user_id=eq.${user.id}` },
        (payload) => {

  if (
    payload.eventType === 'INSERT'
  ) {
    debouncedRefreshTenant();
  }

}
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user?.id, tenant?.id, debouncedRefreshTenant]);

  const isTrialExpiringSoon = isTrialing && trialDaysLeft <= 2 && trialDaysLeft > 0;
  const isAccessBlocked = tenant?.access_blocked === true;

  const hasFeature = useCallback((feature: string): boolean => {
    if (isPlatformAdmin) return true;
    if (isAccessBlocked) return false;
    if (!tenant) return false;
    if (isTrialing && trialDaysLeft > 0) {
  return [
    'tab_clients',
    'tab_contracts',
    'tab_financial',
    'tab_visits',
    'tab_agenda',
    'tab_budgets',
  ].includes(feature);
}
    if (!plan) return ['tab_clients', 'tab_contracts', 'tab_financial', 'tab_visits'].includes(feature);
    const featureIds: string[] = (plan as any).feature_ids ?? [];
    if (featureIds.length > 0) return featureIds.includes(feature);
    return (plan.features as string[]).includes(feature);
  }, [isPlatformAdmin, isAccessBlocked, tenant, isTrialing, trialDaysLeft, plan]);

  // Memoized context value — prevents unnecessary re-renders in all consumers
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
}), [
    tenant, plan, loading, tenantError, isPlatformAdmin,
    hasFeature, isTrialing, trialDaysLeft,
    isTrialExpiringSoon, isAccessBlocked,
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
  throw new Error(
    'useTenant must be used within TenantProvider'
  );
}

return ctx;
}
