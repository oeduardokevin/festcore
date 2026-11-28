import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUp, CheckCircle2, ImagePlus, Loader2, Minus, X, Headphones, Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  closeSupportTicket, loadMessages, markSupportRead, sendSupportMessage, supportImageUrl, timeLabel, uploadSupportImage,
  type SupportMessage, type SupportRole,
} from '@/lib/support';

function Attachment({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; supportImageUrl(path).then((u) => on && setUrl(u)); return () => { on = false; }; }, [path]);
  if (!url) return <span className="block h-32 w-44 animate-pulse rounded-xl bg-black/10" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt="Imagem enviada" className="max-h-56 max-w-[220px] rounded-xl object-cover" loading="lazy" />
    </a>
  );
}

export interface ChatWindowProps {
  role: SupportRole;
  tenantId: string;
  ticketId: string | null;          // null = ainda não existe (empresa vai abrir)
  status?: 'open' | 'closed';
  title: string;
  subtitle?: string;
  onTicketCreated?: (id: string) => void;
  onMinimize: () => void;
  onClose: () => void;
  onEnded?: () => void;
  className?: string;
}

/** Janela de conversa do suporte (empresa e administrador). */
export function ChatWindow({ role, tenantId, ticketId, status = 'open', title, subtitle, onTicketCreated, onMinimize, onClose, onEnded, className = '' }: ChatWindowProps) {
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(!!ticketId);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const asAdmin = role === 'admin';
  const closed = status === 'closed';

  // Mensagens + tempo real
  useEffect(() => {
    if (!ticketId) { setMessages([]); setLoading(false); return; }
    let on = true;
    setLoading(true);
    loadMessages(ticketId).then((m) => { if (on) { setMessages(m); setLoading(false); } });
    markSupportRead(ticketId, asAdmin);
    const ch = supabase.channel(`support-msg-${ticketId}-${role}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `ticket_id=eq.${ticketId}` }, (p: any) => {
        const m = p.new as SupportMessage;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        if (m.sender_role !== role) markSupportRead(ticketId, asAdmin);
      })
      .subscribe();
    return () => { on = false; supabase.removeChannel(ch); };
  }, [ticketId, role, asAdmin]);

  useLayoutEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages.length]);
  useEffect(() => { if (!closed) window.setTimeout(() => inputRef.current?.focus(), 250); }, [closed, ticketId]);

  const send = useCallback(async (attachment?: string) => {
    const body = text.trim();
    if ((!body && !attachment) || sending) return;
    setSending(true); setError(null);
    try {
      const r = await sendSupportMessage({ tenantId, ticketId, body, attachment, asAdmin });
      setText('');
      if (!ticketId) onTicketCreated?.(r.ticket_id);
      else loadMessages(r.ticket_id).then(setMessages); // garante a mensagem mesmo se o tempo real atrasar
    } catch (e: any) {
      setError(/encerrado/.test(e?.message || '') ? 'Este atendimento já foi encerrado.' : 'Não deu para enviar. Confira a internet e tente de novo.');
    } finally { setSending(false); }
  }, [text, sending, tenantId, ticketId, asAdmin, onTicketCreated]);

  const pickImage = async (file?: File) => {
    if (!file) return;
    setUploading(true); setError(null);
    try { const path = await uploadSupportImage(tenantId, file); await send(path); }
    catch (e: any) { setError(e?.message || 'Não deu para enviar a imagem.'); }
    finally { setUploading(false); }
  };

  const end = async () => {
    if (!ticketId) return;
    try { await closeSupportTicket(ticketId, asAdmin); setConfirmEnd(false); onEnded?.(); }
    catch { setError('Não deu para encerrar agora. Tente de novo.'); }
  };

  return (
    <motion.div role="dialog" aria-label={title}
                initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className={`flex flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_30px_80px_-20px_rgba(30,27,75,0.45)] dark:bg-[#15142B] ${className}`}
                style={{ border: '1px solid rgba(91,80,240,0.12)' }}>
      {/* Topo */}
      <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Headphones size={19} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold">{title}</p>
          <p className="truncate text-[12px] text-white/80">{subtitle}</p>
        </div>
        <button type="button" onClick={onMinimize} aria-label="Minimizar" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/15"><Minus size={18} /></button>
        <button type="button" onClick={onClose} aria-label="Fechar janela" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/15"><X size={18} /></button>
      </div>

      {/* Conversa */}
      <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4" style={{ background: 'linear-gradient(180deg, #FAFAFF, #F4F3FF)' }}>
        {loading && <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#5B50F0]" /></div>}
        {!loading && messages.length === 0 && role === 'tenant' && (
          <div className="mx-auto max-w-[280px] py-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'rgba(91,80,240,0.1)', color: '#5B50F0' }}><Headphones size={26} /></span>
            <p className="mt-3 text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Como podemos ajudar?</p>
            <p className="mt-1 text-[14px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>Envie sua mensagem. <b>Respondemos em até 24 horas.</b> Pode mandar print da tela também.</p>
          </div>
        )}
        {messages.map((m) => {
          if (m.sender_role === 'system') {
            return (
              <div key={m.id} className="flex justify-center py-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold shadow-sm" style={{ color: '#027A48' }}>
                  <CheckCircle2 size={13} /> {m.body}
                </span>
              </div>
            );
          }
          const mine = m.sender_role === role;
          return (
            <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${mine ? 'rounded-br-md text-white' : 'rounded-bl-md bg-white'}`}
                   style={mine ? { background: '#5B50F0' } : { boxShadow: '0 1px 2px rgba(16,24,40,0.06)' }}>
                {!mine && <p className="mb-0.5 text-[11.5px] font-bold" style={{ color: '#5B50F0' }}>{m.sender_role === 'admin' ? 'Suporte FestCore' : m.sender_name || 'Empresa'}</p>}
                {m.attachment_path && <div className="mb-1.5"><Attachment path={m.attachment_path} /></div>}
                {m.body && <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed" style={mine ? undefined : { color: 'var(--fc-text-900)' }}>{m.body}</p>}
                <p className={`mt-1 text-right text-[10.5px] ${mine ? 'text-white/70' : ''}`} style={mine ? undefined : { color: 'var(--fc-text-300)' }}>{timeLabel(m.created_at)}</p>
              </div>
            </motion.div>
          );
        })}
        {!loading && role === 'tenant' && messages.length > 0 && messages[messages.length - 1].sender_role === 'tenant' && !closed && (
          <p className="flex items-center justify-center gap-1.5 pt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}><Clock size={12} /> Recebemos sua mensagem. Respondemos em até 24 horas.</p>
        )}
      </div>

      {/* Rodapé */}
      {error && <p role="alert" className="px-4 py-2 text-[13px] font-semibold" style={{ background: '#FEF3F2', color: '#B42318' }}>{error}</p>}
      {closed ? (
        <div className="px-4 py-3 text-center text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Atendimento encerrado.</div>
      ) : confirmEnd ? (
        <div className="flex items-center gap-2 border-t px-4 py-3" style={{ borderColor: 'rgba(16,24,40,0.06)' }}>
          <p className="flex-1 text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>Encerrar este atendimento?</p>
          <button type="button" onClick={() => setConfirmEnd(false)} className="h-10 rounded-xl px-3 text-[13.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>Não</button>
          <button type="button" onClick={end} className="h-10 rounded-xl px-4 text-[13.5px] font-bold text-white" style={{ background: '#12B76A' }}>Sim, encerrar</button>
        </div>
      ) : (
        <div className="border-t px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5" style={{ borderColor: 'rgba(16,24,40,0.06)' }}>
          <div className="flex items-end gap-2">
            <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-black/[0.04]" style={{ color: '#5B50F0' }} aria-label="Enviar imagem">
              {uploading ? <Loader2 size={19} className="animate-spin" /> : <ImagePlus size={20} />}
              <input type="file" accept="image/*" className="hidden" disabled={uploading || sending} onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <textarea ref={inputRef} value={text} rows={1} maxLength={4000} placeholder="Escreva sua mensagem…"
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                      className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-[#5B50F0] dark:bg-white/5"
                      style={{ borderColor: '#E4E7EC', color: 'var(--fc-text-900)' }} />
            <button type="button" onClick={() => send()} disabled={!text.trim() || sending} aria-label="Enviar"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition disabled:opacity-40" style={{ background: '#5B50F0' }}>
              {sending ? <Loader2 size={18} className="animate-spin" /> : <ArrowUp size={19} />}
            </button>
          </div>
          {ticketId && (
            <button type="button" onClick={() => setConfirmEnd(true)} className="mt-1.5 w-full text-center text-[12.5px] font-semibold hover:underline" style={{ color: 'var(--fc-text-500)' }}>
              {asAdmin ? 'Encerrar atendimento' : 'Já resolveu? Encerrar atendimento'}
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
