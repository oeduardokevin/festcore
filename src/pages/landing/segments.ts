// Páginas por tipo de espaço (festcore.com.br/para/<segmento>): mesmo modelo, textos de cada público.
// Só fatos do produto — nada de números ou depoimentos inventados.

export interface Segment {
  slug: string;
  name: string;          // para o menu/rodapé
  title: string;         // título da página (h1)
  highlight: string;     // parte do título em destaque
  sub: string;
  seoTitle: string;
  seoDesc: string;
  pains: string[];       // "Chega de..."
  benefits: { title: string; text: string }[];
  example: string;       // tipo de evento usado nos exemplos
}

export const SEGMENTS: Segment[] = [
  {
    slug: 'salao-de-festas',
    name: 'Salão de festas',
    title: 'Seu salão de festas com',
    highlight: 'reservas pelo site',
    sub: 'O cliente vê as datas livres do salão, o valor de cada dia, assina o contrato e paga o sinal no Pix. Você só acompanha.',
    seoTitle: 'Sistema para salão de festas com reserva online | FestCore',
    seoDesc: 'Site de reservas para salão de festas: datas livres, valor por dia, contrato assinado pelo celular e Pix do sinal. Agenda e financeiro num só lugar. 14 dias grátis.',
    pains: ['Responder "tem data livre?" o dia todo', 'Contrato impresso para assinar', 'Medo de marcar duas festas no mesmo dia'],
    benefits: [
      { title: 'Valor por dia da semana', text: 'Sexta, sábado, domingo e feriados com preços próprios, e pacotes como Réveillon e Natal.' },
      { title: 'Data bloqueada na hora', text: 'Pagou o sinal, a data sai da agenda do site. Ninguém reserva o mesmo dia.' },
      { title: 'Visitas marcadas pelo site', text: 'Quem quer conhecer o salão escolhe o horário sozinho e você recebe o aviso.' },
    ],
    example: 'Aniversário',
  },
  {
    slug: 'sitio-e-chacara',
    name: 'Sítio e chácara',
    title: 'Seu sítio ou chácara com',
    highlight: 'agenda cheia',
    sub: 'Diárias, fins de semana e feriados com valor certo, contrato digital e Pix do sinal, tudo pelo link que você manda no WhatsApp.',
    seoTitle: 'Sistema para sítio e chácara de eventos com reserva online | FestCore',
    seoDesc: 'Reserva online para sítios e chácaras: várias diárias, valor por dia, adicionais, contrato digital e Pix do sinal. Teste grátis por 14 dias.',
    pains: ['Combinar diária por mensagem', 'Esquecer quem já pagou o sinal', 'Reservas de fim de semana confusas'],
    benefits: [
      { title: 'Várias diárias seguidas', text: 'O cliente escolhe 2 ou 3 dias e o valor soma sozinho, sem passar por dia ocupado.' },
      { title: 'Adicionais com preço', text: 'Piscina aquecida, limpeza, horas extras: o cliente marca e entra no contrato.' },
      { title: 'Como chegar com mapa', text: 'Endereço, mapa e Waze no site, para o cliente achar o lugar sem ligar.' },
    ],
    example: 'Festa no sítio',
  },
  {
    slug: 'buffet-infantil',
    name: 'Buffet infantil',
    title: 'Seu buffet infantil com',
    highlight: 'contrato assinado no celular',
    sub: 'Pais escolhem a data, veem o pacote e o valor, assinam o contrato e pagam o sinal no Pix sem precisar ir até o buffet.',
    seoTitle: 'Sistema para buffet infantil com reserva e contrato online | FestCore',
    seoDesc: 'Buffet infantil com reserva online: datas livres, pacotes, contrato assinado pelo celular, Pix do sinal, orçamentos e financeiro. 14 dias grátis.',
    pains: ['Pais perguntando datas e preços', 'Orçamento feito à mão', 'Pagamentos em parcelas difíceis de acompanhar'],
    benefits: [
      { title: 'Orçamentos com link', text: 'Monte a proposta, mande o link e o cliente aprova pelo celular.' },
      { title: 'Restante sem esquecer', text: 'Sinal e restante de cada festa à vista, com aviso de quem está devendo.' },
      { title: 'Fotos e vídeos do salão', text: 'Mostre a decoração e o espaço kids no seu site, com a sua marca.' },
    ],
    example: 'Festa infantil',
  },
  {
    slug: 'casamentos',
    name: 'Espaço para casamentos',
    title: 'Seu espaço para casamentos com',
    highlight: 'reservas com antecedência',
    sub: 'Noivos veem as datas livres dos próximos meses, conhecem o espaço, assinam e garantem a data com o sinal no Pix.',
    seoTitle: 'Sistema para espaço de casamentos com reserva online | FestCore',
    seoDesc: 'Espaço para casamentos com agenda aberta por meses, visitas agendadas, contrato digital e Pix do sinal. Teste grátis por 14 dias, sem cartão.',
    pains: ['Datas disputadas com meses de antecedência', 'Visitas marcadas por mensagem', 'Contratos longos no papel'],
    benefits: [
      { title: 'Agenda aberta por meses', text: 'Você escolhe até quando o site mostra as datas, e os meses aparecem com as vagas.' },
      { title: 'Reserva com prazo', text: 'A data fica guardada por algumas horas até a assinatura e o sinal. Sem pagar, volta a ficar livre.' },
      { title: 'Contrato com o seu modelo', text: 'Cláusulas do seu jeito, preenchidas com os dados dos noivos e assinadas pelo celular.' },
    ],
    example: 'Casamento',
  },
  {
    slug: 'varias-unidades',
    name: 'Várias unidades',
    title: 'Mais de um espaço?',
    highlight: 'Tudo organizado',
    sub: 'Cada espaço com o seu site de reservas, a sua agenda e a sua equipe, e você acompanhando tudo.',
    seoTitle: 'Sistema para redes de espaços de festas | FestCore',
    seoDesc: 'Para quem tem mais de um espaço de festas: site de reservas, agenda, contratos e financeiro de cada unidade, com equipe e permissões por pessoa.',
    pains: ['Agendas separadas em cada unidade', 'Equipe vendo o que não deveria', 'Relatórios juntando planilhas'],
    benefits: [
      { title: 'Equipe com permissões', text: 'Atendimento vê agenda e contratos; o financeiro fica só com quem você escolher.' },
      { title: 'Relatórios em PDF', text: 'Financeiro do mês, locações futuras e relatório para o contador.' },
      { title: 'Atendimento direto', text: 'Fale com a gente para montar o melhor jeito de usar com várias unidades.' },
    ],
    example: 'Evento',
  },
];

export const segmentBySlug = (slug?: string) => SEGMENTS.find((s) => s.slug === slug);
