import { Fragment, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Minus, Star, ChevronDown, Sparkles, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { COMPARISON, PLANS, PRICING_FAQ, PROMO, brl, monthlyEquivalent, promoActive, promoDiscountPct, yearlySavings, type Cycle, type PlanInfo, type PlanKey } from '@/lib/plans';

// ─── Número que "rola" ao mudar (cada dígito desliza como um contador) ───
function RollingDigit({ d }: { d: string }) {
  const reduce = useReducedMotion();
  if (!/\d/.test(d)) return <span>{d}</span>;
  const n = Number(d);
  return (
    <span className="relative inline-block h-[1em] overflow-hidden align-baseline" style={{ width: '0.62em' }}>
      <motion.span className="absolute left-0 top-0 flex flex-col" initial={false}
                   animate={{ y: `${-n}em` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 20 }}>
        {Array.from({ length: 10 }, (_, i) => <span key={i} className="block h-[1em] leading-none">{i}</span>)}
      </motion.span>
    </span>
  );
}

function RollingPrice({ value, decimals }: { value: number; decimals: boolean }) {
  const text = value.toLocaleString('pt-BR', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });
  const [int, dec] = text.split(',');
  return (
    <span className="inline-flex items-baseline fc-num leading-none" aria-label={brl(value, decimals)}>
      <span className="mr-1 text-[0.42em] font-bold self-start mt-[0.32em]" aria-hidden>R$</span>
      <span aria-hidden className="inline-flex">{int.split('').map((c, i) => <RollingDigit key={`${int.length}-${i}`} d={c} />)}</span>
      {dec && <span aria-hidden className="text-[0.45em] font-extrabold ml-0.5 self-start mt-[0.3em]">,{dec}</span>}
    </span>
  );
}

// ─── Confete leve ao escolher o anual ───
export function ConfettiBurst({ fire, count = 34, spread = 520 }: { fire: number; count?: number; spread?: number }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    id: `${fire}-${i}`,
    x: (Math.random() - 0.5) * spread,
    y: -80 - Math.random() * 220,
    r: (Math.random() - 0.5) * 540,
    c: ['#5B50F0', '#7A5AF8', '#F97316', '#12B76A', '#F5B700', '#EC4899'][i % 6],
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 10,
    d: 0.9 + Math.random() * 0.6,
  })), [fire, count, spread]);
  if (!fire || reduce) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-30" aria-hidden>
      {pieces.map((p) => (
        <motion.span key={p.id} className="absolute rounded-[2px]" style={{ width: p.w, height: p.h, background: p.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 260], opacity: [1, 1, 0], rotate: p.r }}
          transition={{ duration: p.d * 1.6, ease: 'easeOut', times: [0, 0.45, 1] }} />
      ))}
    </div>
  );
}

/** Contagem regressiva até o fim da promoção (atualiza a cada 30s) */
export function usePromo() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const left = Math.max(0, new Date(PROMO.endsAt).getTime() - now);
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  const mins = Math.floor((left % 3600000) / 60000);
  return { active: left > 0, days, hours, mins, text: days > 0 ? `${days}d ${hours}h` : `${hours}h ${mins}min` };
}

/** Faixa de Black Friday: chama atenção para o preço promocional e mostra quanto tempo falta */
export function PromoStrip({ className = '' }: { className?: string }) {
  const promo = usePromo();
  if (!promo.active) return null;
  return (
    <div role="note" className={`inline-flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-2xl px-4 py-2.5 text-[13.5px] font-bold ${className}`}
         style={{ background: 'linear-gradient(135deg, #111827, #1E1B4B)', color: '#FFFFFF', boxShadow: '0 12px 28px -14px rgba(17,24,39,0.7)' }}>
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wide" style={{ background: 'linear-gradient(135deg, #F97316, #F5B700)', color: '#1E1B4B' }}>
        <Sparkles size={12} /> {PROMO.name}
      </span>
      <span>Planos a partir de <b style={{ color: '#FDE68A' }}>R$ {PLANS[0].monthly}/mês</b></span>
      <span className="opacity-80">· promoção de lançamento até {PROMO.endsLabel}</span>
      <span className="rounded-full px-2.5 py-0.5 text-[12px] font-extrabold fc-num" style={{ background: 'rgba(255,255,255,0.14)' }}>Faltam {promo.text}</span>
    </div>
  );
}

