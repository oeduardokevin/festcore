import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';

export type OnboardingStep = {
  id: string;
  title: string;
  description: string;
  required: boolean;
  featureRequired?: string;
  planRequired?: string;
};

export const ALL_STEPS: OnboardingStep[] = [
  {
    id: 'logo',
    title: 'Logo da empresa',
    description: 'Faça upload da logo para personalizar suas páginas públicas',
    required: true,
  },
  {
    id: 'company_info',
    title: 'Dados da empresa',
    description: 'Confirme as informações básicas do seu espaço',
    required: true,
  },
  {
    id: 'guide',
    title: 'Como usar o FestCore',
    description: 'Um guia rápido das principais funcionalidades',
    required: false,
  },
  {
    id: 'branding',
    title: 'Branding da marca',
    description: 'Configure cores, logo e contatos públicos da sua marca',
    required: false,
  },
  {
    id: 'booking_link',
    title: 'Link de agendamento',
    description: 'Defina dias, horários e aparência do agendamento público',
    required: false,
  },
  {
    id: 'contract_template',
    title: 'Contrato padrão',
    description: 'Importe seu contrato de locação para usar nos novos contratos',
    required: false,
    featureRequired: 'tab_contracts',
    planRequired: 'Free',
  },
  {
    id: 'invite_team',
    title: 'Convidar funcionários',
    description: 'Adicione sua equipe ao CRM',
    required: false,
    featureRequired: 'multi_user',
    planRequired: 'Starter',
  },
  {
    id: 'google_calendar',
    title: 'Conectar Google Agenda',
    description: 'Sincronize eventos automaticamente',
    required: false,
    featureRequired: 'integration_google_calendar',
    planRequired: 'Pro',
  },
  {
    id: 'mercadopago',
    title: 'Conectar Mercado Pago',
    description: 'Receba pagamentos online nos contratos',
    required: false,
    featureRequired: 'integration_mercadopago',
    planRequired: 'Pro',
  },
];

