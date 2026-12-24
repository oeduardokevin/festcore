// Central de agentes de IA: conversar com o CEO Copilot (que delega aos especialistas) ou direto com um agente,
// acompanhar tarefas, aprovar ações, cuidar da memória da empresa e controlar o custo da IA.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Brain, Check, CheckCircle2, ClipboardCheck, Coins, History, ListTodo, Loader2, Pencil, Plus, ShieldCheck, Sparkles, SquarePen, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Sheet } from '@/components/kit/Sheet';
import { PillTabs } from '@/components/kit/finora';
import { Button, Empty, Field, Input, Pill, SectionHead, Select, Textarea, TONES } from '@/components/hq/ui';
import { MKT_KIND_LABEL } from '@/lib/hqMarketing';
import { brlFmt, fmtDay, todayBR, waLink } from '@/lib/hq';

const db = supabase as any;
type Agent = { key: string; name: string; department: string; role: string; objective: string; color: string; stage: number; enabled: boolean; can_do: string[]; needs_approval: string[]; tools: string[] };
type Msg = { id: string; role: 'user' | 'assistant'; content: string; steps?: string[]; agent_key?: string; error?: string };
type Conv = { id: string; agent_key: string; title: string; updated_at: string };
type Task = { id: string; title: string; description: string; agent_key: string | null; priority: 'P0' | 'P1' | 'P2' | 'P3'; status: 'todo' | 'doing' | 'done' | 'canceled'; due_date: string | null; source: string; result: string | null };
type Approval = { id: string; agent_key: string | null; action_type: string; title: string; details: string; payload?: any; estimated_cost: number | null; status: string; created_at: string; decided_at: string | null; decision_note: string | null; kind?: string | null; current_value?: string | null; proposed_value?: string | null; expected_result?: string | null; risks?: string | null; impact?: string | null; rule_flags?: string[] | null };
type Memory = { id: string; kind: string; title: string; content: string; source: string; is_active: boolean; updated_at: string };
type Side = 'chat' | 'tasks' | 'approvals' | 'library' | 'memory' | 'costs';

const ACTION_LABEL: Record<string, string> = { spend: 'Gasto', publish_ad: 'Publicar anúncio', send_message: 'Enviar mensagem', payment: 'Pagamento', delete_data: 'Excluir dados', financial_change: 'Alteração financeira', other: 'Outra ação' };
const MEM_LABEL: Record<string, string> = { objective: 'Objetivo', decision: 'Decisão', priority: 'Prioridade', learning: 'Aprendizado', problem: 'Problema', project: 'Projeto', campaign: 'Campanha', competitor: 'Concorrente', fact: 'Fato / estimativa' };
const SUGGESTIONS: Record<string, string[]> = {
  ceo: ['O que precisamos fazer hoje?', 'Como estamos financeiramente?', 'Quero conquistar 30 clientes nos próximos dois meses. O que devemos fazer?', 'Quais metas estamos deixando de cumprir?'],
  cfo: ['Quanto realmente lucramos neste mês?', 'Quanto custa manter o FestCore funcionando?', 'Quantos clientes precisamos para atingir R$ 20 mil de MRR?', 'Posso aumentar o investimento em anúncios?'],
  cmo: ['Crie uma campanha para conquistar espaços de festas em Belo Horizonte.', 'Qual posicionamento usar contra planilha e WhatsApp?'],
  traffic: ['Monte um briefing de campanha no Meta Ads para salões de festas em BH.', 'Que testes A/B devemos fazer primeiro?'],
  content: ['Escreva 3 roteiros de Reels a partir do anúncio "Você ainda precisa parar tudo para responder se uma data está disponível?"', 'Monte um calendário editorial de 2 semanas.'],
  sales: ['Quais espaços do funil devo priorizar esta semana?', 'Pesquise 5 salões de festas em Contagem e cadastre no funil com as fontes.', 'Monte um roteiro de demonstração de 15 minutos para dono de chácara.'],
  market: ['Pesquise os preços atuais dos concorrentes diretos e compare com os nossos.', 'Qual cidade de MG devemos prospectar primeiro? Use dados com fonte.', 'Que funcionalidade pode nos dar vantagem competitiva?'],
  cs: ['Quais clientes precisam de atenção agora?', 'Que roteiro de acompanhamento usar nos 7 dias de teste?'],
  product: ['O que devemos melhorar no produto para converter mais testes?'],
};
const uid = () => Math.random().toString(36).slice(2, 10);

