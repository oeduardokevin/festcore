// Central do CEO: tipos, períodos, dicionário de indicadores, alertas e projeções.
// Os números vêm SEMPRE da função do banco hq_metrics (fonte única de verdade). Aqui só há
// apresentação, regras de leitura (alertas) e simulações — simulações são marcadas como tal.
import { supabase } from '@/integrations/supabase/client';

// ── Tipos (espelham o JSON de hq_metrics) ──
export type PlanRow = { plan: string; label: string; color: string; customers: number; mrr: number; trials: number };
export type RiskRow = { id: string; name: string; phone?: string | null; reason: 'past_due' | 'pix_due' | 'trial_ending'; at: string };
export type SeriesRow = { month: string; mrr: number; received: number; expenses: number; new_paying: number; churned: number; signups: number };
export type HqMetrics = {
  period: { from: string; to: string; days: number; prev_from: string; prev_to: string };
  generated_at: string;
  revenue: {
    mrr: number; arr: number; mrr_start: number; arpu: number | null; received: number; received_subscriptions: number; received_other: number;
    refunds: number; net: number; contracted: number; invoiced: number; forecast_month: number;
    new_mrr: number; expansion_mrr: number; contraction_mrr: number; lost_mrr: number; net_new_mrr: number; by_plan: PlanRow[];
  };
  customers: { paying: number; paying_start: number; trials: number; past_due: number; inactive: number; new_paying: number; churned: number; reactivated: number; net_growth: number };
  acquisition: {
    visitors: number; signups: number; trials_started: number; new_paying: number; trial_conversion: number | null; trial_cohort: number;
    visitor_to_signup: number | null; leads: number | null; qualified_leads: number | null; demos: number | null; marketing_spend: number; cac: number | null;
    by_channel: { channel: string; amount: number }[];
  };
  retention: { churn_rate: number | null; revenue_churn: number | null; lifetime_months: number | null; ltv: number | null; ltv_churn: number | null; at_risk: RiskRow[] };
  operation: {
    expenses: number; expenses_paid: number; direct: number; acquisition: number; opex: number; tax: number; variable: number; fixed: number;
    infra: number; ai: number; support: number; marketing: number; ai_agents_usd: number; ai_agents_brl: number;
    operating_result: number; gross_margin: number | null; contribution_margin: number | null; breakeven_revenue: number | null; payback_months: number | null;
    by_category: { id: string; name: string; grp: string; amount: number }[];
  };
  cash: { balance: number | null; payables: number; receivables: number };
  series: SeriesRow[];
  settings: Record<string, any>;
  missing: Record<string, string>;
};

// ── Datas e períodos (fuso de Brasília) ──
export const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
export const addDaysIso = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthStartIso = (iso: string) => `${iso.slice(0, 7)}-01`;
const monthEndIso = (iso: string) => { const [y, m] = iso.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export const fmtDay = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
export const fmtDayFull = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';

export type PeriodKey = 'today' | '7d' | '30d' | 'month' | 'prev_month' | '90d' | 'year' | 'custom';
export const PERIODS: { key: PeriodKey; label: string; short: string }[] = [
  { key: 'today', label: 'Hoje', short: 'Hoje' },
  { key: '7d', label: 'Últimos 7 dias', short: '7 dias' },
  { key: '30d', label: 'Últimos 30 dias', short: '30 dias' },
  { key: 'month', label: 'Mês atual', short: 'Este mês' },
  { key: 'prev_month', label: 'Mês anterior', short: 'Mês passado' },
  { key: '90d', label: 'Últimos 90 dias', short: '90 dias' },
  { key: 'year', label: 'Ano atual', short: 'Este ano' },
  { key: 'custom', label: 'Período personalizado', short: 'Personalizado' },
];
export function periodRange(key: PeriodKey, custom?: { from: string; to: string }, today = todayBR()): { from: string; to: string } {
  switch (key) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: addDaysIso(today, -6), to: today };
    case '30d': return { from: addDaysIso(today, -29), to: today };
    case 'month': return { from: monthStartIso(today), to: today };
    case 'prev_month': { const last = addDaysIso(monthStartIso(today), -1); return { from: monthStartIso(last), to: last }; }
    case '90d': return { from: addDaysIso(today, -89), to: today };
    case 'year': return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'custom': return custom && custom.from <= custom.to ? custom : { from: monthStartIso(today), to: today };
  }
}
/** Período anterior de mesmo tamanho (para comparar). Para "mês atual", compara com o mesmo trecho do mês anterior. */
export function previousRange(r: { from: string; to: string }, key?: PeriodKey) {
  if (key === 'month' || key === 'prev_month') {
    const prevStart = monthStartIso(addDaysIso(r.from, -1));
    const len = (Date.parse(r.to) - Date.parse(r.from)) / 864e5;
    const end = addDaysIso(prevStart, len);
    const cap = monthEndIso(prevStart);
    return { from: prevStart, to: end > cap ? cap : end };
  }
  const len = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 864e5) + 1;
  return { from: addDaysIso(r.from, -len), to: addDaysIso(r.from, -1) };
}

