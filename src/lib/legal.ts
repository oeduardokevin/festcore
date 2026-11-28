// Termos de Uso e Política de Privacidade do FestCore.
// Ao mudar o texto de forma relevante, troque LEGAL_VERSION: todos os usuários
// verão a tela de aceite de novo no próximo acesso.
// Observação interna: este texto é um modelo e deve ser revisado por um advogado.

export const LEGAL_VERSION = '2026-11-15';
export const LEGAL_UPDATED_AT = '15 de novembro de 2026';

export const PLATFORM = {
  name: 'FestCore',
  site: 'www.festcore.com.br',
  email: 'contato@festcore.com.br',
  // Razão social e CNPJ de quem opera o FestCore. Quando preenchidos, aparecem nos documentos.
  legalName: '',
  document: '',
  // WhatsApp do FestCore para "Agendar demonstração" (só números, com DDD; ex.: '31999999999').
  // Vazio = os botões de WhatsApp da apresentação ficam escondidos.
  whatsapp: '5531996162135',
};

/** Link do WhatsApp do FestCore com mensagem pronta (ou null se o número ainda não foi cadastrado). */
export function platformWhatsApp(message = 'Oi! Quero ver uma demonstração do FestCore para o meu espaço de festas.'): string | null {
  const n = PLATFORM.whatsapp.replace(/\D/g, '');
  if (n.length < 10) return null;
  return `https://wa.me/${n.startsWith('55') ? n : `55${n}`}?text=${encodeURIComponent(message)}`;
}

