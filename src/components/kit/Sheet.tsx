// Folha (bottom sheet no celular, janela no computador). Vai direto para o <body>,
// então nunca fica presa dentro de um bloco com vidro (backdrop-filter) nem atrás da barra de baixo.
import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

export function Sheet({ open, onClose, title, subtitle, icon, tone = 'var(--fc-primary)', children, footer, wide }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; tone?: string;
  children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  const titleId = useId();
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[85] flex items-end justify-center sm:items-center sm:p-4">
          <motion.button type="button" aria-label="Fechar" tabIndex={-1} onClick={onClose}
                         className="absolute inset-0 bg-black/45 backdrop-blur-[3px]"
                         initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.div role="dialog" aria-modal="true" aria-labelledby={titleId}
                      className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] ${wide ? 'sm:max-w-lg' : 'sm:max-w-md'}`}
                      style={{ background: 'var(--fc-surface)', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}
                      initial={reduce ? { opacity: 0 } : { y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                      exit={reduce ? { opacity: 0 } : { y: 48, opacity: 0, transition: { duration: 0.16 } }}
                      transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
            <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-black/10 sm:hidden" aria-hidden />
            <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4 sm:px-6">
              {icon && (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${tone} 13%, transparent)`, color: tone }}>{icon}</span>
              )}
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id={titleId} className="text-[19px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
                {subtitle && <p className="mt-0.5 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 sm:px-6">{children}</div>
            {footer && (
              <div className="shrink-0 border-t px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3 sm:px-6 sm:pb-5" style={{ borderColor: 'var(--fc-line)' }}>{footer}</div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
