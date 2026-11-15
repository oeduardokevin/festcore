import { useEffect, useLayoutEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, X } from 'lucide-react';
import { NAV_GROUPS, SETTINGS_ITEM, type NavItem } from '@/lib/navigation';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { TOUR_INTRO } from '@/lib/onboarding';

type Rect = { top: number; left: number; width: number; height: number };

function visibleRect(sel: string): Rect | null {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || !el.offsetParent) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** Tour das telas: destaca cada aba do menu e diz, em uma frase, para que serve. */
export function AppTour({ onClose }: { onClose: () => void }) {
  const { canAccess } = usePlanFeatures();
  const items: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];
  const [i, setI] = useState(-1); // -1 = introdução
  const [rect, setRect] = useState<Rect | null>(null);
  const item = i >= 0 ? items[i] : null;
  const locked = !!item?.feature && !canAccess(item.feature);

  // Menu lateral recolhido: abre durante o tour para mostrar os nomes das abas
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('fc:tour', { detail: true }));
    return () => { window.dispatchEvent(new CustomEvent('fc:tour', { detail: false })); };
  }, []);

  useLayoutEffect(() => {
    if (!item) { setRect(null); return; }
    const measure = () => setRect(visibleRect(`[data-tour="${item.to}"]`));
    document.querySelector(`[data-tour="${item.to}"]`)?.scrollIntoView({ block: 'nearest' });
    measure();
    const t = window.setTimeout(measure, 340); // espera o menu terminar de abrir
    window.addEventListener('resize', measure);
    return () => { window.clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [item]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(items.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(-1, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items.length, onClose]);

  const last = i === items.length - 1;
  const pad = 6;
  const card = (
    <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                className="w-[min(340px,calc(100vw-32px))] rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#15142B]" role="dialog" aria-live="polite">
      {item ? (
        <>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'rgba(91,80,240,0.1)', color: '#5B50F0' }}><item.icon size={19} /></span>
            <div className="flex-1">
              <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{item.label}</p>
              <p className="text-[11.5px] font-semibold" style={{ color: 'var(--fc-text-300)' }}>{i + 1} de {items.length}</p>
            </div>
          </div>
          <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>{item.hint}.</p>
          {locked && <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#B54708' }}><Lock size={13} /> Disponível em um plano superior.</p>}
        </>
      ) : (
        <>
          <p className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Conheça o FestCore</p>
          <p className="mt-2 text-[14.5px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>{TOUR_INTRO}</p>
        </>
      )}
      <div className="mt-5 flex items-center gap-2">
        {i >= 0 && <button type="button" onClick={() => setI(i - 1)} aria-label="Anterior" className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-700)' }}><ArrowLeft size={18} /></button>}
        <button type="button" onClick={onClose} className="h-10 rounded-xl px-3 text-[13.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>{i < 0 ? 'Agora não' : 'Sair'}</button>
        <div className="flex-1" />
        <button type="button" onClick={() => (last ? onClose() : setI(i + 1))}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-white" style={{ background: '#5B50F0' }}>
          {i < 0 ? 'Começar' : last ? 'Terminar' : 'Próxima'} {!last && <ArrowRight size={16} />}
        </button>
      </div>
    </motion.div>
  );

  // Posição do balão: ao lado do item destacado (menu lateral) ou no centro/baixo da tela
  const cardPos: React.CSSProperties = rect
    ? { position: 'fixed', top: Math.max(16, Math.min(window.innerHeight - 260, rect.top - 20)), left: rect.left + rect.width + 16 }
    : { position: 'fixed', left: '50%', bottom: 'calc(env(safe-area-inset-bottom) + 96px)', transform: 'translateX(-50%)' };

  return (
    <div className="fixed inset-0 z-[82]" aria-modal="true">
      {rect ? (
        <motion.div className="pointer-events-none fixed rounded-xl" initial={false}
                    animate={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    style={{ boxShadow: '0 0 0 9999px rgba(11,10,31,0.55), 0 0 0 3px #7A5AF8' }} />
      ) : (
        <div className="fixed inset-0 bg-[#0B0A1F]/55" />
      )}
      <button type="button" onClick={onClose} aria-label="Fechar tour" className="fixed right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-black shadow"><X size={18} /></button>
      <div style={cardPos}><AnimatePresence mode="wait">{card}</AnimatePresence></div>
    </div>
  );
}