export async function fetchMetrics(from: string, to: string): Promise<HqMetrics> {
  const { data, error } = await (supabase as any).rpc('hq_metrics', { p_from: from, p_to: to });
  if (error) throw new Error(error.message?.includes('hq_metrics') ? 'A central ainda não foi instalada no banco (migration da Central do CEO).' : error.message);
  return data as HqMetrics;
}

// ── Formatação ──
export const brlFmt = (v: number | null | undefined, cents = false) => v == null ? '—'
  : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const pct = (v: number | null | undefined, digits = 1) => v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: digits })}%`;
export const intFmt = (v: number | null | undefined) => v == null ? '—' : v.toLocaleString('pt-BR');
/** Variação percentual entre dois valores; null quando a base é zero (não há o que comparar). */
export function delta(curr: number | null | undefined, prev: number | null | undefined): number | null {
  if (curr == null || prev == null || prev === 0) return null;
  return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
}

// ── Dicionário de indicadores: o que é, como calcula, por que importa ──
export type KpiFormat = 'money' | 'int' | 'pct' | 'months';
export type KpiDef = { id: string; label: string; what: string; formula: string; why: string; format: KpiFormat; better: 'up' | 'down' | 'none' };
export const KPI: Record<string, KpiDef> = {
  mrr: { id: 'mrr', label: 'MRR', format: 'money', better: 'up', what: 'Receita recorrente mensal: quanto as assinaturas ativas rendem por mês.', formula: 'Soma do valor mensal normalizado dos assinantes pagantes ativos (plano anual ÷ 12).', why: 'É o termômetro principal de um SaaS: mostra o tamanho do negócio hoje, sem depender de quando o dinheiro caiu.' },
  arr: { id: 'arr', label: 'ARR', format: 'money', better: 'up', what: 'Receita recorrente anualizada.', formula: 'MRR × 12.', why: 'Mostra o tamanho do negócio em um ano, na régua usada por investidores.' },
  received: { id: 'received', label: 'Recebido', format: 'money', better: 'up', what: 'Dinheiro que efetivamente entrou no período.', formula: 'Pagamentos de assinatura confirmados pela Stripe (modo real) + outras receitas marcadas como recebidas.', why: 'É o que paga as contas. MRR alto com pouco recebido indica inadimplência ou atraso.' },
  forecast_month: { id: 'forecast_month', label: 'Receita prevista', format: 'money', better: 'up', what: 'Quanto se espera receber no mês.', formula: 'MRR atual + receitas lançadas ainda não recebidas.', why: 'Ajuda a planejar gastos antes do dinheiro entrar.' },
  arpu: { id: 'arpu', label: 'Ticket médio (ARPU)', format: 'money', better: 'up', what: 'Quanto cada cliente pagante rende por mês, em média.', formula: 'MRR ÷ clientes pagantes ativos.', why: 'Subir o ticket (planos maiores) cresce a receita sem precisar de mais clientes.' },
  new_mrr: { id: 'new_mrr', label: 'Receita de novos clientes', format: 'money', better: 'up', what: 'MRR que entrou com clientes que pagaram pela primeira vez no período.', formula: 'Soma do MRR dos clientes ativados no período.', why: 'Mostra a força da aquisição.' },
  lost_mrr: { id: 'lost_mrr', label: 'Receita perdida', format: 'money', better: 'down', what: 'MRR que saiu por cancelamentos e vencimentos sem renovação.', formula: 'Soma do MRR que os clientes cancelados tinham.', why: 'Cada real perdido precisa ser reposto com aquisição, que custa caro.' },
  paying: { id: 'paying', label: 'Assinantes ativos', format: 'int', better: 'up', what: 'Empresas pagantes com plano em dia.', formula: 'Empresas com situação ativa ou em atraso dentro da tolerância e plano não vencido.', why: 'Base que gera o MRR.' },
  new_paying: { id: 'new_paying', label: 'Novos clientes', format: 'int', better: 'up', what: 'Empresas que pagaram pela primeira vez no período.', formula: 'Contagem de ativações (de não pagante para pagante, primeira vez).', why: 'Resultado final do funil de aquisição.' },
  churned: { id: 'churned', label: 'Cancelados', format: 'int', better: 'down', what: 'Assinantes que deixaram de pagar no período.', formula: 'Contagem de clientes que passaram de pagante para não pagante.', why: 'Cancelamento alto destrói o crescimento.' },
  trials: { id: 'trials', label: 'Em teste grátis', format: 'int', better: 'up', what: 'Empresas no teste de 7 dias agora.', formula: 'Empresas em teste com prazo ainda válido.', why: 'São os próximos clientes possíveis: acompanhar de perto converte mais.' },
  past_due: { id: 'past_due', label: 'Inadimplentes', format: 'int', better: 'down', what: 'Assinantes com pagamento falho, dentro da tolerância.', formula: 'Empresas com situação "em atraso".', why: 'Recuperar logo evita perder o cliente.' },
  net_growth: { id: 'net_growth', label: 'Crescimento líquido', format: 'int', better: 'up', what: 'Quanto a base de pagantes cresceu de fato.', formula: 'Novos + reativados − cancelados.', why: 'Mostra se a empresa está crescendo ou só repondo perdas.' },
  visitors: { id: 'visitors', label: 'Visitantes do site', format: 'int', better: 'up', what: 'Pessoas únicas na apresentação festcore.com.br.', formula: 'Visitantes únicos das sessões da landing no período.', why: 'Topo do funil.' },
  signups: { id: 'signups', label: 'Testes iniciados', format: 'int', better: 'up', what: 'Empresas que criaram conta e começaram o teste grátis.', formula: 'Cadastros de empresas no período.', why: 'Hoje é o principal "lead" do FestCore.' },
  trial_conversion: { id: 'trial_conversion', label: 'Conversão do teste', format: 'pct', better: 'up', what: 'Parte das empresas cadastradas no período que viraram pagantes.', formula: 'Cadastradas no período (com 7+ dias) que já pagaram ÷ cadastradas no período (com 7+ dias) × 100.', why: 'Mostra se o produto e o acompanhamento convencem.' },
  marketing_spend: { id: 'marketing_spend', label: 'Investimento em aquisição', format: 'money', better: 'none', what: 'Gasto com vendas e marketing no período.', formula: 'Soma das despesas das categorias de aquisição (tráfego pago, ferramentas de marketing, conteúdo, comissões).', why: 'Base do CAC.' },
  cac: { id: 'cac', label: 'CAC', format: 'money', better: 'down', what: 'Quanto custa conquistar um cliente pagante.', formula: 'Custos de vendas e marketing do período ÷ novos clientes pagantes do período.', why: 'Se o CAC passar do que o cliente rende, crescer dá prejuízo.' },
  churn_rate: { id: 'churn_rate', label: 'Churn de clientes', format: 'pct', better: 'down', what: 'Parte da base que cancelou no período.', formula: 'Cancelados no período ÷ pagantes no início do período × 100.', why: 'Em SaaS pequeno, churn mensal acima de ~5% costuma travar o crescimento (referência de mercado, não regra).' },
  revenue_churn: { id: 'revenue_churn', label: 'Churn de receita', format: 'pct', better: 'down', what: 'Parte do MRR perdida no período.', formula: '(MRR perdido por cancelamentos + reduções de plano) ÷ MRR do início do período × 100.', why: 'Perder clientes de plano maior pesa mais que perder de plano menor.' },
  lifetime_months: { id: 'lifetime_months', label: 'Tempo médio de permanência', format: 'months', better: 'up', what: 'Quantos meses, em média, um cliente fica.', formula: '1 ÷ churn mensal (churn do período convertido para 30 dias). Estimativa simplificada.', why: 'Base do LTV. Com churn zero não dá para estimar (seria infinito).' },
  ltv: { id: 'ltv', label: 'LTV estimado', format: 'money', better: 'up', what: 'Quanto um cliente deixa de margem ao longo da vida.', formula: 'ARPU × margem bruta % × tempo médio de permanência (meses). Versão por churn: ARPU × margem bruta % ÷ churn mensal.', why: 'Comparado com o CAC (ideal LTV ≥ 3× CAC), diz se dá para investir mais em aquisição.' },
  payback_months: { id: 'payback_months', label: 'Payback do CAC', format: 'months', better: 'down', what: 'Em quantos meses o cliente paga o custo de conquistá-lo.', formula: 'CAC ÷ contribuição bruta mensal por cliente (ARPU × margem bruta %).', why: 'Quanto menor, mais rápido o dinheiro investido volta.' },
  expenses: { id: 'expenses', label: 'Despesas', format: 'money', better: 'down', what: 'Todas as despesas que pertencem ao período (competência).', formula: 'Soma das despesas lançadas com data de competência no período.', why: 'Quanto custa manter o FestCore funcionando.' },
  operating_result: { id: 'operating_result', label: 'Resultado operacional', format: 'money', better: 'up', what: 'O que sobrou (ou faltou) no período.', formula: 'Receitas recebidas − reembolsos − despesas do período.', why: 'Responde "quanto realmente lucramos".' },
  gross_margin: { id: 'gross_margin', label: 'Margem bruta', format: 'pct', better: 'up', what: 'Quanto sobra da receita depois dos custos diretos do serviço.', formula: '(Receita líquida − custos diretos) ÷ receita líquida × 100. Receita líquida = recebido − reembolsos − impostos e taxas.', why: 'SaaS saudável costuma ter margem bruta alta (70%+, referência de mercado).' },
  contribution_margin: { id: 'contribution_margin', label: 'Margem de contribuição', format: 'pct', better: 'up', what: 'Quanto cada real de receita sobra para pagar os custos fixos.', formula: '(Receita líquida − custos variáveis) ÷ receita líquida × 100.', why: 'Base do ponto de equilíbrio.' },
  breakeven_revenue: { id: 'breakeven_revenue', label: 'Ponto de equilíbrio', format: 'money', better: 'down', what: 'Receita necessária para pagar todos os custos fixos.', formula: 'Custos fixos ÷ margem de contribuição %.', why: 'Responde "quanto precisamos faturar para pagar todas as despesas".' },
  ai_cost: { id: 'ai_cost', label: 'Custo de IA', format: 'money', better: 'down', what: 'Gasto com inteligência artificial.', formula: 'Despesas da categoria IA + consumo dos agentes da central (registrado por chamada).', why: 'IA cobra por uso: sem controle, vira custo descontrolado.' },
  cash: { id: 'cash', label: 'Saldo em caixa', format: 'money', better: 'up', what: 'Dinheiro disponível hoje.', formula: 'Saldo inicial informado + recebimentos desde então − reembolsos − despesas pagas desde então.', why: 'Mostra quantos meses a empresa aguenta (fôlego).' },
  roas: { id: 'roas', label: 'ROAS', format: 'int', better: 'up', what: 'Receita atribuída aos anúncios para cada real investido.', formula: 'Receita atribuída aos anúncios ÷ investimento em anúncios. Não é lucro.', why: 'Compara campanhas; precisa da integração de anúncios (Etapa 3).' },
};

export function formatKpi(v: number | null | undefined, f: KpiFormat) {
  if (v == null) return '—';
  if (f === 'money') return brlFmt(v);
  if (f === 'pct') return pct(v);
  if (f === 'months') return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${v === 1 ? 'mês' : 'meses'}`;
  return intFmt(v);
}

