// Marketing (Etapa 3C): tipos do painel e diagnóstico do funil (sem tela, testável).
import { intFmt, pct, project, type HqMetrics, type ProjectionInput } from '@/lib/hq';

export type MktRow = {
  k: string; nome: string; na_meta: boolean; status: string | null; links: string | null;
  gasto: number; impressoes: number; cliques: number; lpv: number; meta_leads: number; meta_cadastros: number; meta_testes: number; meta_compras: number;
  visitantes: number; abriram_cadastro: number; cad_primeiro: number; cad_ultimo: number; pag_primeiro: number; pag_ultimo: number; mrr_primeiro: number; mrr_ultimo: number;
};
export type Mkt = {
  gasto: { hoje: number; ult7: number; mes: number; acumulado: number; periodo: number; primeiro_dia: string | null; ultimo_dia: string | null };
  metricas: {
    impressoes: number; cliques: number; visualizacoes_pagina_meta: number; visitantes_site: number; abriram_cadastro: number; enviaram_cadastro: number;
    cadastros: number; pagantes: number; mrr_novo: number; cadastros_sem_origem: number; cadastros_com_origem: number;
  };
  dias: { dia: string; gasto: number; cadastros: number }[];
  campanhas: MktRow[];
  mapa: { utm_campaign: string; meta_campaign_id: string | null; note: string | null }[];
  campanhas_meta: { id: string; name: string }[];
};


export const div = (a: number, b: number) => (b > 0 ? a / b : null);

export type Diag = { tone: 'good' | 'warn' | 'bad' | 'info'; title: string; text: string };
/** Diagnóstico do funil. Só aponta problema quando há volume mínimo; senão diz que ainda é cedo (nada de conclusão com amostra pequena). */
export function diagnose(m: Mkt['metricas'], spend: number): Diag[] {
  const out: Diag[] = [];
  const MIN = 30;
  if (spend <= 0 && m.visitantes_site === 0) return [{ tone: 'info', title: 'Sem tráfego pago no período', text: 'Não há gasto informado pela Meta nem visitas medidas neste período.' }];
  if (m.cliques >= MIN && m.visitantes_site < m.cliques * 0.4) {
    out.push({ tone: 'bad', title: 'Muitos cliques e poucas visitas', text: `A Meta contou ${intFmt(m.cliques)} cliques no link e o site mediu ${intFmt(m.visitantes_site)} visitantes. Veja se o link do anúncio abre rápido, se o endereço está certo e se a medição está ligada (quem aceita cookies e quem não está logado).` });
  }
  if (m.visitantes_site >= MIN) {
    const r = div(m.abriram_cadastro, m.visitantes_site);
    if (r != null && r < 0.1) out.push({ tone: 'warn', title: 'Muitas visitas e poucos abrem o cadastro', text: `Só ${pct(r * 100)} dos visitantes abriram a tela de cadastro. Revise a promessa do anúncio, a página de destino e o botão.` });
    const c = div(m.cadastros, m.visitantes_site);
    if (c != null && c < 0.02) out.push({ tone: 'warn', title: 'Muitas visitas e poucas contas criadas', text: `${pct(c * 100)} dos visitantes criaram conta. Pode ser a oferta ou o formulário (2 etapas). Compare a taxa de quem abre o cadastro com a de quem envia.` });
  }
  if (m.abriram_cadastro >= 15) {
    const e = div(m.enviaram_cadastro, m.abriram_cadastro);
    if (e != null && e < 0.2) out.push({ tone: 'warn', title: 'Abrem o cadastro, mas poucos enviam', text: `${pct(e * 100)} de quem abriu enviou o formulário. Veja quantos param na 1ª etapa e se há erro de e-mail ou senha.` });
  }
  if (m.cadastros >= 10 && (m.pagantes / m.cadastros) < 0.05) {
    out.push({ tone: 'warn', title: 'Muitos testes e poucas assinaturas', text: `${intFmt(m.pagantes)} pagantes para ${intFmt(m.cadastros)} contas criadas. O problema tende a ser ativação ou demonstração, não o anúncio. Vale olhar o que quem testou fez nos primeiros dias.` });
  }
  if (!out.length) {
    const low = m.visitantes_site < MIN;
    out.push(low
      ? { tone: 'info', title: 'Ainda é cedo para diagnosticar', text: `Com ${intFmt(m.visitantes_site)} visitantes medidos no período não dá para concluir nada (o mínimo para apontar problema é ${MIN}). Deixe a campanha rodar e acompanhe.` }
      : { tone: 'good', title: 'Nenhum gargalo claro no período', text: 'As taxas entre as etapas estão acima dos limites de alerta. Continue acompanhando.' });
  }
  return out;
}



// ── Quanto investir com segurança (Etapa 3C-2) ──
// Parte do caixa projetado (mesma simulação do Financeiro), nunca do saldo. Só usa números reais; o que faltar vira "—" com o motivo.

