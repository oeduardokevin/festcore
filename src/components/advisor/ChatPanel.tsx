// Conversa com o consultor (Etapa I). Porte do ChatPage do Finora com o visual e os dados do FestCore.
// `overlay` vive dentro da janela que nasce da barra "Pergunte ao consultor".
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, BarChart3, ChevronDown, ChevronRight, History, List, Sparkles, Square, SquarePen, Trash2, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTenant } from '@/contexts/TenantContext';
import { Money, brl, useValuesHidden } from '@/components/kit/finora';
import { Sheet } from '@/components/kit/Sheet';
import { advisorSuggestions, streamAdvisor, type AdvisorCard } from '@/lib/advisor';

type Message = { id: string; role: 'user' | 'assistant'; content: string; steps?: string[]; cards?: AdvisorCard[]; error?: string };
type Conversation = { id: string; title: string; updated: number; messages: Message[] };

const THINKING = ['Conferindo os contratos', 'Somando as entradas', 'Olhando a agenda', 'Fazendo as contas'];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const load = (key: string): Conversation[] => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
const save = (key: string, list: Conversation[]) => { try { localStorage.setItem(key, JSON.stringify(list.slice(0, 30))); } catch { /* sem armazenamento */ } };

/** Markdown mínimo: **negrito**, listas com "-" ou "1." e quebras de linha. */
function Rich({ text }: { text: string }) {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i} className="font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  return (
    <div className="grid gap-3 text-[15.5px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>
      {text.split(/\n{2,}/).map((block, bi) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return (
            <ul key={bi} className="grid gap-1.5 pl-1">
              {lines.map((l, i) => (
                <li key={i} className="flex gap-2"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--fc-primary)' }} /><span>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ''))}</span></li>
              ))}
            </ul>
          );
        }
        return <p key={bi}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l.replace(/^#+\s*/, ''))}</Fragment>)}</p>;
      })}
    </div>
  );
}

