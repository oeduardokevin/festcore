import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Users, CalendarClock, FileText, Receipt, DollarSign, Lock, X, ScanLine } from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { toast } from 'sonner';
import { screenOfPath } from '@/lib/navigation';

interface QuickAction {
  label: string;
  hint: string;
  icon: any;
  color: string;
  bg: string;
  feature?: string;
  path: string;
}

const ACTIONS: QuickAction[] = [
  { label: 'Novo contrato', hint: 'Fechar uma reserva com contrato e sinal', icon: FileText, color: '#16A34A', bg: '#ECFDF3', feature: 'tab_contracts', path: '/contracts?new=1' },
  { label: 'Novo cliente', hint: 'Cadastrar um contato', icon: Users, color: '#5B50F0', bg: '#EEF0FD', feature: 'tab_clients', path: '/clients?new=1' },
  { label: 'Agendar visita', hint: 'Marcar quando o cliente vem conhecer', icon: CalendarClock, color: '#2E90FA', bg: '#EFF8FF', feature: 'tab_visits', path: '/visits?new=1' },
  { label: 'Novo orçamento', hint: 'Enviar uma proposta de valor', icon: Receipt, color: '#F79009', bg: '#FFFAEB', feature: 'tab_budgets', path: '/budgets?new=1' },
  { label: 'Ler comprovante com IA', hint: 'Foto do Pix vira lançamento pronto', icon: ScanLine, color: '#7A5AF8', bg: '#F4F3FF', feature: 'ai_receipts', path: '/financial?action=receipt' },
  { label: 'Lançar entrada ou despesa', hint: 'Registrar dinheiro que entrou ou saiu', icon: DollarSign, color: '#EF6820', bg: '#FFF6ED', feature: 'tab_financial', path: '/financial?action=new' },
];

/**
 * Ações rápidas ("+").
 * Computador: botão flutuante no canto. Celular: o "+" fica na barra de baixo
 * e abre esta lista como uma gaveta (evento "fc:quick-actions").
 */
export function QuickActionButton() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const { tenant, canScreen } = useTenant();
  const isMobile = useIsMobile();
  const { canAccess } = usePlanFeatures();
  const slug = tenant?.slug || localStorage.getItem('tenant_slug') || '';

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('fc:quick-actions', onOpen);
    return () => window.removeEventListener('fc:quick-actions', onOpen);
  }, []);
  useEffect(() => {
    if (!open || isMobile) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('keydown', esc); };
  }, [open, isMobile]);

  const run = (a: QuickAction) => {
    if (a.feature && !canAccess(a.feature)) { toast.error('Disponível em um plano superior'); return; }
    setOpen(false);
    navigate(slug ? `/${slug}${a.path}` : a.path);
  };

  const ActionRow = ({ a, i }: { a: QuickAction; i: number }) => {
    const Icon = a.icon;
    const locked = !!a.feature && !canAccess(a.feature);
    return (
      <motion.button type="button" onClick={() => run(a)}
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.035, duration: 0.2 }}
        className="flex w-full items-center gap-3.5 rounded-2xl p-3 text-left hover:bg-black/[0.035] active:scale-[0.99]">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: a.bg }}>
          <Icon size={20} color={a.color} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold" style={{ color: locked ? 'var(--fc-text-300)' : 'var(--fc-text-900)' }}>{a.label}</span>
          <span className="block text-[12px] truncate" style={{ color: 'var(--fc-text-500)' }}>{a.hint}</span>
        </span>
        {locked && <Lock size={14} style={{ color: 'var(--fc-text-300)' }} />}
      </motion.button>
    );
  };

  if (isMobile) {
    return (
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-[70] bg-black/30 backdrop-blur-[2px]"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div role="dialog" aria-label="Criar novo"
              className="glass-strong fixed inset-x-0 bottom-0 z-[71] rounded-t-[28px] px-4 pt-3"
              style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full" style={{ background: 'var(--fc-border-md)' }} />
              <div className="flex items-center justify-between px-1 mb-1">
                <p className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>O que você quer criar?</p>
                <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-black/[0.05]">
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-0.5">
                {ACTIONS.filter((a) => canScreen(screenOfPath(a.path))).map((a, i) => <ActionRow key={a.label} a={a} i={i} />)}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    );
  }

  return (
    <div ref={ref} className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3">
      <AnimatePresence>
        {open && (
          <motion.div className="glass-strong w-[300px] rounded-3xl p-2"
            initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}>
            <p className="px-3 pt-2 pb-1 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--fc-text-300)' }}>Criar novo</p>
            {ACTIONS.filter((a) => canScreen(screenOfPath(a.path))).map((a, i) => <ActionRow key={a.label} a={a} i={i} />)}
          </motion.div>
        )}
      </AnimatePresence>
      <button type="button" onClick={() => setOpen((p) => !p)} title="Criar novo" aria-label="Criar novo" aria-expanded={open}
        className="w-14 h-14 rounded-2xl flex items-center justify-center text-white hover:scale-105 active:scale-95"
        style={{
          background: open ? '#344054' : 'linear-gradient(135deg, #5B50F0, #7A5AF8)',
          boxShadow: open ? '0 6px 20px rgba(52,64,84,0.35)' : '0 10px 24px -6px rgba(91,80,240,0.55)',
          transition: 'all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}>
        <span style={{ transform: open ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s ease', display: 'flex' }}>
          <Plus size={24} strokeWidth={2.5} />
        </span>
      </button>
    </div>
  );
}