export function CycleToggle({ cycle, onChange }: { cycle: Cycle; onChange: (c: Cycle) => void }) {
  const [fire, setFire] = useState(0);
  return (
    <div className="relative inline-flex items-center gap-3">
      <div role="radiogroup" aria-label="Forma de cobrança" className="glass-strong relative inline-flex rounded-full p-1">
        {(['monthly', 'yearly'] as Cycle[]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={cycle === c}
                  onClick={() => { if (c === 'yearly' && cycle !== 'yearly') setFire((f) => f + 1); onChange(c); }}
                  className="relative z-10 h-10 rounded-full px-5 text-[14px] font-bold transition-colors"
                  style={{ color: cycle === c ? '#FFFFFF' : 'var(--fc-text-700)' }}>
            {cycle === c && (
              <motion.span layoutId="fc-cycle-pill" className="absolute inset-0 -z-10 rounded-full"
                           style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 6px 16px -6px rgba(91,80,240,0.6)' }}
                           transition={{ type: 'spring', stiffness: 500, damping: 36 }} />
            )}
            {c === 'monthly' ? 'Mensal' : 'Anual'}
          </button>
        ))}
      </div>
      <span className="rounded-full px-3 py-1.5 text-[12.5px] font-bold" style={{ background: '#ECFDF3', color: '#027A48' }}>
        2 meses grátis no anual
      </span>
      <ConfettiBurst fire={fire} />
    </div>
  );
}

export type PlanAction = {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'outline' | 'current';
  /** Segunda opção embaixo do botão (ex.: pagar com Pix, sem cartão) */
  secondary?: { label: string; onClick: () => void; loading?: boolean; disabled?: boolean };
};

