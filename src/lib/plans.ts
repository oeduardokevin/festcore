// Planos do FestCore: textos da tela de planos, comparação e chamadas da cobrança.
import { supabase } from '@/integrations/supabase/client';
import { openEmbeddedCheckout } from '@/lib/checkoutEvent';

export type PlanKey = 'essencial' | 'impulso' | 'elite';
export type Cycle = 'monthly' | 'yearly';

export interface PlanInfo {
  key: PlanKey;
  name: string;
  forWho: string;
  monthly: number;
  yearly: number;
  users: number;
  highlights: string[];
  /** Por que custa mais que o plano anterior: recurso → ganho prático */
  whyMore?: { title: string; gain: string; soon?: boolean }[];
  recommended?: boolean;
}

export const PLANS: PlanInfo[] = [
  {
    key: 'essencial',
    name: 'Essencial',
    forWho: 'Para organizar o espaço e parar de responder "tem data livre?" o dia todo.',
    monthly: 89,
    yearly: 890,
    users: 2,
    highlights: [
      'Site de reservas montado pela IA, com modelos prontos',
      'Reserva online com Pix do sinal',
      'Contrato digital assinado no celular',
      'Agenda, visitas e clientes',
      'Financeiro: entradas, despesas e saldo',
      'Leitura de comprovantes por IA: tire foto do Pix e o lançamento sai pronto',
      'Avisos no celular de visitas e pagamentos',
      'Até 30 contratos novos por mês',
      'Até 2 usuários',
    ],
  },
  {
    key: 'impulso',
    name: 'Impulso',
    forWho: 'Para quem anuncia e quer saber de onde vem cada reserva e fechar mais.',
    monthly: 129,
    yearly: 1290,
    users: 5,
    recommended: true,
    highlights: ['Tudo do Essencial, e mais:'],
    whyMore: [
      { title: 'Orçamentos', gain: 'envie propostas com link para o cliente aprovar' },
      { title: 'Relatórios em PDF', gain: 'financeiro do mês e locações futuras prontos em 1 clique' },
      { title: 'Até 100 contratos novos por mês', gain: 'espaço para a temporada cheia sem travar' },
      { title: 'Até 5 usuários', gain: 'sua equipe trabalhando junto no sistema' },
      { title: 'Site sem a marca FestCore', gain: 'só a marca do seu espaço para o cliente' },
      { title: 'Funil de interessados', gain: 'nenhum contato esquecido no WhatsApp', soon: true },
      { title: 'Pixel da Meta e Google Agenda', gain: 'anúncios mais certeiros e eventos no seu calendário', soon: true },
    ],
  },
  {
    key: 'elite',
    name: 'Elite',
    forWho: 'Para espaços com equipe e muito movimento que querem a IA cuidando da papelada.',
    monthly: 189,
    yearly: 1890,
    users: 15,
    highlights: ['Tudo do Impulso, e mais:'],
    whyMore: [
      { title: 'Contratos sem limite', gain: 'feche quantas reservas quiser no mês' },
      { title: 'Cartão de crédito no sinal', gain: 'o cliente parcela pelo Mercado Pago', soon: true },
      { title: 'Relatório para o contador', gain: 'caixa, competência e clientes com CPF do mês, pronto para enviar' },
      { title: 'Métricas do site', gain: 'veja quantas pessoas visitam seu site, de onde vêm e quantas agendam' },
      { title: 'Consultor financeiro com IA', gain: 'pergunte sobre caixa, agenda e clientes e receba dicas com os seus números' },
      { title: 'Suporte prioritário', gain: 'sua mensagem é atendida primeiro' },
      { title: 'Até 15 usuários', gain: 'a equipe toda no sistema' },
      { title: 'Extratos e contratos em PDF por IA', gain: 'o extrato do banco vira lançamentos sozinho', soon: true },
      { title: 'Domínio próprio', gain: 'seu site em www.seuespaco.com.br', soon: true },
    ],
  },
];

export const planByKey = (k?: string | null) => PLANS.find((p) => p.key === k);

export const monthlyEquivalent = (p: PlanInfo) => Math.round((p.yearly / 12) * 100) / 100;
export const yearlySavings = (p: PlanInfo) => p.monthly * 12 - p.yearly;

export const brl = (v: number, decimals?: boolean) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });

