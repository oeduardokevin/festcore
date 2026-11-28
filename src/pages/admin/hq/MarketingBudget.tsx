// Marketing → Quanto investir (Etapa 3C-2): limite seguro de anúncios pelo caixa projetado, ROAS e payback.
// Só números reais. Sem saldo de caixa, sem ticket médio ou sem pagantes, aparece "—" e o motivo. A decisão de gastar é sempre do CEO.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useValuesHidden } from '@/components/kit/finora';
import { Empty, Field, Input, PeriodPicker, SectionHead, TONES } from '@/components/hq/ui';
import { brlFmt, fetchMetrics, pct, periodRange, type HqMetrics, type PeriodKey } from '@/lib/hq';
import { budgetFromMetrics, returnOnAds, safeBudget, type Mkt } from '@/lib/hqMarketing';

const db = supabase as any;
const num = (v: string) => Number(String(v).replace(',', '.')) || 0;

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className="rounded-2xl p-3.5" style={{ background: tone ? TONES[tone].bg : 'var(--fc-bg)' }}>
      <p className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{label}</p>
      <p className="fc-num mt-1 text-[22px] font-extrabold leading-none" style={{ color: tone ? TONES[tone].fg : 'var(--fc-text-900)' }}>{value}</p>
      {sub && <p className="mt-1.5 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{sub}</p>}
    </div>
  );
}

export default function MarketingBudget() {
  const hidden = useValuesHidden();
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [custom, setCustom] = useState(() => periodRange('30d'));
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const [fin, setFin] = useState<HqMetrics | null>(null);
  const [mk, setMk] = useState<Mkt | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reserve, setReserve] = useState('3');
  const [horizon, setHorizon] = useState('3');

  useEffect(() => {
    let live = true; setErr(null);
    Promise.all([fetchMetrics(range.from, range.to), db.rpc('hq_marketing', { p_from: range.from, p_to: range.to })])
      .then(([f, a]: any[]) => { if (!live) return; if (a.error) { setErr(a.error.message); return; } setFin(f as HqMetrics); setMk(a.data as Mkt); })
      .catch((e: any) => live && setErr(e?.message ?? 'Erro ao carregar'));
    return () => { live = false; };
  }, [range]);

  const money = (v: number | null, cents = true) => (v == null ? '—' : hidden ? 'R$ •••' : brlFmt(v, cents));
  const input = useMemo(() => (fin ? budgetFromMetrics(fin, num(reserve), Math.min(12, Math.max(1, Math.round(num(horizon) || 3)))) : null), [fin, reserve, horizon]);
  const b = useMemo(() => (input ? safeBudget(input) : null), [input]);

  if (err) return <section className="fc-tile"><Empty icon={<AlertTriangle size={22} />} title="Cálculo indisponível" text={err} /></section>;
  if (!fin || !mk || !b || !input) return <div className="grid h-52 place-items-center"><Loader2 className="animate-spin" style={{ color: 'var(--fc-text-300)' }} /></div>;

  const spend = mk.gasto.periodo;
  const r = returnOnAds(spend, mk.metricas.pagantes, mk.metricas.mrr_novo, fin.revenue.arpu, fin.operation.contribution_margin, fin.retention.ltv);
  const used = mk.gasto.mes;
  const left = b.ok ? Math.max(0, b.safeMonthly - used) : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: TONES.info.bg, color: TONES.info.fg }}>
        Este limite sai do <b>caixa projetado</b> (saldo + a receber − a pagar, no cenário conservador), não do saldo de hoje. É uma referência para você decidir; nenhum gasto é feito ou alterado por aqui.
      </section>

      <section className="fc-tile grid gap-3">
        <SectionHead title="Quanto posso investir com segurança" hint="Sem deixar o caixa cair abaixo da reserva" />
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label="Reserva (meses de custos)"><Input inputMode="decimal" value={reserve} onChange={(e) => setReserve(e.target.value)} /></Field>
          <Field label="Horizonte (meses)"><Input inputMode="numeric" value={horizon} onChange={(e) => setHorizon(e.target.value)} /></Field>
        </div>
        {!b.ok ? (
          <p className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: TONES.warn.bg, color: TONES.warn.fg }}>{b.why}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <Stat label="Por mês" value={money(b.safeMonthly, false)} sub={`≈ ${money(b.safeDaily)} por dia`} tone={b.safeTotal > 0 ? 'good' : 'bad'} />
              <Stat label={`Total em ${input.horizon} meses`} value={money(b.safeTotal, false)} />
              <Stat label="Já gasto este mês" value={money(used)} sub={left != null ? `restam ${money(left, false)} do limite mensal` : undefined} />
              <Stat label="Caixa de partida" value={money(b.startCash, false)} sub={`reserva ${money(b.reserve, false)} (${reserve} mês(es) de custos)`} />
            </div>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
              No cenário conservador o caixa chega a {money(b.minCash, false)}{b.minMonth ? ` no mês +${b.minMonth}` : ''}. Premissas reais: {fin.customers.paying} pagante(s), ticket {money(fin.revenue.arpu)}, custos {money(input.monthlyCosts, false)}/mês, churn {pct(input.churnPct)} e {Math.round(input.newPerMonth * 10) / 10} novo(s)/mês nos últimos 3 meses.
              {input.monthlyCosts <= 0 && ' Atenção: não há custos mensais lançados, então a reserva ficou em R$ 0. Lance as despesas em Financeiro para o limite ficar confiável.'}
              {b.safeTotal <= 0 && ' O caixa projetado não cobre a reserva: o limite seguro é R$ 0. Reduza a reserva só se for uma decisão consciente.'}
            </p>
          </>
        )}
      </section>

      <PeriodPicker value={period} onChange={setPeriod} custom={custom} onCustom={setCustom} />
      <section className="fc-tile grid gap-3">
        <SectionHead title="Retorno do que foi investido" hint={`Período: gasto informado pela Meta · ${r.basis}`} />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat label="Gasto (Meta)" value={money(spend)} />
          <Stat label="CAC" value={money(r.cac)} sub={r.cac == null ? 'ainda sem pagantes' : 'gasto ÷ pagantes'} />
          <Stat label="ROAS" value={r.roas == null ? '—' : `${r.roas.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}×`} sub="MRR novo ÷ gasto" />
          <Stat label="Payback" value={r.payback == null ? '—' : `${r.payback.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses`} sub="CAC ÷ (ticket × margem de contribuição)" />
        </div>
        <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
          LTV ÷ CAC: {r.ltvCac == null ? '—' : `${r.ltvCac.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×`}.
          {r.payback == null && fin.operation.contribution_margin == null && ' Payback precisa de margem de contribuição real (há receita líquida no período?).'}
          {' '}Com poucos pagantes estes números oscilam muito: use como tendência, não como veredito.
        </p>
      </section>
    </div>
  );
}
