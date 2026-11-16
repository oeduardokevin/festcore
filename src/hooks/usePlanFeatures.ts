import { useTenant } from '@/contexts/TenantContext';

// Plano Grátis (Etapa S): o básico para usar, sem site de reservas. Igual ao plano 'gratis' do banco.
export const FREE_FEATURES = [
  'tab_clients', 'tab_contracts', 'tab_financial', 'tab_visits', 'tab_agenda', 'custom_contract', 'notifications_pwa',
];
export const FREE_CONTRACTS_MONTH = 3;

// Plano mínimo de cada função (Grátis < Essencial < Impulso < Elite)
const ESSENCIAL_FEATURES = ['online_booking', 'notifications_email', 'ai_receipts'];
const IMPULSO_FEATURES = [
  'tab_budgets', 'tab_reports', 'tab_marketing', 'tab_leads', 'tab_employees',
  'integration_google_calendar', 'integration_meta_pixel', 'whitelabel', 'multi_user',
];
const ELITE_FEATURES = [
  'tab_financial_ai', 'ai_documents', 'custom_domain', 'priority_support', 'report_accountant', 'site_metrics',
  'integration_mercadopago',
];

export function usePlanFeatures() {
  const { tenant, plan, isPlatformAdmin, isTrialing, trialDaysLeft } = useTenant();

  // Pago em dia (com 3 dias de tolerância depois do vencimento, igual ao servidor)
  const graceEnd = tenant?.plan_expires_at ? new Date(tenant.plan_expires_at).getTime() + 3 * 864e5 : null;
  const planIsActive =
    !!plan &&
    ['active', 'past_due'].includes(tenant?.plan_status ?? '') &&
    (graceEnd === null || graceEnd > Date.now());
  const trialOn = isTrialing && trialDaysLeft > 0;

  // Sem teste e sem plano pago em dia → plano Grátis (não perde nada, só o site e as funções pagas)
  const isFree = !!tenant && !isPlatformAdmin && !trialOn && !planIsActive;

  const canAccess = (featureId: string): boolean => {
    if (isPlatformAdmin) return true;
    if (tenant?.access_blocked) return false;
    if (trialOn) return true; // teste grátis de 7 dias: tudo liberado
    if (isFree) return FREE_FEATURES.includes(featureId);
    const featureIds = ((plan as any)?.feature_ids as string[]) ?? [];
    return featureIds.includes(featureId);
  };

  // Mantido para quem já usa: "teste acabou ou plano venceu" = está no Grátis
  const isTrialExpired = isFree;
  const isExpiringSoon = isTrialing && trialDaysLeft <= 2 && trialDaysLeft > 0;

  const requiredPlan = (featureId: string): string => {
    if (ELITE_FEATURES.includes(featureId)) return 'Elite';
    if (IMPULSO_FEATURES.includes(featureId)) return 'Impulso';
    if (ESSENCIAL_FEATURES.includes(featureId)) return 'Essencial';
    return 'Essencial';
  };

  // Limite de contratos novos por mês (null = sem limite)
  const contractsLimit: number | null = trialOn || isPlatformAdmin
    ? null
    : isFree ? FREE_CONTRACTS_MONTH : ((plan as any)?.max_contracts_month ?? null);

  return {
    canAccess,
    isFree,
    isTrialExpired,
    isExpiringSoon,
    trialDaysLeft,
    requiredPlan,
    contractsLimit,
  };
}
