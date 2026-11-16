// Central de comando — primeira tela do admin: saúde da empresa em poucos minutos.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, ChevronRight, CircleDollarSign, ClipboardCheck, Info, ListTodo, RefreshCw, Sparkles, Target, TrendingUp, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { HideValuesButton, PillTabs, useValuesHidden } from '@/components/kit/finora';
import { KpiCard, LineArea, PeriodPicker, Pill, SectionHead, TONES, DeltaBadge, KpiExplain, Empty, HBars } from '@/components/hq/ui';
import {
  KPI, RISK_LABEL, brlFmt, buildInsights, fetchMetrics, fmtDay, formatKpi, periodRange, previousRange, todayBR, type HqGoal, type HqMetrics, type PeriodKey,
} from '@/lib/hq';

type Agent = { key: string; name: string; department: string; color: string; stage: number; enabled: boolean };
type Task = { id: string; title: string; priority: string; status: string; agent_key: string | null; due_date: string | null };
type Approval = { id: string; title: string; action_type: string; agent_key: string | null; estimated_cost: number | null; created_at: string };
type Group = 'revenue' | 'customers' | 'acquisition' | 'retention' | 'operation';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

function HeroStat({ id, value, prev, missing }: { id: string; value: number | null; prev: number | null; missing?: string }) {
  const def = KPI[id];
  const hidden = useValuesHidden();
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0 rounded-2xl p-3.5 sm:p-4" style={{ background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.09)' }}>
      <div className="flex items-center justify-between gap-1">
        <p className="truncate text-[12.5px] font-semibold text-white/65">{def.label}</p>
        <button type="button" onClick={() => setOpen(true)} aria-label={`O que é ${def.label}`} className="-mr-1.5 grid h-8 w-8 place-items-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white/80"><Info size={14} /></button>
      </div>
      <p className="fc-num mt-0.5 truncate text-[clamp(1.35rem,3.6vw,2rem)] font-extrabold tracking-[-0.03em]">{value == null ? '—' : hidden && def.format === 'money' ? 'R$ •••' : formatKpi(value, def.format)}</p>
      <div className="mt-1 min-h-[20px] text-[11.5px] text-white/55">
        {value == null ? <span className="line-clamp-2">{missing ?? 'Sem dados ainda'}</span> : <DeltaBadge curr={value} prev={prev} better={def.better} />}
      </div>
      <KpiExplain def={def} open={open} onClose={() => setOpen(false)} missing={value == null ? missing : undefined} />
    </div>
  );
}

