// Financeiro — assinaturas recebidas (cartão e Pix), receitas, despesas, caixa, indicadores com fórmulas e simulador.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CircleDollarSign, Paperclip, Pencil, Plus, Receipt, Repeat, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { PillTabs, HideValuesButton, useValuesHidden } from '@/components/kit/finora';
import { Sheet } from '@/components/kit/Sheet';
import AdminPayments from '@/pages/admin/AdminPayments';
import type { AdminPlan, AdminTenant } from '@/pages/admin/AdminHome';
import { Button, Empty, Field, HBars, Input, KpiCard, PeriodPicker, Pill, SectionHead, Select, Textarea, TONES } from '@/components/hq/ui';
import {
  SCENARIO_FACTORS, brlFmt, customersForMrr, fetchMetrics, fmtDay, fmtDayFull, pct, periodRange, previousRange, project, todayBR,
  type HqMetrics, type PeriodKey, type Scenario,
} from '@/lib/hq';

const db = supabase as any;
type Category = { id: string; name: string; grp: string; variable: boolean };
type Expense = { id: string; description: string; category_id: string; vendor_id: string | null; amount: number; competence_date: string; due_date: string | null; paid_at: string | null; channel: string | null; recurring_id: string | null; receipt_path: string | null; notes: string | null; hq_vendors?: { name: string } | null };
type Recurring = { id: string; description: string; category_id: string; amount: number; frequency: 'monthly' | 'yearly'; due_day: number; start_date: string; end_date: string | null; channel: string | null; is_active: boolean };
type Revenue = { id: string; description: string; kind: string; amount: number; contracted_at: string | null; invoiced_at: string | null; received_at: string | null; expected_at: string | null; channel: string | null; notes: string | null };
type Tab = 'summary' | 'subscriptions' | 'expenses' | 'revenue' | 'cash' | 'simulator';

const GRP_LABEL: Record<string, string> = { direct: 'Custo direto do serviço', acquisition: 'Vendas e marketing (CAC)', opex: 'Despesa operacional', tax: 'Impostos e taxas' };
const KIND_LABEL: Record<string, string> = { setup: 'Implantação', service: 'Serviço adicional', subscription_manual: 'Assinatura fora da Stripe', other: 'Outra receita' };
const CHANNELS = ['Meta Ads', 'Google Ads', 'Instagram orgânico', 'Indicação', 'Prospecção ativa', 'Google orgânico', 'Parcerias', 'Outro'];

function Money({ v, cents = false }: { v: number | null | undefined; cents?: boolean }) {
  const hidden = useValuesHidden();
  return <span className="fc-num">{v == null ? '—' : hidden ? 'R$ •••' : brlFmt(v, cents)}</span>;
}

export default function Finance({ tenants, plans }: { tenants: AdminTenant[]; plans: AdminPlan[] }) {
  const [tab, setTab] = useState<Tab>('summary');
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [custom, setCustom] = useState(() => periodRange('month'));
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const [m, setM] = useState<HqMetrics | null>(null);
  const [prev, setPrev] = useState<HqMetrics | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((x) => x + 1);

  useEffect(() => { db.from('hq_expense_categories').select('id, name, grp, variable').eq('is_active', true).order('sort_order').then(({ data }: any) => setCats(data ?? [])); }, []);
  useEffect(() => {
    const p = previousRange(range, period);
    Promise.all([fetchMetrics(range.from, range.to), fetchMetrics(p.from, p.to)])
      .then(([a, b]) => { setM(a); setPrev(b); })
      .catch((e) => toast.error(e.message));
  }, [range, period, tick]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Financeiro</h1>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Assinaturas pagas, receitas, despesas, caixa e projeções do FestCore.</p>
        </div>
        <HideValuesButton />
      </header>
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <PillTabs<Tab> value={tab} onChange={setTab} options={[
          { value: 'summary', label: 'Resumo' }, { value: 'subscriptions', label: 'Assinaturas' }, { value: 'expenses', label: 'Despesas' }, { value: 'revenue', label: 'Receitas' },
          { value: 'cash', label: 'Fluxo de caixa' }, { value: 'simulator', label: 'Projeções' },
        ]} />
      </div>
      {(tab === 'summary' || tab === 'expenses' || tab === 'revenue') && <PeriodPicker value={period} onChange={setPeriod} custom={custom} onCustom={setCustom} />}

      {tab === 'subscriptions' && <AdminPayments tenants={tenants} plans={plans} embedded />}
      {tab === 'summary' && <Summary m={m} prev={prev} onSaved={refresh} />}
      {tab === 'expenses' && <Expenses range={range} cats={cats} onChange={refresh} />}
      {tab === 'revenue' && <Revenues range={range} m={m} onChange={refresh} />}
      {tab === 'cash' && <Cash onChange={refresh} />}
      {tab === 'simulator' && <Simulator />}
    </div>
  );
}

