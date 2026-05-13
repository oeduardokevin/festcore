import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenant } from '@/contexts/TenantContext';
import {
  CheckCircle2, Circle, Lock, X, ChevronRight,
  Upload, Building2, BookOpen, Users,
  Calendar, CreditCard, ArrowRight, Sparkles, Palette, FileText,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOnboarding, ALL_STEPS, OnboardingStep } from '@/hooks/useOnboarding';
import { OnboardingStepLogo } from './steps/OnboardingStepLogo';
import { OnboardingStepCompanyInfo } from './steps/OnboardingStepCompanyInfo';
import { OnboardingStepGuide } from './steps/OnboardingStepGuide';
import { OnboardingStepInviteTeam } from './steps/OnboardingStepInviteTeam';
import { OnboardingStepGoogleCalendar } from './steps/OnboardingStepGoogleCalendar';
import { OnboardingStepMercadoPago } from './steps/OnboardingStepMercadoPago';
import { OnboardingStepSettingsShortcut } from './steps/OnboardingStepSettingsShortcut';
import { useIsMobile } from '@/hooks/use-mobile';

const STEP_ICONS: Record<string, LucideIcon> = {
  logo:            Upload,
  company_info:    Building2,
  guide:           BookOpen,
  branding:        Palette,
  booking_link:    Calendar,
  contract_template: FileText,
  invite_team:     Users,
  google_calendar: Calendar,
  mercadopago:     CreditCard,
};

// BUG-015: steps that manage their own advance button — footer "Próximo" is redundant for these
const SELF_NAVIGATING_STEPS = new Set([
  'logo', 'company_info', 'guide', 'branding', 'booking_link', 'contract_template',
  'invite_team', 'google_calendar', 'mercadopago',
]);