export default function CommandCenter({ me, onGo, onAsk }: { me?: string; onGo: (tab: string) => void; onAsk: (q: string, agent?: string) => void }) {
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [custom, setCustom] = useState(() => periodRange('month'));
  const [m, setM] = useState<HqMetrics | null>(null);
  const [prev, setPrev] = useState<HqMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState<HqGoal[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [group, setGroup] = useState<Group>('revenue');
  const [ask, setAsk] = useState('');

  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const p = previousRange(range, period);
      const [a, b] = await Promise.all([fetchMetrics(range.from, range.to), fetchMetrics(p.from, p.to)]);
      setM(a); setPrev(b);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Não consegui carregar os indicadores.'); }
    setLoading(false);
  }, [range, period]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const db = supabase as any;
    Promise.all([
      db.from('hq_goals').select('*').eq('is_active', true).then((r: any) => ({ data: (r.data ?? []).map((g: any) => ({ ...g, target: Number(g.target) })) })),
      db.from('hq_agents').select('key, name, department, color, stage, enabled').order('sort_order'),
      db.from('hq_tasks').select('id, title, priority, status, agent_key, due_date').in('status', ['todo', 'doing']).order('priority').order('due_date', { nullsFirst: false }).limit(6),
      db.from('hq_action_requests').select('id, title, action_type, agent_key, estimated_cost, created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(5),
    ]).then(([g, ag, t, ap]: any[]) => { setGoals(g.data ?? []); setAgents(ag.data ?? []); setTasks(t.data ?? []); setApprovals(ap.data ?? []); });
  }, []);

  const insights = useMemo(() => (m ? buildInsights(m, prev, goals) : []), [m, prev, goals]);
  const first = (me || '').split(' ')[0];
  const dateLabel = (() => { const x = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return x.charAt(0).toUpperCase() + x.slice(1); })();
  const mrrSeries = (m?.series ?? []).map((s) => ({ x: MONTHS[Number(s.month.slice(5, 7)) - 1], y: Number(s.mrr) || 0 }));
  const nextMilestone = goals.filter((g) => g.period_type === 'milestone' && g.metric === 'active_customers').sort((a, b) => a.target - b.target).find((g) => (m?.customers.paying ?? 0) < g.target);

  if (err) {
    return (
      <section className="fc-tile">
        <Empty icon={<AlertTriangle size={22} />} title="A central não carregou" text={err}
               action={<button type="button" onClick={load} className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold" style={{ background: 'var(--fc-text-900)', color: 'var(--fc-surface)' }}><RefreshCw size={15} /> Tentar de novo</button>} />
      </section>
    );
  }

  const r = m?.revenue, c = m?.customers, a = m?.acquisition, ret = m?.retention, o = m?.operation, pr = prev;
  const miss = m?.missing ?? {};

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      {/* Saudação + período */}
      <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{dateLabel}</p>
          <h1 className="mt-1 text-[clamp(1.8rem,6vw,2.5rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>{greeting()}{first ? `, ${first}` : ''}</h1>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={load} aria-label="Atualizar" className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}>
            <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          </button>
          <HideValuesButton />
        </div>
      </section>
      <PeriodPicker value={period} onChange={setPeriod} custom={custom} onCustom={setCustom} />

      {/* Faixa de comando */}
      <section className="hq-command-hero fc-rise relative overflow-hidden rounded-[26px] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-white/55">Visão executiva · {fmtDay(range.from)} a {fmtDay(range.to)}</p>
            <h2 className="mt-1 text-[19px] font-extrabold tracking-[-0.02em]" style={{ color: '#fff' }}>Saúde do FestCore</h2>
          </div>
          {nextMilestone && c && (
            <div className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: 'rgba(255,255,255,.08)' }}>
              <Target size={14} /> Próximo marco: {c.paying}/{nextMilestone.target} clientes
            </div>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {loading && !m ? [0, 1, 2, 3].map((k) => <div key={k} className="h-[118px] animate-pulse rounded-2xl" style={{ background: 'rgba(255,255,255,.06)' }} />) : (
            <>
              <HeroStat id="mrr" value={r?.mrr ?? null} prev={pr?.revenue.mrr ?? null} />
              <HeroStat id="paying" value={c?.paying ?? null} prev={pr?.customers.paying ?? null} />
              <HeroStat id="cac" value={a?.cac ?? null} prev={pr?.acquisition.cac ?? null} missing={miss.cac} />
              <HeroStat id="churn_rate" value={ret?.churn_rate ?? null} prev={pr?.retention.churn_rate ?? null} missing={miss.churn_rate} />
            </>
          )}
        </div>
        {/* Pergunta direta ao CEO Copilot */}
        <form className="mt-4 flex items-center gap-2 rounded-2xl p-1.5 pl-4" style={{ background: 'rgba(255,255,255,.95)' }}
              onSubmit={(e) => { e.preventDefault(); if (ask.trim()) { onAsk(ask.trim()); setAsk(''); } }}>
          <Sparkles size={17} style={{ color: 'var(--fc-primary)' }} className="shrink-0" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Pergunte ao CEO Copilot: o que devo fazer hoje?" aria-label="Pergunta ao CEO Copilot"
                 className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-[#101828] outline-none placeholder:text-[#98A2B3]" />
          <button type="submit" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: 'var(--fc-primary)' }} aria-label="Perguntar"><ArrowRight size={17} /></button>
        </form>
      </section>

      {/* Leitura automática + agentes */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="fc-tile fc-rise">
          <SectionHead title="O que merece sua atenção" hint="Leitura automática dos dados reais do período. Regras transparentes, sem IA." />
          <ul className="mt-3 grid gap-2">
            {loading && !m && [0, 1, 2].map((k) => <li key={k} className="h-16 animate-pulse rounded-2xl bg-black/[0.04]" />)}
            {m && !insights.length && <li className="rounded-2xl p-3.5 text-[14px]" style={{ background: TONES.good.bg, color: TONES.good.fg }}>Nada fora do esperado no período.</li>}
            {insights.slice(0, 6).map((it) => {
              const t = TONES[it.tone];
              const Icon = it.tone === 'good' ? CheckCircle2 : it.tone === 'info' ? Info : AlertTriangle;
              return (
                <li key={it.id} className="flex items-start gap-3 rounded-2xl p-3" style={{ background: 'var(--fc-bg)' }}>
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: t.bg, color: t.fg }}><Icon size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold leading-snug" style={{ color: 'var(--fc-text-900)' }}>{it.title}</p>
                    <p className="mt-0.5 text-[13px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{it.text}</p>
                  </div>
                  {it.action && (
                    <button type="button" onClick={() => onGo(it.action!.to)} className="hidden h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold sm:inline-flex" style={{ color: 'var(--fc-primary)' }}>
                      {it.action.label}<ChevronRight size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="fc-tile fc-rise flex flex-col">
          <SectionHead title="Seus agentes" action={<button type="button" onClick={() => onGo('agents')} className="text-[13px] font-semibold" style={{ color: 'var(--fc-primary)' }}>Abrir central</button>} />
          <ul className="mt-3 grid gap-1">
            {agents.slice(0, 5).map((ag) => (
              <li key={ag.key}>
                <button type="button" onClick={() => onAsk('', ag.key)} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2 text-left transition hover:bg-black/[0.035]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: ag.color }}><Bot size={17} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{ag.name}</span>
                    <span className="block truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{ag.department}</span>
                  </span>
                  {ag.stage <= 2 ? <Pill tone="good">Disponível</Pill> : <Pill tone="muted">Base pronta</Pill>}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
            <button type="button" onClick={() => onGo('agents')} className="flex min-h-[64px] flex-col justify-between rounded-2xl p-3 text-left" style={{ background: 'var(--fc-bg)' }}>
              <ClipboardCheck size={17} style={{ color: approvals.length ? 'var(--fc-yellow)' : 'var(--fc-text-300)' }} />
              <span className="text-[13px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{approvals.length} aguardando você</span>
            </button>
            <button type="button" onClick={() => onGo('agents')} className="flex min-h-[64px] flex-col justify-between rounded-2xl p-3 text-left" style={{ background: 'var(--fc-bg)' }}>
              <ListTodo size={17} style={{ color: 'var(--fc-primary)' }} />
              <span className="text-[13px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{tasks.length} tarefas abertas</span>
            </button>
          </div>
        </section>
      </div>

      {/* MRR 12 meses + hoje */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="fc-tile fc-rise">
          <SectionHead title="MRR nos últimos 12 meses" hint="Reconstruído pelos eventos de assinatura (ativações, cancelamentos, trocas de plano)." />
          <div className="mt-3">{m ? <LineArea data={mrrSeries} format={(v) => brlFmt(v)} label="Evolução do MRR" /> : <div className="h-40 animate-pulse rounded-2xl bg-black/[0.04]" />}</div>
        </section>
        <section className="fc-tile fc-rise">
          <SectionHead title="O que fazer hoje" hint="Tarefas abertas por prioridade" />
          <ul className="mt-3 grid gap-1.5">
            {!tasks.length && <li className="rounded-2xl p-3 text-[13.5px]" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-500)' }}>Nenhuma tarefa aberta. Peça ao CEO Copilot um plano para a meta do mês.</li>}
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 rounded-xl px-2 py-2">
                <Pill tone={t.priority === 'P0' ? 'bad' : t.priority === 'P1' ? 'warn' : 'muted'}>{t.priority}</Pill>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>{t.title}</span>
                {t.due_date && <span className="text-[12px] fc-num" style={{ color: t.due_date < todayBR() ? 'var(--fc-pink)' : 'var(--fc-text-500)' }}>{fmtDay(t.due_date)}</span>}
              </li>
            ))}
          </ul>
          {!!ret?.at_risk.length && (
            <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--fc-border)' }}>
              <p className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>Clientes que precisam de atenção</p>
              {ret.at_risk.slice(0, 4).map((x) => (
                <div key={x.id + x.reason} className="flex items-center justify-between gap-2 py-1 text-[13px]">
                  <span className="truncate font-semibold" style={{ color: 'var(--fc-text-900)' }}>{x.name}</span>
                  <Pill tone={x.reason === 'past_due' ? 'bad' : 'warn'}>{RISK_LABEL[x.reason]}</Pill>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Indicadores por área — uma área de cada vez para não poluir a tela */}
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHead title="Indicadores" hint="Toque no ⓘ para ver o que cada número significa e como é calculado." />
          <PillTabs<Group> value={group} onChange={setGroup} options={[
            { value: 'revenue', label: 'Receita' }, { value: 'customers', label: 'Clientes' }, { value: 'acquisition', label: 'Aquisição' },
            { value: 'retention', label: 'Retenção' }, { value: 'operation', label: 'Operação' },
          ]} />
        </div>
        {m && (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {group === 'revenue' && <>
              <KpiCard i={0} id="mrr" value={r!.mrr} prev={pr?.revenue.mrr} />
              <KpiCard i={1} id="arr" value={r!.arr} prev={pr?.revenue.arr} />
              <KpiCard i={2} id="received" value={r!.received} prev={pr?.revenue.received} />
              <KpiCard i={3} id="forecast_month" value={r!.forecast_month} />
              <KpiCard i={4} id="arpu" value={r!.arpu} prev={pr?.revenue.arpu} missing={miss.arpu} />
              <KpiCard i={5} id="new_mrr" value={r!.new_mrr} prev={pr?.revenue.new_mrr} />
              <KpiCard i={6} id="lost_mrr" value={r!.lost_mrr} prev={pr?.revenue.lost_mrr} />
              <section className="fc-tile col-span-2 lg:col-span-1">
                <p className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>MRR por plano</p>
                <HBars rows={r!.by_plan.map((p) => ({ label: `${p.label} · ${p.customers}`, value: Number(p.mrr), color: p.color || undefined }))} format={(v) => brlFmt(v)} />
              </section>
            </>}
            {group === 'customers' && <>
              <KpiCard i={0} id="paying" value={c!.paying} prev={pr?.customers.paying} />
              <KpiCard i={1} id="new_paying" value={c!.new_paying} prev={pr?.customers.new_paying} />
              <KpiCard i={2} id="churned" value={c!.churned} prev={pr?.customers.churned} />
              <KpiCard i={3} id="net_growth" value={c!.net_growth} prev={pr?.customers.net_growth} />
              <KpiCard i={4} id="trials" value={c!.trials} />
              <KpiCard i={5} id="past_due" value={c!.past_due} />
              <section className="fc-tile col-span-2">
                <p className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Distribuição por plano (pagantes · em teste)</p>
                <HBars rows={r!.by_plan.map((p) => ({ label: `${p.label} · ${p.trials} em teste`, value: Number(p.customers), color: p.color || undefined }))} format={(v) => `${v} pagantes`} />
              </section>
            </>}
            {group === 'acquisition' && <>
              <KpiCard i={0} id="visitors" value={a!.visitors} prev={pr?.acquisition.visitors} />
              <KpiCard i={1} id="signups" value={a!.signups} prev={pr?.acquisition.signups} sub={a!.visitor_to_signup != null ? `${a!.visitor_to_signup}% dos visitantes` : undefined} />
              <KpiCard i={2} id="trial_conversion" value={a!.trial_conversion} missing={miss.trial_conversion} />
              <KpiCard i={3} id="new_paying" value={a!.new_paying} prev={pr?.acquisition.new_paying} label="Assinaturas contratadas" />
              <KpiCard i={4} id="marketing_spend" value={a!.marketing_spend} prev={pr?.acquisition.marketing_spend} />
              <KpiCard i={5} id="cac" value={a!.cac} prev={pr?.acquisition.cac} missing={miss.cac} />
              <KpiCard i={6} id="leads" label="Leads qualificados" value={a!.qualified_leads ?? null} missing={miss.leads} />
              <KpiCard i={7} id="demos" label="Demonstrações" value={a!.demos ?? null} missing={miss.demos} />
            </>}
            {group === 'retention' && <>
              <KpiCard i={0} id="churn_rate" value={ret!.churn_rate} prev={pr?.retention.churn_rate} missing={miss.churn_rate} />
              <KpiCard i={1} id="revenue_churn" value={ret!.revenue_churn} prev={pr?.retention.revenue_churn} missing={miss.revenue_churn} />
              <KpiCard i={2} id="lifetime_months" value={ret!.lifetime_months} missing={miss.lifetime} />
              <KpiCard i={3} id="ltv" value={ret!.ltv} missing={miss.ltv} sub={ret!.ltv_churn != null ? `por churn: ${brlFmt(ret!.ltv_churn)}` : undefined} />
              <section className="fc-tile col-span-2 lg:col-span-4">
                <p className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Clientes em risco de cancelamento ({ret!.at_risk.length})</p>
                {!ret!.at_risk.length ? <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhum sinal de risco pelas regras atuais (pagamento falho, Pix vencendo em 5 dias, teste acabando em 3 dias). Uso do sistema entra na Etapa 4 (Customer Success).</p> : (
                  <ul className="grid gap-1.5 sm:grid-cols-2">{ret!.at_risk.map((x) => (
                    <li key={x.id + x.reason} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--fc-bg)' }}>
                      <span className="truncate text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>{x.name}</span>
                      <Pill tone={x.reason === 'past_due' ? 'bad' : 'warn'}>{RISK_LABEL[x.reason]} · {fmtDay(String(x.at).slice(0, 10))}</Pill>
                    </li>))}</ul>
                )}
              </section>
            </>}
            {group === 'operation' && <>
              <KpiCard i={0} id="expenses" value={o!.expenses} prev={pr?.operation.expenses} />
              <KpiCard i={1} id="operating_result" value={o!.operating_result} prev={pr?.operation.operating_result} />
              <KpiCard i={2} id="contribution_margin" value={o!.contribution_margin} missing={miss.contribution_margin} />
              <KpiCard i={3} id="gross_margin" value={o!.gross_margin} missing={miss.gross_margin} />
              <KpiCard i={4} id="infra" label="Infraestrutura" money value={o!.infra} />
              <KpiCard i={5} id="ai_cost" value={o!.ai + o!.ai_agents_brl} sub={o!.ai_agents_brl ? `agentes: ${brlFmt(o!.ai_agents_brl, true)}` : undefined} />
              <KpiCard i={6} id="support" label="Atendimento" money value={o!.support} />
              <KpiCard i={7} id="marketing" label="Marketing" money value={o!.marketing} />
            </>}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {[
          { to: 'finance', icon: CircleDollarSign, label: 'Financeiro', text: 'Receitas, despesas, caixa' },
          { to: 'goals', icon: Target, label: 'Metas', text: 'Progresso e plano' },
          { to: 'agents', icon: Bot, label: 'Agentes de IA', text: 'Converse e delegue' },
          { to: 'overview', icon: TrendingUp, label: 'Plataforma', text: 'Empresas e testes' },
        ].map((x, k) => (
          <button key={x.to} type="button" onClick={() => onGo(x.to)} className="fc-tile fc-tile-link fc-rise flex min-h-[96px] flex-col justify-between text-left" style={{ ['--i' as string]: k }}>
            <x.icon size={19} style={{ color: 'var(--fc-primary)' }} />
            <span><span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{x.label}</span><span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{x.text}</span></span>
          </button>
        ))}
      </section>
      {m && <p className="text-center text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}><Users size={11} className="mr-1 inline" />Números calculados agora pela função única de indicadores · {new Date(m.generated_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>}
    </div>
  );
}