// ── Leitura automática (alertas e observações) — regras transparentes sobre os dados reais ──
export type Insight = { id: string; tone: 'good' | 'warn' | 'bad' | 'info'; title: string; text: string; action?: { label: string; to: string } };
export function buildInsights(m: HqMetrics, prev: HqMetrics | null, goals: HqGoal[] = []): Insight[] {
  const out: Insight[] = [];
  const r = m.revenue, c = m.customers, a = m.acquisition, o = m.operation, ret = m.retention;
  const totalExp = o.expenses;

  if (c.paying === 0 && c.trials === 0) {
    out.push({ id: 'no-base', tone: 'info', title: 'Ainda não há assinantes nem testes ativos', text: 'Os indicadores de receita, churn e LTV aparecem conforme as primeiras empresas assinarem. A prioridade agora é gerar testes grátis.', action: { label: 'Planejar meta', to: 'goals' } });
  }
  if (totalExp === 0) {
    out.push({ id: 'no-expenses', tone: 'warn', title: 'Nenhuma despesa lançada no período', text: 'Sem despesas, lucro, margem, CAC e ponto de equilíbrio não podem ser calculados. Cadastre os custos recorrentes (hospedagem, banco, IA, domínio, ferramentas).', action: { label: 'Lançar despesas', to: 'finance' } });
  }
  if (m.missing.cash) {
    out.push({ id: 'no-cash', tone: 'info', title: 'Informe o saldo inicial do caixa', text: 'Com ele a central calcula o saldo atual e quantos meses de fôlego a empresa tem.', action: { label: 'Informar saldo', to: 'finance' } });
  }
  if (prev) {
    const dr = delta(r.received, prev.revenue.received);
    const dcac = delta(a.cac, prev.acquisition.cac);
    if (dr != null && dr > 0 && dcac != null && dcac > 0) out.push({ id: 'rev-cac', tone: 'warn', title: 'A receita cresceu, mas o CAC também', text: `Recebido ${dr > 0 ? '+' : ''}${pct(dr)} e CAC ${dcac > 0 ? '+' : ''}${pct(dcac)} em relação ao período anterior. Vale revisar os canais antes de aumentar o investimento.` });
    if (ret.churn_rate != null && prev.retention.churn_rate != null && ret.churn_rate > prev.retention.churn_rate) out.push({ id: 'churn-up', tone: 'bad', title: 'O cancelamento aumentou', text: `Churn de ${pct(prev.retention.churn_rate)} para ${pct(ret.churn_rate)}. Veja os clientes em risco e fale com quem cancelou.` });
  }
  const limit = Number(m.settings?.cac_limit?.amount);
  if (limit > 0 && a.cac != null && a.cac > limit) out.push({ id: 'cac-limit', tone: 'bad', title: 'CAC acima do limite', text: `CAC de ${brlFmt(a.cac)} passou do limite de ${brlFmt(limit)} definido por você.` });
  if (ret.ltv != null && a.cac != null && a.cac > 0) {
    const ratio = ret.ltv / a.cac;
    out.push({ id: 'ltv-cac', tone: ratio >= 3 ? 'good' : ratio >= 1 ? 'warn' : 'bad', title: `LTV/CAC de ${ratio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×`, text: ratio >= 3 ? 'Cada cliente deixa pelo menos 3× o que custou: há espaço para investir mais em aquisição.' : 'Abaixo de 3×: melhore conversão, ticket ou retenção antes de escalar o investimento.' });
  }
  const top = [...r.by_plan].filter((p) => p.customers > 0).sort((x, y) => y.customers - x.customers)[0];
  if (top && c.paying >= 3) out.push({ id: 'top-plan', tone: 'info', title: `${top.label} é o plano com mais adesão`, text: `${top.customers} de ${c.paying} assinantes (${pct((top.customers / c.paying) * 100, 0)}).` });
  if (ret.at_risk.length) out.push({ id: 'risk', tone: 'warn', title: `${ret.at_risk.length} ${ret.at_risk.length === 1 ? 'empresa precisa' : 'empresas precisam'} de atenção`, text: 'Inadimplentes, Pix vencendo ou teste grátis acabando. Um contato agora evita perder o cliente.', action: { label: 'Ver empresas', to: 'companies' } });
  if (o.operating_result < 0 && totalExp > 0) out.push({ id: 'loss', tone: 'bad', title: 'Resultado negativo no período', text: `As despesas superaram as receitas em ${brlFmt(Math.abs(o.operating_result))}.` });
  if (o.operating_result > 0 && totalExp > 0) out.push({ id: 'profit', tone: 'good', title: 'Resultado positivo no período', text: `Sobraram ${brlFmt(o.operating_result)} depois de todas as despesas lançadas.` });

  // Metas do mês
  for (const g of goals.filter((x) => x.period_type === 'month' && x.is_active)) {
    const p = goalProgress(g, m);
    if (p.value == null || p.ratio == null) continue;
    const elapsed = elapsedRatio(m.period.from, m.period.to);
    if (p.ratio >= 1) out.push({ id: `goal-${g.id}`, tone: 'good', title: `Meta batida: ${goalLabel(g)}`, text: `${formatKpi(p.value, metricFormat(g.metric))} de ${formatKpi(g.target, metricFormat(g.metric))}.` });
    else if (p.ratio >= 0.85) out.push({ id: `goal-${g.id}`, tone: 'good', title: `Perto da meta: ${goalLabel(g)}`, text: `${pct(p.ratio * 100, 0)} concluído.` });
    else if (elapsed > 0.5 && p.ratio < elapsed * 0.7) out.push({ id: `goal-${g.id}`, tone: 'bad', title: `Meta em risco: ${goalLabel(g)}`, text: `${pct(p.ratio * 100, 0)} concluído com ${pct(elapsed * 100, 0)} do período passado.`, action: { label: 'Ver metas', to: 'goals' } });
  }
  return out;
}
const elapsedRatio = (from: string, to: string) => {
  const t = todayBR();
  const total = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
  const done = Math.min(total, (Date.parse(t) - Date.parse(from)) / 864e5 + 1);
  return Math.max(0, Math.min(1, done / total));
};