function Rich({ text }: { text: string }) {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i} style={{ color: 'var(--fc-text-900)' }}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  return (
    <div className="grid gap-2.5 text-[15px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>
      {text.split(/\n{2,}/).map((block, bi) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return <ul key={bi} className="grid gap-1.5 pl-1">{lines.map((l, i) => <li key={i} className="flex gap-2"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--fc-primary)' }} /><span>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ''))}</span></li>)}</ul>;
        }
        return <p key={bi}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l.startsWith('#') ? <strong style={{ color: 'var(--fc-text-900)' }}>{l.replace(/^#+\s*/, '')}</strong> : inline(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}

async function streamCopilot(body: Record<string, unknown>, onEvent: (e: any) => void, signal: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Entre novamente.');
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/hq-copilot`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => null);
    const err = new Error(j?.message || j?.error || (res.status === 404 ? 'A função dos agentes (hq-copilot) ainda não foi publicada no Supabase.' : 'Os agentes não responderam.'));
    (err as any).code = j?.error;
    throw err;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n'); buf = lines.pop() ?? '';
    for (const l of lines) if (l.trim()) { try { onEvent(JSON.parse(l)); } catch { /* parcial */ } }
  }
  if (buf.trim()) { try { onEvent(JSON.parse(buf)); } catch { /* ignora */ } }
}

export default function Agents({ initial }: { initial?: { q?: string; agent?: string; n: number } }) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentKey, setAgentKey] = useState(initial?.agent || 'ceo');
  const [side, setSide] = useState<Side>('chat');
  const [counts, setCounts] = useState({ tasks: 0, approvals: 0 });
  useEffect(() => { db.from('hq_agents').select('*').order('sort_order').then(({ data }: any) => setAgents(data ?? [])); }, []);
  const refreshCounts = useCallback(() => {
    Promise.all([
      db.from('hq_tasks').select('id', { count: 'exact', head: true }).in('status', ['todo', 'doing']),
      db.from('hq_action_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]).then(([t, a]: any[]) => setCounts({ tasks: t.count ?? 0, approvals: a.count ?? 0 }));
  }, []);
  useEffect(() => { refreshCounts(); }, [refreshCounts]);
  useEffect(() => { if (initial?.agent) setAgentKey(initial.agent); if (initial) setSide('chat'); }, [initial?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const agent = agents.find((a) => a.key === agentKey);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Assistente 24 horas, com contexto compartilhado</p>
          <h1 className="mt-1 text-[clamp(1.6rem,5vw,2.2rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>Agentes de IA</h1>
        </div>
      </section>
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <PillTabs value={side} onChange={(v) => { setSide(v); refreshCounts(); }} options={[
          { value: 'chat', label: 'Conversar' },
          { value: 'tasks', label: `Tarefas${counts.tasks ? ` (${counts.tasks})` : ''}` },
          { value: 'approvals', label: `Aprovações${counts.approvals ? ` (${counts.approvals})` : ''}` },
          { value: 'library', label: 'Conteúdo e produto' },
          { value: 'memory', label: 'Memória' },
          { value: 'costs', label: 'Custos e limites' },
        ]} />
      </div>

      {side === 'chat' && (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <section className="fc-tile !p-2.5">
            <p className="px-2 pb-2 pt-1 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>Escolha com quem falar</p>
            <ul className="no-scrollbar flex gap-1.5 overflow-x-auto lg:grid lg:overflow-visible">
              {agents.map((a) => {
                const on = a.key === agentKey;
                return (
                  <li key={a.key} className="shrink-0">
                    <button type="button" onClick={() => setAgentKey(a.key)} aria-pressed={on}
                            className="flex min-h-[52px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left transition"
                            style={{ background: on ? 'var(--fc-primary-lt)' : 'transparent' }}>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: a.color }}><Bot size={17} /></span>
                      <span className="min-w-0 pr-1">
                        <span className="block whitespace-nowrap text-[13.5px] font-bold lg:truncate" style={{ color: 'var(--fc-text-900)' }}>{a.name}</span>
                        <span className="block whitespace-nowrap text-[11.5px] lg:truncate" style={{ color: 'var(--fc-text-500)' }}>{a.stage <= 2 ? a.department : `${a.department} · completo na etapa ${a.stage}`}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          {agent ? <Chat key={agent.key} agent={agent} seed={initial?.agent === agent.key || (!initial?.agent && agent.key === 'ceo') ? initial : undefined} onChanged={refreshCounts} /> : <div className="fc-tile h-96 animate-pulse" />}
        </div>
      )}
      {side === 'tasks' && <Tasks agents={agents} onChange={refreshCounts} />}
      {side === 'library' && <Library />}
      {side === 'approvals' && <Approvals agents={agents} onChange={refreshCounts} />}
      {side === 'memory' && <MemoryView />}
      {side === 'costs' && <Costs agents={agents} />}
    </div>
  );
}

// ───────────── Conversa ─────────────
function Chat({ agent, seed, onChanged }: { agent: Agent; seed?: { q?: string; n: number }; onChanged: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [convId, setConvId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conv[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notConfigured, setNotConfigured] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const seeded = useRef<number | null>(null);

  const loadConvs = useCallback(() => db.from('hq_conversations').select('id, agent_key, title, updated_at').eq('agent_key', agent.key).order('updated_at', { ascending: false }).limit(30).then(({ data }: any) => setConvs(data ?? [])), [agent.key]);
  useEffect(() => { loadConvs(); }, [loadConvs]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs]);

  const openConv = async (c: Conv) => {
    const { data } = await db.from('hq_messages').select('id, role, content, steps, agent_key').eq('conversation_id', c.id).order('id');
    setMsgs((data ?? []).map((m: any) => ({ ...m, id: String(m.id) })));
    setConvId(c.id); setHistoryOpen(false);
  };
  const send = useCallback(async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setText('');
    const aid = uid();
    setMsgs((cur) => [...cur, { id: uid(), role: 'user', content: question }, { id: aid, role: 'assistant', content: '', steps: [], agent_key: agent.key }]);
    setBusy(true);
    const ctrl = new AbortController(); abort.current = ctrl;
    const patch = (fn: (m: Msg) => Msg) => setMsgs((cur) => cur.map((m) => (m.id === aid ? fn(m) : m)));
    try {
      await streamCopilot({ agent: agent.key, message: question, conversation_id: convId }, (e) => {
        if (e.t === 'step') patch((m) => ({ ...m, steps: [...(m.steps ?? []), e.text] }));
        if (e.t === 'delta') patch((m) => ({ ...m, content: m.content + e.text }));
        if (e.t === 'error') patch((m) => ({ ...m, error: e.text }));
        if (e.t === 'done' && e.conversation_id) setConvId(e.conversation_id);
      }, ctrl.signal);
      loadConvs(); onChanged();
    } catch (err: any) {
      if (err?.name === 'AbortError') patch((m) => ({ ...m, error: 'Interrompido.' }));
      else {
        if (err?.code === 'not_configured') setNotConfigured(err.message);
        patch((m) => ({ ...m, error: err?.message || 'Algo deu errado.' }));
      }
    }
    setBusy(false);
  }, [agent.key, busy, convId, loadConvs, onChanged]);

  useEffect(() => { if (seed?.q && seeded.current !== seed.n) { seeded.current = seed.n; send(seed.q); } }, [seed?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="fc-tile flex min-h-[560px] flex-col !p-0">
      <header className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: 'var(--fc-border)' }}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: agent.color }}><Bot size={19} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{agent.name}</p>
          <p className="truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{agent.objective}</p>
        </div>
        <button type="button" onClick={() => setHistoryOpen(true)} aria-label="Conversas anteriores" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><History size={18} /></button>
        <button type="button" onClick={() => { setMsgs([]); setConvId(null); }} aria-label="Nova conversa" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><SquarePen size={18} /></button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {notConfigured && (
          <p className="mb-3 rounded-xl px-3 py-2.5 text-[13px] font-medium" style={{ background: TONES.warn.bg, color: TONES.warn.fg }}>
            {notConfigured} Enquanto isso, a central de comando, o financeiro e as metas funcionam normalmente (sem IA).
          </p>
        )}
        {!msgs.length ? (
          <div className="mx-auto grid max-w-lg gap-4 py-6 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: 'var(--fc-primary-lt)', color: 'var(--fc-primary)' }}><Sparkles size={24} /></span>
            <div>
              <p className="text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{agent.key === 'ceo' ? 'Pergunte qualquer coisa sobre o FestCore' : `Fale com ${agent.name}`}</p>
              <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{agent.role}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {(SUGGESTIONS[agent.key] ?? []).map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="min-h-[40px] rounded-full px-3.5 py-2 text-left text-[13px] font-semibold transition hover:brightness-95" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}>{s}</button>
              ))}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-[12px]" style={{ color: 'var(--fc-text-300)' }}><ShieldCheck size={13} /> Pode analisar, planejar e criar tarefas. Gastos, anúncios e mensagens só com a sua aprovação.</p>
          </div>
        ) : (
          <ul className="grid gap-4">
            {msgs.map((m) => m.role === 'user' ? (
              <li key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[15px]" style={{ background: 'var(--fc-text-900)', color: 'var(--fc-surface)' }}>{m.content}</li>
            ) : (
              <li key={m.id} className="grid max-w-[95%] gap-2">
                {!!m.steps?.length && (
                  <details className="rounded-xl px-3 py-2 text-[12.5px]" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-500)' }} open={busy && !m.content}>
                    <summary className="cursor-pointer font-semibold">{busy && !m.content ? <><Loader2 size={12} className="mr-1 inline animate-spin" />{m.steps[m.steps.length - 1]}</> : `O que foi consultado (${m.steps.length})`}</summary>
                    <ul className="mt-1.5 grid gap-1">{m.steps.map((s, i) => <li key={i} className="flex gap-1.5"><Check size={12} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-green)' }} />{s}</li>)}</ul>
                  </details>
                )}
                {m.content ? <Rich text={m.content} /> : !m.error && <p className="flex items-center gap-2 text-[14px]" style={{ color: 'var(--fc-text-500)' }}><Loader2 size={15} className="animate-spin" /> Pensando com os dados da empresa…</p>}
                {m.error && <p className="rounded-xl px-3 py-2 text-[13.5px]" style={{ background: TONES.bad.bg, color: TONES.bad.fg }}>{m.error}</p>}
              </li>
            ))}
            <div ref={end} />
          </ul>
        )}
      </div>
      <form className="border-t p-3" style={{ borderColor: 'var(--fc-border)' }} onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <div className="flex items-end gap-2 rounded-2xl p-1.5 pl-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder={`Mensagem para ${agent.name}…`} aria-label="Mensagem"
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }}
                    className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[15px] outline-none" style={{ color: 'var(--fc-text-900)' }} />
          {busy ? (
            <button type="button" onClick={() => abort.current?.abort()} aria-label="Parar" className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: 'var(--fc-text-900)', color: 'var(--fc-surface)' }}><X size={17} /></button>
          ) : (
            <button type="submit" disabled={!text.trim()} aria-label="Enviar" className="grid h-10 w-10 place-items-center rounded-xl text-white disabled:opacity-40" style={{ background: 'var(--fc-primary)' }}><ArrowUp size={18} /></button>
          )}
        </div>
      </form>
      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Conversas anteriores" subtitle={agent.name} icon={<History size={20} />}>
        <ul className="grid gap-1 pb-3">
          {!convs.length && <li className="text-[14px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma conversa ainda.</li>}
          {convs.map((c) => (
            <li key={c.id}><button type="button" onClick={() => openConv(c)} className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left hover:bg-black/[0.04]">
              <span className="truncate text-[14px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>{c.title}</span>
              <span className="shrink-0 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{fmtDay(c.updated_at.slice(0, 10))}</span>
            </button></li>
          ))}
        </ul>
      </Sheet>
    </section>
  );
}

// ───────────── Tarefas ─────────────
const emptyTask = () => ({ id: '', title: '', description: '', agent_key: 'ceo', priority: 'P1', due_date: '', status: 'todo', result: '' });
function Tasks({ agents, onChange }: { agents: Agent[]; onChange: () => void }) {
  const [rows, setRows] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [form, setForm] = useState<ReturnType<typeof emptyTask> | null>(null);
  const load = useCallback(async () => {
    let q = db.from('hq_tasks').select('*').order('priority').order('due_date', { nullsFirst: false }).limit(300);
    if (filter === 'open') q = q.in('status', ['todo', 'doing']); else if (filter === 'done') q = q.in('status', ['done', 'canceled']);
    const { data } = await q; setRows(data ?? []);
  }, [filter]);
  useEffect(() => { load(); }, [load]);
  const name = (k: string | null) => agents.find((a) => a.key === k)?.name ?? 'CEO';
  const setStatus = async (t: Task, status: Task['status']) => {
    await db.from('hq_tasks').update({ status, done_at: status === 'done' ? new Date().toISOString() : null }).eq('id', t.id);
    load(); onChange();
  };
  const save = async () => {
    if (!form?.title.trim()) { toast.error('Dê um título.'); return; }
    const payload = { title: form.title.trim(), description: form.description, agent_key: form.agent_key || null, priority: form.priority, due_date: form.due_date || null, status: form.status, result: form.result || null };
    const { error } = form.id ? await db.from('hq_tasks').update(payload).eq('id', form.id) : await db.from('hq_tasks').insert(payload);
    if (error) toast.error(error.message); else { setForm(null); load(); onChange(); }
  };
  return (
    <section className="fc-tile">
      <SectionHead title="Tarefas" hint="Criadas por você, pelos agentes ou pelo plano de metas." action={<div className="flex gap-2"><PillTabs<"open" | "done" | "all"> value={filter} onChange={setFilter} options={[{ value: "open", label: "Abertas" }, { value: 'done', label: 'Concluídas' }, { value: 'all', label: 'Todas' }]} /><Button onClick={() => setForm(emptyTask())}><Plus size={16} /> Nova</Button></div>} />
      <div className="mt-3">
        {rows == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !rows.length ? <Empty icon={<ListTodo size={22} />} title="Nenhuma tarefa aqui" text="Peça ao CEO Copilot para transformar uma meta em plano, ou crie uma tarefa." /> : (
          <ul className="grid divide-y" style={{ borderColor: 'var(--fc-border)' }}>
            {rows.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-2.5" style={{ borderColor: 'var(--fc-border)' }}>
                <button type="button" onClick={() => setStatus(t, t.status === 'done' ? 'todo' : 'done')} aria-label={t.status === 'done' ? 'Reabrir' : 'Concluir'}
                        className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ border: t.status === 'done' ? 'none' : '2px solid var(--fc-border-md)', background: t.status === 'done' ? 'var(--fc-green)' : 'transparent', color: '#fff' }}>
                  {t.status === 'done' && <Check size={14} strokeWidth={3} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-[14px] font-bold ${t.status === 'done' ? 'line-through opacity-60' : ''}`} style={{ color: 'var(--fc-text-900)' }}>{t.title}</p>
                  <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{name(t.agent_key)}{t.due_date ? ` · até ${fmtDay(t.due_date)}` : ''}{t.source.startsWith('agent:') ? ' · criada por agente' : t.source === 'planner' ? ' · plano de meta' : ''}</p>
                  {t.description && <p className="mt-0.5 line-clamp-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{t.description}</p>}
                </div>
                <Pill tone={t.priority === 'P0' ? 'bad' : t.priority === 'P1' ? 'warn' : 'muted'}>{t.priority}</Pill>
                <button type="button" aria-label="Editar" onClick={() => setForm({ id: t.id, title: t.title, description: t.description, agent_key: t.agent_key ?? '', priority: t.priority, due_date: t.due_date ?? '', status: t.status, result: t.result ?? '' })} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Pencil size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar tarefa' : 'Nova tarefa'} icon={<ListTodo size={20} />} wide
             footer={<div className="flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>Cancelar</Button><Button className="flex-1" onClick={save}>Salvar</Button></div>}>
        {form && (
          <div className="grid gap-3 pb-2">
            <Field label="Título"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
            <Field label="Descrição"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Responsável"><Select value={form.agent_key} onChange={(e) => setForm({ ...form, agent_key: e.target.value })}>{agents.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}</Select></Field>
              <Field label="Prioridade"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{['P0', 'P1', 'P2', 'P3'].map((p) => <option key={p}>{p}</option>)}</Select></Field>
              <Field label="Prazo"><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
              <Field label="Situação"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="todo">A fazer</option><option value="doing">Fazendo</option><option value="done">Concluída</option><option value="canceled">Cancelada</option></Select></Field>
            </div>
            <Field label="Resultado" hint="O que aconteceu depois (aprendizado para os agentes)"><Textarea value={form.result} onChange={(e) => setForm({ ...form, result: e.target.value })} /></Field>
          </div>
        )}
      </Sheet>
    </section>
  );
}

// ───────────── Aprovações ─────────────
function Approvals({ agents, onChange }: { agents: Agent[]; onChange: () => void }) {
  const [rows, setRows] = useState<Approval[] | null>(null);
  const load = useCallback(async () => { const { data } = await db.from('hq_action_requests').select('*').order('created_at', { ascending: false }).limit(100); setRows(data ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (a: Approval, status: 'approved' | 'rejected') => {
    if (status === 'approved' && a.rule_flags?.length && !window.confirm(`Este pedido viola ${a.rule_flags.length} regra(s) de proteção:\n\n- ${a.rule_flags.join('\n- ')}\n\nAprovar mesmo assim? (Nada é executado na Meta por aqui.)`)) return;
    const note = status === 'rejected' ? window.prompt('Motivo (opcional):') ?? '' : '';
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from('hq_action_requests').update({ status, decided_at: new Date().toISOString(), decided_by: u.user?.id, decision_note: note || null }).eq('id', a.id);
    if (error) toast.error(error.message); else { toast.success(status === 'approved' ? 'Aprovado. Nada é enviado sozinho: use o botão para abrir e enviar você mesmo.' : 'Recusado'); load(); onChange(); }
  };
  const name = (k: string | null) => agents.find((x) => x.key === k)?.name ?? 'Agente';
  return (
    <section className="fc-tile">
      <SectionHead title="Fila de aprovação" hint="Tudo o que envolve gasto, anúncio, mensagem para fora, pagamento, exclusão ou mudança financeira para aqui antes." />
      <div className="mt-3">
        {rows == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !rows.length ? <Empty icon={<ClipboardCheck size={22} />} title="Nada aguardando você" text="Quando um agente preparar uma ação sensível, ela aparece aqui para você aprovar ou recusar." /> : (
          <ul className="grid gap-2">
            {rows.map((a) => (
              <li key={a.id} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{a.title}</p>
                    <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{ACTION_LABEL[a.action_type] ?? a.action_type} · {name(a.agent_key)} · {fmtDay(a.created_at.slice(0, 10))}{a.estimated_cost != null ? ` · custo estimado ${brlFmt(a.estimated_cost, true)}` : ''}</p>
                  </div>
                  <Pill tone={a.status === 'pending' ? 'warn' : a.status === 'approved' ? 'good' : 'muted'}>{a.status === 'pending' ? 'Aguardando' : a.status === 'approved' ? 'Aprovada' : a.status === 'rejected' ? 'Recusada' : a.status}</Pill>
                </div>
                {a.details && <p className="mt-2 whitespace-pre-line text-[13.5px]" style={{ color: 'var(--fc-text-700)' }}>{a.details}</p>}
                {a.kind && (
                  <div className="mt-2 grid gap-1.5 text-[13px]" style={{ color: 'var(--fc-text-700)' }}>
                    {(a.current_value || a.proposed_value) && <p><b>{MKT_KIND_LABEL[a.kind] ?? a.kind}:</b> {a.current_value ?? '—'} → <b>{a.proposed_value ?? '—'}</b></p>}
                    {a.expected_result && <p><b>Resultado esperado:</b> {a.expected_result}</p>}
                    {a.risks && <p><b>Riscos:</b> {a.risks}</p>}
                    {a.impact && <p><b>Impacto no caixa e no CAC:</b> {a.impact}</p>}
                  </div>
                )}
                {!!a.rule_flags?.length && (
                  <ul className="mt-2 grid gap-1 rounded-xl px-3 py-2 text-[12.5px] font-medium" style={{ background: TONES.bad.bg, color: TONES.bad.fg }}>
                    {a.rule_flags.map((f, i) => <li key={i}>⚠ {f}</li>)}
                  </ul>
                )}
                {a.status === 'approved' && a.action_type === 'send_message' && a.payload?.text && (() => {
                  const href = a.payload.channel === 'email' ? (a.payload.to ? `mailto:${a.payload.to}?subject=${encodeURIComponent(a.payload.subject || 'FestCore')}&body=${encodeURIComponent(a.payload.text)}` : null) : waLink(a.payload.to, a.payload.text);
                  return href ? <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-white" style={{ background: '#25D366' }}>Abrir {a.payload.channel === 'email' ? 'e-mail' : 'WhatsApp'} com a mensagem (você envia)</a>
                    : <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Sem contato público cadastrado: copie o texto acima.</p>;
                })()}
                {a.decision_note && <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Nota: {a.decision_note}</p>}
                {a.status === 'pending' && (
                  <div className="mt-3 flex gap-2">
                    <Button variant="ghost" onClick={() => decide(a, 'rejected')}><X size={15} /> Recusar</Button>
                    <Button variant="dark" onClick={() => decide(a, 'approved')}><CheckCircle2 size={15} /> Aprovar</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ───────────── Memória ─────────────
function MemoryView() {
  const [rows, setRows] = useState<Memory[] | null>(null);
  const [form, setForm] = useState<{ id: string; kind: string; title: string; content: string } | null>(null);
  const load = useCallback(async () => { const { data } = await db.from('hq_memory').select('*').eq('is_active', true).order('updated_at', { ascending: false }); setRows(data ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!form?.title.trim()) return;
    const payload = { kind: form.kind, title: form.title.trim(), content: form.content, decided_at: form.kind === 'decision' ? todayBR() : null };
    const { error } = form.id ? await db.from('hq_memory').update(payload).eq('id', form.id) : await db.from('hq_memory').insert(payload);
    if (error) toast.error(error.message); else { setForm(null); load(); }
  };
  const archive = async (m: Memory) => { if (!window.confirm(`Arquivar "${m.title}"? Os agentes deixam de considerar.`)) return; await db.from('hq_memory').update({ is_active: false }).eq('id', m.id); load(); };
  return (
    <section className="fc-tile">
      <SectionHead title="Memória da empresa" hint="Os agentes leem tudo isto antes de recomendar. Corrija o que estiver desatualizado." action={<Button onClick={() => setForm({ id: '', kind: 'decision', title: '', content: '' })}><Plus size={16} /> Adicionar</Button>} />
      <div className="mt-3">
        {rows == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !rows.length ? <Empty icon={<Brain size={22} />} title="Memória vazia" text="Registre objetivos, decisões e aprendizados." /> : (
          <ul className="grid gap-2 md:grid-cols-2">
            {rows.map((m) => (
              <li key={m.id} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><Pill tone={m.kind === 'fact' ? 'warn' : m.kind === 'problem' ? 'bad' : 'info'}>{MEM_LABEL[m.kind] ?? m.kind}</Pill><p className="mt-1.5 text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{m.title}</p></div>
                  <div className="flex shrink-0">
                    <button type="button" aria-label="Editar" onClick={() => setForm({ id: m.id, kind: m.kind, title: m.title, content: m.content })} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Pencil size={15} /></button>
                    <button type="button" aria-label="Arquivar" onClick={() => archive(m)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><Trash2 size={15} /></button>
                  </div>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>{m.content}</p>
                <p className="mt-1.5 text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}>{m.source.startsWith('agent:') ? 'Registrado por agente' : 'Registrado por você'} · {fmtDay(m.updated_at.slice(0, 10))}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Corrigir memória' : 'Nova memória'} icon={<Brain size={20} />} wide
             footer={<div className="flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>Cancelar</Button><Button className="flex-1" onClick={save}>Salvar</Button></div>}>
        {form && (
          <div className="grid gap-3 pb-2">
            <Field label="Tipo"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{Object.entries(MEM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Título"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Conteúdo" hint="Estimativas: escreva que são estimativas e a fonte."><Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="min-h-[140px]" /></Field>
          </div>
        )}
      </Sheet>
    </section>
  );
}

// ───────────── Custos e limites da IA ─────────────
const AI_MODELS = ['gpt-6-luna', 'gpt-6-sol'];
function Costs({ agents }: { agents: Agent[] }) {
  const [usage, setUsage] = useState<{ agent_key: string | null; cost_usd: number; input_tokens: number; output_tokens: number; created_at: string; purpose: string }[]>([]);
  const [budget, setBudget] = useState('2');
  const [model, setModel] = useState(AI_MODELS[0]);
  const [rate, setRate] = useState(5.5);
  useEffect(() => {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    Promise.all([
      db.from('hq_ai_usage').select('agent_key, cost_usd, input_tokens, output_tokens, created_at, purpose').gte('created_at', since).limit(5000),
      db.from('hq_settings').select('key, value').in('key', ['ai_daily_budget_usd', 'ai_model', 'usd_brl']),
    ]).then(([u, s]: any[]) => {
      setUsage(u.data ?? []);
      const st = Object.fromEntries((s.data ?? []).map((r: any) => [r.key, r.value]));
      if (st.ai_daily_budget_usd?.amount != null) setBudget(String(st.ai_daily_budget_usd.amount));
      // Modelo antigo salvo: as funções já usam o padrão no lugar dele.
      if (AI_MODELS.includes(st.ai_model?.model)) setModel(st.ai_model.model);
      if (st.usd_brl?.rate) setRate(Number(st.usd_brl.rate));
    });
  }, []);
  const save = async () => {
    const b = Number(budget.replace(',', '.'));
    const [r1, r2] = await Promise.all([
      db.from('hq_settings').update({ value: { amount: Number.isNaN(b) ? 2 : b } }).eq('key', 'ai_daily_budget_usd'),
      db.from('hq_settings').update({ value: { model } }).eq('key', 'ai_model'),
    ]);
    if (r1.error || r2.error) toast.error((r1.error || r2.error).message); else toast.success('Limites salvos');
  };
  const last24 = usage.filter((u) => Date.now() - Date.parse(u.created_at) < 864e5).reduce((s, u) => s + Number(u.cost_usd), 0);
  const total = usage.reduce((s, u) => s + Number(u.cost_usd), 0);
  const byAgent = agents.map((a) => {
    const rows = usage.filter((u) => u.agent_key === a.key);
    return { a, cost: rows.reduce((s, u) => s + Number(u.cost_usd), 0), calls: rows.length, tokens: rows.reduce((s, u) => s + u.input_tokens + u.output_tokens, 0) };
  }).filter((x) => x.calls);
  const usd = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="fc-tile">
        <SectionHead title="Consumo dos agentes (30 dias)" hint="Cada chamada registra o agente, os tokens e o custo." />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl p-3" style={{ background: 'var(--fc-bg)' }}><p className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Últimas 24 h</p><p className="fc-num text-[1.3rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{usd(last24)}</p><p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>≈ {brlFmt(last24 * rate, true)}</p></div>
          <div className="rounded-2xl p-3" style={{ background: 'var(--fc-bg)' }}><p className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>30 dias</p><p className="fc-num text-[1.3rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{usd(total)}</p><p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>≈ {brlFmt(total * rate, true)} · {usage.length} chamadas</p></div>
        </div>
        <ul className="mt-3 grid gap-1.5">
          {!byAgent.length && <li className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhum consumo registrado ainda.</li>}
          {byAgent.map(({ a, cost, calls, tokens }) => (
            <li key={a.key} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--fc-bg)' }}>
              <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color }} /><span className="truncate text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>{a.name}</span></span>
              <span className="text-[12.5px] fc-num" style={{ color: 'var(--fc-text-500)' }}>{calls} chamadas · {tokens.toLocaleString('pt-BR')} tokens · <b style={{ color: 'var(--fc-text-900)' }}>{usd(cost)}</b></span>
            </li>
          ))}
        </ul>
      </section>
      <section className="fc-tile">
        <SectionHead title="Limites" hint="Ao passar do limite diário, os agentes param até o dia seguinte." />
        <div className="mt-3 grid gap-3">
          <Field label="Limite diário (US$)" hint={`≈ ${brlFmt(Number(budget.replace(',', '.')) * rate, true)} por dia · 0 = sem limite`}><Input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
          <Field label="Modelo de IA" hint="gpt-6-luna é o mais barato; gpt-6-sol é mais forte e 20× mais caro."><Select value={model} onChange={(e) => setModel(e.target.value)}>{AI_MODELS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Button variant="dark" onClick={save}><Coins size={16} /> Salvar limites</Button>
        </div>
      </section>
    </div>
  );
}

// ───────────── Conteúdo e produto (rascunhos dos agentes; nada é publicado daqui) ─────────────
type Content = { id: string; kind: string; channel: string | null; title: string; hook: string | null; body: string | null; cta: string | null; audience: string | null; objective: string | null; hypothesis: string | null; campaign_ref: string | null; scheduled_for: string | null; status: 'rascunho' | 'aprovado' | 'publicado' | 'descartado'; created_at: string };
type Backlog = { id: string; title: string; problem: string | null; evidence: string | null; impact: number; reach: number; effort: number; confidence: string; score: number; status: 'ideia' | 'priorizado' | 'em_andamento' | 'feito' | 'descartado' };
const KIND_CONTENT: Record<string, string> = { roteiro_video: 'Roteiro de vídeo', anuncio: 'Anúncio', post: 'Post', gancho: 'Gancho', email: 'E-mail', pauta: 'Pauta' };
const STATUS_CONTENT: Record<Content['status'], string> = { rascunho: 'Rascunho', aprovado: 'Aprovado', publicado: 'Publicado (por você)', descartado: 'Descartado' };
const STATUS_BACKLOG: Record<Backlog['status'], string> = { ideia: 'Ideia', priorizado: 'Priorizado', em_andamento: 'Em andamento', feito: 'Feito', descartado: 'Descartado' };

function Library() {
  const [part, setPart] = useState<'content' | 'backlog'>('content');
  const [content, setContent] = useState<Content[] | null>(null);
  const [backlog, setBacklog] = useState<Backlog[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [c, b] = await Promise.all([
      db.from('hq_content_items').select('*').order('created_at', { ascending: false }).limit(200),
      db.from('hq_product_backlog').select('*').order('score', { ascending: false }).limit(200),
    ]);
    setContent(c.data ?? []); setBacklog(b.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const setC = async (id: string, status: Content['status']) => { const { error } = await db.from('hq_content_items').update({ status, updated_at: new Date().toISOString() }).eq('id', id); if (error) toast.error(error.message); else load(); };
  const setB = async (id: string, status: Backlog['status']) => { const { error } = await db.from('hq_product_backlog').update({ status, updated_at: new Date().toISOString() }).eq('id', id); if (error) toast.error(error.message); else load(); };
  return (
    <section className="fc-tile">
      <SectionHead title="Conteúdo e produto" hint="Tudo aqui foi escrito pelos agentes como rascunho ou sugestão. Nada é publicado nem alterado no produto sem você." action={<PillTabs<'content' | 'backlog'> value={part} onChange={setPart} options={[{ value: 'content', label: `Conteúdo${content?.length ? ` (${content.length})` : ''}` }, { value: 'backlog', label: `Backlog do produto${backlog?.length ? ` (${backlog.length})` : ''}` }]} />} />
      <div className="mt-3">
        {part === 'content' && (content == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !content.length ? <Empty icon={<Sparkles size={22} />} title="Nenhum conteúdo ainda" text="Peça ao Diretor de conteúdo roteiros, ganchos ou uma pauta; eles aparecem aqui como rascunho." /> : (
          <ul className="grid gap-2">
            {content.map((c) => (
              <li key={c.id} className="rounded-2xl p-3" style={{ background: 'var(--fc-surface-2, rgba(0,0,0,.04))' }}>
                <button type="button" className="flex w-full flex-wrap items-center gap-2 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <span className="min-w-0 flex-1 text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{c.title}</span>
                  <Pill tone="muted">{KIND_CONTENT[c.kind] ?? c.kind}</Pill>
                  <Pill tone={c.status === 'aprovado' ? 'good' : c.status === 'descartado' ? 'bad' : c.status === 'publicado' ? 'info' : 'warn'}>{STATUS_CONTENT[c.status]}</Pill>
                </button>
                {open === c.id && (
                  <div className="mt-2 grid gap-1.5 text-[13.5px]" style={{ color: 'var(--fc-text-700, inherit)' }}>
                    {c.channel && <p><b>Canal:</b> {c.channel}{c.campaign_ref ? ` · campanha: ${c.campaign_ref}` : ''}{c.scheduled_for ? ` · previsto para ${fmtDay(c.scheduled_for)}` : ''}</p>}
                    {c.hook && <p><b>Gancho:</b> {c.hook}</p>}
                    {c.body && <p className="whitespace-pre-wrap">{c.body}</p>}
                    {c.cta && <p><b>Chamada:</b> {c.cta}</p>}
                    {c.audience && <p><b>Público:</b> {c.audience}</p>}
                    {c.objective && <p><b>Objetivo:</b> {c.objective}</p>}
                    {c.hypothesis && <p><b>Hipótese a testar:</b> {c.hypothesis}</p>}
                    <div className="mt-1 flex flex-wrap gap-2">
                      {c.status === 'rascunho' && <Button onClick={() => setC(c.id, 'aprovado')}><Check size={15} /> Aprovar</Button>}
                      {c.status === 'aprovado' && <Button variant="ghost" onClick={() => setC(c.id, 'publicado')}>Marcar como publicado por mim</Button>}
                      {c.status !== 'descartado' && <Button variant="ghost" onClick={() => setC(c.id, 'descartado')}>Descartar</Button>}
                      {c.status === 'descartado' && <Button variant="ghost" onClick={() => setC(c.id, 'rascunho')}>Voltar para rascunho</Button>}
                    </div>
                    {c.status === 'aprovado' && <p className="text-[12px] opacity-70">Aprovar não publica nada: a publicação em redes e anúncios continua sendo feita por você.</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}
        {part === 'backlog' && (backlog == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !backlog.length ? <Empty icon={<ClipboardCheck size={22} />} title="Backlog vazio" text="Peça ao Consultor de produto para analisar o uso real e propor melhorias; elas entram aqui com pontuação." /> : (
          <ul className="grid gap-2">
            {backlog.map((b) => (
              <li key={b.id} className="rounded-2xl p-3" style={{ background: 'var(--fc-surface-2, rgba(0,0,0,.04))' }}>
                <button type="button" className="flex w-full flex-wrap items-center gap-2 text-left" onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
                  <span className="min-w-0 flex-1 text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{b.title}</span>
                  <Pill tone="muted">Pontuação {Number(b.score).toLocaleString('pt-BR')}</Pill>
                  <Pill tone={b.status === 'feito' ? 'good' : b.status === 'descartado' ? 'bad' : b.status === 'em_andamento' ? 'info' : 'warn'}>{STATUS_BACKLOG[b.status]}</Pill>
                </button>
                {open === b.id && (
                  <div className="mt-2 grid gap-1.5 text-[13.5px]">
                    {b.problem && <p><b>Problema:</b> {b.problem}</p>}
                    {b.evidence && <p><b>Evidência:</b> {b.evidence}</p>}
                    <p><b>Impacto</b> {b.impact} · <b>alcance</b> {b.reach} · <b>esforço</b> {b.effort} · <b>confiança</b> {b.confidence}</p>
                    <Select value={b.status} onChange={(e) => setB(b.id, e.target.value as Backlog['status'])} aria-label="Situação do item" className="max-w-[240px]">
                      {(Object.keys(STATUS_BACKLOG) as Backlog['status'][]).map((k) => <option key={k} value={k}>{STATUS_BACKLOG[k]}</option>)}
                    </Select>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
