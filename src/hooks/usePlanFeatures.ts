import { useTenant } from '@/contexts/TenantContext';

// Plano mínimo de cada função (Essencial < Impulso < Elite)
const IMPULSO_FEATURES = [
  'tab_budgets', 'tab_reports', 'tab_marketing', 'tab_leads', 'tab_employees',
  'integration_google_calendar', 'integration_mercadopago', 'integration_meta_pixel',
  'notifications_pwa', 'whitelabel', 'multi_user',
];
const ELITE_FEATURES = ['tab_financial_ai', 'ai_documents', 'custom_domain', 'priority_support', 'report_accountant', 'site_metrics'];

export function usePlanFeatures() {
  const { tenant, plan, isPlatformAdmin, isTrialing, trialDaysLeft } = useTenant();

  const planIsActive =
    !!plan &&
    ['active', 'past_due'].includes(tenant?.plan_status ?? '') &&
    !(tenant?.plan_expires_at && new Date(tenant.plan_expires_at) < new Date());

  const canAccess = (featureId: string): boolean => {
    if (isPlatformAdmin) return true;
    if (tenant?.access_blocked) return false;
    // Teste grátis de 7 dias: tudo liberado
    if (isTrialing && trialDaysLeft > 0) return true;
    if (!planIsActive) return false;
    const featureIds = ((plan as any).feature_ids as string[]) ?? [];
    return featureIds.includes(featureId);
  };

  // Teste acabou (ou plano venceu) e não há plano pago ativo → tela de escolher plano
  const isTrialExpired =
    !!tenant &&
    !isPlatformAdmin &&
    !(isTrialing && trialDaysLeft > 0) &&
    !planIsActive;
  const isExpiringSoon = isTrialing && trialDaysLeft <= 2 && trialDaysLeft > 0;

  const requiredPlan = (featureId: string): string => {
    if (ELITE_FEATURES.includes(featureId)) return 'Elite';
    if (IMPULSO_FEATURES.includes(featureId)) return 'Impulso';
    return 'Essencial';
  };

  return {
    canAccess,
    isTrialExpired,
    isExpiringSoon,
    trialDaysLeft,
    requiredPlan,
  };
}