// ── Metas ──
export type HqGoal = { id: string; metric: string; period_type: 'week' | 'month' | 'quarter' | 'year' | 'milestone'; period_start: string | null; target: number; label: string | null; channel: string | null; notes: string | null; is_active: boolean };
export const GOAL_METRICS: { id: string; label: string; format: KpiFormat; better: 'up' | 'down'; available: boolean }[] = [
  { id: 'new_paying', label: 'Novas assinaturas', format: 'int', better: 'up', available: true },
  { id: 'active_customers', label: 'Clientes ativos', format: 'int', better: 'up', available: true },
  { id: 'mrr', label: 'MRR', format: 'money', better: 'up', available: true },
  { id: 'revenue_received', label: 'Receita recebida', format: 'money', better: 'up', available: true },
  { id: 'signups', label: 'Testes iniciados', format: 'int', better: 'up', available: true },
  { id: 'landing_visitors', label: 'Visitantes do site', format: 'int', better: 'up', available: true },
  { id: 'trial_conversion', label: 'Conversão do teste (%)', format: 'pct', better: 'up', available: true },
  { id: 'churn_rate', label: 'Churn máximo (%)', format: 'pct', better: 'down', available: true },
  { id: 'operating_result', label: 'Resultado operacional', format: 'money', better: 'up', available: true },
  { id: 'cac', label: 'CAC máximo', format: 'money', better: 'down', available: true },
  { id: 'leads', label: 'Novos espaços no funil', format: 'int', better: 'up', available: true },
  { id: 'qualified_leads', label: 'Leads qualificados', format: 'int', better: 'up', available: true },
  { id: 'contacts', label: 'Contatos comerciais', format: 'int', better: 'up', available: true },
  { id: 'demos', label: 'Demonstrações realizadas', format: 'int', better: 'up', available: true },
];
export const metricFormat = (id: string): KpiFormat => GOAL_METRICS.find((g) => g.id === id)?.format ?? 'int';
export const goalLabel = (g: HqGoal) => g.label || GOAL_METRICS.find((x) => x.id === g.metric)?.label || g.metric;
export function goalRange(g: HqGoal): { from: string; to: string } | null {
  if (!g.period_start) return null;
  const s = g.period_start;
  if (g.period_type === 'week') return { from: s, to: addDaysIso(s, 6) };
  if (g.period_type === 'month') return { from: monthStartIso(s), to: monthEndIso(s) };
  if (g.period_type === 'quarter') { const [y, mo] = s.split('-').map(Number); const q0 = Math.floor((mo - 1) / 3) * 3; return { from: `${y}-${String(q0 + 1).padStart(2, '0')}-01`, to: monthEndIso(`${y}-${String(q0 + 3).padStart(2, '0')}-01`) }; }
  if (g.period_type === 'year') return { from: `${s.slice(0, 4)}-01-01`, to: `${s.slice(0, 4)}-12-31` };
  return null;
}
export function metricValue(metric: string, m: HqMetrics): number | null {
  switch (metric) {
    case 'new_paying': return m.customers.new_paying;
    case 'active_customers': return m.customers.paying;
    case 'mrr': return m.revenue.mrr;
    case 'revenue_received': return m.revenue.received;
    case 'signups': return m.acquisition.signups;
    case 'landing_visitors': return m.acquisition.visitors;
    case 'trial_conversion': return m.acquisition.trial_conversion;
    case 'churn_rate': return m.retention.churn_rate;
    case 'operating_result': return m.operation.operating_result;
    case 'cac': return m.acquisition.cac;
    case 'leads': return (m as any).sales?.new_in_period ?? m.acquisition.leads ?? null;
    case 'qualified_leads': return (m as any).sales?.qualified ?? null;
    case 'contacts': return (m as any).sales?.contacted ?? null;
    case 'demos': return (m as any).sales?.demos_done ?? null;
    default: return null;
  }
}
export function goalProgress(g: HqGoal, m: HqMetrics): { value: number | null; ratio: number | null } {
  const value = metricValue(g.metric, m);
  if (value == null || !g.target) return { value, ratio: null };
  const better = GOAL_METRICS.find((x) => x.id === g.metric)?.better ?? 'up';
  const ratio = better === 'down' ? (value <= g.target ? 1 : g.target / value) : value / g.target;
  return { value, ratio: Math.max(0, ratio) };
}

