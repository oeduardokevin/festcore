import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { CORE_STEPS, planRank, type WizardStepId } from '@/lib/onboarding';
import type { PlanKey } from '@/lib/plans';

export interface OnboardingRow {
  id: string;
  completed: boolean;
  completed_steps: string[];
  skipped_steps: string[];
  current_step: string | null;
  tour_done: boolean;
  celebrated_plan: string | null;
  checklist_dismissed: boolean;
}

const db = supabase as any;

/** Estado do onboarding da empresa atual: assistente, tour e comemoração de plano. */
export function useOnboarding() {
  const { tenant, plan, isTrialing } = useTenant();
  const [row, setRow] = useState<OnboardingRow | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<{ from: string | null; to: PlanKey } | null>(null);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (!tenant?.id || loading.current) return;
    loading.current = true;
    try {
      let { data } = await db.from('tenant_onboarding').select('*').eq('tenant_id', tenant.id).maybeSingle();
      if (!data) {
        const ins = await db.from('tenant_onboarding').insert({ tenant_id: tenant.id, completed: false, completed_steps: [] }).select().maybeSingle();
        data = ins.data ?? (await db.from('tenant_onboarding').select('*').eq('tenant_id', tenant.id).maybeSingle()).data;
      }
      if (!data) return;
      const r: OnboardingRow = {
        id: data.id,
        completed: !!data.completed,
        completed_steps: data.completed_steps ?? [],
        skipped_steps: data.skipped_steps ?? [],
        current_step: data.current_step ?? null,
        tour_done: !!data.tour_done,
        celebrated_plan: data.celebrated_plan ?? null,
        checklist_dismissed: !!data.checklist_dismissed,
      };
      setRow(r);
      if (!r.completed) setWizardOpen(true);
    } finally {
      loading.current = false;
    }
  }, [tenant?.id]);

  useEffect(() => { setRow(null); setWizardOpen(false); load(); }, [load]);

  const patch = useCallback(async (changes: Partial<OnboardingRow> & Record<string, unknown>) => {
    setRow((r) => (r ? { ...r, ...changes } : r));
    if (!tenant?.id) return;
    await db.from('tenant_onboarding').update({ ...changes, updated_at: new Date().toISOString() }).eq('tenant_id', tenant.id);
  }, [tenant?.id]);

  // Comemoração: plano pago ativado ou subiu de plano (no teste grátis não comemora)
  const planName = (plan as any)?.name as PlanKey | undefined;
  const status = (tenant as any)?.plan_status as string | undefined;
  useEffect(() => {
    if (!row || !planName || isTrialing || wizardOpen) return;
    if (!['active', 'past_due'].includes(status || '')) return;
    if (row.celebrated_plan === planName) return;
    if (planRank(planName) > planRank(row.celebrated_plan)) setCelebrate({ from: row.celebrated_plan, to: planName });
    else patch({ celebrated_plan: planName }); // desceu de plano: só registra, sem festa
  }, [row, planName, status, isTrialing, wizardOpen, patch]);

  const finishCelebration = useCallback(() => {
    if (celebrate) patch({ celebrated_plan: celebrate.to });
    setCelebrate(null);
  }, [celebrate, patch]);

  const markStep = useCallback((id: WizardStepId, how: 'done' | 'skip') => {
    if (!row) return;
    const done = new Set(row.completed_steps);
    const skipped = new Set(row.skipped_steps);
    if (how === 'done') { done.add(id); skipped.delete(id); } else if (!done.has(id)) skipped.add(id);
    patch({ completed_steps: [...done], skipped_steps: [...skipped], current_step: id });
  }, [row, patch]);

  const goTo = useCallback((id: WizardStepId) => patch({ current_step: id }), [patch]);

  const finishWizard = useCallback((startTour: boolean) => {
    setWizardOpen(false);
    patch({ completed: true, completed_at: new Date().toISOString(), current_step: 'done' });
    if (startTour && !row?.tour_done) window.setTimeout(() => setTourOpen(true), 500);
  }, [patch, row?.tour_done]);

  const finishTour = useCallback(() => { setTourOpen(false); patch({ tour_done: true }); }, [patch]);

  // Atalhos globais: "Ver tutorial" (tour) e "Configurar meu site" (assistente)
  useEffect(() => {
    const openWizard = () => setWizardOpen(true);
    const openTour = () => setTourOpen(true);
    window.addEventListener('festcore:open-onboarding', openWizard);
    window.addEventListener('festcore:start-tour', openTour);
    return () => {
      window.removeEventListener('festcore:open-onboarding', openWizard);
      window.removeEventListener('festcore:start-tour', openTour);
    };
  }, []);

  const progress = row ? CORE_STEPS.filter((s) => row.completed_steps.includes(s)).length / CORE_STEPS.length : 0;

  return {
    row, progress, wizardOpen, tourOpen, celebrate,
    markStep, goTo, finishWizard, finishTour, finishCelebration,
    closeWizard: () => setWizardOpen(false),
    reload: load,
  };
}
