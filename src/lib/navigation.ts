import type { LucideIcon } from 'lucide-react';
import {
  Home, Calendar, CalendarClock, Users, Receipt, FileText, Wallet, Sparkles,
  Megaphone, BarChart3, Globe, Settings,
} from 'lucide-react';

// Menu do sistema: nome simples + uma frase dizendo para que serve cada tela.
// Usado no menu lateral (computador), na barra de baixo e no "Mais" (celular).

export interface NavItem {
  to: string;           // caminho dentro da empresa, ex.: "/agenda"
  label: string;
  hint: string;         // para que serve, em uma frase
  icon: LucideIcon;
  feature?: string;     // recurso do plano que libera a tela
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
      { to: '/agenda', label: 'Agenda', hint: 'Todas as datas e eventos num calendário', icon: Calendar, feature: 'tab_agenda' },
      { to: '/visits', label: 'Visitas', hint: 'Quem vem conhecer o espaço e quando', icon: CalendarClock, feature: 'tab_visits' },
      { to: '/clients', label: 'Clientes', hint: 'Contatos e histórico de cada cliente', icon: Users, feature: 'tab_clients' },
      { to: '/budgets', label: 'Orçamentos', hint: 'Propostas de valor enviadas aos clientes', icon: Receipt, feature: 'tab_budgets' },
      { to: '/contracts', label: 'Contratos', hint: 'Contratos, assinaturas e pagamentos de cada reserva', icon: FileText, feature: 'tab_contracts' },
    ],
  },
  {
    title: 'Dinheiro',
    items: [
      { to: '/financial', label: 'Financeiro', hint: 'Entradas, despesas e saldo do mês', icon: Wallet, feature: 'tab_financial' },
      { to: '/financial-ai', label: 'Consultor com IA', hint: 'Análises e dicas automáticas sobre o seu caixa', icon: Sparkles, feature: 'tab_financial_ai' },
    ],
  },
  {
    title: 'Crescer',
    items: [
      { to: '/marketing', label: 'Marketing', hint: 'De onde vêm seus clientes e quanto rendem os anúncios', icon: Megaphone, feature: 'tab_marketing' },
      { to: '/reports', label: 'Relatórios', hint: 'Resultados do período, prontos para baixar em PDF', icon: BarChart3, feature: 'tab_reports' },
    ],
  },
  {
    title: 'Seu site',
    items: [
      { to: '/settings?tab=booking', label: 'Site de reservas', hint: 'A página que seus clientes usam para ver datas e reservar', icon: Globe },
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
export function findNavItem(section: string, search = ''): NavItem | undefined {
  if (section === '/settings' && /tab=(booking|agendamento|visitas)/.test(search)) {
    return ALL_NAV.find((i) => i.to.startsWith('/settings?tab=booking'));
  }
  return ALL_NAV.find((i) => i.to === section) || ALL_NAV.find((i) => i.to.split('?')[0] === section);
}