export function useOnboarding() {
  const { tenant, plan, refreshTenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingAction, setLoadingAction] =
  useState<
    'load' |
    'save_step' |
    'finish' |
    null
  >(null);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [isUpgradeFlow, setIsUpgradeFlow] = useState(false);
  const [upgradePlanName, setUpgradePlanName] = useState('');
  const [onboardingId, setOnboardingId] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [onboardingError, setOnboardingError] =
  useState<string | null>(null);

  // BUG-008: prevent duplicate concurrent loadOnboarding calls
  const loadInFlightRef = useRef(false);

  const loadOnboarding = useCallback(async () => {
    if (!tenant?.id) return;
    if (loadInFlightRef.current) {
      console.log('[Onboarding] loadOnboarding já em andamento — ignorando');
      return;
    }
    loadInFlightRef.current = true;

    setLoadingAction('load');
    setLoading(true);
    const timeout = setTimeout(() => {
  console.warn(
    '[Onboarding] timeout — liberando loading'
  );
}, 12000);
    console.log('[Onboarding] Carregando para tenant:', tenant.id);

    try {
      const { data, error } = await (supabase as any)
        .from('tenant_onboarding')
        .select('*')
        .eq('tenant_id', tenant.id)
        .maybeSingle();

      console.log('[Onboarding] Dados:', data, 'Erro:', error);

      if (error && error.code !== 'PGRST116') {
        console.error(
  '[Onboarding] load error:',
  JSON.stringify(error, null, 2)
);
        setLoading(false);
        setLoadingAction(null);
      }

      if (!data) {
        console.log('[Onboarding] Novo tenant — criando registro...');
        const { data: created, error: createError } = await (supabase as any)
          .from('tenant_onboarding')
          .insert({
            tenant_id: tenant.id,
            completed: false,
            completed_steps: [],
          })
          .select()
          .single();

        if (createError) {
  console.error(
  '[Onboarding] create error:',
  JSON.stringify(createError, null, 2)
);
          // Race condition: registro pode ter sido criado por outro processo
          const { data: existing } = await (supabase as any)
            .from('tenant_onboarding')
            .select('*')
            .eq('tenant_id', tenant.id)
            .maybeSingle();
          if (existing) {
            setOnboardingId(existing.id);
            setCompletedSteps(existing.completed_steps ?? []);
            if (!existing.completed) {
              console.log('[Onboarding] Mostrando (registro existente após race condition)');
              setShow(true);
            }
          }
        } else if (created) {
          console.log('[Onboarding] Criado com sucesso — mostrando wizard');
          setOnboardingId(created.id);
          setCompletedSteps([]);
          setShow(true);
        }
      } else {
        setOnboardingError(null);
        setOnboardingId(data.id);
        setCompletedSteps(data.completed_steps ?? []);

        if (data.plan_upgraded_at && !data.upgrade_onboarding_shown) {
          console.log('[Onboarding] Upgrade detectado — mostrando onboarding de upgrade');
          setIsUpgradeFlow(true);
          if (plan?.display_name) setUpgradePlanName(plan.display_name);
          setShow(true);
        } else if (!data.completed) {
          console.log('[Onboarding] Onboarding incompleto — mostrando');
          setShow(true);
        } else {
          console.log('[Onboarding] Onboarding já completo — não mostrando');
          setShow(false);
        }
      }
    } catch (err) {

  setOnboardingError(
    err instanceof Error
      ? err.message
      : 'Erro ao carregar onboarding'
  );

  console.error(
    '[Onboarding]',
    err instanceof Error
      ? err.message
      : JSON.stringify(err, null, 2)
  );

} finally {

  clearTimeout(timeout);

  loadInFlightRef.current = false;

  setLoading(false);
  setLoadingAction(null);

  setInitialized(true);
}

}, [tenant?.id, plan?.display_name]);

    useEffect(() => {
  if (!tenant?.id) return;

  setInitialized(false);
  setShow(false);

  loadOnboarding();

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [tenant?.id]);

  // Verificar upgrade de plano quando o plano muda (só após init, e só se ainda não foi detectado)
  // BUG-008: guard against duplicate query — loadOnboarding already checks this on first load
  useEffect(() => {
    if (!tenant?.id || !plan?.id || !initialized || isUpgradeFlow) return;
    (supabase as any)
      .from('tenant_onboarding')
      .select('plan_upgraded_at, upgrade_onboarding_shown, completed')
      .eq('tenant_id', tenant.id)
      .maybeSingle()
      .then(({ data }: { data: any }) => {
        if (data?.plan_upgraded_at && !data.upgrade_onboarding_shown) {
          setIsUpgradeFlow(true);
          if (plan?.display_name) setUpgradePlanName(plan.display_name);
          setShow(true);
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, initialized]);

  const completeStep = async (stepId: string) => {
    setLoadingAction('save_step');
    if (!onboardingId) return;
    const updated = [...new Set([...completedSteps, stepId])];
    setCompletedSteps(updated);
    const { error } = await (supabase as any)
      .from('tenant_onboarding')
      .update({ completed_steps: updated, updated_at: new Date().toISOString() })
      .eq('id', onboardingId);
    if (error) {
  console.error(
    '[Onboarding] save step:',
    JSON.stringify(error, null, 2)
  );
}
setLoadingAction(null);
};

  const finishOnboarding = async () => {
    if (loadingAction === 'finish') return;
    setLoadingAction('finish');
    setShow(false); // Close immediately — don't wait for DB write
    if (!onboardingId) return;
    try {
      const { error } = await (supabase as any)
        .from('tenant_onboarding')
        .update({
          completed: true,
          completed_at: new Date().toISOString(),
          ...(isUpgradeFlow ? { upgrade_onboarding_shown: true } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', onboardingId);
      if (error) console.error(
  '[Onboarding] finish error:',
  JSON.stringify(error, null, 2)
);
    } catch (err) {
      console.error(
  '[Onboarding]',
  err instanceof Error
    ? err.message
    : JSON.stringify(err, null, 2)
);
    }
    refreshTenant();
    setLoadingAction(null);
  };

  const isStepLocked = (step: OnboardingStep): boolean => {
    if (!step.featureRequired) return false;
    return !canAccess(step.featureRequired);
  };

  // Ref so event listeners always get the latest completeStep without stale closure
  const completeStepRef = useRef(completeStep);
  completeStepRef.current = completeStep;

  const isStepCompleted = (stepId: string) => completedSteps.includes(stepId);

  // Steps visible to this tenant's plan — hide locked integration steps entirely
  const visibleSteps = ALL_STEPS.filter(step =>
    !step.featureRequired || canAccess(step.featureRequired)
  );

  const requiredStepsCompleted = visibleSteps
    .filter(s => s.required)
    .every(s => completedSteps.includes(s.id));

  // Global event: open wizard programmatically (e.g. Dashboard "Ver Tutorial" button)
  useEffect(() => {
    const openHandler = () => setShow(true);
    window.addEventListener('festcore:open-onboarding', openHandler);
    return () => window.removeEventListener('festcore:open-onboarding', openHandler);
  }, []);

  // Global event: tour step completed on a page — mark step done + reopen wizard
  useEffect(() => {
    const tourHandler = (e: Event) => {
      const { stepId } = (e as CustomEvent<{ stepId: string }>).detail;
      completeStepRef.current(stepId);
      setShow(true);
    };
    window.addEventListener('festcore:tour-complete', tourHandler);
    return () => window.removeEventListener('festcore:tour-complete', tourHandler);
  }, []);

  const openWizard = useCallback(() => setShow(true), []);

  // Para testes: força o wizard reaparecer
  const resetOnboarding = async () => {
    if (!tenant?.id) return;
    await (supabase as any)
      .from('tenant_onboarding')
      .update({
        completed: false,
        completed_steps: [],
        upgrade_onboarding_shown: false,
        completed_at: null,
      })
      .eq('tenant_id', tenant.id);
    setCompletedSteps([]);
    setIsUpgradeFlow(false);
    setShow(true);
  };

  return {
    show,
    loading,
    onboardingError,
    loadingAction,
    visibleSteps,
    completedSteps,
    isStepLocked,
    isStepCompleted,
    isUpgradeFlow,
    upgradePlanName,
    completeStep,
    finishOnboarding,
    requiredStepsCompleted,
    openWizard,
    closeTemporarily: () => setShow(false),
    resetOnboarding,
  };
}
