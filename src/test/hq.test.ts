import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { buildInsights, customersForMrr, delta, goalProgress, goalRange, periodRange, previousRange, project, reverseFunnel, type HqGoal, type HqMetrics } from '@/lib/hq';

const base = (): HqMetrics => ({
  period: { from: '2026-11-01', to: '2026-11-16', days: 16, prev_from: '2026-10-16', prev_to: '2026-10-31' },
  generated_at: '2026-11-16T10:00:00Z',
  revenue: { mrr: 0, arr: 0, mrr_start: 0, arpu: null, received: 0, received_subscriptions: 0, received_other: 0, refunds: 0, net: 0, contracted: 0, invoiced: 0, forecast_month: 0, new_mrr: 0, expansion_mrr: 0, contraction_mrr: 0, lost_mrr: 0, net_new_mrr: 0, by_plan: [] },
  customers: { paying: 0, paying_start: 0, trials: 1, past_due: 0, inactive: 0, new_paying: 0, churned: 0, reactivated: 0, net_growth: 0 },
  acquisition: { visitors: 7, signups: 1, trials_started: 1, new_paying: 0, trial_conversion: null, trial_cohort: 0, visitor_to_signup: 14.3, leads: null, qualified_leads: null, demos: null, marketing_spend: 0, cac: null, by_channel: [] },
  retention: { churn_rate: null, revenue_churn: null, lifetime_months: null, ltv: null, ltv_churn: null, at_risk: [] },
  operation: { expenses: 0, expenses_paid: 0, direct: 0, acquisition: 0, opex: 0, tax: 0, variable: 0, fixed: 0, infra: 0, ai: 0, support: 0, marketing: 0, ai_agents_usd: 0, ai_agents_brl: 0, operating_result: 0, gross_margin: null, contribution_margin: null, breakeven_revenue: null, payback_months: null, by_category: [] },
  cash: { balance: null, payables: 0, receivables: 0 },
  series: [], settings: {}, missing: { cash: 'x' },
});