function PlanCard({ plan, cycle, action, index, compact = false }: { plan: PlanInfo; cycle: Cycle; action: PlanAction; index: number; compact?: boolean }) {
  const [more, setMore] = useState(false);
  const cut = compact && !more; // no celular, mostra só o começo da lista
  const total = plan.highlights.filter((h) => !h.endsWith(':')).length + (plan.whyMore?.length || 0);
  const yearly = cycle === 'yearly';
  const price = yearly ? monthlyEquivalent(plan) : plan.monthly;
  const promo = promoActive();
  const was = yearly ? Math.round((plan.listYearly / 12) * 100) / 100 : plan.listMonthly;
  const featured = !!plan.recommended;
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * index, duration: 0.4 }}
      className={`relative flex flex-col rounded-[26px] p-6 sm:p-7 ${featured ? 'lg:-mt-5 lg:pt-10' : 'lg:mt-3'}`}
      style={featured
        ? { background: 'linear-gradient(165deg, #1E1B4B 0%, #2D2A7A 55%, #4338CA 100%)', color: '#FFFFFF', boxShadow: '0 30px 60px -24px rgba(49,46,129,0.55)' }
        : { background: 'var(--fc-glass-bg-strong)', border: '1px solid var(--fc-glass-edge)', boxShadow: 'var(--fc-glass-shadow)', backdropFilter: 'blur(18px)' }}
    >
      {featured && (
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-extrabold shadow-lg"
              style={{ background: 'linear-gradient(135deg, #F97316, #F5B700)', color: '#1E1B4B' }}>
          <Star size={13} fill="currentColor" /> Mais escolhido
        </span>
      )}
      <p className="text-[13px] font-extrabold uppercase tracking-[0.14em]" style={{ color: featured ? '#C7C3FF' : 'var(--fc-primary)' }}>{plan.name}</p>
      <p className="mt-2 min-h-[44px] text-[14px] leading-snug" style={{ color: featured ? 'rgba(255,255,255,0.78)' : 'var(--fc-text-500)' }}>{plan.forWho}</p>

      {promo && (
        <div className="mt-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-extrabold uppercase tracking-wide"
                style={{ background: 'linear-gradient(135deg, #F97316, #F5B700)', color: '#1E1B4B' }}>{PROMO.name} · {promoDiscountPct(plan)}% off</span>
        </div>
      )}
      <div className={`${promo ? 'mt-2' : 'mt-5'} flex items-end gap-2`}>
        {promo && <span className="mb-1.5 text-[17px] font-bold line-through decoration-2" style={{ color: featured ? 'rgba(255,255,255,0.55)' : 'var(--fc-text-400, #98A2B3)' }} aria-label={`de ${brl(was, yearly)}`}>{brl(was, yearly)}</span>}
        <span className="text-[46px] font-extrabold leading-none tracking-tight"><RollingPrice value={price} decimals={yearly} /></span>
        <span className="mb-1 text-[13px] font-semibold" style={{ color: featured ? 'rgba(255,255,255,0.7)' : 'var(--fc-text-500)' }}>/ mês</span>
      </div>
      <div className="mt-1 h-10 text-[12.5px]" style={{ color: featured ? 'rgba(255,255,255,0.7)' : 'var(--fc-text-500)' }}>
        <AnimatePresence mode="wait">
          {yearly ? (
            <motion.p key="y" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
              {promo && <s className="mr-1 opacity-70">{brl(plan.listYearly)}</s>}{brl(plan.yearly)} cobrados por ano<br />
              <b style={{ color: featured ? '#86EFAC' : '#039855' }}>Você economiza {brl(yearlySavings(plan))}</b>
            </motion.p>
          ) : (
            <motion.p key="m" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
              No cartão (renova sozinho) ou no Pix<br />Sem fidelidade, cancele quando quiser
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <button type="button" onClick={action.onClick} disabled={action.disabled || action.loading}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold transition-all active:scale-[0.99] disabled:cursor-not-allowed"
              style={action.variant === 'current'
                ? { background: featured ? 'rgba(255,255,255,0.12)' : 'var(--fc-bg)', color: featured ? '#FFFFFF' : 'var(--fc-text-500)', border: '1px dashed currentColor' }
                : featured || action.variant === 'primary'
                  ? { background: featured ? '#FFFFFF' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)', color: featured ? '#1E1B4B' : '#FFFFFF', boxShadow: '0 10px 24px -12px rgba(0,0,0,0.4)' }
                  : { background: 'transparent', color: 'var(--fc-text-900)', border: '1.5px solid var(--fc-border-md)' }}>
        {action.loading ? <Loader2 size={17} className="animate-spin" /> : null}
        {action.label}
        {!action.loading && action.variant !== 'current' && <ArrowRight size={16} />}
      </button>
      {action.secondary && (
        <button type="button" onClick={action.secondary.onClick} disabled={action.secondary.disabled || action.secondary.loading}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold transition-colors disabled:opacity-60"
                style={{ color: featured ? '#FFFFFF' : 'var(--fc-text-700)', background: featured ? 'rgba(255,255,255,0.08)' : 'transparent' }}>
          {action.secondary.loading ? <Loader2 size={16} className="animate-spin" /> : <PixIcon size={16} />}
          {action.secondary.label}
        </button>
      )}

      <div className="my-6 h-px" style={{ background: featured ? 'rgba(255,255,255,0.14)' : 'var(--fc-border)' }} />

      <ul className="space-y-2.5">
        {plan.highlights.map((h, hi) => (
          <li key={h} className={`items-start gap-2.5 text-[14px] ${cut && hi >= 4 ? 'hidden lg:flex' : 'flex'}`} style={{ color: featured ? '#FFFFFF' : 'var(--fc-text-700)' }}>
            {h.endsWith(':') ? <span className="font-bold">{h}</span> : (<><Check size={17} className="mt-0.5 shrink-0" style={{ color: featured ? '#A5B4FC' : '#12B76A' }} /> {h}</>)}
          </li>
        ))}
        {plan.whyMore?.map((w) => (
          <li key={w.title} className={`items-start gap-2.5 text-[14px] ${cut ? 'hidden lg:flex' : 'flex'}`} style={{ color: featured ? '#FFFFFF' : 'var(--fc-text-700)' }}>
            <Check size={17} className="mt-0.5 shrink-0" style={{ color: featured ? '#A5B4FC' : '#12B76A' }} />
            <span><b>{w.title}</b>{w.soon && <SoonBadge dark={featured} />} <span style={{ color: featured ? 'rgba(255,255,255,0.68)' : 'var(--fc-text-500)' }}>— {w.gain}</span></span>
          </li>
        ))}
      </ul>
      {compact && total > 4 && (
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}
                className="mt-4 inline-flex h-10 items-center gap-1.5 self-start text-[13.5px] font-bold lg:hidden"
                style={{ color: featured ? '#C7C3FF' : 'var(--fc-primary)' }}>
          {more ? 'Mostrar menos' : `Ver tudo o que entra (${total})`}
          <ChevronDown size={15} className="transition-transform" style={{ transform: more ? 'rotate(180deg)' : undefined }} />
        </button>
      )}
    </motion.div>
  );
}