export function OnboardingWizard() {
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const {
    show, visibleSteps, completedSteps, isStepLocked, isStepCompleted,
    isUpgradeFlow, upgradePlanName, completeStep,
    finishOnboarding, requiredStepsCompleted, closeTemporarily,
  } = useOnboarding();

  const [activeStep, setActiveStep] = useState(0);
  const tenantPath = (path: string) => {
    const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
    return slug ? `/${slug}${path}` : path;
  };

  useEffect(() => {
    if (!show) return;
    const firstIncomplete = visibleSteps.findIndex(step => !isStepCompleted(step.id) && !isStepLocked(step));
    setActiveStep(firstIncomplete >= 0 ? firstIncomplete : 0);
  }, [show, visibleSteps.length, completedSteps.join('|')]);

  if (!show) return null;

  const currentStep = visibleSteps[activeStep] || visibleSteps[0];
  const locked = isStepLocked(currentStep);
  const totalCompleted = visibleSteps.filter(s => isStepCompleted(s.id)).length;
  const progress = visibleSteps.length ? Math.round((totalCompleted / visibleSteps.length) * 100) : 0;

  const goNext = () => {
    if (activeStep < visibleSteps.length - 1) setActiveStep(prev => prev + 1);
  };

  const renderStepContent = () => {
    if (locked) return <LockedStep step={currentStep} />;
    switch (currentStep.id) {
      case 'logo':            return <OnboardingStepLogo onComplete={() => { completeStep('logo'); goNext(); }} />;
      case 'company_info':    return <OnboardingStepCompanyInfo onComplete={() => { completeStep('company_info'); goNext(); }} />;
      case 'guide':           return <OnboardingStepGuide
                                        onComplete={() => { completeStep('guide'); goNext(); }}
                                        onNavigateTo={(path) => { closeTemporarily(); navigate(tenantPath(path)); }}
                                      />;
      case 'branding':        return <OnboardingStepSettingsShortcut
                                        kind="branding"
                                        onComplete={() => { completeStep('branding'); goNext(); }}
                                        onNavigate={() => { closeTemporarily(); navigate(tenantPath('/settings?tab=branding&tour=settings-branding')); }}
                                      />;
      case 'booking_link':    return <OnboardingStepSettingsShortcut
                                        kind="booking"
                                        onComplete={() => { completeStep('booking_link'); goNext(); }}
                                        onNavigate={() => { closeTemporarily(); navigate(tenantPath('/settings?tab=booking&tour=settings-booking')); }}
                                      />;
      case 'contract_template': return <OnboardingStepSettingsShortcut
                                        kind="contract"
                                        onComplete={() => { completeStep('contract_template'); goNext(); }}
                                        onNavigate={() => { closeTemporarily(); navigate(tenantPath('/settings?tab=contract&tour=settings-contract')); }}
                                      />;
      case 'invite_team':     return <OnboardingStepInviteTeam onComplete={() => { completeStep('invite_team'); goNext(); }} />;
      case 'google_calendar': return <OnboardingStepGoogleCalendar onComplete={() => { completeStep('google_calendar'); goNext(); }} />;
      case 'mercadopago':     return <OnboardingStepMercadoPago onComplete={() => { completeStep('mercadopago'); goNext(); }} />;
      default:                return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(15,17,23,0.7)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-4xl bg-white overflow-hidden flex flex-col sm:flex-row rounded-none sm:rounded-3xl"
           style={{
             height: isMobile ? '100dvh' : undefined,
             maxHeight: isMobile ? '100dvh' : '90vh',
             boxShadow: '0 25px 60px rgba(0,0,0,0.2)',
           }}>

        {/* ── SIDEBAR ESQUERDA ── */}
        <div className="w-full sm:w-72 flex-shrink-0 flex flex-col p-4 sm:p-6 max-h-[42dvh] sm:max-h-none"
             style={{ background: 'linear-gradient(160deg, #1E1B4B 0%, #312E81 100%)' }}>

          <div className="mb-4 sm:mb-6">
            <div className="flex items-center gap-2 mb-3 sm:mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                   style={{ background: 'rgba(255,255,255,0.15)' }}>
                <Sparkles size={16} color="white" />
              </div>
              <span className="font-bold text-white text-sm">{tenant?.name || 'FestCore'}</span>
            </div>

            {isUpgradeFlow ? (
              <div className="rounded-2xl p-3 mb-2"
                   style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)' }}>
                <p className="text-xs font-bold text-yellow-300 mb-1">🎉 Upgrade realizado!</p>
                <p className="text-xs text-white/80">
                  Parabéns por adquirir o plano <strong className="text-white">{upgradePlanName}</strong>!
                  Novas funcionalidades foram desbloqueadas.
                </p>
              </div>
            ) : (
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white leading-tight">
                  Vamos configurar seu espaço 🎪
                </h2>
                <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.6)' }}>
                  Complete as etapas para começar a usar o CRM
                </p>
              </div>
            )}
          </div>

          {/* Barra de progresso */}
          <div className="mb-3 sm:mb-5">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs font-medium" style={{ color: 'rgba(255,255,255,0.7)' }}>Progresso</span>
              <span className="text-xs font-bold text-white">{progress}%</span>
            </div>
            <div className="h-1.5 rounded-full" style={{ background: 'rgba(255,255,255,0.15)' }}>
              <div className="h-1.5 rounded-full transition-all duration-500"
                   style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #818CF8, #A78BFA)' }} />
            </div>
          </div>

          {/* Lista de etapas */}
          <div className="flex-1 space-y-1 overflow-y-auto pr-1">
            {visibleSteps.map((step, index) => {
              const Icon = STEP_ICONS[step.id] ?? Circle;
              const isDone = isStepCompleted(step.id);
              const isLocked = isStepLocked(step);
              const isActive = index === activeStep;

              return (
                <button
                  key={step.id}
                  onClick={() => !isLocked && setActiveStep(index)}
                  disabled={isLocked}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-all"
                  style={{
                    background: isActive ? 'rgba(255,255,255,0.15)' : 'transparent',
                    cursor: isLocked ? 'not-allowed' : 'pointer',
                  }}
                >
                  <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
                       style={{
                         background: isDone ? '#4ADE80' : isActive ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)',
                       }}>
                    {isDone
                      ? <CheckCircle2 size={15} color="white" />
                      : isLocked
                        ? <Lock size={13} color="rgba(255,255,255,0.4)" />
                        : <Icon size={13} color={isActive ? 'white' : 'rgba(255,255,255,0.5)'} />
                    }
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate"
                       style={{ color: isLocked ? 'rgba(255,255,255,0.3)' : isActive ? 'white' : 'rgba(255,255,255,0.7)' }}>
                      {step.title}
                    </p>
                    {isLocked && (
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
                        Plano {step.planRequired}
                      </p>
                    )}
                    {!step.required && !isLocked && (
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>opcional</p>
                    )}
                  </div>

                  {isActive && !isLocked && (
                    <ChevronRight size={14} color="rgba(255,255,255,0.6)" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Botão finalizar */}
          <div className="mt-3 pt-3 sm:mt-4 sm:pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <button
              onClick={finishOnboarding}
              className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all"
              style={{
                background: requiredStepsCompleted ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.06)',
                color: requiredStepsCompleted ? 'white' : 'rgba(255,255,255,0.4)',
                border: '1px solid rgba(255,255,255,0.15)',
              }}
            >
              {requiredStepsCompleted ? '✓ Finalizar configuração' : 'Pular por agora'}
            </button>
          </div>
        </div>

        {/* ── CONTEÚDO DIREITO ── */}
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-4 sm:px-8 pt-4 sm:pt-7 pb-0">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{ background: '#EEF0FD', color: '#5B50F0' }}>
                  {activeStep + 1} de {visibleSteps.length}
                </span>
                {!currentStep.required && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full"
                        style={{ background: '#F7F8FA', color: '#98A2B3' }}>
                    opcional
                  </span>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold" style={{ color: '#0F1117' }}>
                {currentStep.title}
              </h3>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: '#667085' }}>
                {currentStep.description}
              </p>
            </div>
            <button onClick={closeTemporarily}
                    className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors hover:bg-gray-100"
                    style={{ color: '#98A2B3' }}>
              <X size={18} />
            </button>
          </div>

          {/* Conteúdo da etapa */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6">
            {renderStepContent()}
          </div>

          {/* Footer navegação */}
          {!locked && (
            <div className="px-4 sm:px-8 py-4 sm:py-5 flex justify-between items-center gap-2"
                 style={{ borderTop: '1px solid #EAECF0' }}>
              <button
                onClick={() => setActiveStep(prev => Math.max(0, prev - 1))}
                disabled={activeStep === 0}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-30"
                style={{ background: '#F7F8FA', color: '#344054' }}>
                ← Anterior
              </button>

              {/* BUG-015: only show footer next/finish when step doesn't have its own advance button */}
              {!SELF_NAVIGATING_STEPS.has(currentStep.id) && (
                <div className="flex gap-2">
                  {!currentStep.required && (
                    <button onClick={goNext}
                            className="px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                            style={{ color: '#667085' }}>
                      Pular
                    </button>
                  )}
                  {activeStep < visibleSteps.length - 1 ? (
                    <button onClick={goNext}
                            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white flex items-center gap-2 transition-all hover:opacity-90"
                            style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                      Próximo <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button onClick={finishOnboarding}
                            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white flex items-center gap-2 transition-all hover:opacity-90"
                            style={{ background: 'linear-gradient(135deg, #12B76A, #059669)' }}>
                      Concluir ✓
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LockedStep({ step }: { step: OnboardingStep }) {
  const { tenant } = useTenant();
  const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const settingsPath = slug ? `/${slug}/settings?tab=plano` : '/planos';

  return (
    <div className="flex flex-col items-center justify-center h-full py-16 text-center">
      <div className="w-16 h-16 rounded-3xl flex items-center justify-center mb-5"
           style={{ background: '#F7F8FA', border: '2px dashed #E5E7EB' }}>
        <Lock size={28} color="#D0D5DD" />
      </div>
      <h4 className="text-lg font-bold mb-2" style={{ color: '#344054' }}>
        Funcionalidade bloqueada
      </h4>
      <p className="text-sm mb-1" style={{ color: '#667085' }}>
        Esta etapa está disponível a partir do plano
      </p>
      <span className="text-base font-extrabold" style={{ color: '#5B50F0' }}>
        {step.planRequired}
      </span>
      <a href={settingsPath}
         className="mt-6 px-6 py-3 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition-all hover:opacity-90"
         style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
        Fazer upgrade <ArrowRight size={15} />
      </a>
    </div>
  );
}
