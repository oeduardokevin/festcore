import type { LucideIcon } from 'lucide-react';
import {
  Home, Calendar, CalendarClock, Users, Receipt, FileText, Wallet, Sparkles,
  BarChart3, Globe, Settings, Activity,
} from 'lucide-react';

// Menu do sistema: nome simples + uma frase dizendo para que serve cada tela.
// Usado no menu lateral (computador), na barra de baixo e no "Mais" (celular).

export interface NavItem {
  to: string;           // caminho dentro da empresa, ex.: "/agenda"
  label: string;
  hint: string;         // para que serve, em uma frase
  icon: LucideIcon;
  feature?: string;     // recurso do plano que libera a tela
  screen?: string;      // permissão da pessoa da equipe (Etapa P)
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Dia a dia',
    items: [
      { to: '/dashboard', label: 'Início', hint: 'Resumo do mês e o que precisa da sua atenção hoje', icon: Home },
      { screen: 'agenda', to: '/agenda', label: 'Agenda', hint: 'Todas as datas e eventos num calendário', icon: Calendar, feature: 'tab_agenda' },
      { screen: 'visitas', to: '/visits', label: 'Visitas', hint: 'Quem vem conhecer o espaço e quando', icon: CalendarClock, feature: 'tab_visits' },
      { screen: 'clientes', to: '/clients', label: 'Clientes', hint: 'Contatos e histórico de cada cliente', icon: Users, feature: 'tab_clients' },
      { screen: 'orcamentos', to: '/budgets', label: 'Orçamentos', hint: 'Propostas de valor enviadas aos clientes', icon: Receipt, feature: 'tab_budgets' },
      { screen: 'contratos', to: '/contracts', label: 'Contratos', hint: 'Contratos, assinaturas e pagamentos de cada reserva', icon: FileText, feature: 'tab_contracts' },
    ],
  },
  {
    title: 'Dinheiro',
    items: [
      { screen: 'financeiro', to: '/financial', label: 'Financeiro', hint: 'Entradas, despesas e saldo do mês', icon: Wallet, feature: 'tab_financial' },
      { screen: 'financeiro', to: '/financial-ai', label: 'Consultor com IA', hint: 'Pergunte sobre o caixa, a agenda e os clientes', icon: Sparkles, feature: 'tab_financial_ai' },
    ],
  },
  {
    title: 'Crescer',
    items: [
      { screen: 'relatorios', to: '/reports', label: 'Relatórios', hint: 'Financeiro do mês, locações futuras e relatório do contador em PDF', icon: BarChart3, feature: 'tab_reports' },
    ],
  },
  {
    title: 'Seu site',
    items: [
      { screen: 'site', to: '/site', label: 'Site de reservas', hint: 'Monte seu site com modelos ou com a IA, com prévia ao vivo', icon: Globe, feature: 'online_booking' },
      { screen: 'site', to: '/site-metrics', label: 'Métricas do site', hint: 'Quantas pessoas visitam seu site, de onde vêm e o que fazem', icon: Activity, feature: 'site_metrics' },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  to: '/settings', label: 'Configurações', hint: 'Dados do espaço, marca, equipe, plano e integrações', icon: Settings,
};

export const ALL_NAV: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];

/** Seção atual a partir da URL ("/minha-empresa/agenda" → "/agenda"). */
export function currentSection(pathname: string): string {
  return '/' + (pathname.split('/')[2] || 'dashboard');
}

/** Encontra o item do menu da seção atual (ignora "?tab=..."). */
export function findNavItem(section: string, _search = ''): NavItem | undefined {
  return ALL_NAV.find((i) => i.to === section) || ALL_NAV.find((i) => i.to.split('?')[0] === section);
}

/** Tela (permissão da equipe) de um caminho, ex.: "/contracts?new=1" → "contratos". */
export function screenOfPath(path: string): string | undefined {
  const base = '/' + (path.split('?')[0].split('/')[1] || 'dashboard');
  return ALL_NAV.find((i) => i.to === base)?.screen;
}

/** Telas que o dono pode liberar para cada pessoa da equipe. */
export const SCREENS: { key: string; label: string; hint: string }[] = [
  { key: 'agenda', label: 'Agenda', hint: 'Calendário de festas e bloqueios' },
  { key: 'visitas', label: 'Visitas', hint: 'Marcar e acompanhar visitas' },
  { key: 'clientes', label: 'Clientes', hint: 'Contatos e histórico' },
  { key: 'orcamentos', label: 'Orçamentos', hint: 'Propostas de valor' },
  { key: 'contratos', label: 'Contratos', hint: 'Contratos, assinaturas e pagamentos' },
  { key: 'financeiro', label: 'Financeiro', hint: 'Entradas, despesas, equipe e valores do Início' },
  { key: 'relatorios', label: 'Relatórios', hint: 'PDFs do mês e do contador' },
  { key: 'site', label: 'Site de reservas', hint: 'Editar o site e ver as métricas' },
  { key: 'configuracoes', label: 'Configurações do espaço', hint: 'Dados, marca, recebimentos e contrato' },
];

/** Modelos prontos de acesso. */
export const ACCESS_PRESETS: { key: string; label: string; hint: string; screens: string[] | null }[] = [
  { key: 'atendimento', label: 'Atendimento', hint: 'Agenda, visitas, clientes, orçamentos e contratos. Sem financeiro.', screens: ['agenda', 'visitas', 'clientes', 'orcamentos', 'contratos'] },
  { key: 'financeiro', label: 'Financeiro', hint: 'Financeiro, relatórios, contratos e clientes.', screens: ['financeiro', 'relatorios', 'contratos', 'clientes', 'agenda'] },
  { key: 'tudo', label: 'Tudo, menos a equipe', hint: 'Vê todas as telas, mas não convida nem remove pessoas.', screens: null },
];
