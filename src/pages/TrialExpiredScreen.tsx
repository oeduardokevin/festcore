import { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, LogOut, AlertTriangle, Loader2, ExternalLink, ArrowRight, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { billing, type Cycle, type PlanInfo } from '@/lib/plans';
import { CycleToggle, Guarantees, PlanCards, type PlanAction } from '@/components/billing/PricingTable';

/** Tela quando o teste grátis acabou ou o plano venceu: escolher um plano e voltar a usar. */
export function TrialExpiredScreen({ onContinueFree }: { onContinueFree?: () => void } = {}) {
  const { tenant } = useTenant();
  const { signOut } = useAuth();
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [busy, setBusy] = useState<string | null>(null);
  const t: any = tenant;
  const wasSubscriber = !!t?.stripe_subscription_id;
  const pastDue = t?.plan_status === 'past_due';
  const wasPix = t?.billing_method === 'pix';

  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { toast.error(e.message); setBusy(null); }
  };

  const actionFor = (p: PlanInfo): PlanAction => ({
    label: `Assinar ${p.name}`,
    variant: p.recommended ? 'primary' : 'outline',
    loading: busy === p.key,
    onClick: () => tenant && go(p.key, () => billing.subscribe(tenant.id, p.key, cycle)),
    secondary: { label: 'Pagar com Pix (sem cartão)', loading: busy === `pix-${p.key}`,
                 onClick: () => tenant && go(`pix-${p.key}`, () => billing.pix(tenant.id, p.key, cycle)) },
  });

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden" style={{ background: 'var(--fc-bg)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>
      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>FestCore</span>
          </div>
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>
            <LogOut size={15} /> Sair
          </button>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-10 max-w-2xl text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white"
                style={{ background: pastDue ? '#D92D20' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 16px 32px -12px rgba(91,80,240,0.5)' }}>
            {pastDue ? <AlertTriangle size={28} /> : <Lock size={28} />}
          </span>
          <h1 className="mt-5 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]" style={{ color: 'var(--fc-text-900)' }}>
            {pastDue ? 'Pagamento pendente' : wasPix ? 'Seu plano venceu' : wasSubscriber ? 'Sua assinatura terminou' : 'Seu teste grátis terminou'}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
            {pastDue
              ? <>Não conseguimos cobrar a assinatura de <b>{tenant?.name}</b>. Atualize o cartão para liberar o acesso de novo.</>
              : <>Escolha um plano para continuar com tudo em <b>{tenant?.name}</b>. Se preferir, siga no <b>plano Grátis</b>: seus clientes, contratos e agenda continuam guardados, mas o site de reservas fica fora do ar. Pode pagar no cartão ou no Pix, sem cartão.</>}
          </p>
          {(pastDue || wasSubscriber) && tenant && (
            <button type="button" onClick={() => go('portal', () => billing.portal(tenant.id))} disabled={busy === 'portal'}
                    className="mt-5 inline-flex h-12 items-center gap-2 rounded-2xl px-5 text-[15px] font-bold text-white disabled:opacity-60"
                    style={{ background: pastDue ? '#D92D20' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
              {busy === 'portal' ? <Loader2 size={17} className="animate-spin" /> : <ExternalLink size={17} />}
              {pastDue ? 'Atualizar cartão' : 'Ver minha assinatura'}
            </button>
          )}
        </motion.div>

        {onContinueFree && <FreePlanCard onContinue={onContinueFree} />}

        {!pastDue && (
          <>
            <div className="mb-8 mt-10 flex justify-center"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
            <PlanCards cycle={cycle} actionFor={actionFor} />
            <div className="mt-10"><Guarantees /></div>
          </>
        )}
      </div>
    </div>
  );
}

const FREE_YES = ['Agenda, clientes e visitas', 'Até 3 contratos novos por mês, com assinatura digital', 'Financeiro simples', '1 usuário'];
const FREE_NO = ['Site de reservas (fica fora do ar)', 'Orçamentos, relatórios e IA'];

/** Opção de seguir no plano Grátis sem perder nada. */
function FreePlanCard({ onContinue }: { onContinue: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                className="mx-auto mt-8 max-w-2xl rounded-3xl border bg-white/80 p-5 sm:p-6"
                style={{ borderColor: 'var(--fc-border, #E4E7EC)' }}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--fc-text-500)' }}>Plano Grátis · R$ 0</p>
          <p className="mt-1 text-[17px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Ainda não quer assinar?</p>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Continue usando o básico. Assine quando quiser e tudo volta na hora.</p>
        </div>
        <button type="button" onClick={onContinue}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border px-4 text-[14px] font-bold transition hover:bg-black/[0.03]"
                style={{ borderColor: 'var(--fc-border, #D0D5DD)', color: 'var(--fc-text-900)' }}>
          Continuar no Grátis <ArrowRight size={16} />
        </button>
      </div>
      <div className="mt-4 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
        {FREE_YES.map((t) => <span key={t} className="flex items-start gap-2" style={{ color: 'var(--fc-text-700, #344054)' }}><Check size={15} className="mt-0.5 shrink-0" color="#12B76A" />{t}</span>)}
        {FREE_NO.map((t) => <span key={t} className="flex items-start gap-2" style={{ color: 'var(--fc-text-500)' }}><X size={15} className="mt-0.5 shrink-0" color="#98A2B3" />{t}</span>)}
      </div>
    </motion.div>
  );
}