type Cell = boolean | string;
export const COMPARISON: { group: string; rows: { label: string; hint?: string; values: [Cell, Cell, Cell] }[] }[] = [
  {
    group: 'Site de reservas',
    rows: [
      { label: 'Site com a marca do seu espaço', values: [true, true, true] },
      { label: 'Site montado pela IA, modelos prontos e prévia ao vivo', values: [true, true, true] },
      { label: 'Métricas do site (visitas, origem, funil)', values: [false, false, true] },
      { label: 'Datas livres e reserva online', values: [true, true, true] },
      { label: 'Pix do sinal na reserva', values: [true, true, true] },
      { label: 'Agendamento de visitas', values: [true, true, true] },
      { label: 'Cartão de crédito no sinal (Mercado Pago)', hint: 'Em breve', values: [false, false, true] },
      { label: 'Site sem a marca FestCore', values: [false, true, true] },
      { label: 'Domínio próprio (www.seuespaco.com.br)', hint: 'Em breve', values: [false, false, true] },
    ],
  },
  {
    group: 'Contratos e clientes',
    rows: [
      { label: 'Contratos novos por mês', hint: 'Importados não contam', values: ['30', '100', 'Sem limite'] },
      { label: 'Contrato digital assinado no celular', values: [true, true, true] },
      { label: 'Modelo de contrato personalizado', values: [true, true, true] },
      { label: 'Clientes com histórico completo', values: [true, true, true] },
      { label: 'Orçamentos', values: [false, true, true] },
    ],
  },
  {
    group: 'Agenda e equipe',
    rows: [
      { label: 'Agenda de eventos e visitas', values: [true, true, true] },
      { label: 'Bloquear datas (manutenção, uso próprio)', values: [true, true, true] },
      { label: 'Usuários', values: ['2', '5', '15'] },
      { label: 'Funcionários e pagamentos', hint: 'Em breve', values: [false, true, true] },
      { label: 'Sincronizar com o Google Agenda', hint: 'Em breve', values: [false, true, true] },
    ],
  },
  {
    group: 'Financeiro',
    rows: [
      { label: 'Entradas, despesas e saldo', values: [true, true, true] },
      { label: 'Relatórios em PDF (financeiro do mês e locações futuras)', values: [false, true, true] },
      { label: 'Relatório para o contador', values: [false, false, true] },
      { label: 'Leitura de comprovantes por IA', values: [true, true, true] },
      { label: 'Consultor financeiro com IA', values: [false, false, true] },
      { label: 'Extratos e contratos em PDF por IA', hint: 'Em breve', values: [false, false, true] },
    ],
  },
  {
    group: 'Integrações',
    rows: [
      { label: 'Funil de interessados', hint: 'Em breve', values: [false, true, true] },
      { label: 'Pixel e API de Conversões da Meta', hint: 'Em breve', values: [false, true, true] },
    ],
  },
  {
    group: 'Avisos e suporte',
    rows: [
      { label: 'App no celular com notificações', values: [true, true, true] },
      { label: 'Avisos por e-mail', hint: 'Em breve', values: [true, true, true] },
      { label: 'Suporte pelo chat (resposta em até 24h)', values: [true, true, true] },
      { label: 'Suporte prioritário', values: [false, false, true] },
    ],
  },
];

export const PRICING_FAQ = [
  { q: 'Como funciona o teste grátis?', a: 'Você usa o FestCore completo por 7 dias, com todos os recursos liberados. Não pedimos cartão de crédito para começar.' },
  { q: 'Se eu assinar durante o teste, perco os dias que faltam?', a: 'Não. A primeira cobrança só acontece quando o teste grátis terminar.' },
  { q: 'E se eu não gostar?', a: 'Você tem 7 dias depois do primeiro pagamento para pedir o reembolso integral, com um clique em Configurações → Plano. O dinheiro volta no mesmo cartão.' },
  { q: 'Posso trocar de plano depois?', a: 'Pode, quando quiser. Ao subir de plano os recursos são liberados na hora e você paga só a diferença proporcional. Ao descer, a mudança vale na próxima renovação.' },
  { q: 'Tem fidelidade ou multa para cancelar?', a: 'Não. Você cancela quando quiser e continua usando até o fim do período já pago.' },
  { q: 'Quais as formas de pagamento?', a: 'Cartão de crédito ou Pix Automático, os dois com renovação automática, ou Pix avulso. No Pix Automático você autoriza uma vez no app do banco e o Pix é debitado sozinho a cada período, com aviso do banco 3 dias antes. No Pix avulso você paga 1 mês (ou 1 ano) por vez, o plano é liberado assim que o Pix cai e avisamos antes de vencer. No plano anual você ganha 2 meses grátis em todas as formas.' },
  { q: 'E se eu não pagar? Perco meus dados?', a: 'Não. Se o teste acabar ou o plano vencer sem pagamento, sua conta passa para o plano Grátis: agenda, clientes, visitas, financeiro simples e até 3 contratos novos por mês, com 1 usuário. Nada é apagado. O que sai do ar é o site de reservas e as funções pagas — assine de novo e tudo volta na hora. Depois do vencimento você ainda tem 3 dias de tolerância.' },
  { q: 'Existe limite de contratos?', a: 'Sim, de contratos novos por mês: 30 no Essencial, 100 no Impulso e sem limite no Elite. Contratos importados de antes do FestCore não contam. Avisamos quando estiver perto do limite.' },
  { q: 'Posso assinar sem cartão de crédito?', a: 'Pode. Escolha "Pagar com Pix" no plano: você lê o QR Code no app do banco e o plano é liberado na hora. Não tem renovação automática, então você paga o próximo mês quando quiser, antes de vencer.' },
];

