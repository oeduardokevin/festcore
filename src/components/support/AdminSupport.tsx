import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Bell, BellRing, CheckCircle2, Clock, Headphones, Inbox, Loader2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { ChatWindow } from './ChatWindow';
import { slaInfo, timeLabel, type SupportTicket } from '@/lib/support';

const db = supabase as any;
const SELECT = '*, tenants(name, slug, logo_url, plan_status, plans(display_name, feature_ids))';

/** Plano com suporte prioritário (Elite) e pago em dia: vai para o topo da fila. */
const isPriority = (t: any) => ['active', 'past_due'].includes(t.tenants?.plan_status) && (t.tenants?.plans?.feature_ids ?? []).includes('priority_support');

function initials(name?: string) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

/** Todas as conversas, em tempo real (usado pela caixa de entrada e pelo contador do menu). */
export function useAdminTickets() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const { data } = await db.from('support_tickets').select(SELECT).order('last_message_at', { ascending: false }).limit(200);
    setTickets(data ?? []);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
    const ch = supabase.channel('admin-support-tickets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () => load())
      .subscribe();
    const tick = window.setInterval(load, 60000); // atualiza os prazos
    return () => { supabase.removeChannel(ch); window.clearInterval(tick); };
  }, [load]);
  const unread = tickets.filter((t) => t.status === 'open').reduce((s, t) => s + (t.unread_admin || 0), 0);
  return { tickets, loading, unread, reload: load };
}

// ── Avisos no celular/computador do administrador ──
function urlB64(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
function AdminPushButton() {
  const supported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const [state, setState] = useState<'idle' | 'busy' | 'on' | 'denied'>(supported && Notification.permission === 'granted' ? 'on' : supported && Notification.permission === 'denied' ? 'denied' : 'idle');
  if (!supported) return null;
  const enable = async () => {
    setState('busy');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState('denied'); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
      await navigator.serviceWorker.ready;
      const { data } = await supabase.functions.invoke('manage-push', { body: { action: 'get-vapid-key' } });
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(data.publicKey) as BufferSource }));
      await supabase.functions.invoke('manage-push', { body: { action: 'subscribe', subscription: sub.toJSON() } });
      setState('on');
    } catch { setState('idle'); }
  };
  return (
    <button type="button" onClick={enable} disabled={state === 'busy' || state === 'denied'}
            className="inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-semibold disabled:opacity-60"
            style={{ borderColor: '#EAECF0', color: state === 'on' ? '#027A48' : '#344054', background: 'white' }}>
      {state === 'busy' ? <Loader2 size={16} className="animate-spin" /> : state === 'on' ? <BellRing size={16} /> : <Bell size={16} />}
      {state === 'on' ? 'Avisos ligados neste aparelho' : state === 'denied' ? 'Avisos bloqueados no navegador' : 'Ligar avisos de novas mensagens'}
    </button>
  );
}

function SlaChip({ ticket }: { ticket: SupportTicket }) {
  if (ticket.status !== 'open') return <span className="inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: '#667085' }}><CheckCircle2 size={13} /> Encerrado</span>;
  const s = slaInfo(ticket.waiting_since);
  if (!s) return <span className="inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: '#027A48' }}><CheckCircle2 size={13} /> Respondido</span>;
  const tone = s.level === 'late' ? { bg: '#FEF3F2', c: '#B42318' } : s.level === 'soon' ? { bg: '#FFFAEB', c: '#B54708' } : { bg: '#F4F3FF', c: '#5B50F0' };
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ background: tone.bg, color: tone.c }}>
      {s.level === 'late' ? <AlertTriangle size={12} /> : <Clock size={12} />}
      {s.level === 'late' ? `Prazo de 24h estourado · espera ${s.waiting}` : `Espera ${s.waiting} · faltam ${s.left}`}
    </span>
  );
}

