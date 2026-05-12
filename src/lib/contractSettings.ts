export type ContractRule = {
  id: string;
  title: string;
  description: string;
};

export const DEFAULT_CONTRACT_RULES: ContractRule[] = [
  {
    id: 'capacity',
    title: 'Capacidade maxima',
    description: 'O limite de convidados deve ser respeitado por seguranca e conforto de todos.',
  },
  {
    id: 'schedule',
    title: 'Horarios',
    description: 'O evento deve iniciar e terminar dentro dos horarios combinados em contrato.',
  },
  {
    id: 'cleaning',
    title: 'Entrega e limpeza',
    description: 'O espaco deve ser devolvido organizado e limpo, nas mesmas condicoes em que foi entregue.',
  },
  {
    id: 'sound',
    title: 'Som e ruido',
    description: 'O volume deve ser mantido em nivel moderado, respeitando a vizinhanca e as regras locais.',
  },
  {
    id: 'damage',
    title: 'Danos ao espaco',
    description: 'O contratante se responsabiliza por danos causados por convidados, fornecedores ou decoracao.',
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
