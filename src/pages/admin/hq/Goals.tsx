// Metas, planejamento e crescimento: metas do período com progresso real, marcos de clientes
// e o plano de execução (funil reverso) que vira tarefas.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flag, ListPlus, Pencil, Plus, Target, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Sheet } from '@/components/kit/Sheet';
import { PillTabs } from '@/components/kit/finora';
import { Button, Empty, Field, Input, Pill, SectionHead, Select, Textarea, TONES } from '@/components/hq/ui';
import {
  GOAL_METRICS, addDaysIso, brlFmt, fetchMetrics, fmtDay, formatKpi, goalLabel, goalProgress, goalRange, intFmt, metricFormat, pct, reverseFunnel, todayBR,
  type HqGoal, type HqMetrics,
} from '@/lib/hq';

const db = supabase as any;
const PERIOD_LABEL = { week: 'Semana', month: 'Mês', quarter: 'Trimestre', year: 'Ano', milestone: 'Marco' } as const;
const emptyGoal = () => ({ id: '', metric: 'new_paying', period_type: 'month' as HqGoal['period_type'], period_start: `${todayBR().slice(0, 7)}-01`, target: '', label: '', channel: '', notes: '' });
const mondayOf = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); const w = (d.getUTCDay() + 6) % 7; return addDaysIso(iso, -w); };