export interface LegalSection {
  id: string;
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export interface LegalDocument {
  slug: 'termos' | 'privacidade';
  title: string;
  summary: string;
  highlights: { title: string; text: string }[];
  sections: LegalSection[];
}

const operator = () =>
  PLATFORM.legalName
    ? `${PLATFORM.legalName}${PLATFORM.document ? `, inscrita sob o nº ${PLATFORM.document}` : ''}`
    : PLATFORM.name;

export const TERMS: LegalDocument = {
  slug: 'termos',
  title: 'Termos de Uso',
  summary:
    'As regras para usar o FestCore: teste grátis, planos, cobrança, reembolso, cancelamento e as responsabilidades de cada parte.',
  highlights: [
    { title: '14 dias grátis', text: 'Teste com tudo liberado, sem cartão de crédito.' },
    { title: 'Reembolso em 7 dias', text: 'Não gostou do primeiro pagamento? Devolvemos o valor inteiro.' },
    { title: 'Cancele quando quiser', text: 'Sem multa e sem fidelidade. O acesso vai até o fim do período pago.' },
    { title: 'Seus dados são seus', text: 'Você pode exportar e pedir a exclusão a qualquer momento.' },
  ],
  sections: [
    {
      id: 'sobre',
      title: '1. Sobre o FestCore e estes termos',
      paragraphs: [
        `O FestCore é um sistema on-line, oferecido por ${operator()}, para espaços de festas e eventos organizarem agenda, clientes, visitas, orçamentos, contratos e financeiro, e publicarem um site de reservas com a própria marca.`,
        'Ao criar uma conta ou usar o FestCore, você concorda com estes Termos de Uso e com a Política de Privacidade. Se usar o FestCore em nome de uma empresa, você declara ter autorização para aceitar estes termos por ela.',
      ],
    },
    {
      id: 'conta',
      title: '2. Cadastro e conta',
      items: [
        'Para usar o FestCore é preciso ter 18 anos ou mais e informar dados verdadeiros e atualizados.',
        'Você é responsável por guardar sua senha e por tudo o que for feito com o seu acesso. Avise-nos imediatamente se perceber uso indevido.',
        'O dono da conta pode convidar pessoas da equipe, dentro do limite de usuários do plano, e responde pelo uso que elas fazem.',
      ],
    },
    {
      id: 'teste',
      title: '3. Teste grátis de 14 dias',
      items: [
        'Toda empresa nova tem 14 dias de teste grátis, com todos os recursos liberados, sem precisar cadastrar cartão de crédito.',
        'Ao fim do teste, para continuar usando é preciso assinar um plano. Sem assinatura, o acesso ao painel e ao site de reservas é pausado.',
        'Os dados cadastrados durante o teste ficam guardados por 90 dias após o fim do teste, para você assinar e continuar de onde parou. Depois disso podem ser excluídos.',
      ],
    },
    {
      id: 'planos',
      title: '4. Planos, pagamento e renovação',
      items: [
        'Os planos, recursos e preços vigentes aparecem na página de planos. Há cobrança mensal ou anual, sempre paga antecipadamente.',
        'A assinatura é renovada automaticamente ao fim de cada período, pela mesma forma de pagamento, até que você cancele.',
        'Os pagamentos são processados por empresa especializada em pagamentos. O FestCore não armazena os dados completos do seu cartão.',
        'Se um pagamento não for aprovado, avisaremos e tentaremos de novo. Persistindo a falha por mais de 7 dias, o acesso é pausado até a regularização.',
        'Qualquer mudança de preço será avisada com pelo menos 30 dias de antecedência e só valerá a partir da renovação seguinte.',
      ],
    },
    {
      id: 'troca-cancelamento',
      title: '5. Troca de plano e cancelamento',
      items: [
        'Você pode trocar de plano a qualquer momento pelo próprio sistema. Ao subir de plano, os recursos são liberados na hora e cobra-se só a diferença proporcional. Ao descer de plano, a mudança vale a partir da próxima renovação.',
        'Você pode cancelar a qualquer momento, sem multa e sem fidelidade. O acesso continua até o fim do período já pago, sem novas cobranças.',
        'Fora do prazo de reembolso (item 6), valores de períodos já iniciados não são devolvidos.',
      ],
    },
    {
      id: 'reembolso',
      title: '6. Reembolso em até 7 dias',
      items: [
        'Se não ficar satisfeito, você pode pedir o reembolso integral do primeiro pagamento de uma assinatura em até 7 dias corridos após a cobrança, pelo botão "Pedir reembolso" na área de planos do sistema.',
        'O reembolso é automático: a assinatura é cancelada, o acesso é pausado e o valor é devolvido pela mesma forma de pagamento. O prazo para o valor aparecer na fatura ou na conta depende do banco ou da operadora do cartão.',
        'O reembolso automático vale uma vez por empresa. Este direito não substitui nem limita o direito de arrependimento previsto no Código de Defesa do Consumidor, quando aplicável.',
      ],
    },
    {
      id: 'reservas-pagamentos',
      title: '7. Site de reservas e pagamentos dos seus clientes',
      paragraphs: [
        'O FestCore oferece ao espaço ferramentas para receber reservas e pagamentos dos clientes dele (por exemplo, Pix com a chave do espaço, conta do espaço em uma empresa de pagamentos e combinação de pagamento em dinheiro).',
      ],
      items: [
        'O FestCore não é parte da relação entre o espaço e os clientes dele. Preços, condições, contratos, regras do espaço, cobrança, emissão de notas fiscais, cancelamentos e devoluções são de responsabilidade do espaço.',
        'Os valores pagos pelos clientes caem diretamente na conta do espaço. O FestCore não recebe, não guarda e não repassa esses valores.',
        'O uso de empresas de pagamento conectadas pelo espaço segue também os termos dessas empresas.',
        'Os modelos de contrato disponíveis no sistema são apenas pontos de partida. O espaço deve revisá-los e adaptá-los à sua realidade.',
      ],
    },
    {
      id: 'uso',
      title: '8. Uso permitido',
      paragraphs: ['Não é permitido usar o FestCore para:'],
      items: [
        'Atividades ilegais, fraude, envio de mensagens não solicitadas em massa (spam) ou para enganar clientes.',
        'Cadastrar dados de pessoas sem base legal para isso, ou violar direitos de terceiros.',
        'Tentar acessar dados de outras empresas, testar falhas de segurança sem autorização, copiar o sistema ou sobrecarregá-lo de propósito.',
      ],
    },
    {
      id: 'dados',
      title: '9. Seus conteúdos e dados',
      items: [
        'Os dados que você cadastra (clientes, contratos, valores, fotos, textos e marca) continuam sendo seus. Você nos autoriza a guardá-los e processá-los apenas para prestar o serviço.',
        'Você pode exportar seus dados e pedir a exclusão da conta. O tratamento de dados pessoais está descrito na Política de Privacidade.',
        'A marca, o código e o visual do FestCore pertencem a quem opera o FestCore e não podem ser copiados.',
      ],
    },
    {
      id: 'disponibilidade',
      title: '10. Disponibilidade e suporte',
      items: [
        'Trabalhamos para manter o FestCore disponível o tempo todo, mas podem ocorrer pausas para manutenção ou falhas de provedores. Avisaremos com antecedência sempre que possível.',
        'O suporte é feito pelo próprio sistema. Respondemos em até 24 horas.',
        'Podemos melhorar, mudar ou retirar recursos. Se uma mudança retirar algo importante do seu plano, avisaremos antes.',
      ],
    },
    {
      id: 'responsabilidade',
      title: '11. Limites de responsabilidade',
      items: [
        'O FestCore é uma ferramenta de gestão. Decisões comerciais, financeiras e jurídicas do espaço são de responsabilidade do espaço.',
        'Não respondemos por perdas causadas por uso indevido da conta, por dados incorretos cadastrados pelo usuário, por falhas de serviços de terceiros (internet, bancos, empresas de pagamento, WhatsApp) ou por motivos de força maior.',
        'Nada nestes termos afasta direitos garantidos por lei que não possam ser limitados.',
      ],
    },
    {
      id: 'suspensao',
      title: '12. Suspensão e encerramento',
      paragraphs: [
        'Podemos suspender ou encerrar contas que violem estes termos ou a lei, ou que coloquem em risco o sistema e outros usuários. Quando possível, avisaremos antes e daremos prazo para correção.',
      ],
    },
    {
      id: 'alteracoes',
      title: '13. Mudanças nestes termos',
      paragraphs: [
        'Podemos atualizar estes termos. Mudanças relevantes serão avisadas no sistema e pedirão um novo aceite. A data da última atualização fica no topo desta página.',
      ],
    },
    {
      id: 'lei',
      title: '14. Lei aplicável e contato',
      paragraphs: [
        'Estes termos seguem as leis do Brasil. Fica eleito o foro do domicílio do contratante para resolver eventuais conflitos.',
        `Dúvidas: ${PLATFORM.email} ou pelo suporte dentro do sistema.`,
      ],
    },
  ],
};

export const PRIVACY: LegalDocument = {
  slug: 'privacidade',
  title: 'Política de Privacidade',
  summary:
    'Quais dados o FestCore coleta, para que usa, com quem compartilha, por quanto tempo guarda e como você exerce seus direitos pela LGPD.',
  highlights: [
    { title: 'Não vendemos dados', text: 'Usamos seus dados só para prestar e melhorar o serviço.' },
    { title: 'Separação por empresa', text: 'Cada espaço só enxerga os próprios dados.' },
    { title: 'Cartão protegido', text: 'O pagamento é feito por empresa especializada. Não guardamos o número do cartão.' },
    { title: 'Seus direitos', text: 'Acesse, corrija, exporte ou peça a exclusão quando quiser.' },
  ],
  sections: [
    {
      id: 'quem-somos',
      title: '1. Quem somos e o papel de cada um',
      items: [
        `${operator()} ("FestCore") é a controladora dos dados das contas: dos espaços que assinam o sistema e das pessoas da equipe deles.`,
        'Os dados que cada espaço cadastra sobre os próprios clientes (por exemplo, quem reserva uma festa) pertencem ao espaço, que é o controlador desses dados. Nesses casos o FestCore atua como operador: trata os dados apenas para executar o serviço, seguindo as instruções do espaço.',
      ],
    },
    {
      id: 'dados-coletados',
      title: '2. Quais dados coletamos',
      items: [
        'Conta: nome, e-mail, telefone e senha (guardada de forma criptografada).',
        'Empresa: nome do espaço, CNPJ ou CPF (se informado), endereço, logo, cores, redes sociais, chave Pix e configurações.',
        'Assinatura: plano, histórico de cobranças e status. Os dados do cartão são recebidos e guardados pela empresa de pagamentos, não pelo FestCore.',
        'Uso e aparelho: datas de acesso, endereço IP, tipo de aparelho e navegador, permissões de notificação e registros técnicos de erro.',
        'Dados que o espaço cadastra sobre os clientes dele: nome, telefone, e-mail, CPF, endereço, dados do evento, contratos e assinaturas eletrônicas, comprovantes e histórico de pagamentos.',
        'Mensagens enviadas ao suporte.',
      ],
    },
    {
      id: 'finalidades',
      title: '3. Para que usamos e com qual base legal',
      items: [
        'Criar e manter a conta, prestar o serviço e o suporte (execução de contrato).',
        'Cobrar a assinatura, emitir comprovantes e cumprir obrigações fiscais e legais (execução de contrato e obrigação legal).',
        'Manter a segurança, evitar fraudes e guardar registros de acesso exigidos pelo Marco Civil da Internet (obrigação legal e legítimo interesse).',
        'Melhorar o sistema com estatísticas de uso (legítimo interesse).',
        'Enviar notificações no celular e comunicações de novidades (consentimento, que pode ser retirado a qualquer momento).',
      ],
    },
    {
      id: 'compartilhamento',
      title: '4. Com quem compartilhamos',
      paragraphs: [
        'Não vendemos dados pessoais. Compartilhamos apenas o necessário com prestadores que nos ajudam a operar o serviço:',
      ],
      items: [
        'Hospedagem e banco de dados (ex.: Vercel e Supabase).',
        'Cobrança da assinatura (ex.: Stripe).',
        'Serviços que o próprio espaço decide conectar: empresa de pagamentos do espaço (ex.: Mercado Pago), Google Agenda, Meta (Pixel e API de Conversões) e recursos de inteligência artificial (ex.: OpenAI), quando usados.',
        'Autoridades públicas, quando houver ordem judicial ou obrigação legal.',
      ],
    },
    {
      id: 'internacional',
      title: '5. Transferência para outros países',
      paragraphs: [
        'Alguns desses prestadores guardam ou processam dados fora do Brasil. Nesses casos, adotamos as salvaguardas previstas na LGPD, como cláusulas contratuais de proteção de dados.',
      ],
    },
    {
      id: 'retencao',
      title: '6. Por quanto tempo guardamos',
      items: [
        'Enquanto a conta estiver ativa.',
        'Depois do cancelamento ou do fim do teste, por até 90 dias, para permitir reativação e exportação. Em seguida, os dados são excluídos ou anonimizados.',
        'Registros de acesso: 6 meses, como exige o Marco Civil da Internet. Dados fiscais e de cobrança: pelo prazo exigido pela legislação tributária (em geral, 5 anos).',
      ],
    },
    {
      id: 'seguranca',
      title: '7. Como protegemos',
      items: [
        'Conexão criptografada (HTTPS) em todo o sistema.',
        'Separação dos dados por empresa no banco de dados: uma empresa não consegue ver dados de outra.',
        'Acesso interno restrito a quem precisa, para suporte e manutenção.',
        'Se ocorrer um incidente de segurança com risco relevante, avisaremos os afetados e a ANPD, como manda a lei.',
      ],
    },
    {
      id: 'direitos',
      title: '8. Seus direitos',
      paragraphs: [
        'Pela LGPD você pode: confirmar se tratamos seus dados, acessar, corrigir, pedir anonimização, bloqueio ou exclusão, pedir a portabilidade, saber com quem compartilhamos e revogar consentimentos.',
        `Para exercer seus direitos, escreva para ${PLATFORM.email}. Respondemos em até 15 dias. Se você é cliente de um espaço que usa o FestCore, fale primeiro com o espaço, que é o responsável pelos seus dados; ajudaremos o espaço a atender o seu pedido.`,
      ],
    },
    {
      id: 'cookies',
      title: '9. Cookies e armazenamento no aparelho',
      items: [
        'Usamos armazenamento local do navegador para manter você conectado e lembrar preferências. Sem isso o sistema não funciona.',
        'O espaço pode ativar ferramentas de medição de anúncios (ex.: Pixel da Meta) no site de reservas dele.',
      ],
    },
    {
      id: 'criancas',
      title: '10. Menores de idade',
      paragraphs: [
        'O FestCore é destinado a maiores de 18 anos. Dados de crianças e adolescentes só devem ser cadastrados pelo espaço quando necessários ao evento e com consentimento do responsável.',
      ],
    },
    {
      id: 'encarregado',
      title: '11. Encarregado de dados (DPO)',
      paragraphs: [`Contato do encarregado pelo tratamento de dados pessoais: ${PLATFORM.email}.`],
    },
    {
      id: 'mudancas',
      title: '12. Mudanças nesta política',
      paragraphs: [
        'Podemos atualizar esta política. Mudanças relevantes serão avisadas no sistema e pedirão um novo aceite. A data da última atualização fica no topo desta página.',
      ],
    },
  ],
};
