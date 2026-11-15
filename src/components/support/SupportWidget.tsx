import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { Headphones, MessageCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { ChatWindow } from './ChatWindow';
import type { SupportTicket } from '@/lib/support';

const db = supabase as any;
type View = 'hidden' | 'open' | 'minimized';

/**
 * Suporte da empresa: ícone flutuante em todas as telas do CRM.
 * Com atendimento aberto, o ícone vira "Atendimento aberto" (com contador) até ser encerrado.
 */
export function SupportWidget() {
  const { tenant } = useTenant();
  const isMobile = useIsMobile();
  const [params, setParams] = useSearchParams();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [view, setView] = useState<View>('hidden');
  const [ended, setEnded] = useState(false);
  const endTimer = useRef<number>();
  const tenantId = tenant?.id;

  // Atendimento aberto da empresa + mudanças em tempo real (resposta, encerramento)
  useEffect(() => {
    if (!tenantId) return;
    let on = true;
    db.from('support_tickets').select('*').eq('tenant_id', tenantId).eq('status', 'open').maybeSingle()
      .then(({ data }: any) => { if (on) setTicket(data ?? null); });
    const ch = supabase.channel(`support-tickets-${tenantId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets', filter: `tenant_id=eq.${tenantId}` }, (p: any) => {
        const t = p.new as SupportTicket;
        if (!t?.id) return;
        setTicket((cur) => {
          if (t.status === 'closed') {
            if (cur?.id === t.id) {
              // Encerrado: mostra o aviso e depois volta o ícone padrão sozinho
              setEnded(true);
              window.clearTimeout(endTimer.current);
              endTimer.current = window.setTimeout(() => { setEnded(false); setTicket(null); setView('hidden'); }, 3500);
              return t;
            }
            return cur;
          }
          return t;
        });
      })
      .subscribe();
    return () => { on = false; supabase.removeChannel(ch); window.clearTimeout(endTimer.current); };
  }, [tenantId]);

  // "Falar com o suporte" no menu (Mais / barra lateral) abre a conversa
  useEffect(() => {
    const onOpen = () => setView('open');
    window.addEventListener('fc:open-support', onOpen);
    return () => window.removeEventListener('fc:open-support', onOpen);
  }, []);

  // Avisa o menu se há atendimento aberto (para mostrar o selo "aberto")
  useEffect(() => {
    (window as any).__fcSupportOpen = !!ticket && ticket.status === 'open';
    window.dispatchEvent(new Event('fc:support-state'));
  }, [ticket]);

  // Link de notificação: ?suporte=<id> abre a conversa
  useEffect(() => {
    if (params.get('suporte')) {
      setView('open');
      const next = new URLSearchParams(params); next.delete('suporte'); setParams(next, { replace: true });
    }
  }, [params, setParams]);

  if (!tenantId) return null;
  const hasOpen = !!ticket && ticket.status === 'open';
  const unread = view === 'open' ? 0 : ticket?.unread_tenant || 0;

  const pos = isMobile
    ? { right: 16, bottom: 'calc(env(safe-area-inset-bottom) + 92px)' }
    : { right: 24, bottom: 96 };

  return (
    <>
      <AnimatePresence>
        {view === 'open' && (
          <>
            {isMobile && <motion.div className="fixed inset-0 z-[74] bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setView(hasOpen ? 'minimized' : 'hidden')} />}
            <div className={isMobile ? 'fixed inset-x-0 bottom-0 z-[75] h-[88dvh]' : 'fixed bottom-6 right-6 z-[75] h-[min(600px,calc(100dvh-48px))] w-[390px]'}>
              <ChatWindow
                role="tenant"
                tenantId={tenantId}
                ticketId={hasOpen || ended ? ticket!.id : null}
                status={ended ? 'closed' : 'open'}
                title="Suporte FestCore"
                subtitle={hasOpen ? 'Atendimento aberto · respondemos em até 24h' : 'Respondemos em até 24 horas'}
                onTicketCreated={(id) => setTicket((t) => t ?? ({ id, tenant_id: tenantId, status: 'open', unread_tenant: 0 } as SupportTicket))}
                onMinimize={() => setView(hasOpen ? 'minimized' : 'hidden')}
                onClose={() => setView(hasOpen ? 'minimized' : 'hidden')}
                onEnded={() => { setEnded(true); window.clearTimeout(endTimer.current); endTimer.current = window.setTimeout(() => { setEnded(false); setTicket(null); setView('hidden'); }, 2500); }}
                className={isMobile ? 'h-full rounded-b-none' : 'h-full'}
              />
            </div>
          </>
        )}
      </AnimatePresence>

      {view !== 'open' && (hasOpen || ended) && (
        <motion.div className="fixed z-[45]" style={pos} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <AnimatePresence mode="wait" initial={false}>
            {hasOpen || ended ? (
              <motion.button key="ticket" type="button" onClick={() => setView('open')} aria-label={`Atendimento aberto${unread ? `, ${unread} mensagens novas` : ''}`}
                             initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                             className="relative flex h-14 items-center gap-2.5 rounded-full pl-2 pr-4 text-white shadow-[0_16px_32px_-12px_rgba(91,80,240,0.8)]"
                             style={{ background: ended ? '#12B76A' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                  <MessageCircle size={19} />
                  {!ended && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-[#4ADE80] ring-2 ring-[#6B5CF5]" />}
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-[13.5px] font-extrabold">{ended ? 'Atendimento encerrado' : 'Atendimento aberto'}</span>
                  {!ended && <span className="block text-[11px] text-white/80">{unread ? 'Nova resposta' : 'Toque para ver'}</span>}
                </span>
                {unread > 0 && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#F04438] px-1.5 text-[12px] font-extrabold ring-2 ring-white">
                    {unread > 9 ? '9+' : unread}
                  </motion.span>
                )}
              </motion.button>
            ) : (
              <motion.button key="default" type="button" onClick={() => setView('open')} aria-label="Falar com o suporte" title="Falar com o suporte"
                             initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                             whileHover={{ y: -2 }} whileTap={{ scale: 0.94 }}
                             className="glass-strong flex h-12 w-12 items-center justify-center rounded-full" style={{ color: '#5B50F0' }}>
                <Headphones size={21} />
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </>
  );
}