export default function Goals({ onAsk }: { onAsk: (q: string, agent?: string) => void }) {
  const [goals, setGoals] = useState<HqGoal[] | null>(null);
  const [metricsByRange, setMetricsByRange] = useState<Record<string, HqMetrics>>({});
  const [now, setNow] = useState<HqMetrics | null>(null);
  const [hist, setHist] = useState<HqMetrics | null>(null);
  const [form, setForm] = useState<ReturnType<typeof emptyGoal> | null>(null);
  const [view, setView] = useState<'week' | 'month' | 'all'>('month');

  const load = useCallback(async () => {
    const { data } = await db.from('hq_goals').select('*').eq('is_active', true).order('period_start', { ascending: false });
    const list: HqGoal[] = (data ?? []).map((g: any) => ({ ...g, target: Number(g.target) }));
    setGoals(list);
    const ranges = new Map<string, { from: string; to: string }>();
    for (const g of list) { const r = goalRange(g); if (r) ranges.set(`${r.from}|${r.to}`, r); }
    const entries = await Promise.all([...ranges.entries()].map(async ([k, r]) => [k, await fetchMetrics(r.from, r.to < todayBR() ? r.to : todayBR() < r.from ? r.from : todayBR())] as const));
    setMetricsByRange(Object.fromEntries(entries));
  }, []);
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
    const t = todayBR();
    fetchMetrics(`${t.slice(0, 7)}-01`, t).then(setNow).catch(() => undefined);
    fetchMetrics(addDaysIso(t, -180), t).then(setHist).catch(() => undefined);
  }, [load]);

  const periodGoals = (goals ?? []).filter((g) => g.period_type !== 'milestone' && (view === 'all' || g.period_type === view));
  const milestones = (goals ?? []).filter((g) => g.period_type === 'milestone').sort((a, b) => a.target - b.target);

  const save = async () => {
    if (!form) return;
    const target = Number(String(form.target).replace(/\./g, '').replace(',', '.'));
    if (!target && target !== 0) { toast.error('Informe o alvo.'); return; }
    const start = form.period_type === 'week' ? mondayOf(form.period_start) : form.period_type === 'milestone' ? null : form.period_start;
    const payload = { metric: form.metric, period_type: form.period_type, period_start: start, target, label: form.label || null, channel: form.channel || null, notes: form.notes || null };
    const { error } = form.id ? await db.from('hq_goals').update(payload).eq('id', form.id) : await db.from('hq_goals').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success('Meta salva'); setForm(null); load();
  };
  const remove = async (g: HqGoal) => {
    if (!window.confirm(`Arquivar a meta "${goalLabel(g)}"?`)) return;
    await db.from('hq_goals').update({ is_active: false }).eq('id', g.id); load();
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Planejamento e crescimento</p>
          <h1 className="mt-1 text-[clamp(1.6rem,5vw,2.2rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>Metas</h1>
        </div>
        <Button onClick={() => setForm(emptyGoal())}><Plus size={16} /> Nova meta</Button>
      </section>

      <section className="fc-tile">
        <SectionHead title="Metas em andamento" hint="Progresso calculado com os mesmos números do painel." action={<PillTabs<"week" | "month" | "all"> value={view} onChange={setView} options={[{ value: 'week', label: 'Semanais' }, { value: 'month', label: 'Mensais' }, { value: 'all', label: 'Todas' }]} />} />
        <div className="mt-3">
          {goals == null ? <div className="h-40 animate-pulse rounded-2xl bg-black/[0.04]" /> : !periodGoals.length ? (
            <Empty icon={<Target size={22} />} title="Nenhuma meta aqui" text="Defina, por exemplo, a meta de novas assinaturas do mês, de MRR, de testes iniciados e o churn máximo." action={<Button onClick={() => setForm(emptyGoal())}><Plus size={16} /> Criar meta</Button>} />
          ) : (
            <ul className="grid gap-2.5 md:grid-cols-2">
              {periodGoals.map((g) => {
                const r = goalRange(g)!;
                const m = metricsByRange[`${r.from}|${r.to}`];
                const p = m ? goalProgress(g, m) : { value: null, ratio: null };
                const fmt = metricFormat(g.metric);
                const unavailable = !GOAL_METRICS.find((x) => x.id === g.metric)?.available;
                const ratio = p.ratio ?? 0;
                const tone = p.ratio == null ? 'muted' : ratio >= 1 ? 'good' : ratio >= 0.6 ? 'info' : 'warn';
                return (
                  <li key={g.id} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{goalLabel(g)}{g.channel ? ` · ${g.channel}` : ''}</p>
                        <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{PERIOD_LABEL[g.period_type]} · {fmtDay(r.from)} a {fmtDay(r.to)}</p>
                      </div>
                      <div className="flex shrink-0">
                        <button type="button" aria-label="Editar" onClick={() => setForm({ id: g.id, metric: g.metric, period_type: g.period_type, period_start: g.period_start ?? todayBR(), target: String(g.target).replace('.', ','), label: g.label ?? '', channel: g.channel ?? '', notes: g.notes ?? '' })} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Pencil size={15} /></button>
                        <button type="button" aria-label="Arquivar" onClick={() => remove(g)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Trash2 size={15} /></button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <p className="fc-num text-[1.35rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{unavailable ? '—' : formatKpi(p.value, fmt)} <span className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>de {formatKpi(g.target, fmt)}</span></p>
                      {unavailable ? <Pill tone="muted">Etapa 2</Pill> : p.ratio != null ? <Pill tone={tone as any}>{pct(Math.min(999, ratio * 100), 0)}</Pill> : <Pill tone="muted">sem dado</Pill>}
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: 'var(--fc-border)' }} role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, ratio * 100)}%`, background: tone === 'good' ? 'var(--fc-green)' : tone === 'warn' ? 'var(--fc-yellow)' : 'var(--fc-primary)' }} />
                    </div>
                    {g.notes && <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{g.notes}</p>}
                    <button type="button" onClick={() => onAsk(`Avalie a meta "${goalLabel(g)}" (${PERIOD_LABEL[g.period_type]} de ${fmtDay(r.from)} a ${fmtDay(r.to)}, alvo ${formatKpi(g.target, fmt)}). O que está impedindo e quais ações você recomenda? Crie as tarefas.`)}
                            className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-primary)' }}><Wand2 size={14} /> Pedir plano ao CEO Copilot</button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Milestones milestones={milestones} now={now} onEdit={(g) => setForm({ id: g.id, metric: g.metric, period_type: 'milestone', period_start: todayBR(), target: String(g.target), label: g.label ?? '', channel: '', notes: g.notes ?? '' })} />
        <Planner hist={hist} onAsk={onAsk} />
      </div>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar meta' : 'Nova meta'} subtitle="Metas são acompanhadas com os dados reais" icon={<Flag size={20} />} wide
             footer={<div className="flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>Cancelar</Button><Button className="flex-1" onClick={save}>Salvar</Button></div>}>
        {form && (
          <div className="grid gap-3 pb-2">
            <Field label="Indicador"><Select value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value })}>
              {GOAL_METRICS.map((g) => <option key={g.id} value={g.id}>{g.label}{g.available ? '' : ' (dados na Etapa 2)'}</option>)}
            </Select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Período"><Select value={form.period_type} onChange={(e) => setForm({ ...form, period_type: e.target.value as any })}>
                {(['week', 'month', 'quarter', 'year', 'milestone'] as const).map((k) => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}
              </Select></Field>
              {form.period_type !== 'milestone' && <Field label={form.period_type === 'week' ? 'Semana de' : 'Começa em'}><Input type="date" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} /></Field>}
            </div>
            <Field label={`Alvo ${metricFormat(form.metric) === 'money' ? '(R$)' : metricFormat(form.metric) === 'pct' ? '(%)' : ''}`} hint={GOAL_METRICS.find((g) => g.id === form.metric)?.better === 'down' ? 'Para este indicador, menor é melhor: o alvo é o máximo aceitável.' : undefined}>
              <Input inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
            </Field>
            <Field label="Nome (opcional)"><Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="ex.: 20 clientes em dezembro" /></Field>
            {(form.metric === 'new_paying' || form.metric === 'signups') && <Field label="Canal (opcional)" hint="Meta de aquisição por canal"><Input value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} placeholder="ex.: Meta Ads" /></Field>}
            <Field label="Observações"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Milestones({ milestones, now, onEdit }: { milestones: HqGoal[]; now: HqMetrics | null; onEdit: (g: HqGoal) => void }) {
  const paying = now?.customers.paying ?? 0;
  const arpu = now?.revenue.arpu ?? null;
  return (
    <section className="fc-tile">
      <SectionHead title="Marcos de clientes" hint={arpu != null ? `MRR estimado com o ticket médio real (${brlFmt(arpu, true)}).` : 'MRR estimado com ticket médio HIPOTÉTICO de R$ 129 (ainda não há ticket real).'} />
      <ol className="mt-3 grid gap-1.5">
        {milestones.map((g) => {
          const done = paying >= g.target;
          const ticket = arpu ?? 129;
          return (
            <li key={g.id}>
              <button type="button" onClick={() => onEdit(g)} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left transition hover:bg-black/[0.03]" style={{ background: done ? TONES.good.bg : 'var(--fc-bg)' }}>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-extrabold" style={{ background: done ? 'var(--fc-green)' : 'var(--fc-surface)', color: done ? '#fff' : 'var(--fc-text-500)', border: done ? 'none' : '1px solid var(--fc-border)' }}>{done ? '✓' : ''}</span>
                <span className="flex-1 text-[14px] font-bold fc-num" style={{ color: 'var(--fc-text-900)' }}>{intFmt(g.target)} clientes</span>
                <span className="text-[13px] fc-num" style={{ color: 'var(--fc-text-500)' }}>{brlFmt(g.target * ticket)}/mês{arpu == null ? '*' : ''}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Hoje: <b className="fc-num" style={{ color: 'var(--fc-text-900)' }}>{paying}</b> clientes pagantes. {arpu == null && '* hipótese.'} Toque num marco para editar.</p>
    </section>
  );
}

function Planner({ hist, onAsk }: { hist: HqMetrics | null; onAsk: (q: string, agent?: string) => void }) {
  const [target, setTarget] = useState('20');
  const [months, setMonths] = useState('1');
  const [hyp, setHyp] = useState({ conv: '15', v2s: '3', cac: '150' });
  const real = { conv: hist?.acquisition.trial_conversion ?? null, v2s: hist?.acquisition.visitor_to_signup ?? null, cac: hist?.acquisition.cac ?? null, arpu: hist?.revenue.arpu ?? null };
  const n = (s: string) => Number(String(s).replace(',', '.')) || 0;
  const used = { conv: real.conv ?? n(hyp.conv), v2s: real.v2s ?? n(hyp.v2s), cac: real.cac ?? n(hyp.cac), arpu: real.arpu ?? 129 };
  const out = useMemo(() => reverseFunnel({ customers: n(target), months: n(months) || 1, trialConversion: used.conv, visitorToSignup: used.v2s, cac: used.cac, arpu: used.arpu }), [target, months, used.conv, used.v2s, used.cac, used.arpu]);
  const [creating, setCreating] = useState(false);
  const hypothetical = real.conv == null || real.v2s == null || real.cac == null || real.arpu == null;

  const createTasks = async () => {
    setCreating(true);
    const due = addDaysIso(todayBR(), Math.round(n(months) * 30));
    const rows = [
      { title: `Gerar ${intFmt(out.trials)} testes grátis (${intFmt(out.perWeek.trials)}/semana)`, agent_key: 'cmo', priority: 'P0' },
      { title: `Levar ${intFmt(out.visitors)} visitantes ao site`, agent_key: 'traffic', priority: 'P1' },
      { title: `Acompanhar cada teste grátis até a assinatura (meta: ${intFmt(n(target))} novos clientes)`, agent_key: 'cs', priority: 'P0' },
      { title: `Reservar orçamento de aquisição de até ${brlFmt(out.investment)}`, agent_key: 'cfo', priority: 'P1' },
    ].map((t) => ({ ...t, description: `Plano para ${intFmt(n(target))} clientes em ${months} ${n(months) === 1 ? 'mês' : 'meses'}.${hypothetical ? ' Algumas taxas são HIPÓTESES (sem histórico suficiente).' : ' Taxas do histórico real de 180 dias.'}`, due_date: due, source: 'planner' }));
    const { error } = await db.from('hq_tasks').insert(rows);
    setCreating(false);
    if (error) toast.error(error.message); else toast.success('4 tarefas criadas na central');
  };

  const Rate = ({ label, real: r, value, onChange, suffix }: { label: string; real: number | null; value: string; onChange: (v: string) => void; suffix: string }) => (
    <Field label={label} hint={r != null ? 'Histórico real (180 dias)' : 'Sem histórico: hipótese'}>
      {r != null ? <div className="hq-input flex h-11 items-center fc-num font-semibold">{suffix === 'R$' ? brlFmt(r) : `${r}%`}</div>
        : <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} style={{ borderStyle: 'dashed' }} />}
    </Field>
  );

  return (
    <section className="fc-tile">
      <SectionHead title="Transformar meta em plano" hint="Funil reverso: de quantos testes, visitantes e investimento você precisa." />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Novos clientes"><Input inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
        <Field label="Em quantos meses"><Input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></Field>
        <Rate label="Conversão do teste (%)" real={real.conv} value={hyp.conv} onChange={(v) => setHyp({ ...hyp, conv: v })} suffix="%" />
        <Rate label="Visitante → cadastro (%)" real={real.v2s} value={hyp.v2s} onChange={(v) => setHyp({ ...hyp, v2s: v })} suffix="%" />
        <Rate label="CAC (R$)" real={real.cac} value={hyp.cac} onChange={(v) => setHyp({ ...hyp, cac: v })} suffix="R$" />
      </div>
      {hypothetical && <p className="mt-3 rounded-xl px-3 py-2 text-[12.5px] font-medium" style={{ background: TONES.warn.bg, color: TONES.warn.fg }}>Cenário hipotético: campos tracejados não têm histórico real ainda. Ajuste as hipóteses; a central troca pelos dados reais assim que existirem.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Por mês', `${intFmt(out.perMonth)} clientes`],
          ['Testes grátis', intFmt(out.trials)],
          ['Visitantes', intFmt(out.visitors)],
          ['Investimento', brlFmt(out.investment)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl p-3" style={{ background: 'var(--fc-bg)' }}>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--fc-text-300)' }}>{k}</p>
            <p className="fc-num mt-0.5 text-[1.15rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>MRR adicional estimado: <b className="fc-num">{brlFmt(out.mrrAdded)}</b>{real.arpu == null ? ' (ticket hipotético de R$ 129)' : ''}. Demonstrações e contatos comerciais entram com o funil da Etapa 2.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="dark" onClick={createTasks} disabled={creating || !n(target)}><ListPlus size={16} /> Criar tarefas do plano</Button>
        <Button variant="ghost" onClick={() => onAsk(`Quero conquistar ${n(target)} clientes em ${months} ${n(months) === 1 ? 'mês' : 'meses'}. Consulte o diretor comercial, o CMO e o CFO e monte um plano integrado com metas, orçamento e próximas ações.`)}><Wand2 size={16} /> Plano completo com IA</Button>
      </div>
    </section>
  );
}