// ── Plano de execução de uma meta (funil reverso) ──
export type FunnelInput = { customers: number; months: number; trialConversion: number | null; visitorToSignup: number | null; cac: number | null; arpu: number | null };
export type FunnelOutput = { perMonth: number; trials: number | null; visitors: number | null; investment: number | null; mrrAdded: number | null; perWeek: { trials: number | null; customers: number } };
export function reverseFunnel(i: FunnelInput): FunnelOutput {
  const customers = Math.max(0, Math.ceil(i.customers));
  const months = Math.max(1, i.months);
  const trials = i.trialConversion && i.trialConversion > 0 ? Math.ceil(customers / (i.trialConversion / 100)) : null;
  const visitors = trials != null && i.visitorToSignup && i.visitorToSignup > 0 ? Math.ceil(trials / (i.visitorToSignup / 100)) : null;
  const weeks = (months * 30) / 7;
  return {
    perMonth: Math.ceil(customers / months),
    trials, visitors,
    investment: i.cac != null ? Math.round(i.cac * customers) : null,
    mrrAdded: i.arpu != null ? Math.round(i.arpu * customers * 100) / 100 : null,
    perWeek: { trials: trials != null ? Math.ceil(trials / weeks) : null, customers: Math.ceil(customers / weeks) },
  };
}

