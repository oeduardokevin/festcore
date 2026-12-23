// Atendimento com IA no site público do espaço: botão no topo abre o chat.
// A IA conhece os dados do espaço (valores, dias, horários, regras, o que inclui) e ensina a usar o site.
// Quando não sabe, mostra o botão para falar no WhatsApp do espaço. "Encerrar atendimento" limpa a conversa.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarCheck, Loader2, MessageCircle, Send, Sparkles, X, MapPin } from "lucide-react";
import { track } from "@/lib/track";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

type Msg = { role: "user" | "assistant"; content: string; go?: string | null; unsure?: boolean };

const SUGGESTIONS = ["Quais são os valores?", "O que está incluso?", "Como faço para reservar?", "Quais são as regras do espaço?"];

export function SiteChatButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
            className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-bold shadow-sm transition hover:-translate-y-px sm:px-3.5"
            style={{ borderColor: "color-mix(in oklab, var(--sp) 30%, transparent)", background: "color-mix(in oklab, var(--sp) 8%, white)", color: "var(--sp)" }}
            aria-haspopup="dialog">
      <Sparkles className="h-4 w-4" /> <span className="hidden sm:inline">Tire suas dúvidas</span><span className="sm:hidden">Dúvidas</span>
    </button>
  );
}

export function SiteChat({ open, onClose, slug, name, logo, whatsapp, onAgenda, onVisit, endpoint = "site-chat", greeting, suggestions = SUGGESTIONS, note, waText, unsureText, renderAction }: {
  open: boolean; onClose: () => void; slug: string; name: string; logo: string | null; whatsapp: string;
  onAgenda?: () => void; onVisit?: () => void;
  /** Para reaproveitar o chat fora do site do espaço (ex.: apresentação do FestCore). */
  endpoint?: string; greeting?: ReactNode; suggestions?: string[]; note?: string; waText?: string; unsureText?: string;
  /** Botões de ação próprios para outros valores de "go". */
  renderAction?: (go: string, close: () => void) => ReactNode;
}) {
  const key = `festcore:site-chat:${slug}`;
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) : []; } catch { return []; }
  });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [ended, setEnded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(msgs.slice(-30))); } catch { /* sem armazenamento */ } }, [msgs, key]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduce ? "auto" : "smooth" }); }, [msgs, sending, reduce]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => inputRef.current?.focus(), 250);
    return () => { window.removeEventListener("keydown", onKey); window.clearTimeout(t); };
  }, [open, onClose]);

  const waHref = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(waText || `Olá! Estava tirando dúvidas no site do ${name} e queria falar com vocês.`)}` : "";

  const send = async (raw?: string) => {
    const q = (raw ?? text).trim();
    if (!q || sending) return;
    setEnded(false);
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next); setText(""); setSending(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
        body: JSON.stringify({ slug, messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await res.json().catch(() => ({}));
      const reply = data.reply || data.error || "Não consegui responder agora.";
      setMsgs((m) => [...m, { role: "assistant", content: reply, go: data.go ?? (data.error ? "whatsapp" : null), unsure: data.unsure ?? !!data.error }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "Sem conexão agora. Tente de novo ou fale com o espaço pelo WhatsApp.", go: "whatsapp", unsure: true }]);
    } finally {
      setSending(false);
    }
  };

  const endChat = () => {
    setMsgs([]); setText(""); setEnded(true);
    try { sessionStorage.removeItem(key); } catch { /* sem armazenamento */ }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-end sm:justify-end sm:bg-black/20 sm:p-6"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={`Atendimento do ${name}`} onClick={(e) => e.stopPropagation()}
                      initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      className="flex h-[min(88vh,680px)] w-full max-w-[420px] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
            {/* Topo */}
            <div className="flex items-center gap-3 px-4 py-3.5" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
              {logo ? <img src={logo} alt="" className="h-10 w-10 rounded-xl bg-white object-cover" /> :
                <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "rgba(255,255,255,.18)" }}><Sparkles className="h-5 w-5" /></span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-extrabold" style={{ fontFamily: "var(--sfont)" }}>{name}</p>
                <p className="flex items-center gap-1.5 text-[12px] opacity-85"><span className="h-2 w-2 rounded-full bg-emerald-300" /> Atendimento automático · responde na hora</p>
              </div>
              <button type="button" onClick={onClose} aria-label="Fechar o chat" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/15"><X className="h-5 w-5" /></button>
            </div>

            {/* Conversa */}
            <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" style={{ background: "color-mix(in oklab, var(--sp) 4%, #fafaf9)" }} aria-live="polite">
              <Bubble role="assistant">
                {ended ? "Atendimento encerrado. Obrigado pelo contato! Se surgir outra dúvida, é só escrever aqui." :
                  (greeting ?? <>Oi! Eu sou o atendimento automático do <b>{name}</b>. Posso tirar dúvidas sobre valores, datas, horários, o que está incluso, regras e como reservar pelo site.</>)}
              </Bubble>
              {msgs.length === 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)}
                            className="rounded-full border bg-white px-3 py-2 text-[13px] font-semibold text-stone-700 transition hover:-translate-y-px"
                            style={{ borderColor: "color-mix(in oklab, var(--sp) 25%, transparent)" }}>{s}</button>
                  ))}
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i}>
                  <Bubble role={m.role}>{m.content}</Bubble>
                  {m.role === "assistant" && (m.go || m.unsure) && (
                    <div className="mt-2 flex flex-wrap gap-2 pl-1">
                      {m.go === "agenda" && onAgenda && <Action icon={CalendarCheck} label="Ver datas livres" onClick={() => { onClose(); onAgenda(); }} />}
                      {m.go === "visita" && onVisit && <Action icon={MapPin} label="Agendar visita" onClick={() => { onClose(); onVisit(); }} />}
                      {m.go && m.go !== "whatsapp" && renderAction?.(m.go, onClose)}
                      {(m.unsure || m.go === "whatsapp") && (waHref ? (
                        <div className="w-full rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                          <p className="text-[13px] text-emerald-900">{unsureText || "Para essa dúvida, o melhor é falar direto com o espaço."}</p>
                          <a href={waHref} target="_blank" rel="noopener noreferrer" onClick={() => track("whatsapp", "chat_ia")}
                             className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-[13.5px] font-bold text-white">
                            <MessageCircle className="h-4 w-4" /> Falar no WhatsApp
                          </a>
                        </div>
                      ) : <p className="text-[12.5px] text-stone-500">Entre em contato direto com o espaço para essa dúvida.</p>)}
                    </div>
                  )}
                </div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-[13px] text-stone-500"><Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--sp)" }} /> Digitando…</div>
              )}
            </div>

            {/* Escrever */}
            <div className="border-t border-black/[0.06] bg-white px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5">
              <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2">
                <label className="sr-only" htmlFor="fc-site-chat-input">Sua dúvida</label>
                <textarea id="fc-site-chat-input" ref={inputRef} value={text} onChange={(e) => setText(e.target.value.slice(0, 600))} rows={1}
                          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                          placeholder="Escreva sua dúvida…"
                          className="max-h-28 min-h-[44px] flex-1 resize-none rounded-2xl border border-black/10 bg-stone-50 px-3.5 py-2.5 text-[15px] text-stone-900 outline-none focus:border-transparent focus:ring-2"
                          style={{ ["--tw-ring-color" as string]: "color-mix(in oklab, var(--sp) 45%, transparent)" }} />
                <button type="submit" disabled={!text.trim() || sending} aria-label="Enviar"
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-40"
                        style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                  {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                </button>
              </form>
              <div className="mt-2 flex items-center justify-between gap-2 px-1">
                <p className="text-[11px] text-stone-400">{note || "Respostas automáticas com IA, a partir das informações do espaço."}</p>
                {msgs.length > 0 && (
                  <button type="button" onClick={endChat} className="shrink-0 text-[12.5px] font-bold text-stone-600 underline-offset-2 hover:underline">Encerrar atendimento</button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  const me = role === "user";
  return (
    <div className={`flex ${me ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] whitespace-pre-line rounded-[20px] px-3.5 py-2.5 text-[14.5px] leading-relaxed ${me ? "rounded-br-md" : "rounded-bl-md bg-white text-stone-800 shadow-sm ring-1 ring-black/[0.05]"}`}
           style={me ? { background: "var(--sp)", color: "var(--sp-on)" } : undefined}>
        {children}
      </div>
    </div>
  );
}

export function Action({ icon: Icon, label, onClick }: { icon: typeof Send; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border bg-white px-3.5 text-[13px] font-bold"
            style={{ borderColor: "color-mix(in oklab, var(--sp) 30%, transparent)", color: "var(--sp)" }}>
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
}