// ───────────── Resumo: DRE simplificada + indicadores com fórmula ─────────────
function Summary({ m, prev, onSaved }: { m: HqMetrics | null; prev: HqMetrics | null; onSaved: () => void }) {
  const [cacLimit, setCacLimit] = useState('');
  useEffect(() => { if (m) setCacLimit(m.settings?.cac_limit?.amount != null ? String(m.settings.cac_limit.amount) : ''); }, [m]);
  if (!m) return <div className="fc-tile h-72 animate-pulse" />;
  const r = m.revenue, o = m.operation, miss = m.missing;
  const lines: { label: string; value: number; strong?: boolean; sign?: '+' | '−' | '=' ; hint?: string }[] = [
    { label: 'Assinaturas recebidas (Stripe)', value: r.received_subscriptions, sign: '+' },
    { label: 'Outras receitas recebidas', value: r.received_other, sign: '+' },
    { label: 'Reembolsos', value: r.refunds, sign: '−' },
    { label: 'Impostos e taxas de pagamento', value: o.tax, sign: '−' },
    { label: 'Receita líquida', value: r.net, sign: '=', strong: true },
    { label: 'Custos diretos do serviço', value: o.direct, sign: '−', hint: 'infra, banco, APIs, IA, atendimento' },
    { label: 'Lucro bruto', value: r.net - o.direct, sign: '=', strong: true },
    { label: 'Vendas e marketing', value: o.acquisition, sign: '−' },
    { label: 'Despesas operacionais', value: o.opex, sign: '−' },
    { label: 'Resultado operacional', value: o.operating_result, sign: '=', strong: true },
  ];
  const saveLimit = async () => {
    const v = cacLimit.trim() === '' ? null : Number(cacLimit.replace(',', '.'));
    const { error } = await db.from('hq_settings').update({ value: { amount: v } }).eq('key', 'cac_limit');
    if (error) toast.error(error.message); else { toast.success('Limite de CAC salvo'); onSaved(); }
  };
  const need20k = customersForMrr(20000, r.arpu);
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard id="received" value={r.received} prev={prev?.revenue.received} size="lg" />
        <KpiCard id="expenses" value={o.expenses} prev={prev?.operation.expenses} size="lg" />
        <KpiCard id="operating_result" value={o.operating_result} prev={prev?.operation.operating_result} size="lg" />
        <KpiCard id="cash" value={m.cash.balance} missing={miss.cash} size="lg" />
      </div>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="fc-tile fc-rise">
          <SectionHead title="Quanto entrou, quanto saiu, quanto sobrou" hint="Demonstrativo do período (despesas por competência, receitas pelo recebimento)." />
          <dl className="mt-3 grid">
            {lines.map((l) => (
              <div key={l.label} className={`flex items-baseline justify-between gap-3 py-2 ${l.strong ? 'border-t' : ''}`} style={{ borderColor: 'var(--fc-border)' }}>
                <dt className={`min-w-0 text-[14px] ${l.strong ? 'font-extrabold' : 'font-medium'}`} style={{ color: l.strong ? 'var(--fc-text-900)' : 'var(--fc-text-700)' }}>
                  <span className="mr-1.5 inline-block w-3 text-center fc-num" style={{ color: 'var(--fc-text-300)' }}>{l.sign}</span>{l.label}
                  {l.hint && <span className="ml-1.5 text-[12px] font-normal" style={{ color: 'var(--fc-text-300)' }}>{l.hint}</span>}
                </dt>
                <dd className={`text-[14.5px] ${l.strong ? 'font-extrabold' : 'font-semibold'}`} style={{ color: l.strong && l.value < 0 ? 'var(--fc-pink)' : 'var(--fc-text-900)' }}><Money v={l.value} cents /></dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="fc-tile fc-rise">
          <SectionHead title="Para onde vai o dinheiro" hint="Despesas do período por categoria" />
          <div className="mt-3">
            {o.by_category.length ? <HBars rows={o.by_category.map((c) => ({ label: c.name, value: Number(c.amount) }))} format={(v) => brlFmt(v)} />
              : <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma despesa lançada no período.</p>}
          </div>
        </section>
      </div>
      <SectionHead title="Indicadores financeiros" hint="Calculados automaticamente com os dados reais. Toque no ⓘ para ver a fórmula." />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard id="mrr" value={r.mrr} prev={prev?.revenue.mrr} />
        <KpiCard id="arr" value={r.arr} />
        <KpiCard id="arpu" value={r.arpu} missing={miss.arpu} />
        <KpiCard id="cac" value={m.acquisition.cac} missing={miss.cac} sub={m.settings?.cac_limit?.amount ? `limite ${brlFmt(Number(m.settings.cac_limit.amount))}` : undefined} />
        <KpiCard id="gross_margin" value={o.gross_margin} missing={miss.gross_margin} />
        <KpiCard id="contribution_margin" value={o.contribution_margin} missing={miss.contribution_margin} />
        <KpiCard id="breakeven_revenue" value={o.breakeven_revenue} missing={miss.breakeven} />
        <KpiCard id="payback_months" value={o.payback_months} missing={miss.payback} />
        <KpiCard id="ltv" value={m.retention.ltv} missing={miss.ltv} sub={m.retention.ltv_churn != null ? `versão por churn: ${brlFmt(m.retention.ltv_churn)}` : undefined} />
        <KpiCard id="churn_rate" value={m.retention.churn_rate} missing={miss.churn_rate} />
        <KpiCard id="revenue_churn" value={m.retention.revenue_churn} missing={miss.revenue_churn} />
        <KpiCard id="roas" value={null} missing="Precisa da integração com Meta Ads/Google Ads (Etapa 3) para atribuir receita aos anúncios." />
      </div>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <section className="fc-tile">
          <SectionHead title="Respostas rápidas do CFO" hint="Sem IA: contas diretas com os números acima." />
          <ul className="mt-3 grid gap-2 text-[14px]" style={{ color: 'var(--fc-text-700)' }}>
            <li className="rounded-xl p-3" style={{ background: 'var(--fc-bg)' }}><b style={{ color: 'var(--fc-text-900)' }}>Quanto custa manter o FestCore?</b><br />{o.expenses ? <>Despesas do período: <Money v={o.expenses} cents /> (fixas <Money v={o.fixed} />, variáveis <Money v={o.variable} />).</> : 'Lance as despesas para responder.'}</li>
            <li className="rounded-xl p-3" style={{ background: 'var(--fc-bg)' }}><b style={{ color: 'var(--fc-text-900)' }}>Custo médio por cliente</b><br />{m.customers.paying && o.expenses ? <><Money v={o.expenses / m.customers.paying} cents /> por cliente pagante no período.</> : 'Precisa de clientes pagantes e despesas lançadas.'}</li>
            <li className="rounded-xl p-3" style={{ background: 'var(--fc-bg)' }}><b style={{ color: 'var(--fc-text-900)' }}>Quantos clientes para R$ 20 mil de MRR?</b><br />{need20k ? <>{need20k} clientes com o ticket médio atual de <Money v={r.arpu} cents />.</> : <>Sem ticket médio real ainda. Com o ticket hipotético de R$ 149: {Math.ceil(20000 / 149)} clientes (hipótese).</>}</li>
          </ul>
        </section>
        <section className="fc-tile">
          <SectionHead title="Limite de CAC" hint="Acima disso a central avisa você." />
          <div className="mt-3 flex items-end gap-2">
            <Field label="CAC máximo (R$)"><Input inputMode="decimal" value={cacLimit} onChange={(e) => setCacLimit(e.target.value)} placeholder="ex.: 150" /></Field>
            <Button variant="dark" onClick={saveLimit}>Salvar</Button>
          </div>
          <p className="mt-3 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Referência de mercado (não é regra): o CAC costuma ser saudável quando volta em até 12 meses (payback) e o LTV é pelo menos 3× o CAC.</p>
        </section>
      </div>
    </>
  );
}

// ───────────── Despesas ─────────────
const emptyExpense = () => ({ id: '', description: '', category_id: 'infra', vendor: '', amount: '', competence_date: todayBR(), due_date: todayBR(), paid: true, paid_at: todayBR(), channel: '', notes: '', recurring: false, frequency: 'monthly', due_day: '5', receipt: null as File | null, receipt_path: '' });

function Expenses({ range, cats, onChange }: { range: { from: string; to: string }; cats: Category[]; onChange: () => void }) {
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [form, setForm] = useState<ReturnType<typeof emptyExpense> | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'open'>('all');

  const load = useCallback(async () => {
    await db.rpc('hq_generate_recurring');
    const [{ data }, { data: rec }] = await Promise.all([
      db.from('hq_expenses').select('*, hq_vendors(name)').gte('competence_date', range.from).lte('competence_date', range.to).order('competence_date', { ascending: false }).limit(500),
      db.from('hq_recurring_expenses').select('*').eq('is_active', true).order('description'),
    ]);
    setRows(data ?? []); setRecurring(rec ?? []);
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? id;
  const list = (rows ?? []).filter((e) => filter === 'all' || !e.paid_at);
  const total = list.reduce((s, e) => s + Number(e.amount), 0);
  const isAcq = (id: string) => cats.find((c) => c.id === id)?.grp === 'acquisition';

  const save = async () => {
    if (!form) return;
    const amount = Number(String(form.amount).replace(/\./g, '').replace(',', '.'));
    if (!form.description.trim() || !(amount >= 0) || Number.isNaN(amount)) { toast.error('Preencha descrição e valor.'); return; }
    setSaving(true);
    try {
      let vendor_id: string | null = null;
      if (form.vendor.trim()) {
        const { data: v } = await db.from('hq_vendors').select('id').ilike('name', form.vendor.trim()).maybeSingle();
        vendor_id = v?.id ?? (await db.from('hq_vendors').insert({ name: form.vendor.trim(), category_id: form.category_id }).select('id').single()).data?.id ?? null;
      }
      let receipt_path = form.receipt_path || null;
      if (form.receipt) {
        const path = `${todayBR().slice(0, 7)}/${crypto.randomUUID()}-${form.receipt.name.replace(/[^\w.-]+/g, '_')}`;
        const { error } = await supabase.storage.from('hq-receipts').upload(path, form.receipt);
        if (error) throw error;
        receipt_path = path;
      }
      if (form.recurring && !form.id) {
        const { error } = await db.from('hq_recurring_expenses').insert({
          description: form.description.trim(), category_id: form.category_id, vendor_id, amount, frequency: form.frequency, due_day: Math.min(28, Math.max(1, Number(form.due_day) || 5)),
          start_date: form.competence_date, channel: form.channel || null, notes: form.notes || null,
        });
        if (error) throw error;
        await db.rpc('hq_generate_recurring');
      } else {
        const payload = {
          description: form.description.trim(), category_id: form.category_id, vendor_id, amount, competence_date: form.competence_date,
          due_date: form.due_date || null, paid_at: form.paid ? (form.paid_at || todayBR()) : null, channel: form.channel || null, notes: form.notes || null, receipt_path,
        };
        const { error } = form.id ? await db.from('hq_expenses').update(payload).eq('id', form.id) : await db.from('hq_expenses').insert(payload);
        if (error) throw error;
      }
      toast.success(form.recurring && !form.id ? 'Despesa recorrente criada' : 'Despesa salva');
      setForm(null); await load(); onChange();
    } catch (e: any) { toast.error(e?.message || 'Não consegui salvar.'); }
    setSaving(false);
  };
  const markPaid = async (e: Expense) => {
    const { error } = await db.from('hq_expenses').update({ paid_at: e.paid_at ? null : todayBR() }).eq('id', e.id);
    if (error) toast.error(error.message); else { await load(); onChange(); }
  };
  const remove = async (e: Expense) => {
    if (!window.confirm(`Apagar a despesa "${e.description}"?`)) return;
    const { error } = await db.from('hq_expenses').delete().eq('id', e.id);
    if (error) toast.error(error.message); else { toast.success('Despesa apagada'); await load(); onChange(); }
  };
  const stopRecurring = async (r: Recurring) => {
    if (!window.confirm(`Parar de gerar "${r.description}" todo ${r.frequency === 'monthly' ? 'mês' : 'ano'}? Os lançamentos já feitos continuam.`)) return;
    await db.from('hq_recurring_expenses').update({ is_active: false, end_date: todayBR() }).eq('id', r.id);
    await load();
  };
  const openReceipt = async (path: string) => {
    const { data, error } = await supabase.storage.from('hq-receipts').createSignedUrl(path, 120);
    if (error) toast.error(error.message); else window.open(data.signedUrl, '_blank', 'noopener');
  };

  return (
    <>
      <section className="fc-tile">
        <SectionHead title="Despesas do período" hint={<><Money v={total} cents /> em {list.length} {list.length === 1 ? 'lançamento' : 'lançamentos'}</>}
          action={<div className="flex gap-2"><PillTabs<"all" | "open"> value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Todas' }, { value: 'open', label: 'A pagar' }]} /><Button onClick={() => setForm(emptyExpense())}><Plus size={16} /> Nova despesa</Button></div>} />
        <div className="mt-3">
          {rows == null ? <div className="h-40 animate-pulse rounded-2xl bg-black/[0.04]" /> : !list.length ? (
            <Empty icon={<Receipt size={22} />} title="Nenhuma despesa aqui" text="Comece pelos custos recorrentes: hospedagem (Vercel), banco (Supabase), domínio, IA (OpenAI), ferramentas e tráfego pago." action={<Button onClick={() => setForm(emptyExpense())}><Plus size={16} /> Lançar despesa</Button>} />
          ) : (
            <ul className="grid divide-y" style={{ borderColor: 'var(--fc-border)' }}>
              {list.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5" style={{ borderColor: 'var(--fc-border)' }}>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
                      {e.recurring_id && <Repeat size={13} style={{ color: 'var(--fc-text-300)' }} aria-label="Recorrente" />}{e.description}
                    </p>
                    <p className="truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                      {catName(e.category_id)}{e.hq_vendors?.name ? ` · ${e.hq_vendors.name}` : ''}{e.channel ? ` · ${e.channel}` : ''} · competência {fmtDay(e.competence_date)}{e.due_date ? ` · vence ${fmtDay(e.due_date)}` : ''}
                    </p>
                  </div>
                  <span className="text-[14.5px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}><Money v={Number(e.amount)} cents /></span>
                  <button type="button" onClick={() => markPaid(e)} className="min-h-[36px] rounded-full px-1" aria-label={e.paid_at ? 'Marcar como não paga' : 'Marcar como paga'}>
                    {e.paid_at ? <Pill tone="good"><CheckCircle2 size={12} /> Paga {fmtDay(e.paid_at)}</Pill> : <Pill tone={e.due_date && e.due_date < todayBR() ? 'bad' : 'warn'}>A pagar</Pill>}
                  </button>
                  <div className="flex">
                    {e.receipt_path && <button type="button" onClick={() => openReceipt(e.receipt_path!)} aria-label="Ver comprovante" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Paperclip size={15} /></button>}
                    <button type="button" aria-label="Editar" onClick={() => setForm({ ...emptyExpense(), id: e.id, description: e.description, category_id: e.category_id, vendor: e.hq_vendors?.name ?? '', amount: String(e.amount).replace('.', ','), competence_date: e.competence_date, due_date: e.due_date ?? '', paid: !!e.paid_at, paid_at: e.paid_at ?? todayBR(), channel: e.channel ?? '', notes: e.notes ?? '', receipt_path: e.receipt_path ?? '' })} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Pencil size={15} /></button>
                    <button type="button" aria-label="Apagar" onClick={() => remove(e)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Trash2 size={15} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {!!recurring.length && (
        <section className="fc-tile">
          <SectionHead title="Despesas recorrentes" hint="Geram um lançamento a cada mês (ou ano) automaticamente." />
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {recurring.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5" style={{ background: 'var(--fc-bg)' }}>
                <div className="min-w-0"><p className="truncate text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{r.description}</p><p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}><Money v={Number(r.amount)} cents /> por {r.frequency === 'monthly' ? 'mês' : 'ano'} · vence dia {r.due_day}</p></div>
                <button type="button" onClick={() => stopRecurring(r)} className="h-9 rounded-lg px-2.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-pink-dk)' }}>Parar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar despesa' : 'Nova despesa'} subtitle="Custos da operação do FestCore" icon={<Receipt size={20} />} wide
             footer={<div className="flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>Cancelar</Button><Button className="flex-1" onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button></div>}>
        {form && (
          <div className="grid gap-3 pb-2">
            <Field label="Descrição"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="ex.: Vercel Pro" autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor (R$)"><Input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0,00" /></Field>
              <Field label="Categoria"><Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            </div>
            <p className="-mt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Entra em: {GRP_LABEL[cats.find((c) => c.id === form.category_id)?.grp ?? 'opex']}{cats.find((c) => c.id === form.category_id)?.variable ? ' · custo variável' : ' · custo fixo'}</p>
            <Field label="Fornecedor (opcional)"><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} placeholder="ex.: Vercel" /></Field>
            {isAcq(form.category_id) && <Field label="Canal de aquisição" hint="Permite calcular o CAC por canal."><Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="">Sem canal</option>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</Select></Field>}
            {!form.id && (
              <label className="flex min-h-[44px] items-center gap-3 rounded-xl px-3" style={{ background: 'var(--fc-bg)' }}>
                <input type="checkbox" checked={form.recurring} onChange={(e) => setForm({ ...form, recurring: e.target.checked })} className="h-5 w-5 accent-[var(--fc-primary)]" />
                <span className="text-[14px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>Repete todo mês ou ano</span>
              </label>
            )}
            {form.recurring && !form.id ? (
              <div className="grid grid-cols-3 gap-3">
                <Field label="Frequência"><Select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}><option value="monthly">Mensal</option><option value="yearly">Anual</option></Select></Field>
                <Field label="Vence no dia"><Input inputMode="numeric" value={form.due_day} onChange={(e) => setForm({ ...form, due_day: e.target.value })} /></Field>
                <Field label="A partir de"><Input type="date" value={form.competence_date} onChange={(e) => setForm({ ...form, competence_date: e.target.value })} /></Field>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Competência" hint="Mês a que pertence"><Input type="date" value={form.competence_date} onChange={(e) => setForm({ ...form, competence_date: e.target.value })} /></Field>
                  <Field label="Vencimento"><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
                </div>
                <label className="flex min-h-[44px] items-center gap-3 rounded-xl px-3" style={{ background: 'var(--fc-bg)' }}>
                  <input type="checkbox" checked={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.checked })} className="h-5 w-5 accent-[var(--fc-primary)]" />
                  <span className="flex-1 text-[14px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>Já está paga</span>
                  {form.paid && <input type="date" aria-label="Pago em" value={form.paid_at} onChange={(e) => setForm({ ...form, paid_at: e.target.value })} className="hq-input h-9 w-[150px]" />}
                </label>
                <Field label="Comprovante (opcional)" hint={form.receipt_path ? 'Já tem um comprovante. Escolha outro para trocar.' : 'PDF ou imagem, até 10 MB. Fica guardado em área privada.'}>
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => setForm({ ...form, receipt: e.target.files?.[0] ?? null })} className="text-[13px]" />
                </Field>
              </>
            )}
            <Field label="Observações"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Sheet>
    </>
  );
}

// ───────────── Receitas ─────────────
const emptyRevenue = () => ({ id: '', description: '', kind: 'setup', amount: '', contracted_at: todayBR(), invoiced_at: '', received_at: '', expected_at: '', channel: '', notes: '' });
function Revenues({ range, m, onChange }: { range: { from: string; to: string }; m: HqMetrics | null; onChange: () => void }) {
  const [rows, setRows] = useState<Revenue[] | null>(null);
  const [form, setForm] = useState<ReturnType<typeof emptyRevenue> | null>(null);
  const load = useCallback(async () => {
    const { data } = await db.from('hq_revenue_entries').select('*').order('created_at', { ascending: false }).limit(300);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const inRange = (d: string | null) => !!d && d >= range.from && d <= range.to;
  const list = (rows ?? []).filter((r) => inRange(r.received_at) || inRange(r.contracted_at) || inRange(r.invoiced_at) || !r.received_at);
  const save = async () => {
    if (!form) return;
    const amount = Number(String(form.amount).replace(/\./g, '').replace(',', '.'));
    if (!form.description.trim() || Number.isNaN(amount)) { toast.error('Preencha descrição e valor.'); return; }
    const payload = { description: form.description.trim(), kind: form.kind, amount, contracted_at: form.contracted_at || null, invoiced_at: form.invoiced_at || null, received_at: form.received_at || null, expected_at: form.expected_at || null, channel: form.channel || null, notes: form.notes || null };
    const { error } = form.id ? await db.from('hq_revenue_entries').update(payload).eq('id', form.id) : await db.from('hq_revenue_entries').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success('Receita salva'); setForm(null); await load(); onChange();
  };
  const remove = async (r: Revenue) => {
    if (!window.confirm(`Apagar "${r.description}"?`)) return;
    await db.from('hq_revenue_entries').delete().eq('id', r.id); await load(); onChange();
  };
  return (
    <>
      {m && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <KpiCard id="mrr" value={m.revenue.mrr} />
          <KpiCard id="received" label="Assinaturas recebidas" value={m.revenue.received_subscriptions} />
          <KpiCard id="received" label="Outras receitas recebidas" value={m.revenue.received_other} />
          <section className="fc-tile">
            <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Contratada · faturada no período</p>
            <p className="mt-2 text-[1.2rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}><Money v={m.revenue.contracted} /> · <Money v={m.revenue.invoiced} /></p>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>A receber: <Money v={m.cash.receivables} /></p>
          </section>
        </div>
      )}
      <section className="fc-tile">
        <SectionHead title="Outras receitas" hint="Implantação, serviços e receitas fora da Stripe. As assinaturas entram sozinhas pela Stripe — não lance aqui para não contar em dobro."
          action={<Button onClick={() => setForm(emptyRevenue())}><Plus size={16} /> Nova receita</Button>} />
        <div className="mt-3">
          {rows == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !list.length ? (
            <Empty icon={<CircleDollarSign size={22} />} title="Nenhuma receita extra no período" text="Receitas de assinatura aparecem nos indicadores automaticamente." />
          ) : (
            <ul className="grid divide-y" style={{ borderColor: 'var(--fc-border)' }}>
              {list.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5" style={{ borderColor: 'var(--fc-border)' }}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{r.description}</p>
                    <p className="truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{KIND_LABEL[r.kind]}{r.channel ? ` · ${r.channel}` : ''}{r.contracted_at ? ` · contratada ${fmtDay(r.contracted_at)}` : ''}{r.invoiced_at ? ` · faturada ${fmtDay(r.invoiced_at)}` : ''}</p>
                  </div>
                  <span className="text-[14.5px] font-extrabold"><Money v={Number(r.amount)} cents /></span>
                  {r.received_at ? <Pill tone="good">Recebida {fmtDay(r.received_at)}</Pill> : <Pill tone="warn">{r.expected_at ? `Previsão ${fmtDay(r.expected_at)}` : 'A receber'}</Pill>}
                  <div className="flex">
                    <button type="button" aria-label="Editar" onClick={() => setForm({ id: r.id, description: r.description, kind: r.kind, amount: String(r.amount).replace('.', ','), contracted_at: r.contracted_at ?? '', invoiced_at: r.invoiced_at ?? '', received_at: r.received_at ?? '', expected_at: r.expected_at ?? '', channel: r.channel ?? '', notes: r.notes ?? '' })} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Pencil size={15} /></button>
                    <button type="button" aria-label="Apagar" onClick={() => remove(r)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Trash2 size={15} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar receita' : 'Nova receita'} subtitle="Separe contratada, faturada e recebida" icon={<CircleDollarSign size={20} />} wide
             footer={<div className="flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>Cancelar</Button><Button className="flex-1" onClick={save}>Salvar</Button></div>}>
        {form && (
          <div className="grid gap-3 pb-2">
            <Field label="Descrição"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tipo"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Valor (R$)"><Input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contratada em"><Input type="date" value={form.contracted_at} onChange={(e) => setForm({ ...form, contracted_at: e.target.value })} /></Field>
              <Field label="Faturada em"><Input type="date" value={form.invoiced_at} onChange={(e) => setForm({ ...form, invoiced_at: e.target.value })} /></Field>
              <Field label="Recebida em" hint="Vazio = ainda não recebida"><Input type="date" value={form.received_at} onChange={(e) => setForm({ ...form, received_at: e.target.value })} /></Field>
              <Field label="Previsão de recebimento"><Input type="date" value={form.expected_at} onChange={(e) => setForm({ ...form, expected_at: e.target.value })} /></Field>
            </div>
            <Field label="Canal de aquisição (opcional)"><Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="">—</option>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Observações"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Sheet>
    </>
  );
}

// ───────────── Fluxo de caixa ─────────────
function Cash({ onChange }: { onChange: () => void }) {
  const [m, setM] = useState<HqMetrics | null>(null);
  const [open, setOpen] = useState<{ amount: string; date: string }>({ amount: '', date: todayBR() });
  const [payables, setPayables] = useState<Expense[]>([]);
  const [receivables, setReceivables] = useState<Revenue[]>([]);
  const load = useCallback(async () => {
    const t = todayBR();
    const [mm, { data: p }, { data: r }] = await Promise.all([
      fetchMetrics(`${Number(t.slice(0, 4)) - 1}${t.slice(4, 8)}01`, t),
      db.from('hq_expenses').select('*').is('paid_at', null).order('due_date').limit(50),
      db.from('hq_revenue_entries').select('*').is('received_at', null).order('expected_at').limit(50),
    ]);
    setM(mm); setPayables(p ?? []); setReceivables(r ?? []);
    const co = mm.settings?.cash_opening;
    if (co?.amount != null) setOpen({ amount: String(co.amount).replace('.', ','), date: co.date ?? t });
  }, []);
  useEffect(() => { load(); }, [load]);
  const saveOpening = async () => {
    const amount = Number(open.amount.replace(/\./g, '').replace(',', '.'));
    if (Number.isNaN(amount) || !open.date) { toast.error('Informe valor e data.'); return; }
    const { error } = await db.from('hq_settings').update({ value: { amount, date: open.date } }).eq('key', 'cash_opening');
    if (error) toast.error(error.message); else { toast.success('Saldo inicial salvo'); await load(); onChange(); }
  };
  const burn = m ? Math.max(0, (m.series.slice(-3).reduce((s, x) => s + Number(x.expenses) - Number(x.received), 0)) / 3) : 0;
  const runway = m?.cash.balance != null && burn > 0 ? m.cash.balance / burn : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard id="cash" value={m?.cash.balance ?? null} missing={m?.missing.cash} size="lg" />
        <KpiCard id="payables" label="Contas a pagar" money value={m?.cash.payables ?? null} />
        <KpiCard id="receivables" label="Contas a receber" money value={m?.cash.receivables ?? null} sub="fora as assinaturas" />
        <KpiCard id="runway" label="Fôlego de caixa" value={runway != null ? Math.round(runway * 10) / 10 : null} missing={burn === 0 ? 'Sem queima de caixa nos últimos 3 meses (ou sem dados).' : m?.missing.cash} sub={runway != null ? 'meses no ritmo atual' : undefined} />
      </div>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="fc-tile">
          <SectionHead title="Saldo inicial do caixa" hint="O saldo atual = este valor + tudo o que entrou − tudo o que foi pago desde a data." />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Valor (R$)"><Input inputMode="decimal" value={open.amount} onChange={(e) => setOpen({ ...open, amount: e.target.value })} placeholder="0,00" /></Field>
            <Field label="Data"><Input type="date" value={open.date} onChange={(e) => setOpen({ ...open, date: e.target.value })} /></Field>
          </div>
          <Button variant="dark" className="mt-3 w-full" onClick={saveOpening}><Wallet size={16} /> Salvar saldo</Button>
        </section>
        <section className="fc-tile">
          <SectionHead title="Fluxo de caixa mensal" hint="Entradas recebidas × despesas por competência" />
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[13.5px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-[0.08em]" style={{ color: 'var(--fc-text-300)' }}><th className="py-2 font-bold">Mês</th><th className="text-right font-bold">Entradas</th><th className="text-right font-bold">Saídas</th><th className="text-right font-bold">Resultado</th></tr></thead>
              <tbody>
                {(m?.series ?? []).slice(-6).map((s) => {
                  const res = Number(s.received) - Number(s.expenses);
                  return (
                    <tr key={s.month} className="border-t" style={{ borderColor: 'var(--fc-border)' }}>
                      <td className="py-2 font-semibold" style={{ color: 'var(--fc-text-900)' }}>{s.month.slice(5, 7)}/{s.month.slice(0, 4)}</td>
                      <td className="text-right"><Money v={Number(s.received)} /></td>
                      <td className="text-right"><Money v={Number(s.expenses)} /></td>
                      <td className="text-right font-bold" style={{ color: res < 0 ? 'var(--fc-pink)' : 'var(--fc-text-900)' }}><Money v={res} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <section className="fc-tile">
          <SectionHead title="Contas a pagar" />
          <ul className="mt-2 grid gap-1">{!payables.length ? <li className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nada em aberto.</li> : payables.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 py-1.5 text-[13.5px]"><span className="truncate font-semibold" style={{ color: 'var(--fc-text-900)' }}>{e.description}</span><span className="flex items-center gap-2"><Money v={Number(e.amount)} cents />{e.due_date && <Pill tone={e.due_date < todayBR() ? 'bad' : 'muted'}>{fmtDayFull(e.due_date)}</Pill>}</span></li>))}</ul>
        </section>
        <section className="fc-tile">
          <SectionHead title="Contas a receber" hint="Receitas lançadas ainda não recebidas" />
          <ul className="mt-2 grid gap-1">{!receivables.length ? <li className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nada a receber fora das assinaturas.</li> : receivables.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-1.5 text-[13.5px]"><span className="truncate font-semibold" style={{ color: 'var(--fc-text-900)' }}>{r.description}</span><span className="flex items-center gap-2"><Money v={Number(r.amount)} cents />{r.expected_at && <Pill tone="muted">{fmtDayFull(r.expected_at)}</Pill>}</span></li>))}</ul>
        </section>
      </div>
    </>
  );
}

// ───────────── Projeções e simulador ─────────────
function Simulator() {
  const [base, setBase] = useState<HqMetrics | null>(null);
  const [months, setMonths] = useState(6);
  const [v, setV] = useState({ newPerMonth: '5', churnPct: '3', priceChangePct: '0', costChangePct: '0', arpu: '', costs: '' });
  useEffect(() => {
    const t = todayBR();
    fetchMetrics(`${t.slice(0, 7)}-01`, t).then((m) => {
      setBase(m);
      const last3 = m.series.slice(-4, -1);
      const avgCosts = last3.length ? last3.reduce((s, x) => s + Number(x.expenses), 0) / last3.length : 0;
      const avgNew = last3.length ? last3.reduce((s, x) => s + Number(x.new_paying), 0) / last3.length : 0;
      setV((cur) => ({ ...cur, arpu: m.revenue.arpu != null ? String(m.revenue.arpu) : '149', costs: String(Math.round(avgCosts || m.operation.expenses)), newPerMonth: avgNew ? String(Math.round(avgNew * 10) / 10) : cur.newPerMonth, churnPct: m.retention.churn_rate != null && m.retention.churn_rate > 0 ? String(m.retention.churn_rate) : cur.churnPct }));
    }).catch(() => undefined);
  }, []);
  const n = (s: string) => Number(String(s).replace(',', '.')) || 0;
  const input = { months, mrr: base?.revenue.mrr ?? 0, arpu: n(v.arpu), customers: base?.customers.paying ?? 0, cash: base?.cash.balance ?? 0, newPerMonth: n(v.newPerMonth), churnPct: n(v.churnPct), priceChangePct: n(v.priceChangePct), monthlyCosts: n(v.costs), costChangePct: n(v.costChangePct) };
  const scenarios = (Object.keys(SCENARIO_FACTORS) as Scenario[]).map((s) => ({ s, rows: project(input, s) }));
  const arpuIsReal = base?.revenue.arpu != null;
  return (
    <>
      <section className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: TONES.info.bg, color: TONES.info.fg }}>
        Simulação: parte dos números reais de hoje ({base?.customers.paying ?? 0} pagantes, caixa {base?.cash.balance != null ? brlFmt(base.cash.balance) : 'não informado'}) e aplica as premissas abaixo. Não é previsão garantida.
        {!arpuIsReal && ' Sem ticket médio real ainda: o ticket inicial é a hipótese de R$ 149.'}
      </section>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section className="fc-tile grid content-start gap-3">
          <SectionHead title="Premissas" hint="Mude e veja o efeito na hora" />
          <PillTabs value={String(months) as any} onChange={(x: any) => setMonths(Number(x))} options={[{ value: '3', label: '3 meses' }, { value: '6', label: '6 meses' }, { value: '12', label: '12 meses' }]} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Novos clientes/mês"><Input inputMode="decimal" value={v.newPerMonth} onChange={(e) => setV({ ...v, newPerMonth: e.target.value })} /></Field>
            <Field label="Churn mensal (%)"><Input inputMode="decimal" value={v.churnPct} onChange={(e) => setV({ ...v, churnPct: e.target.value })} /></Field>
            <Field label={`Ticket médio (R$)${arpuIsReal ? '' : ' · hipótese'}`}><Input inputMode="decimal" value={v.arpu} onChange={(e) => setV({ ...v, arpu: e.target.value })} /></Field>
            <Field label="Mudança de preço (%)"><Input inputMode="decimal" value={v.priceChangePct} onChange={(e) => setV({ ...v, priceChangePct: e.target.value })} /></Field>
            <Field label="Custos mensais (R$)"><Input inputMode="decimal" value={v.costs} onChange={(e) => setV({ ...v, costs: e.target.value })} /></Field>
            <Field label="Mudança nos custos (%)"><Input inputMode="decimal" value={v.costChangePct} onChange={(e) => setV({ ...v, costChangePct: e.target.value })} /></Field>
          </div>
          <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Cenários: conservador = metade dos novos e 1,5× o churn; agressivo = 1,6× os novos e 0,7× o churn.</p>
        </section>
        <section className="fc-tile">
          <SectionHead title={`Em ${months} meses`} />
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {scenarios.map(({ s, rows }) => {
              const last = rows[rows.length - 1];
              const neg = rows.find((r) => r.cash < 0);
              return (
                <div key={s} className="rounded-2xl p-3.5" style={{ background: s === 'base' ? 'var(--fc-primary-lt)' : 'var(--fc-bg)' }}>
                  <p className="text-[12px] font-bold uppercase tracking-[0.08em]" style={{ color: s === 'base' ? 'var(--fc-primary)' : 'var(--fc-text-500)' }}>{SCENARIO_FACTORS[s].label}</p>
                  <p className="mt-1 text-[1.3rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}><Money v={last?.mrr ?? 0} /> <span className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>MRR</span></p>
                  <p className="text-[12.5px]" style={{ color: 'var(--fc-text-700)' }}>{Math.round(last?.customers ?? 0)} clientes · resultado <Money v={last?.result ?? 0} />/mês</p>
                  <p className="text-[12.5px]" style={{ color: neg ? 'var(--fc-pink)' : 'var(--fc-text-700)' }}>Caixa: <Money v={last?.cash ?? 0} />{neg ? ` · negativo no mês ${neg.month}` : ''}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--fc-text-300)' }}><th className="py-2">Mês</th><th className="text-right">Clientes</th><th className="text-right">MRR</th><th className="text-right">Custos</th><th className="text-right">Resultado</th><th className="text-right">Caixa</th></tr></thead>
              <tbody>{scenarios[1].rows.map((r) => (
                <tr key={r.month} className="border-t" style={{ borderColor: 'var(--fc-border)' }}>
                  <td className="py-1.5 font-semibold">+{r.month}</td><td className="text-right fc-num">{Math.round(r.customers)}</td><td className="text-right"><Money v={r.mrr} /></td><td className="text-right"><Money v={r.costs} /></td>
                  <td className="text-right font-bold" style={{ color: r.result < 0 ? 'var(--fc-pink)' : undefined }}><Money v={r.result} /></td><td className="text-right"><Money v={r.cash} /></td>
                </tr>))}</tbody>
            </table>
            <p className="mt-2 text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}>Tabela do cenário intermediário. Churn efetivo usado: {pct(n(v.churnPct))} ao mês.</p>
          </div>
        </section>
      </div>
    </>
  );
}
