import { useTenant } from '@/contexts/TenantContext';

// Features disponíveis no plano FREE
const FREE_FEATURES = ['tab_clients', 'tab_contracts', 'tab_financial', 'tab_visits'];

// Integrações externas — trial NÃO desbloqueia, só plano pago
const INTEGRATION_FEATURES = ['integration_google_calendar', 'integration_mercadopago'];

export function usePlanFeatures() {
  const { tenant, plan, isPlatformAdmin, isTrialing, trialDaysLeft } = useTenant();

  const canAccess = (featureId: string): boolean => {
    // Admin global: acesso total
    if (isPlatformAdmin) return true;

    // Bloqueado por trial expirado
    if (tenant?.access_blocked) return false;

    // Trial ativo: acesso a core features, MAS NÃO a integrações externas
    if (isTrialing && trialDaysLeft > 0) {
  return FREE_FEATURES.includes(featureId);
}

    // Sem plano após trial: só free
    if (!plan) return FREE_FEATURES.includes(featureId);

    // Plano free: só features free
    if (plan.name === 'free') return FREE_FEATURES.includes(featureId);

    // Verificar feature_ids do plano
    const featureIds = (plan as any).feature_ids as string[] ?? [];
    if (featureIds.length === 0 && ['pro', 'enterprise'].includes(plan.name)) return true;
    return featureIds.includes(featureId);
  };

  const isTrialExpired =
    tenant?.plan_status === 'trial' &&
    !isTrialing &&
    trialDaysLeft <= 0 &&
    !plan &&
    !!tenant &&
    !isPlatformAdmin;
  const isExpiringSoon = isTrialing && trialDaysLeft <= 2 && trialDaysLeft > 0;

  // Nome do plano mínimo necessário para uma feature
  const requiredPlan = (featureId: string): string => {
    if (FREE_FEATURES.includes(featureId)) return 'Free';
    const advancedFeatures = ['tab_financial_ai', 'tab_marketing', 'integration_google_calendar',
      'integration_mercadopago', 'whitelabel', 'notifications_pwa'];
    if (advancedFeatures.includes(featureId)) return 'Pro';
    return 'Starter';
  };

  return {
    canAccess,
    isTrialExpired,
    isExpiringSoon,
    trialDaysLeft,
    requiredPlan,
  };
}