export type BudgetInput = {
  cash: number | null;          // saldo informado do caixa
  receivables: number;          // a receber
  payables: number;             // a pagar
  monthlyCosts: number;         // custos mensais atuais (sem anúncios)
  reserveMonths: number;        // meses de custos que não podem ser tocados
  horizon: number;              // meses olhados à frente
  customers: number; arpu: number | null; churnPct: number; newPerMonth: number;
};
export type BudgetOut = {
  ok: boolean; why?: string;
  startCash: number; reserve: number; minCash: number; minMonth: number | null;
  safeTotal: number; safeMonthly: number; safeDaily: number;
};
/** Orçamento seguro = o quanto dá para gastar em anúncios no horizonte sem o caixa do cenário conservador cair abaixo da reserva. */
export function safeBudget(i: BudgetInput): BudgetOut {
  const zero = { startCash: 0, reserve: 0, minCash: 0, minMonth: null, safeTotal: 0, safeMonthly: 0, safeDaily: 0 };
  if (i.cash == null) return { ok: false, why: 'Informe o saldo inicial do caixa em Financeiro → Fluxo de caixa. Sem ele não dá para calcular um limite seguro.', ...zero };
  if (i.arpu == null || i.arpu <= 0) return { ok: false, why: 'Ainda não há ticket médio real (nenhum pagante). Sem ele a projeção de receita seria um chute.', ...zero };
  const start = i.cash + i.receivables - i.payables;
  const reserve = Math.max(0, i.reserveMonths) * Math.max(0, i.monthlyCosts);
  const input: ProjectionInput = { months: i.horizon, mrr: i.customers * i.arpu, arpu: i.arpu, customers: i.customers, cash: start, newPerMonth: i.newPerMonth, churnPct: i.churnPct, priceChangePct: 0, monthlyCosts: i.monthlyCosts, costChangePct: 0 };
  const rows = project(input, 'conservative');
  let min = start, minMonth: number | null = null;
  for (const r of rows) if (r.cash < min) { min = r.cash; minMonth = r.month; }
  const safeTotal = Math.max(0, Math.floor((min - reserve) * 100) / 100);
  return { ok: true, startCash: start, reserve, minCash: min, minMonth, safeTotal, safeMonthly: Math.round((safeTotal / Math.max(1, i.horizon)) * 100) / 100, safeDaily: Math.round((safeTotal / Math.max(1, i.horizon * 30)) * 100) / 100 };
}

export type Return = { roas: number | null; cac: number | null; payback: number | null; ltvCac: number | null; basis: string };
/** ROAS = receita mensal nova ÷ gasto. Payback = CAC ÷ (ticket × margem de contribuição). LTV/CAC só com LTV real. */
export function returnOnAds(spend: number, payers: number, mrrNew: number, arpu: number | null, contribPct: number | null, ltv: number | null): Return {
  const cac = div(spend, payers);
  const roas = spend > 0 && payers > 0 ? mrrNew / spend : null;
  const monthlyMargin = arpu != null && contribPct != null && contribPct > 0 ? arpu * (contribPct / 100) : null;
  const payback = cac != null && monthlyMargin != null ? cac / monthlyMargin : null;
  const ltvCac = cac != null && ltv != null && ltv > 0 ? ltv / cac : null;
  return { roas, cac, payback, ltvCac, basis: payers > 0 ? `${payers} pagante(s) no período` : 'Sem pagantes vindos do anúncio no período' };
}
export const budgetFromMetrics = (m: HqMetrics, reserveMonths: number, horizon: number): BudgetInput => {
  const last3 = m.series.slice(-4, -1);
  const avg3 = last3.length ? last3.reduce((s, x) => s + Number(x.expenses), 0) / last3.length : 0;
  const avgNew = last3.length ? last3.reduce((s, x) => s + Number(x.new_paying), 0) / last3.length : 0;
  // Custos base sem anúncios (o anúncio é justamente o que se está orçando): o maior entre a média dos 3 últimos meses fechados
  // e o período atual sem o marketing, ajustado para 30 dias. Escolher o maior é o lado seguro.
  const days = Math.max(1, m.period.days);
  const periodNoAds = Math.max(0, m.operation.expenses - (m.operation.marketing ?? 0)) * (30 / days);
  return { cash: m.cash.balance, receivables: m.cash.receivables ?? 0, payables: m.cash.payables ?? 0, monthlyCosts: Math.max(avg3, periodNoAds), reserveMonths, horizon, customers: m.customers.paying, arpu: m.revenue.arpu, churnPct: m.retention.churn_rate ?? 3, newPerMonth: avgNew };
};

// ── Regras de proteção, alertas e aprovações de marketing (Etapa 3D) ──
export type MktRules = {
  daily_budget_max: number | null; monthly_budget_max: number | null; per_campaign_daily_max: number | null; cac_max: number | null; cpl_max: number | null;
  max_increase_pct: number; restrict_campaigns: boolean; allowed_campaign_ids: string[]; change_from_hour: number | null; change_to_hour: number | null; auto_execute: boolean;
};
export type MktAlert = { tone: 'good' | 'warn' | 'bad' | 'info'; code: string; title: string; text: string };
export const MKT_KIND_LABEL: Record<string, string> = { ajuste_orcamento: 'Ajuste de orçamento', pausar: 'Pausar', retomar: 'Retomar', nova_campanha: 'Nova campanha', teste_ab: 'Teste A/B', outro: 'Outra ação de marketing' };
