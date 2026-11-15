import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useTenant } from '@/contexts/TenantContext';
import { useOnboarding } from '@/hooks/useOnboarding';
import { setPromptVisible } from '@/components/pwa/InstallAppPrompt';
import { OnboardingWizard } from './OnboardingWizard';
import { PlanCelebration } from './PlanCelebration';
import { AppTour } from './AppTour';

/** Junta assistente do primeiro acesso, tour das telas e comemoração de plano. */
export function OnboardingHost() {
  const { tenant } = useTenant();
  const ctl = useOnboarding();
  const busy = ctl.wizardOpen || ctl.tourOpen || !!ctl.celebrate;

  // Enquanto algo daqui estiver aberto, os convites de instalar/avisos esperam
  useEffect(() => { setPromptVisible('onboarding', busy); return () => setPromptVisible('onboarding', false); }, [busy]);

  if (!tenant?.id) return null;
  const showWizard = ctl.wizardOpen && !!ctl.row;

  return (
    <>
      <AnimatePresence>{showWizard && <OnboardingWizard key="wizard" ctl={ctl} />}</AnimatePresence>
      {ctl.tourOpen && !ctl.wizardOpen && <AppTour onClose={ctl.finishTour} />}
      <AnimatePresence>
        {ctl.celebrate && !ctl.wizardOpen && !ctl.tourOpen && (
          <PlanCelebration key="celebrate" from={ctl.celebrate.from} to={ctl.celebrate.to} slug={(tenant as any).slug} onClose={ctl.finishCelebration} />
        )}
      </AnimatePresence>
    </>
  );
}
