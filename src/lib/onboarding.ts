// Onboarding (Etapa F): passos do primeiro acesso, lista "Primeiros passos" e conquistas de plano.
import type { PlanKey } from '@/lib/plans';

export type WizardStepId = 'welcome' | 'app' | 'brand' | 'space' | 'prices' | 'payments' | 'done';

export const WIZARD_STEPS: { id: WizardStepId; title: string; short: string }[] = [
  { id: 'welcome', title: 'Boas-vindas', short: 'Início' },
  { id: 'app', title: 'FestCore no celular', short: 'Celular' },
  { id: 'brand', title: 'A cara do seu espaço', short: 'Marca' },
  { id: 'space', title: 'Dados do espaço', short: 'Espaço' },
  { id: 'prices', title: 'Valores', short: 'Valores' },
  { id: 'payments', title: 'Como você recebe', short: 'Receber' },
  { id: 'done', title: 'Tudo pronto', short: 'Pronto' },
];

/** Passos que contam no progresso (boas-vindas e final não contam). */
export const CORE_STEPS: WizardStepId[] = ['app', 'brand', 'space', 'prices', 'payments'];

export const PLAN_ORDER: PlanKey[] = ['essencial', 'impulso', 'elite'];
export const planRank = (k?: string | null) => PLAN_ORDER.indexOf((k || '') as PlanKey);

/** O que cada plano libera, com o atalho do botão "Ver agora". */
export const PLAN_UNLOCKS: Record<PlanKey, { title: string; text: string; to: string }[]> = {
  essencial: [
    { title: 'Site de reservas', text: 'Seus clientes veem as datas livres e reservam sozinhos.', to: '/settings?tab=booking' },
    { title: 'Contrato digital', text: 'Gerado sozinho e assinado pelo celular.', to: '/contracts' },
    { title: 'Agenda e visitas', text: 'Eventos e visitas num só calendário.', to: '/agenda' },
    { title: 'Financeiro', text: 'Entradas, despesas e saldo do mês.', to: '/financial' },
    { title: 'Leitura de comprovantes por IA', text: 'Tire foto do Pix e o lançamento sai pronto.', to: '/financial' },
    { title: 'Avisos no celular', text: 'Visitas, contratos e pagamentos na hora.', to: '/settings?tab=notifications' },
  ],
  impulso: [
    { title: 'Orçamentos', text: 'Propostas com link para o cliente aprovar.', to: '/budgets' },
    { title: 'De onde vem cada cliente', text: 'Veja qual anúncio ou rede trouxe cada reserva.', to: '/marketing' },
    { title: 'Relatórios em PDF', text: 'O resultado do mês pronto em 1 clique.', to: '/reports' },
    { title: 'Equipe com até 5 usuários', text: 'Coloque seus funcionários no sistema.', to: '/settings?tab=team' },
    { title: 'Site sem a marca FestCore', text: 'Só a marca do seu espaço para o cliente.', to: '/settings?tab=branding' },
  ],
  elite: [
    { title: 'Consultor financeiro com IA', text: 'Pergunte sobre o caixa, a agenda e os clientes.', to: '/financial-ai' },
    { title: 'Suporte prioritário', text: 'Sua mensagem é atendida primeiro.', to: '/dashboard' },
    { title: 'Até 15 usuários', text: 'A equipe toda no sistema.', to: '/settings?tab=team' },
  ],
};

/** Novidades liberadas ao passar de um plano para outro (só o que é novo). */
export function unlocksBetween(from: string | null | undefined, to: PlanKey) {
  const a = planRank(from);
  const b = planRank(to);
  const keys = PLAN_ORDER.slice(Math.max(0, a + 1), b + 1);
  return (keys.length ? keys : [to]).flatMap((k) => PLAN_UNLOCKS[k]);
}

export const PLAN_BADGE: Record<PlanKey, { from: string; to: string; label: string }> = {
  essencial: { from: '#2E90FA', to: '#5B50F0', label: 'Essencial' },
  impulso: { from: '#7A5AF8', to: '#EC4899', label: 'Impulso' },
  elite: { from: '#F79009', to: '#7A5AF8', label: 'Elite' },
};

/** Tour das telas: uma frase por aba (usa os mesmos textos do menu). */
export const TOUR_INTRO = 'Em 1 minuto você conhece cada tela do FestCore. Pode rever quando quiser em "Ver tutorial".';
