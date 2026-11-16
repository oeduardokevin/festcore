export type ContractRule = {
  id: string;
  title: string;
  description: string;
  /** Ícone mostrado na assinatura (opcional; sem ele, escolhemos pelo título). */
  icon?: string;
};

/** Aviso em destaque mostrado antes das regras ("Como funciona o espaço"). */
export type ContractHighlight = {
  id: string;
  title: string;
  description: string;
  tone: 'info' | 'warning';
};

export const RULE_ICON_KEYS = ['users', 'clock', 'sparkles', 'volume', 'car', 'paw', 'cigarette', 'palette', 'calendar', 'shield', 'music', 'baby', 'utensils', 'flame', 'info'] as const;

/** Escolhe um ícone pelo assunto da regra quando o dono não escolheu. */
export function ruleIconKey(rule: Pick<ContractRule, 'title' | 'icon'>): string {
  if (rule.icon && (RULE_ICON_KEYS as readonly string[]).includes(rule.icon)) return rule.icon;
  const t = rule.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const map: [RegExp, string][] = [
    [/capacidade|convidad|pessoas|lotacao/, 'users'],
    [/horari|hora|duracao|termino/, 'clock'],
    [/limpeza|entrega|lixo|faxina/, 'sparkles'],
    [/som|ruido|barulho|volume/, 'volume'],
    [/musica|banda|dj/, 'music'],
    [/estacion|carro|veicul/, 'car'],
    [/anima|pet|cachorro/, 'paw'],
    [/fum|cigarr|narguil/, 'cigarette'],
    [/decora|parede|prego|fita/, 'palette'],
    [/cancel|remarc|data|desist/, 'calendar'],
    [/crianc|infantil|menor/, 'baby'],
    [/comida|bebida|buffet|cozinha|alimento/, 'utensils'],
    [/fogo|vela|fogos|churrasq|gas/, 'flame'],
    [/dano|seguranc|responsab|quebra/, 'shield'],
  ];
  for (const [re, k] of map) if (re.test(t)) return k;
  return 'info';
}

export function normalizeContractHighlights(settings: any): ContractHighlight[] {
  const src = settings?.contract_highlights;
  if (!Array.isArray(src)) return [];
  return src
    .map((h: any, i: number) => ({
      id: String(h?.id || `hl-${i + 1}`),
      title: String(h?.title || '').trim(),
      description: String(h?.description || '').trim(),
      tone: h?.tone === 'warning' ? 'warning' as const : 'info' as const,
    }))
    .filter((h: ContractHighlight) => h.title && h.description)
    .slice(0, 4);
}

/** "Informações importantes": as do espaço ou, sem elas, avisos gerais sem números inventados. */
export function contractNotes(settings: any, depositPercent?: number | null): string[] {
  const src = settings?.contract_notes;
  const own = Array.isArray(src) ? src.map((n: any) => String(n || '').trim()).filter(Boolean) : [];
  if (own.length) return own.slice(0, 8);
  return [
    `O sinal${depositPercent ? ` (${depositPercent}%)` : ''} garante a reserva da data, conforme as condições do contrato.`,
    'Cancelamentos e trocas de data seguem os prazos descritos no contrato.',
    'O contratante é responsável por danos causados ao espaço durante o evento.',
  ];
}

export const DEFAULT_CONTRACT_RULES: ContractRule[] = [
  {
    id: 'capacity',
    title: 'Capacidade máxima',
    description: 'O limite de convidados deve ser respeitado por segurança e conforto de todos.',
  },
  {
    id: 'schedule',
    title: 'Horários',
    description: 'O evento deve iniciar e terminar dentro dos horários combinados em contrato.',
  },
  {
    id: 'cleaning',
    title: 'Entrega e limpeza',
    description: 'O espaço deve ser devolvido organizado e limpo, nas mesmas condições em que foi entregue.',
  },
  {
    id: 'sound',
    title: 'Som e ruído',
    description: 'O volume deve ser mantido em nível moderado, respeitando a vizinhança e as regras locais.',
  },
  {
    id: 'damage',
    title: 'Danos ao espaço',
    description: 'O contratante se responsabiliza por danos causados por convidados, fornecedores ou decoração.',
  },
];

export const DEFAULT_CONTRACT_TEMPLATE = `CONTRATO DE LOCACAO DE ESPACO PARA EVENTO

Pelo presente instrumento particular, as partes abaixo identificadas:

LOCADOR:
Nome: {{tenant_name}}
{{tenant_cnpj_line}}{{tenant_address_line}}{{tenant_phone_line}}
LOCATARIO:
Nome: {{client_name}}
CPF: {{client_cpf}}
Endereco: {{client_address}}
Telefone: {{client_phone}}

Tem entre si justo e contratado o seguinte:

CLAUSULA 1 - DO OBJETO
1.1. O presente contrato tem por objeto a locacao do espaco fisico de {{tenant_name}}, exclusivamente para realizacao de evento privado, {{event_date_clause}}, no horario {{event_time}}.

CLAUSULA 2 - DO VALOR E FORMA DE PAGAMENTO
2.1. O valor total da locacao e de {{total_value}}.
2.2. Sera pago sinal de {{deposit_percent}}% ({{deposit_value}}) no ato da assinatura deste contrato.
2.3. O saldo restante de {{remaining_percent}}% ({{remaining_value}}) devera ser pago conforme combinado entre as partes.

CLAUSULA 3 - DO CANCELAMENTO
3.1. Cancelamentos e remarcacoes devem ser comunicados com antecedencia e ficam sujeitos a disponibilidade do espaco.

CLAUSULA 4 - DO USO DO ESPACO
4.1. O locatario declara estar ciente das regras do espaco e se responsabiliza pelo cumprimento delas por seus convidados e fornecedores.

CLAUSULA 5 - DA RESPONSABILIDADE
5.1. O locatario se responsabiliza por danos causados ao espaco, mobiliario, equipamentos e pela conduta dos convidados.

CLAUSULA 6 - DISPOSICOES FINAIS
6.1. As partes declaram ter lido, compreendido e aceito todas as clausulas deste contrato.

{{city_state}}, {{signature_date}}.


__________________________________
LOCATARIO


__________________________________
LOCADOR - {{tenant_name}}`;

export function normalizeContractRules(settings: any): ContractRule[] {
  const source = settings?.contract_rules || settings?.space_rules;
  if (!Array.isArray(source)) return DEFAULT_CONTRACT_RULES;

  const rules = source
    .map((rule: any, index: number) => ({
      id: String(rule?.id || `rule-${index + 1}`),
      title: String(rule?.title || '').trim(),
      description: String(rule?.description || '').trim(),
      icon: rule?.icon ? String(rule.icon) : undefined,
    }))
    .filter((rule: ContractRule) => rule.title && rule.description);

  return rules.length ? rules : DEFAULT_CONTRACT_RULES;
}

export function renderContractTemplate(template: string, values: Record<string, string | number | null | undefined>) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const value = values[key];
    return value === null || value === undefined ? '' : String(value);
  });
}
