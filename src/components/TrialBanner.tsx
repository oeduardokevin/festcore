import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';
import { AlertTriangle, ArrowLeft, FlaskConical, Globe, X, Clock } from 'lucide-react';
import { isLabSlug } from '@/lib/testLab';
import { useState } from 'react';

type Tone = 'red' | 'amber' | 'neutral';
const TONES: Record<Tone, { bg: string; fg: string; btn: string; border: string }> = {
  red: { bg: '#FEF3F2', fg: '#B42318', btn: '#D92D20', border: '#FECDCA' },
  amber: { bg: '#FFFAEB', fg: '#B54708', btn: '#DC6803', border: '#FEDF89' },
  neutral: { bg: 'var(--fc-surface, #FFFFFF)', fg: 'var(--fc-text-700, #344054)', btn: '#5B50F0', border: 'var(--fc-border, #E4E7EC)' },
};

const DAY = 86400000;
const plural = (n: number) => `${n} dia${n === 1 ? '' : 's'}`;

/**
 * Aviso do plano no topo do app (Etapa S):
 * - teste grátis acabando; plano no Pix perto de vencer; plano vencido (3 dias de tolerância);
 * - plano Grátis: lembra que o site está fora do ar.
 */
export function TrialBanner() {
  const { isFree, trialDaysLeft } = usePlanFeatures();
  const { isTrialing, tenant, isPlatformAdmin } = useTenant();
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem('fc_plan_banner_off') === '1'; } catch { return false; }
  });
  if (tenant && isPlatformAdmin && isLabSlug(tenant.slug)) {
    return (
      <div role="status" className="mb-4 flex flex-col gap-2 rounded-2xl border px-4 py-3 text-[13.5px] sm:flex-row sm:items-center sm:justify-between"
           style={{ background: '#F4F3FF', borderColor: '#D9D6FE', color: '#4A3FD6' }}>
        <div className="flex min-w-0 items-start gap-2.5">
          <FlaskConical size={17} className="mt-0.5 shrink-0" />
          <span className="font-medium leading-snug">Painel de testes: uma empresa só sua. Crie clientes e contratos à vontade; nada aparece para as empresas reais.</span>
        </div>
        <a href="/admin" className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-xl px-3 py-1.5 text-[12.5px] font-bold text-white hover:opacity-90 sm:self-auto" style={{ background: '#5B50F0' }}>
          <ArrowLeft size={14} /> Voltar ao admin
        </a>
      </div>
    );
  }
  if (!tenant || isPlatformAdmin) return null;

  const t: any = tenant;
  const href = `/${tenant.slug}/settings?tab=plan`;
  let tone: Tone = 'neutral';
  let text = '';
  let cta = 'Ver planos';
  let canClose = true;
  let Icon = AlertTriangle;

  const expires = t.plan_expires_at ? new Date(t.plan_expires_at).getTime() : null;
  const paid = ['active', 'past_due'].includes(t.plan_status);

  if (isFree) {
    tone = 'neutral'; Icon = Globe;
    text = 'Você está no plano Grátis: agenda, clientes e até 3 contratos por mês. Seu site de reservas está fora do ar.';
    cta = 'Assinar e reativar o site';
  } else if (paid && expires && expires < Date.now()) {
    const left = Math.max(0, Math.ceil((expires + 3 * DAY - Date.now()) / DAY));
    tone = 'red'; canClose = false;
    text = `Seu plano venceu. Pague em até ${plural(left)} para não voltar ao plano Grátis (o site de reservas sai do ar).`;
    cta = t.billing_method === 'pix' ? 'Pagar com Pix' : 'Regularizar';
  } else if (t.plan_status === 'past_due') {
    tone = 'red'; canClose = false;
    text = 'Não conseguimos cobrar seu cartão. Atualize o pagamento para não voltar ao plano Grátis.';
    cta = 'Atualizar pagamento';
  } else if (t.billing_method === 'pix' && t.plan_status === 'active' && expires) {
    const left = Math.ceil((expires - Date.now()) / DAY);
    if (left > 5) return null;
    tone = left <= 2 ? 'red' : 'amber'; Icon = Clock;
    text = left <= 0 ? 'Seu plano vence hoje.' : `Seu plano vence em ${plural(left)}.`;
    text += ' Pague com Pix para continuar com tudo liberado.';
    cta = 'Pagar com Pix';
  } else if (isTrialing && trialDaysLeft > 0 && trialDaysLeft <= 3) {
    tone = trialDaysLeft <= 1 ? 'red' : 'amber'; Icon = Clock;
    text = `Seu teste grátis termina em ${plural(trialDaysLeft)}. Depois, sem assinar, a conta passa para o plano Grátis e o site sai do ar.`;
    cta = 'Escolher plano';
  } else {
    return null;
  }

  if (dismissed && canClose) return null;
  const c = TONES[tone];

  return (
    <div role="status" className="mb-4 flex flex-col gap-2 rounded-2xl border px-4 py-3 text-[13.5px] sm:flex-row sm:items-center sm:justify-between"
         style={{ background: c.bg, borderColor: c.border, color: c.fg }}>
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon size={17} className="mt-0.5 shrink-0" />
        <span className="font-medium leading-snug">{text}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
        <a href={href} className="whitespace-nowrap rounded-xl px-3 py-1.5 text-[12.5px] font-bold text-white hover:opacity-90" style={{ background: c.btn }}>
          {cta}
        </a>
        {canClose && (
          <button type="button" aria-label="Fechar aviso" className="rounded-lg p-1 opacity-60 hover:opacity-100"
                  onClick={() => { try { sessionStorage.setItem('fc_plan_banner_off', '1'); } catch { /* sem storage */ } setDismissed(true); }}>
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