/** Ícone de suporte no topo do painel: número de mensagens novas + lista das conversas ao clicar. */
export function AdminSupportBell({ data, onOpen }: { data: ReturnType<typeof useAdminTickets>; onOpen: (t: SupportTicket) => void }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'open' | 'closed'>('open');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);

  const list = useMemo(() => {
    const l = data.tickets.filter((t) => t.status === filter);
    const wait = (t: SupportTicket) => (t.waiting_since ? new Date(t.waiting_since).getTime() : Infinity);
    return filter === 'open' ? [...l].sort((a, b) => (Number(isPriority(b)) - Number(isPriority(a))) || (wait(a) - wait(b))) : l;
  }, [data.tickets, filter]);
  const openCount = data.tickets.filter((t) => t.status === 'open').length;

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={data.unread ? `Suporte: ${data.unread} mensagens novas` : 'Suporte'} aria-expanded={open} aria-haspopup="dialog"
              className="relative grid h-10 w-10 place-items-center rounded-full transition hover:bg-black/[0.05]" style={{ color: open ? 'var(--fc-primary)' : 'var(--fc-text-700)' }}>
        <Headphones size={20} />
        {data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F04438] px-1 text-[10.5px] font-extrabold leading-none text-white ring-2 ring-white">{data.unread > 9 ? '9+' : data.unread}</span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Conversas de suporte" className="fixed left-3 right-3 top-[calc(var(--safe-top,0px)+64px)] z-50 overflow-hidden rounded-2xl bg-white md:absolute md:left-auto md:right-0 md:top-12 md:w-[400px]"
             style={{ border: '1px solid #EAECF0', boxShadow: '0 24px 48px -16px rgba(16,24,40,.28)' }}>
          <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
            <div>
              <p className="text-[15px] font-extrabold" style={{ color: '#101828' }}>Suporte</p>
              <p className="text-[12px]" style={{ color: '#667085' }}>{openCount ? `${openCount} ${openCount === 1 ? 'atendimento aberto' : 'atendimentos abertos'} · prazo de 24 h` : 'Nenhum atendimento aberto'}</p>
            </div>
            <div role="tablist" className="inline-flex rounded-full p-0.5" style={{ background: '#F2F4F7' }}>
              {(['open', 'closed'] as const).map((f) => (
                <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className="h-8 rounded-full px-3 text-[12.5px] font-bold transition"
                        style={filter === f ? { background: '#fff', color: '#101828', boxShadow: '0 1px 2px rgba(16,24,40,.1)' } : { color: '#667085' }}>
                  {f === 'open' ? 'Abertos' : 'Encerrados'}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[min(440px,60dvh)] overflow-y-auto">
            {data.loading ? (
              <div className="flex justify-center py-10"><Loader2 className="animate-spin" color="#5B50F0" /></div>
            ) : list.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}><Inbox size={20} /></span>
                <p className="mt-2.5 text-[14px] font-bold" style={{ color: '#101828' }}>{filter === 'open' ? 'Tudo respondido' : 'Nada encerrado ainda'}</p>
                {filter === 'open' && <p className="text-[12.5px]" style={{ color: '#667085' }}>Quando uma empresa escrever, o chat abre aqui na hora.</p>}
              </div>
            ) : (
              <ul>
                {list.map((t, i) => (
                  <li key={t.id} style={i ? { borderTop: '1px solid #F2F4F7' } : undefined}>
                    <button type="button" onClick={() => { onOpen(t); setOpen(false); }} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#FAFAFF]">
                      {t.tenants?.logo_url
                        ? <img src={t.tenants.logo_url} alt="" className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-0.5" style={{ border: '1px solid #EAECF0' }} />
                        : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[12.5px] font-extrabold" style={{ background: '#F4F3FF', color: '#5B50F0' }}>{initials(t.tenants?.name)}</span>}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-bold" style={{ color: '#101828' }}>{t.tenants?.name || 'Empresa'}</span>
                          {isPriority(t) && <span className="shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-bold" style={{ background: '#FFFAEB', color: '#B54708' }}>Prioritário</span>}
                        </span>
                        <span className="block truncate text-[12.5px]" style={{ color: t.unread_admin ? '#101828' : '#667085', fontWeight: t.unread_admin ? 600 : 400 }}>
                          {t.last_sender === 'admin' ? 'Você: ' : ''}{t.last_preview || t.subject || '—'}
                        </span>
                        <span className="mt-0.5 block"><SlaChip ticket={t} /></span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="text-[11.5px]" style={{ color: '#98A2B3' }}>{timeLabel(t.last_message_at)}</span>
                        {t.unread_admin > 0 && t.status === 'open' && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold text-white" style={{ background: '#F04438' }}>{t.unread_admin}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t px-4 py-2.5" style={{ borderColor: '#F2F4F7' }}><AdminPushButton /></div>
        </div>
      )}
    </div>
  );
}

/**
 * Conversa do administrador: janela flutuante que pode ser minimizada e continua
 * flutuando (em qualquer aba do painel) até o atendimento ser encerrado.
 */
export function AdminSupportDock({ ticket, tickets, minimized, onMinimize, onRestore, onClose }: {
  ticket: SupportTicket | null; tickets: SupportTicket[]; minimized: boolean;
  onMinimize: () => void; onRestore: () => void; onClose: () => void;
}) {
  const live = ticket ? tickets.find((t) => t.id === ticket.id) || ticket : null;
  if (!live) return null;
  const s = slaInfo(live.waiting_since);
  return (
    <AnimatePresence mode="wait">
      {minimized ? (
        <motion.button key="min" type="button" onClick={onRestore} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                       className="fixed bottom-6 right-6 z-[60] flex items-center gap-2.5 rounded-full py-2 pl-2 pr-4 text-white shadow-[0_16px_32px_-12px_rgba(91,80,240,0.8)]"
                       style={{ background: live.status === 'closed' ? '#12B76A' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
                       aria-label={`Abrir conversa com ${live.tenants?.name || 'empresa'}`}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-[13px] font-extrabold">{initials(live.tenants?.name)}</span>
          <span className="text-left leading-tight">
            <span className="block max-w-[180px] truncate text-[13.5px] font-extrabold">{live.tenants?.name || 'Empresa'}</span>
            <span className="block text-[11px] text-white/80">{live.status === 'closed' ? 'Encerrado' : live.unread_admin ? 'Nova mensagem' : 'Atendimento aberto'}</span>
          </span>
          {live.unread_admin > 0 && live.status === 'open' && (
            <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#F04438] px-1.5 text-[12px] font-extrabold ring-2 ring-white">{live.unread_admin}</span>
          )}
          {live.status === 'closed' && <span role="button" tabIndex={0} aria-label="Fechar" onClick={(e) => { e.stopPropagation(); onClose(); }} className="ml-1 rounded-full p-1 hover:bg-white/20"><X size={14} /></span>}
        </motion.button>
      ) : (
        <div key="win" className="fixed bottom-6 right-6 z-[60] h-[min(620px,calc(100dvh-48px))] w-[400px]">
          <ChatWindow
            role="admin"
            tenantId={live.tenant_id}
            ticketId={live.id}
            status={live.status}
            title={live.tenants?.name || 'Empresa'}
            subtitle={live.status === 'closed' ? 'Atendimento encerrado' : s ? `Esperando há ${s.waiting}${s.left ? ` · faltam ${s.left} do prazo` : ' · prazo estourado'}` : 'Respondido · aguardando a empresa'}
            onMinimize={onMinimize}
            onClose={live.status === 'closed' ? onClose : onMinimize}
            onEnded={() => window.setTimeout(onClose, 1500)}
            className="h-full"
          />
        </div>
      )}
    </AnimatePresence>
  );
}

export function SupportNavBadge({ count }: { count: number }) {
  if (!count) return null;
  return <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold text-white" style={{ background: '#F04438' }}>{count > 9 ? '9+' : count}</span>;
}

export const SupportIcon = Headphones;