function CardView({ card, onOpen }: { card: AdvisorCard; onOpen: (to: string) => void }) {
  const [open, setOpen] = useState(true);
  const hidden = useValuesHidden();
  const Icon = card.kind === 'bars' ? BarChart3 : card.kind === 'list' ? List : Sparkles;
  const isPercent = card.kind === 'stat' && /%|\(%\)/.test(`${card.title} ${card.sub ?? ''}`) && card.value <= 100;
  let body: ReactNode = null;

  if (card.kind === 'stat') {
    body = (
      <div>
        {isPercent
          ? <span className="text-[32px] font-extrabold tracking-tight fc-num" style={{ color: 'var(--fc-text-900)' }}>{card.value}%</span>
          : <Money value={card.value} cents className="text-[32px] font-extrabold tracking-tight" tone="auto" />}
        {card.sub && <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{card.sub.replace(' (%)', '')}</p>}
      </div>
    );
  }
  if (card.kind === 'list') {
    const max = Math.max(1, ...card.items.map((x) => Math.abs(x.value)));
    body = card.items.length ? (
      <ul className="grid gap-2.5">
        {card.items.map((item, i) => {
          const row = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-semibold" style={{ color: 'var(--fc-text-900)' }}>{item.label}</span>
                <Money value={item.value} cents className="shrink-0 font-extrabold" />
              </div>
              <div className="fc-track mt-1 !h-1.5"><i style={{ width: `${(Math.abs(item.value) / max) * 100}%`, background: 'var(--fc-primary)' }} /></div>
              {item.sub && <small className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{item.sub}</small>}
            </>
          );
          return (
            <li key={i} className="fc-rise" style={{ ['--i' as string]: i }}>
              {item.to ? <button type="button" onClick={() => onOpen(item.to!)} className="-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1 text-left transition hover:bg-black/[0.03]">{row}</button> : row}
            </li>
          );
        })}
        {card.total !== undefined && (
          <li className="flex justify-between border-t pt-2 text-[14px]" style={{ borderColor: 'var(--fc-line)' }}>
            <span style={{ color: 'var(--fc-text-500)' }}>Total</span><Money value={card.total} cents className="font-extrabold" />
          </li>
        )}
      </ul>
    ) : <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Sem dados para este período.</p>;
  }
  if (card.kind === 'bars') {
    const max = Math.max(1, ...card.series.flatMap((s) => s.values));
    const empty = card.series.every((s) => s.values.every((v) => !v));
    const pct = /%/.test(card.title);
    const colors = ['var(--fc-primary)', 'var(--fc-expense)'];
    body = empty ? <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Ainda não há dados suficientes.</p> : (
      <div>
        <div className="flex h-36 items-end gap-2">
          {card.labels.map((label, i) => (
            <div key={label + i} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex h-28 w-full items-end justify-center gap-1">
                {card.series.map((s, k) => (
                  <span key={s.label} title={`${s.label}: ${hidden && !pct ? '•••' : pct ? `${s.values[i]}%` : brl(s.values[i])}`}
                        className="fc-grow-y block w-2.5 rounded-full sm:w-3.5" style={{ height: `${Math.max(4, (s.values[i] / max) * 100)}%`, background: colors[k] ?? colors[0], opacity: k ? 0.8 : 1, ['--i' as string]: i }} />
                ))}
              </div>
              <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--fc-text-500)' }}>{label}</span>
            </div>
          ))}
        </div>
        {card.series.length > 1 && (
          <div className="mt-3 flex gap-4 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
            {card.series.map((s, k) => <span key={s.label} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: colors[k] ?? colors[0] }} />{s.label}</span>)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fc-rise rounded-3xl border" style={{ borderColor: 'var(--fc-line)', background: 'var(--fc-surface)' }}>
      <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon size={18} style={{ color: 'var(--fc-text-500)' }} />
        <span className="flex-1 text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{card.title}</span>
        <ChevronDown size={18} className={`transition ${open ? 'rotate-180' : ''}`} style={{ color: 'var(--fc-text-500)' }} />
      </button>
      {open && (
        <div className="px-4 pb-4">
          {body}
          {card.to && (
            <button type="button" onClick={() => onOpen(card.to!)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold" style={{ color: 'var(--fc-primary)' }}>
              Abrir no FestCore <ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-3 rounded-3xl border p-4" style={{ borderColor: 'var(--fc-line)' }} aria-hidden>
      <div className="flex items-center gap-3"><span className="fc-skel h-6 w-6" /><span className="fc-skel h-4 w-40" /></div>
      <div className="flex h-28 items-end justify-center gap-2">{[45, 30, 70, 55, 90, 65].map((h, i) => <span key={i} className="fc-skel w-7" style={{ height: `${h}%` }} />)}</div>
      <span className="fc-skel h-8 w-full" />
    </div>
  );
}

export function ChatPanel({ variant = 'page', onClose, autoFocus = false }: { variant?: 'page' | 'overlay'; onClose?: () => void; autoFocus?: boolean }) {
  const overlay = variant === 'overlay';
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tenant } = useTenant();
  const slug = (tenant as any)?.slug || localStorage.getItem('tenant_slug') || '';
  const storeKey = `festcore:advisor:${tenant?.id ?? 'x'}:${user?.id ?? 'anon'}`;
  const [conversations, setConversations] = useState<Conversation[]>(() => load(storeKey));
  const [current, setCurrent] = useState<Conversation>(() => ({ id: uid(), title: 'Nova conversa', updated: Date.now(), messages: [] }));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(false);
  const [phrase, setPhrase] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const suggestions = useMemo(() => advisorSuggestions(), []);

  useEffect(() => { setConversations(load(storeKey)); }, [storeKey]);
  useLayoutEffect(() => { if (autoFocus) field.current?.focus({ preventScroll: true }); }, [autoFocus]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [current.messages]);
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setPhrase((p) => (p + 1) % THINKING.length), 1800);
    return () => window.clearInterval(id);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const openPath = (to: string) => { onClose?.(); navigate(`/${slug}${to}`); };
  const persist = (c: Conversation) => {
    if (!c.messages.length) return;
    setConversations((list) => { const next = [c, ...list.filter((x) => x.id !== c.id)]; save(storeKey, next); return next; });
  };

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setInput('');
    if (field.current) field.current.style.height = 'auto';
    const userMsg: Message = { id: uid(), role: 'user', content: question };
    const reply: Message = { id: uid(), role: 'assistant', content: '', steps: [], cards: [] };
    const base = { ...current, title: current.messages.length ? current.title : question.slice(0, 60), messages: [...current.messages, userMsg, reply] };
    setCurrent(base);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    const patch = (fn: (m: Message) => Message) => setCurrent((c) => ({ ...c, updated: Date.now(), messages: c.messages.map((m) => (m.id === reply.id ? fn(m) : m)) }));
    try {
      await streamAdvisor(
        base.messages.filter((m) => m.id !== reply.id && !m.error).map((m) => ({ role: m.role, content: m.content })),
        tenant?.id,
        (e) => {
          if (e.t === 'step') patch((m) => ({ ...m, steps: [...(m.steps ?? []), e.text] }));
          if (e.t === 'card') patch((m) => ({ ...m, cards: [...(m.cards ?? []), e.card] }));
          if (e.t === 'delta') patch((m) => ({ ...m, content: m.content + e.text }));
          if (e.t === 'error') patch((m) => ({ ...m, error: e.text }));
        },
        controller.signal,
      );
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) patch((m) => ({ ...m, error: err instanceof Error ? err.message : 'Erro' }));
      else patch((m) => ({ ...m, content: m.content || 'Resposta interrompida.' }));
    } finally {
      setBusy(false);
      abort.current = null;
      setCurrent((c) => { persist(c); return c; });
    }
  }

  const newChat = () => { abort.current?.abort(); setCurrent({ id: uid(), title: 'Nova conversa', updated: Date.now(), messages: [] }); field.current?.focus(); };
  const last = current.messages[current.messages.length - 1];
  const waiting = busy && last?.role === 'assistant' && !last.content;
  const empty = !current.messages.length;
  const sorted = useMemo(() => [...conversations].sort((a, b) => b.updated - a.updated), [conversations]);
  const iconBtn = 'grid h-11 w-11 place-items-center rounded-full transition hover:bg-black/[0.05]';

  return (
    <div className={overlay ? 'flex h-full min-h-0 flex-col' : 'flex min-h-[calc(100dvh-10rem)] flex-col'} style={{ color: 'var(--fc-text-900)' }}>
      <header className={overlay ? 'fc-chat-top shrink-0' : 'shrink-0'}>
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-2">
          {overlay ? (
            <button type="button" className={iconBtn} onClick={onClose} aria-label="Fechar" style={{ color: 'var(--fc-text-700)' }}><X size={23} /></button>
          ) : (
            <h1 className="px-2 text-[22px] font-extrabold tracking-tight">Consultor com IA</h1>
          )}
          <div className="flex items-center gap-1" style={{ color: 'var(--fc-text-700)' }}>
            <button type="button" className={iconBtn} onClick={newChat} aria-label="Nova conversa"><SquarePen size={20} /></button>
            <button type="button" className={iconBtn} onClick={() => setHistory(true)} aria-label="Conversas anteriores"><History size={21} /></button>
          </div>
        </div>
      </header>

      <main className={overlay ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : 'flex-1'}>
        <div className="mx-auto w-full max-w-3xl px-4 pb-6">
          {empty ? (
            <div className={`grid gap-6 text-center ${overlay ? 'pt-[6vh] lg:pt-[7vh]' : 'pt-[6vh]'}`}>
              <span className="fc-rise mx-auto grid h-16 w-16 place-items-center rounded-[1.4rem] text-white" style={{ background: 'var(--fc-primary)', boxShadow: '0 0 48px -8px var(--fc-primary)' }}><Sparkles size={28} /></span>
              <div className="fc-rise" style={{ ['--i' as string]: 1 }}>
                <h2 className="text-[24px] font-extrabold tracking-tight">Pergunte sobre o seu espaço</h2>
                <p className="mt-1 text-[14.5px]" style={{ color: 'var(--fc-text-500)' }}>Eu leio contratos, pagamentos, despesas, agenda e visitas para responder com os números reais.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {suggestions.map((s, i) => (
                  <button key={s} type="button" className="fc-tile fc-tile-link fc-rise !py-3.5 text-left text-[15px] font-semibold" style={{ ['--i' as string]: 2 + i }} onClick={() => void send(s)}>{s}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid gap-6 pt-3" aria-live="polite">
              {current.messages.map((m) => (m.role === 'user' ? (
                <div key={m.id} className="fc-rise ml-auto max-w-[85%] rounded-[1.6rem] rounded-br-lg px-5 py-3 text-[15.5px]" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, var(--fc-surface))' }}>{m.content}</div>
              ) : (
                <div key={m.id} className="grid gap-3">
                  {m.steps?.map((step, i) => <p key={i} className={`fc-rise text-[14px] ${i === 0 ? '' : 'font-semibold'}`} style={{ color: i === 0 ? 'var(--fc-text-500)' : 'var(--fc-text-700)' }}>{step}</p>)}
                  {m.cards?.map((card, i) => <CardView key={i} card={card} onOpen={openPath} />)}
                  {m.content && <Rich text={m.content} />}
                  {m.error && <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: '#FEF3F2', color: '#B42318' }}>{m.error}</p>}
                </div>
              )))}
              {waiting && (
                <div className="grid gap-4">
                  {!last?.cards?.length && (last?.steps?.length ?? 0) > 1 && <Skeleton />}
                  <p className="fc-shimmer-text flex items-center gap-2 font-semibold"><Sparkles size={16} className="animate-pulse" />{THINKING[phrase]}</p>
                </div>
              )}
              <div ref={bottom} />
            </div>
          )}
        </div>
      </main>

      <form className={overlay ? 'fc-chat-bottom shrink-0 pt-2' : 'sticky bottom-[calc(var(--mobile-bottom-h,0px)+var(--safe-bottom,0px)+8px)] z-10 shrink-0 pb-2 pt-4 md:bottom-4'}
            style={overlay ? undefined : { background: 'linear-gradient(to top, var(--fc-bg) 60%, transparent)' }}
            onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <div className="mx-auto flex max-w-3xl items-end gap-2 px-3">
          <div className="fc-chat-composer flex min-h-14 flex-1 items-end rounded-[1.75rem] border pl-5 pr-1.5 shadow-lg" style={{ borderColor: 'var(--fc-line)', background: 'var(--fc-surface)' }}>
            <textarea ref={field} rows={1} value={input} aria-label="Mensagem para o consultor"
                      onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`; }}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                      placeholder="Pergunte ao consultor" className="max-h-36 min-w-0 flex-1 resize-none bg-transparent py-4 text-[16px] outline-none placeholder:text-[var(--fc-text-300)]" />
            {busy ? (
              <button type="button" className="mb-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: '#FEF3F2', color: '#D92D20' }} onClick={() => abort.current?.abort()} aria-label="Parar resposta"><Square size={15} fill="currentColor" /></button>
            ) : (
              <button className="mb-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white transition active:scale-90 disabled:opacity-30" style={{ background: 'var(--fc-primary)' }} disabled={!input.trim()} aria-label="Enviar"><ArrowUp size={20} strokeWidth={2.6} /></button>
            )}
          </div>
        </div>
        <p className="mx-auto mt-1.5 max-w-3xl px-4 text-center text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}>O consultor pode errar. Confira os valores importantes nas telas do FestCore.</p>
      </form>

      <Sheet open={history} onClose={() => setHistory(false)} title="Conversas" subtitle="Ficam salvas neste aparelho" icon={<History size={22} />}>
        {sorted.length ? (
          <ul className="grid gap-1 pb-3">
            {sorted.map((c) => (
              <li key={c.id} className="flex items-center gap-1">
                <button type="button" onClick={() => { setCurrent(c); setHistory(false); }}
                        className="min-w-0 flex-1 rounded-2xl px-3 py-3 text-left transition hover:bg-black/[0.04]" style={c.id === current.id ? { background: 'rgba(16,24,40,.05)' } : undefined}>
                  <strong className="block truncate text-[14px]" style={{ color: 'var(--fc-text-900)' }}>{c.title}</strong>
                  <small className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{new Date(c.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
                </button>
                <button type="button" className={iconBtn} style={{ color: 'var(--fc-text-500)' }} aria-label="Apagar conversa"
                        onClick={() => setConversations((list) => { const next = list.filter((x) => x.id !== c.id); save(storeKey, next); return next; })}>
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-[14px]" style={{ color: 'var(--fc-text-500)' }}>Suas conversas aparecem aqui.</p>}
      </Sheet>
    </div>
  );
}

export default ChatPanel;