/** Símbolo do Pix (desenho simples, sem a marca oficial) */
export function PixIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 12h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Selo para recursos anunciados que ainda estão sendo finalizados. */
export function SoonBadge({ dark }: { dark?: boolean }) {
  return (
    <span className="ml-1.5 inline-flex translate-y-[-1px] items-center rounded-full px-1.5 py-[1px] align-middle text-[10.5px] font-bold uppercase tracking-wide"
          style={dark ? { background: 'rgba(255,255,255,0.14)', color: '#FDE68A' } : { background: '#FFFAEB', color: '#B54708' }}>
      Em breve
    </span>
  );
}

export function PlanCards({ cycle, actionFor, compact }: { cycle: Cycle; actionFor: (p: PlanInfo) => PlanAction; compact?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-5 pt-4 lg:grid-cols-3 lg:items-start lg:gap-6">
      {PLANS.map((p, i) => <PlanCard key={p.key} plan={p} cycle={cycle} action={actionFor(p)} index={i} compact={compact} />)}
    </div>
  );
}

export function ComparisonTable({ current }: { current?: PlanKey | null }) {
  const [open, setOpen] = useState(false);
  const Cell = ({ v, featured }: { v: boolean | string; featured: boolean }) => (
    <td className="px-3 py-3 text-center" style={featured ? { background: 'rgba(91,80,240,0.05)' } : undefined}>
      {typeof v === 'string' ? <span className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{v}</span>
        : v ? <Check size={18} className="mx-auto" style={{ color: '#12B76A' }} aria-label="Incluso" />
          : <Minus size={16} className="mx-auto" style={{ color: 'var(--fc-text-300)' }} aria-label="Não incluso" />}
    </td>
  );
  return (
    <div className="glass-strong overflow-hidden rounded-[24px]">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="flex w-full items-center justify-between gap-3 px-6 py-5 text-left">
        <span>
          <span className="block text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Compare todos os recursos</span>
          <span className="block text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Veja, item por item, o que entra em cada plano</span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown size={20} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
            <div className="overflow-x-auto px-2 pb-4 sm:px-4">
              <table className="w-full min-w-[560px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-transparent px-3 py-3 text-left text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--fc-text-300)' }}>Recurso</th>
                    {PLANS.map((p) => (
                      <th key={p.key} className="px-3 py-3 text-center text-[13px] font-extrabold" style={{ color: p.recommended ? 'var(--fc-primary)' : 'var(--fc-text-900)', background: p.recommended ? 'rgba(91,80,240,0.05)' : undefined, borderRadius: p.recommended ? '12px 12px 0 0' : undefined }}>
                        {p.name}{current === p.key && <span className="block text-[10.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>seu plano</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((g) => (
                    <Fragment key={g.group}>
                      <tr><td colSpan={4} className="px-3 pb-1.5 pt-5 text-[12px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--fc-primary)' }}>{g.group}</td></tr>
                      {g.rows.map((r) => (
                        <tr key={r.label} className="text-[14px]" style={{ color: 'var(--fc-text-700)' }}>
                          <td className="border-t px-3 py-3" style={{ borderColor: 'var(--fc-border)' }}>
                            {r.label}
                            {r.hint && <SoonBadge />}
                          </td>
                          {r.values.map((v, i) => <Cell key={i} v={v} featured={!!PLANS[i].recommended} />)}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PricingFAQ() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="space-y-2.5">
      {PRICING_FAQ.map((f, i) => (
        <div key={f.q} className="glass-strong overflow-hidden rounded-2xl">
          <button type="button" onClick={() => setOpenIdx(openIdx === i ? null : i)} aria-expanded={openIdx === i}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
            <span className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{f.q}</span>
            <motion.span animate={{ rotate: openIdx === i ? 180 : 0 }} className="shrink-0"><ChevronDown size={18} /></motion.span>
          </button>
          <AnimatePresence initial={false}>
            {openIdx === i && (
              <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        className="px-5 pb-4 text-[14px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
                {f.a}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}

export function Guarantees() {
  const items = [
    { icon: Sparkles, title: '14 dias grátis', text: 'Tudo liberado, sem cartão.' },
    { icon: ShieldCheck, title: 'Reembolso em 7 dias', text: 'Não gostou? Devolvemos tudo.' },
    { icon: Check, title: 'Sem fidelidade', text: 'Cancele quando quiser.' },
    { icon: PixIcon, title: 'Cartão ou Pix', text: 'Sem cartão? Pague mês a mês no Pix.' },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((it) => (
        <div key={it.title} className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: 'var(--fc-primary-lt)', color: 'var(--fc-primary)' }}>
            <it.icon size={18} />
          </span>
          <span>
            <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{it.title}</span>
            <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{it.text}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
