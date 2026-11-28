import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

export interface PlanUsage {
  plan: string;
  plan_name: string;
  contracts_month: number;
  contracts_limit: number | null;
  users: number;
  users_limit: number | null;
  site_enabled: boolean;
}

/** Uso do plano no mês (contratos novos, usuários, site). Vem do servidor: plan_usage. */
export function usePlanUsage() {
  const { tenant } = useTenant();
  const [usage, setUsage] = useState<PlanUsage | null>(null);
  const load = useCallback(async () => {
    if (!tenant?.id) return;
    const { data, error } = await (supabase as any).rpc('plan_usage', { p_tenant: tenant.id });
    if (!error && data) setUsage(data as PlanUsage);
  }, [tenant?.id]);
  useEffect(() => { load(); }, [load]);
  return { usage, reload: load };
}