// ── Projeção de caixa e MRR (simulação, não é dado real) ──
export type Scenario = 'conservative' | 'base' | 'aggressive';
export type ProjectionInput = {
  months: number; mrr: number; arpu: number; customers: number; cash: number;
  newPerMonth: number; churnPct: number; priceChangePct: number; monthlyCosts: number; costChangePct: number;
};
export const SCENARIO_FACTORS: Record<Scenario, { label: string; growth: number; churn: number }> = {
  conservative: { label: 'Conservador', growth: 0.5, churn: 1.5 },
  base: { label: 'Intermediário', growth: 1, churn: 1 },
  aggressive: { label: 'Agressivo', growth: 1.6, churn: 0.7 },
};
export type ProjectionRow = { month: number; customers: number; mrr: number; costs: number; result: number; cash: number };
export function project(i: ProjectionInput, scenario: Scenario): ProjectionRow[] {
  const f = SCENARIO_FACTORS[scenario];
  const arpu = (i.arpu || 0) * (1 + i.priceChangePct / 100);
  const costs = i.monthlyCosts * (1 + i.costChangePct / 100);
  const churn = Math.min(100, Math.max(0, i.churnPct * f.churn)) / 100;
  let customers = i.customers;
  let cash = i.cash;
  const rows: ProjectionRow[] = [];
  for (let k = 1; k <= i.months; k++) {
    customers = Math.max(0, customers - customers * churn + i.newPerMonth * f.growth);
    const mrr = customers * arpu;
    const result = mrr - costs;
    cash += result;
    rows.push({ month: k, customers: Math.round(customers * 10) / 10, mrr: Math.round(mrr * 100) / 100, costs: Math.round(costs * 100) / 100, result: Math.round(result * 100) / 100, cash: Math.round(cash * 100) / 100 });
  }
  return rows;
}
/** Clientes necessários para atingir um MRR, dado um ticket médio. */
export const customersForMrr = (targetMrr: number, arpu: number | null) => (arpu && arpu > 0 ? Math.ceil(targetMrr / arpu) : null);

