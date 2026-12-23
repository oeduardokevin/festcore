// Endereços das páginas de SEO (festcore.com.br/<slug>), com o nome usado no rodapé.
// Mantido igual ao seo-pages.json (há teste). Esses nomes também ficam reservados: nenhum espaço pode usá-los.
export const SEO_LINKS = [
  { slug: 'sistema-para-salao-de-festas', menu: 'Salão de festas', group: 'espaco' },
  { slug: 'sistema-para-espaco-de-eventos', menu: 'Espaço de eventos', group: 'espaco' },
  { slug: 'sistema-para-buffet-infantil', menu: 'Buffet infantil', group: 'espaco' },
  { slug: 'sistema-para-chacara-e-sitio-de-eventos', menu: 'Chácara e sítio', group: 'espaco' },
  { slug: 'sistema-para-casa-de-festas', menu: 'Casa de festas', group: 'espaco' },
  { slug: 'sistema-para-espaco-de-casamento', menu: 'Espaço de casamento', group: 'espaco' },
  { slug: 'agenda-online-para-salao-de-festas', menu: 'Agenda online', group: 'recurso' },
  { slug: 'sistema-de-reservas-para-espaco-de-festas', menu: 'Reserva online', group: 'recurso' },
  { slug: 'contrato-de-locacao-de-salao-de-festas', menu: 'Contrato digital', group: 'recurso' },
  { slug: 'controle-financeiro-para-salao-de-festas', menu: 'Controle financeiro', group: 'recurso' },
  { slug: 'crm-para-salao-de-festas', menu: 'CRM', group: 'recurso' },
  { slug: 'site-para-salao-de-festas', menu: 'Site do espaço', group: 'recurso' },
  { slug: 'como-aumentar-as-reservas-do-salao-de-festas', menu: 'Como aumentar as reservas', group: 'guia' },
] as const;

export const SEO_SLUGS: string[] = SEO_LINKS.map((l) => l.slug);