describe('períodos', () => {
  it('calcula os atalhos de período no fuso de Brasília', () => {
    expect(periodRange('month', undefined, '2026-11-16')).toEqual({ from: '2026-11-01', to: '2026-11-16' });
    expect(periodRange('prev_month', undefined, '2026-03-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('7d', undefined, '2026-11-16')).toEqual({ from: '2026-11-10', to: '2026-11-16' });
    expect(periodRange('year', undefined, '2026-11-16')).toEqual({ from: '2026-01-01', to: '2026-11-16' });
  });
  it('compara o mês atual com o mesmo trecho do mês anterior', () => {
    expect(previousRange({ from: '2026-11-01', to: '2026-11-16' }, 'month')).toEqual({ from: '2026-10-01', to: '2026-10-16' });
    expect(previousRange({ from: '2026-03-01', to: '2026-03-31' }, 'month')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(previousRange({ from: '2026-11-10', to: '2026-11-16' }, '7d')).toEqual({ from: '2026-11-03', to: '2026-11-09' });
  });
});

describe('fórmulas', () => {
  it('variação sem base de comparação volta null (nada de % inventado)', () => {
    expect(delta(10, 0)).toBeNull();
    expect(delta(null, 5)).toBeNull();
    expect(delta(120, 100)).toBe(20);
  });
  it('clientes para atingir um MRR', () => {
    expect(customersForMrr(20000, 129)).toBe(156);
    expect(customersForMrr(20000, null)).toBeNull();
  });
  it('funil reverso usa as taxas e não inventa quando faltam', () => {
    const out = reverseFunnel({ customers: 20, months: 1, trialConversion: 20, visitorToSignup: 4, cac: 150, arpu: 129 });
    expect(out.trials).toBe(100);
    expect(out.visitors).toBe(2500);
    expect(out.investment).toBe(3000);
    expect(out.mrrAdded).toBe(2580);
    const none = reverseFunnel({ customers: 20, months: 1, trialConversion: null, visitorToSignup: null, cac: null, arpu: null });
    expect(none.trials).toBeNull();
    expect(none.investment).toBeNull();
  });
  it('projeção aplica churn, novos clientes e custos por cenário', () => {
    const rows = project({ months: 2, mrr: 1290, arpu: 129, customers: 10, cash: 1000, newPerMonth: 2, churnPct: 10, priceChangePct: 0, monthlyCosts: 500, costChangePct: 0 }, 'base');
    expect(rows[0].customers).toBe(11); // 10 − 1 + 2
    expect(rows[0].mrr).toBe(1419);
    expect(rows[0].cash).toBe(1919);
    const cons = project({ months: 1, mrr: 0, arpu: 129, customers: 10, cash: 0, newPerMonth: 2, churnPct: 10, priceChangePct: 0, monthlyCosts: 0, costChangePct: 0 }, 'conservative');
    expect(cons[0].customers).toBe(9.5); // 10 − 1,5 + 1
  });
});

describe('metas', () => {
  const g = (o: Partial<HqGoal>): HqGoal => ({ id: '1', metric: 'new_paying', period_type: 'month', period_start: '2026-11-01', target: 10, label: null, channel: null, notes: null, is_active: true, ...o });
  it('intervalo da meta', () => {
    expect(goalRange(g({}))).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(goalRange(g({ period_type: 'quarter', period_start: '2026-11-01' }))).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(goalRange(g({ period_type: 'milestone', period_start: null }))).toBeNull();
  });
  it('progresso: maior é melhor e menor é melhor', () => {
    const m = base(); m.customers.new_paying = 5;
    expect(goalProgress(g({}), m).ratio).toBe(0.5);
    m.retention.churn_rate = 4;
    expect(goalProgress(g({ metric: 'churn_rate', target: 5 }), m).ratio).toBe(1);
    expect(goalProgress(g({ metric: 'churn_rate', target: 2 }), m).ratio).toBe(0.5);
  });
});

describe('leitura automática', () => {
  it('sem base e sem despesas: avisa sem inventar números', () => {
    const ins = buildInsights(base(), null);
    const ids = ins.map((i) => i.id);
    expect(ids).toContain('no-expenses');
    expect(ids).toContain('no-cash');
    expect(ids).not.toContain('ltv-cac');
  });
  it('receita e CAC subindo juntos geram alerta', () => {
    const cur = base(); cur.revenue.received = 2000; cur.acquisition.cac = 200; cur.operation.expenses = 100;
    const prev = base(); prev.revenue.received = 1000; prev.acquisition.cac = 100;
    expect(buildInsights(cur, prev).map((i) => i.id)).toContain('rev-cac');
  });
  it('CAC acima do limite definido', () => {
    const cur = base(); cur.acquisition.cac = 300; cur.settings = { cac_limit: { amount: 150 } };
    expect(buildInsights(cur, null).find((i) => i.id === 'cac-limit')?.tone).toBe('bad');
  });
});

import { suggestScore, waLink } from '@/lib/hq';
describe('prospecção', () => {
  it('pontuação sugerida tem regras visíveis e fica entre 0 e 100', () => {
    const a = suggestScore({ classification: 'operacao_manual', instagram: '@x', phone: '31999999999', city: 'Contagem', space_type: 'chacara', online_booking: false });
    expect(a.score).toBe(80);
    expect(a.reasons.length).toBeGreaterThan(3);
    expect(suggestScore({ classification: 'sistema_identificado' }).score).toBe(0);
  });
  it('link do WhatsApp com DDI do Brasil', () => {
    expect(waLink('(31) 99999-8888', 'Olá')).toBe('https://wa.me/5531999998888?text=Ol%C3%A1');
    expect(waLink('', 'x')).toBeNull();
  });
});

import { diagnose, div } from '@/lib/hqMarketing';
describe('marketing: diagnóstico do funil', () => {
  const m = (o: Partial<Parameters<typeof diagnose>[0]> = {}) => ({ impressoes: 0, cliques: 0, visualizacoes_pagina_meta: 0, visitantes_site: 0, abriram_cadastro: 0, enviaram_cadastro: 0, cadastros: 0, pagantes: 0, mrr_novo: 0, cadastros_sem_origem: 0, cadastros_com_origem: 0, ...o });
  it('sem gasto e sem visitas: não inventa problema', () => {
    expect(diagnose(m(), 0)[0].title).toMatch(/Sem tráfego/);
  });
  it('amostra pequena: diz que é cedo, não conclui', () => {
    const d = diagnose(m({ visitantes_site: 12, abriram_cadastro: 1, cliques: 20 }), 30);
    expect(d).toHaveLength(1);
    expect(d[0].title).toMatch(/cedo/);
  });
  it('muitos cliques e poucas visitas aponta rastreamento', () => {
    const d = diagnose(m({ cliques: 100, visitantes_site: 20 }), 80);
    expect(d.some((x) => /poucas visitas/.test(x.title))).toBe(true);
  });
  it('muitos testes e poucas assinaturas aponta ativação', () => {
    const d = diagnose(m({ visitantes_site: 200, abriram_cadastro: 100, enviaram_cadastro: 60, cadastros: 40, pagantes: 1, cliques: 220 }), 500);
    expect(d.some((x) => /poucas assinaturas/.test(x.title))).toBe(true);
  });
  it('divisão por zero vira null (CAC sem pagante não aparece)', () => {
    expect(div(100, 0)).toBeNull();
    expect(div(100, 4)).toBe(25);
  });
});

import { safeBudget, returnOnAds, budgetFromMetrics } from '@/lib/hqMarketing';
describe('3C-2 orçamento seguro', () => {
  const base = { cash: 10000, receivables: 0, payables: 0, monthlyCosts: 2000, reserveMonths: 3, horizon: 3, customers: 10, arpu: 100, churnPct: 3, newPerMonth: 0 };
  it('sem saldo informado não inventa número', () => { const r = safeBudget({ ...base, cash: null }); expect(r.ok).toBe(false); expect(r.safeTotal).toBe(0); });
  it('sem ticket médio real não calcula', () => expect(safeBudget({ ...base, arpu: null }).ok).toBe(false));
  it('reserva maior que o caixa dá zero, nunca negativo', () => expect(safeBudget({ ...base, cash: 1000 }).safeTotal).toBe(0));
  it('caixa folgado libera orçamento e respeita a reserva', () => {
    const r = safeBudget({ ...base, cash: 50000 });
    expect(r.ok).toBe(true); expect(r.safeTotal).toBeGreaterThan(0);
    expect(r.minCash - r.safeTotal).toBeGreaterThanOrEqual(r.reserve - 0.01);
  });
  it('a pagar reduz o limite', () => expect(safeBudget({ ...base, cash: 50000, payables: 10000 }).safeTotal).toBeLessThan(safeBudget({ ...base, cash: 50000 }).safeTotal));
});
describe('3C-2 retorno', () => {
  it('sem pagantes: tudo "—"', () => { const r = returnOnAds(100, 0, 0, 100, 60, 500); expect(r.roas).toBeNull(); expect(r.cac).toBeNull(); expect(r.payback).toBeNull(); });
  it('calcula CAC, ROAS e payback', () => { const r = returnOnAds(300, 2, 400, 200, 50, 1000); expect(r.cac).toBe(150); expect(r.roas).toBeCloseTo(1.333, 2); expect(r.payback).toBeCloseTo(1.5, 5); expect(r.ltvCac).toBeCloseTo(6.67, 1); });
  it('sem margem real não calcula payback', () => expect(returnOnAds(300, 2, 400, 200, null, null).payback).toBeNull());
});

describe('3C-2 custos base', () => {
  const m: any = { period: { days: 30 }, operation: { expenses: 600, marketing: 500 }, cash: { balance: 1, receivables: 0, payables: 0 }, customers: { paying: 2 }, revenue: { arpu: 100 }, retention: { churn_rate: 3 }, series: [{ expenses: 1000, new_paying: 1 }, { expenses: 1200, new_paying: 1 }, { expenses: 800, new_paying: 1 }, { expenses: 50, new_paying: 0 }] };
  it('usa o maior entre média de 3 meses e período sem anúncios', () => expect(budgetFromMetrics(m, 3, 3).monthlyCosts).toBe(1000));
  it('não zera os custos só porque o gasto de anúncios do período é alto', () => expect(budgetFromMetrics({ ...m, series: [{ expenses: 0, new_paying: 0 }, { expenses: 0, new_paying: 0 }, { expenses: 0, new_paying: 0 }, { expenses: 0, new_paying: 0 }], operation: { expenses: 700, marketing: 500 } }, 3, 3).monthlyCosts).toBe(200));
});