// ─── Cobrança (função stripe-billing no servidor) ───
const planName = (k: PlanKey) => PLANS.find((p) => p.key === k)?.name ?? 'plano';
/** Volta para Configurações → Plano do espaço atual, que confere a liberação do plano. */
function returnTo(plan: PlanKey, pix = false) {
  const slug = window.location.pathname.split('/').filter(Boolean)[0] ?? '';
  return `/${slug}/settings?tab=plan&checkout=success&plan=${plan}${pix ? '&pix=1' : ''}`;
}
async function call<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('stripe-billing', { body });
  if (error) {
    let msg = 'Não foi possível concluir agora. Tente de novo em instantes.';
    try {
      const ctx = (error as any).context;
      const parsed = ctx && typeof ctx.json === 'function' ? await ctx.json() : null;
      if (parsed?.error) msg = parsed.error;
    } catch { /* mantém a mensagem padrão */ }
    throw new Error(msg);
  }
  return data as T;
}

export interface BillingStatus {
  mode: 'test' | 'live';
  subscription: null | {
    status: string;
    cancel_at_period_end: boolean;
    current_period_end: string | null;
    trial_end: string | null;
    amount: number | null;
    interval: 'month' | 'year' | null;
    card: { brand: string; last4: string } | null;
  };
  refund: { created_at: string; amount: number } | null;
  can_refund: boolean;
  refund_deadline: string | null;
}

export const billing = {
  status: (tenantId: string) => call<BillingStatus>({ action: 'status', tenant_id: tenantId }),
  /** Assina no cartão: o pagamento abre dentro do app (Embedded Checkout). */
  async subscribe(tenantId: string, plan: PlanKey, cycle: Cycle) {
    const r = await call<{ url?: string; redirect?: string; client_secret?: string }>({ action: 'checkout', tenant_id: tenantId, plan, cycle, embedded: true });
    if (r.redirect === 'change') return billing.change(tenantId, plan, cycle);
    if (r.client_secret) {
      return openEmbeddedCheckout({
        clientSecret: r.client_secret, returnUrl: returnTo(plan),
        title: `Assinar o ${planName(plan)}`, subtitle: cycle === 'yearly' ? 'Plano anual: cartão ou Pix Automático' : 'Plano mensal: cartão ou Pix Automático',
      });
    }
    if (r.url) window.location.href = r.url;
  },
  /** Paga 1 mês (ou 1 ano) do plano com Pix: o QR Code abre dentro do app. */
  async pix(tenantId: string, plan: PlanKey, cycle: Cycle) {
    const r = await call<{ url?: string; client_secret?: string }>({ action: 'pix', tenant_id: tenantId, plan, cycle, embedded: true });
    if (r.client_secret) {
      return openEmbeddedCheckout({
        clientSecret: r.client_secret, returnUrl: returnTo(plan, true),
        title: `Pagar o ${planName(plan)} com Pix`, subtitle: cycle === 'yearly' ? '1 ano, sem renovação automática' : '1 mês, sem renovação automática',
      });
    }
    if (r.url) window.location.href = r.url;
  },
  async change(tenantId: string, plan: PlanKey, cycle: Cycle) {
    const r = await call<{ url: string }>({ action: 'change', tenant_id: tenantId, plan, cycle });
    if (r.url) window.location.href = r.url;
  },
  async portal(tenantId: string) {
    const r = await call<{ url: string }>({ action: 'portal', tenant_id: tenantId });
    if (r.url) window.location.href = r.url;
  },
  refund: (tenantId: string, reason: string) => call<{ ok: boolean; amount: number }>({ action: 'refund', tenant_id: tenantId, reason }),
  setup: () => call<any>({ action: 'setup' }),
};
