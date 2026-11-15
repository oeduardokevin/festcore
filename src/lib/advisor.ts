// Conversa com o consultor financeiro (Etapa I): eventos em tempo real vindos da função festcore-advisor.
import { supabase } from '@/integrations/supabase/client';

export type AdvisorCard =
  | { kind: 'stat'; title: string; value: number; sub?: string; to?: string }
  | { kind: 'list'; title: string; items: { label: string; value: number; sub?: string; to?: string }[]; total?: number; to?: string; money?: boolean }
  | { kind: 'bars'; title: string; labels: string[]; series: { label: string; values: number[] }[]; to?: string };
export type AdvisorEvent = { t: 'step'; text: string } | { t: 'card'; card: AdvisorCard } | { t: 'delta'; text: string } | { t: 'error'; text: string } | { t: 'done' };

export async function streamAdvisor(
  messages: { role: 'user' | 'assistant'; content: string }[],
  tenantId: string | undefined,
  onEvent: (e: AdvisorEvent) => void,
  signal: AbortSignal,
) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Entre novamente para usar o consultor.');
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/festcore-advisor`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, tenant_id: tenantId }),
    signal,
  });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'O consultor não respondeu. Tente de novo.');
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += dec.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onEvent(JSON.parse(line) as AdvisorEvent); } catch { /* linha incompleta */ }
    }
  }
  if (buffer.trim()) { try { onEvent(JSON.parse(buffer) as AdvisorEvent); } catch { /* ignora */ } }
}

/** Perguntas sugeridas conforme a época do mês e o mês seguinte. */
export function advisorSuggestions(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  const day = now.getDate();
  const base = [
    'Quais sinais ou pagamentos estão atrasados?',
    `Quais datas de ${next} ainda estão livres?`,
    `Quanto vou receber em ${next}?`,
    'Onde posso cortar despesas?',
  ];
  if (day >= 25) base[3] = 'Como fechou o mês até agora?';
  return base.concat(['Qual tipo de festa dá mais dinheiro?', 'De onde vêm os clientes que mais fecham?']);
}
