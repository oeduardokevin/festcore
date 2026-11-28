import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CreditCard, Sparkles, AlertTriangle, CheckCircle2, Undo2, ExternalLink, Loader2, CalendarClock, X, PartyPopper } from 'lucide-react';
import { toast } from 'sonner';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { PLANS, billing, brl, planByKey, type BillingStatus, type Cycle, type PlanInfo } from '@/lib/plans';
import { ContractUsageMeter } from './ContractUsageMeter';
import { usePlanUsage } from '@/hooks/usePlanUsage';
import { ComparisonTable, CycleToggle, Guarantees, PixIcon, PlanCards, PricingFAQ, type PlanAction } from './PricingTable';

const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : '');

const REFUND_REASONS = [
  'Achei caro para o meu momento',
  'Faltou um recurso que eu preciso',
  'Achei difícil de usar',
  'Vou usar outro sistema',
  'Outro motivo',
];

/** Configurações → Plano: situação da assinatura, troca de plano, cartão, faturas e reembolso. */
export default function BillingPanel() {
  const { tenant, plan, isTrialing, trialDaysLeft, refreshTenant } = useTenant();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [cycle, setCycle] = useState<Cycle>((tenant as any)?.billing_cycle === 'yearly' ? 'yearly' : 'monthly');
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [isOwner, setIsOwner] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState(REFUND_REASONS[0]);
  const polling = useRef(false);
  const { usage } = usePlanUsage();

  const t: any = tenant;
  const planKey = (t?.plan || (plan as any)?.name) as string | undefined;
  const activePlan = ['active', 'past_due'].includes(t?.plan_status) && (!t?.plan_expires_at || new Date(t.plan_expires_at) > new Date());
  const currentPlan = activePlan ? planByKey(planKey) : undefined;
  const onPix = t?.billing_method === 'pix' && !t?.stripe_subscription_id;
  const daysLeft = t?.plan_expires_at ? Math.ceil((new Date(t.plan_expires_at).getTime() - Date.now()) / 86400000) : null;

  const loadStatus = useCallback(async () => {
    if (!tenant) return;
    try {
      setStatus(await billing.status(tenant.id));
      setNotConfigured(false);
    } catch (e: any) {
      if (/não foi configurada|configurada/i.test(e.message)) setNotConfigured(true);
    }
  }, [tenant?.id]);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  useEffect(() => {
    if (!user || !tenant) return;
    (supabase as any).from('tenant_members').select('role').eq('tenant_id', tenant.id).eq('user_id', user.id).maybeSingle()
      .then(({ data }: any) => setIsOwner(!data || ['owner', 'admin'].includes(data.role)));
  }, [user?.id, tenant?.id]);

  // Voltando da Stripe
  useEffect(() => {
    const checkout = params.get('checkout');
    const changed = params.get('changed');
    if (!checkout && !changed) return;
    const planParam = params.get('plan');
    const clean = () => { const p = new URLSearchParams(params); ['checkout', 'plan', 'changed', 'pix'].forEach((k) => p.delete(k)); setParams(p, { replace: true }); };
    if (checkout === 'cancel') { toast('Assinatura não concluída', { description: 'Nada foi cobrado. Você pode assinar quando quiser.' }); clean(); return; }
    if (polling.current) return;
    polling.current = true;
    setCelebrate(planByKey(planParam)?.name || 'novo');
    if (params.get('pix')) toast('Pix recebido? O plano é liberado assim que o banco confirmar', { description: 'Normalmente leva alguns segundos. Se você ainda não pagou, o QR Code vale por 1 hora.' });
    // Espera a Stripe avisar o FestCore (alguns segundos) e atualiza o plano na tela
    let tries = 0;
    const tick = async () => {
      tries++;
      await refreshTenant();
      await loadStatus();
      if (tries < 10) window.setTimeout(tick, 2000);
      else polling.current = false;
    };
    tick();
    clean();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { toast.error(e.message); setBusy(null); }
  };

  const pixOption = (p: PlanInfo): PlanAction['secondary'] => {
    const key = `pix-${p.key}`;
    const renew = onPix && currentPlan?.key === p.key && (t?.billing_cycle || 'monthly') === cycle;
    return {
      label: renew ? `Pagar mais ${cycle === 'yearly' ? '1 ano' : '1 mês'} com Pix` : 'Pagar com Pix (sem cartão)',
      loading: busy === key,
      onClick: () => run(key, () => billing.pix(tenant!.id, p.key, cycle)),
    };
  };

  const actionFor = (p: PlanInfo): PlanAction => {
    const key = `plan-${p.key}`;
    if (!isOwner) return { label: 'Só o dono da conta assina', disabled: true, variant: 'outline' };
    if (notConfigured) return { label: 'Em breve', disabled: true, variant: 'outline' };
    const sameCycle = (t?.billing_cycle || 'monthly') === cycle;
    // Assinatura no cartão ativa: troca pelo portal (Pix só depois que o período do cartão acabar)
    if (activePlan && t?.stripe_subscription_id) {
      if (currentPlan?.key === p.key && sameCycle) return { label: 'Seu plano atual', disabled: true, variant: 'current' };
      return { label: currentPlan?.key === p.key ? `Mudar para ${cycle === 'yearly' ? 'anual' : 'mensal'}` : `Mudar para ${p.name}`,
               loading: busy === key, onClick: () => run(key, () => billing.change(tenant!.id, p.key, cycle)), variant: p.recommended ? 'primary' : 'outline' };
    }
    if (currentPlan?.key === p.key && sameCycle && onPix) {
      return { label: 'Seu plano atual', disabled: true, variant: 'current', secondary: pixOption(p) };
    }
    return { label: onPix && activePlan ? `Assinar ${p.name} no cartão` : `Assinar ${p.name}`, loading: busy === key,
             onClick: () => run(key, () => billing.subscribe(tenant!.id, p.key, cycle)), variant: p.recommended ? 'primary' : 'outline',
             secondary: pixOption(p) };
  };

  const doRefund = async () => {
    if (!tenant) return;
    setBusy('refund');
    try {
      const r = await billing.refund(tenant.id, refundReason);
      setRefundOpen(false);
      toast.success('Reembolso feito', { description: `${brl(r.amount, true)} voltam para o seu cartão. O prazo depende do seu banco.` });
      await refreshTenant();
      await loadStatus();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const sub = status?.subscription;
  const pastDue = t?.plan_status === 'past_due' || sub?.status === 'past_due';

  return (
    <div className="space-y-6">
      {/* Comemoração ao assinar */}
      <AnimatePresence>
        {celebrate && (
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}
                      className="relative overflow-hidden rounded-3xl p-6 text-white"
                      style={{ background: 'linear-gradient(135deg, #1E1B4B, #4338CA 60%, #7A5AF8)' }}>
            <button type="button" onClick={() => setCelebrate(null)} aria-label="Fechar" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10"><X size={18} /></button>
            <PartyPopper size={30} />
            <p className="mt-3 text-[22px] font-extrabold">Plano {celebrate} ativado!</p>
            <p className="mt-1 max-w-lg text-[14px] text-white/80">Obrigado por assinar o FestCore. No Pix, o plano é liberado assim que o banco confirmar o pagamento. Os recursos do plano já estão liberados. Se a tela ainda não mudou, aguarde alguns segundos.</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Situação atual */}
      <div className="glass-strong rounded-3xl p-5 sm:p-6">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--fc-text-300)' }}>Sua assinatura</p>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: pastDue ? '#FEF3F2' : isTrialing ? '#FFFAEB' : 'var(--fc-primary-lt)', color: pastDue ? '#D92D20' : isTrialing ? '#DC6803' : 'var(--fc-primary)' }}>
              {pastDue ? <AlertTriangle size={22} /> : isTrialing ? <Sparkles size={22} /> : <CreditCard size={22} />}
            </span>
            <div>
              {isTrialing && !currentPlan ? (
                <>
                  <p className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Teste grátis · {trialDaysLeft > 0 ? `faltam ${trialDaysLeft} dia${trialDaysLeft > 1 ? 's' : ''}` : 'termina hoje'}</p>
                  <p className="mt-0.5 text-[14px]" style={{ color: 'var(--fc-text-500)' }}>Tudo liberado até {fmtDate(t?.trial_ends_at)}. Assine agora e a primeira cobrança só acontece quando o teste acabar.</p>
                </>
              ) : currentPlan ? (
                <>
                  <p className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>
                    Plano {currentPlan.name} <span className="text-[14px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>· {t?.billing_cycle === 'yearly' ? 'anual' : 'mensal'}</span>
                  </p>
                  <p className="mt-0.5 text-[14px]" style={{ color: pastDue ? '#B42318' : 'var(--fc-text-500)' }}>
                    {onPix
                      ? (daysLeft !== null && daysLeft <= 5
                          ? `Pago com Pix até ${fmtDate(t?.plan_expires_at)} (${daysLeft <= 0 ? 'vence hoje' : `faltam ${daysLeft} dia${daysLeft > 1 ? 's' : ''}`}). Pague o próximo ${t?.billing_cycle === 'yearly' ? 'ano' : 'mês'} para continuar usando.`
                          : `Pago com Pix até ${fmtDate(t?.plan_expires_at)}. Sem renovação automática: avisamos antes de vencer.`)
                      : pastDue
                      ? `O último pagamento não foi aprovado. Atualize o cartão até ${fmtDate(t?.plan_expires_at)} para não voltar ao plano Grátis.`
                      : sub?.cancel_at_period_end
                        ? `Assinatura cancelada. Você usa até ${fmtDate(sub.current_period_end)}.`
                        : sub?.status === 'trialing'
                          ? `Primeira cobrança de ${brl(sub.amount || 0, true)} em ${fmtDate(sub.trial_end)}.`
                          : sub?.current_period_end
                            ? `Próxima cobrança de ${brl(sub.amount || 0, true)} em ${fmtDate(sub.current_period_end)}.`
                            : `Renova em ${fmtDate(t?.plan_expires_at)}.`}
                  </p>
                  {t?.billing_method === 'pix_auto' && (
                    <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-300)' }}>Pix Automático: o banco debita sozinho a cada período e avisa 3 dias antes.</p>
                  )}
                  {sub?.card && (
                    <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-300)' }}>Cartão {sub.card.brand?.toUpperCase()} final {sub.card.last4}</p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Plano Grátis</p>
                  <p className="mt-0.5 text-[14px]" style={{ color: 'var(--fc-text-500)' }}>Agenda, clientes, visitas, financeiro simples e até 3 contratos novos por mês. O site de reservas está fora do ar. Assine abaixo e tudo volta na hora — seus dados continuam guardados.</p>
                </>
              )}
            </div>
          </div>

          {isOwner && !notConfigured && onPix && currentPlan && (
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <button type="button" onClick={() => run('pix-renew', () => billing.pix(tenant!.id, currentPlan.key, (t?.billing_cycle || 'monthly') as Cycle))} disabled={busy === 'pix-renew'}
                      className="inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-[14px] font-bold text-white disabled:opacity-60"
                      style={{ background: daysLeft !== null && daysLeft <= 5 ? '#D92D20' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                {busy === 'pix-renew' ? <Loader2 size={16} className="animate-spin" /> : <PixIcon size={16} />}
                Pagar {t?.billing_cycle === 'yearly' ? 'mais 1 ano' : 'mais 1 mês'} com Pix
              </button>
            </div>
          )}
          {isOwner && !notConfigured && !onPix && (t?.stripe_customer_id || pastDue) && (
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <button type="button" onClick={() => run('portal', () => billing.portal(tenant!.id))} disabled={busy === 'portal'}
                      className="inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-[14px] font-bold disabled:opacity-60"
                      style={pastDue ? { background: '#D92D20', color: '#FFFFFF' } : { background: 'var(--fc-bg)', color: 'var(--fc-text-900)', border: '1px solid var(--fc-border-md)' }}>
                {busy === 'portal' ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
                {pastDue ? 'Atualizar forma de pagamento' : t?.billing_method === 'pix_auto' ? 'Faturas e cancelamento' : 'Cartão, faturas e cancelamento'}
              </button>
            </div>
          )}
        </div>

        {usage?.contracts_limit != null && <div className="mt-5"><ContractUsageMeter usage={usage} compact /></div>}

        {status?.can_refund && isOwner && (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between" style={{ background: 'var(--fc-bg)' }}>
            <p className="flex items-start gap-2.5 text-[13.5px]" style={{ color: 'var(--fc-text-700)' }}>
              <CalendarClock size={17} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-primary)' }} />
              <span>Não gostou? Você pode pedir o <b>reembolso integral</b> até {fmtDate(status.refund_deadline)}.</span>
            </p>
            <button type="button" onClick={() => setRefundOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-[13.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-700)', border: '1px solid var(--fc-border-md)' }}>
              <Undo2 size={15} /> Pedir reembolso
            </button>
          </div>
        )}
        {status?.refund && (
          <p className="mt-4 flex items-center gap-2 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
            <CheckCircle2 size={16} style={{ color: '#12B76A' }} /> Reembolso de {brl(Number(status.refund.amount), true)} feito em {fmtDate(status.refund.created_at)}.
          </p>
        )}
        {notConfigured && (
          <p className="mt-4 rounded-2xl p-3.5 text-[13.5px]" style={{ background: '#FFFAEB', color: '#93370D' }}>
            A assinatura online está sendo ativada. Em breve você poderá assinar por aqui.
          </p>
        )}
        {status?.mode === 'test' && !notConfigured && (
          <p className="mt-3 text-[12px]" style={{ color: 'var(--fc-text-300)' }}>Modo de teste da Stripe: nenhum valor é cobrado de verdade.</p>
        )}
      </div>

      {/* Planos */}
      <div className="pt-2">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <h2 className="text-[24px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>
            {currentPlan ? 'Mude de plano quando quiser' : 'Escolha o plano do seu espaço'}
          </h2>
          <p className="max-w-xl text-[14px]" style={{ color: 'var(--fc-text-500)' }}>
            Ao subir de plano, os recursos são liberados na hora e você paga só a diferença. Ao descer, a mudança vale na próxima renovação.
          </p>
          <div className="mt-2"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
        </div>
        <PlanCards cycle={cycle} actionFor={actionFor} />
      </div>

      {/* Pix: como funciona */}
      <div className="glass flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-start sm:p-6">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#ECFDF3', color: '#039855' }}><PixIcon size={22} /></span>
        <div>
          <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Não tem cartão? Assine com Pix</p>
          <ul className="mt-2 space-y-1.5 text-[14px]" style={{ color: 'var(--fc-text-500)' }}>
            <li>• <b style={{ color: 'var(--fc-text-700)' }}>Pix Automático:</b> toque em <b style={{ color: 'var(--fc-text-700)' }}>Assinar</b>, escolha Pix e autorize uma vez no app do banco. Depois o Pix é debitado sozinho a cada período, e o banco avisa 3 dias antes.</li>
            <li>• <b style={{ color: 'var(--fc-text-700)' }}>Pix avulso:</b> toque em <b style={{ color: 'var(--fc-text-700)' }}>Pagar com Pix</b> e pague 1 mês (ou 1 ano, com 2 meses grátis) por vez, sem cobrança automática. Avisamos antes de vencer.</li>
            <li>• Pagando antes de vencer, os dias se somam: você não perde nenhum.</li>
          </ul>
        </div>
      </div>

      <Guarantees />
      <ComparisonTable current={currentPlan?.key} />
      <div>
        <h3 className="mb-3 text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Perguntas frequentes</h3>
        <PricingFAQ />
      </div>

      {/* Reembolso */}
      <AnimatePresence>
        {refundOpen && (
          <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => busy !== 'refund' && setRefundOpen(false)}>
            <motion.div role="dialog" aria-label="Pedir reembolso" onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-t-[28px] bg-white p-6 sm:rounded-[28px]"
                        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
              <p className="text-[20px] font-extrabold" style={{ color: '#101828' }}>Pedir reembolso</p>
              <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: '#667085' }}>
                Devolvemos o valor inteiro do primeiro pagamento no mesmo cartão. A assinatura é cancelada e o acesso ao painel é pausado na hora. Seus dados ficam guardados por 90 dias, caso queira voltar.
              </p>
              <p className="mt-4 text-[13px] font-semibold" style={{ color: '#344054' }}>Pode contar o motivo? (ajuda a melhorar o FestCore)</p>
              <div className="mt-2 space-y-1.5">
                {REFUND_REASONS.map((r) => (
                  <label key={r} className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] hover:bg-gray-50" style={{ color: '#344054', border: `1px solid ${refundReason === r ? '#5B50F0' : '#EAECF0'}` }}>
                    <input type="radio" name="refund-reason" checked={refundReason === r} onChange={() => setRefundReason(r)} className="accent-[#5B50F0]" /> {r}
                  </label>
                ))}
              </div>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setRefundOpen(false)} disabled={busy === 'refund'} className="h-12 flex-1 rounded-2xl text-[14px] font-semibold hover:bg-gray-50" style={{ color: '#475467' }}>Voltar</button>
                <button type="button" onClick={doRefund} disabled={busy === 'refund'}
                        className="flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white disabled:opacity-60" style={{ background: '#D92D20' }}>
                  {busy === 'refund' && <Loader2 size={16} className="animate-spin" />} Confirmar reembolso
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { PLANS };