export const RISK_LABEL: Record<RiskRow['reason'], string> = { past_due: 'Pagamento falhou', pix_due: 'Pix vence em breve', trial_ending: 'Teste acabando' };

// ── Comercial e prospecção ──
export const STAGES: { id: string; label: string; short: string }[] = [
  { id: 'identified', label: 'Novo estabelecimento identificado', short: 'Identificado' },
  { id: 'researched', label: 'Pesquisa concluída', short: 'Pesquisado' },
  { id: 'qualified', label: 'Lead qualificado', short: 'Qualificado' },
  { id: 'contacted', label: 'Primeiro contato realizado', short: 'Contatado' },
  { id: 'waiting', label: 'Aguardando resposta', short: 'Aguardando' },
  { id: 'demo_scheduled', label: 'Demonstração agendada', short: 'Demo agendada' },
  { id: 'demo_done', label: 'Demonstração realizada', short: 'Demo feita' },
  { id: 'trial', label: 'Teste iniciado', short: 'Em teste' },
  { id: 'proposal', label: 'Proposta enviada', short: 'Proposta' },
  { id: 'won', label: 'Cliente convertido', short: 'Cliente' },
  { id: 'lost', label: 'Perdido', short: 'Perdido' },
  { id: 'followup', label: 'Follow-up futuro', short: 'Follow-up' },
];
export const CLASSIFICATIONS: Record<string, string> = {
  sistema_identificado: 'Sistema identificado',
  sistema_nao_identificado: 'Sistema não identificado publicamente',
  operacao_manual: 'Operação aparentemente manual',
  site_sem_reserva: 'Site sem reserva online',
  presenca_limitada: 'Presença digital limitada',
  nao_verificado: 'Não foi possível verificar',
};
export const SPACE_TYPES: Record<string, string> = {
  chacara: 'Chácara', sitio: 'Sítio', salao: 'Salão de festas', gourmet: 'Espaço gourmet', infantil: 'Festas infantis',
  casamento: 'Casamentos', piscina: 'Piscina e churrasqueira', recepcao: 'Casa de recepção', outro: 'Outro',
};
export const PRIORITY_CITIES = ['Belo Horizonte', 'Contagem', 'Betim', 'Ribeirão das Neves', 'Santa Luzia', 'Vespasiano', 'Lagoa Santa', 'Nova Lima', 'Sabará', 'Ibirité', 'Sete Lagoas', 'Juiz de Fora', 'Uberlândia', 'Montes Claros'];
export type Prospect = {
  id: string; name: string; city: string | null; neighborhood: string | null; state: string; space_type: string | null;
  instagram: string | null; website: string | null; phone: string | null; email: string | null;
  digital_presence: string | null; online_booking: boolean | null; system_found: string | null; manual_signals: string | null;
  classification: string; score: number | null; stage: string; source: string | null; researched_at: string | null;
  next_action_at: string | null; lost_reason: string | null; notes: string | null; created_by: string; updated_at: string;
};
/** Pontuação sugerida (0–100) com regras visíveis. O CEO pode ajustar. */
export function suggestScore(p: Partial<Prospect>): { score: number; reasons: string[] } {
  const r: string[] = []; let s = 0;
  const add = (n: number, why: string) => { s += n; r.push(`${n > 0 ? '+' : ''}${n} ${why}`); };
  if (p.classification === 'sistema_identificado') add(-20, 'já usa um sistema identificado');
  if (p.classification === 'operacao_manual') add(25, 'sinais de operação manual');
  if (p.classification === 'site_sem_reserva') add(20, 'site sem reserva online');
  if (p.classification === 'sistema_nao_identificado') add(15, 'nenhum sistema identificado publicamente');
  if (p.classification === 'presenca_limitada') add(10, 'presença digital limitada');
  if (p.online_booking === false) add(10, 'sem reserva online');
  if (p.manual_signals) add(10, 'sinais de processo manual descritos');
  if (p.instagram) add(10, 'tem Instagram (dá para abordar e personalizar)');
  if (p.phone) add(10, 'tem contato comercial público');
  if (p.website) add(5, 'tem site');
  if (p.city && PRIORITY_CITIES.slice(0, 11).includes(p.city)) add(15, 'cidade prioritária (BH e região)');
  else if (p.city && PRIORITY_CITIES.includes(p.city)) add(10, 'cidade prioritária do interior');
  if (p.space_type && p.space_type !== 'outro') add(10, 'tipo de espaço do público-alvo');
  return { score: Math.max(0, Math.min(100, s)), reasons: r };
}
export const waLink = (phone: string | null | undefined, text: string) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}?text=${encodeURIComponent(text)}`;
};
