// Barra "Pergunte ao consultor" que cresce até virar o chat (padrão do Finora):
// um recorte (clip-path) sai do formato exato da barra e se abre até o painel final —
// tela cheia no celular, janela grande no computador. Ao fechar, volta para a barra.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, Lock, Sparkles } from 'lucide-react';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';

const loadChat = () => import('./ChatPanel');
const ChatPanel = lazy(() => loadChat().then((m) => ({ default: m.ChatPanel })));
const EASE_OPEN = 'cubic-bezier(.32,.72,0,1)';
const EASE_CLOSE = 'cubic-bezier(.4,0,.6,1)';

function AskOverlay({ open, onClose, origin, label, ghostClass = '' }: { open: boolean; onClose: () => void; origin: () => DOMRect | null; label: string; ghostClass?: string }) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const backdrop = useRef<HTMLDivElement | null>(null);
  const ghost = useRef<HTMLDivElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  if (open && !mounted) setMounted(true);
  if (!open && mounted && !closing) setClosing(true);
  if (open && closing) setClosing(false);

  const clipFrom = useCallback(() => {
    const el = panel.current; const bar = origin();
    if (!el || !bar) return null;
    const box = el.getBoundingClientRect();
    return `inset(${bar.top - box.top}px ${box.right - bar.right}px ${box.bottom - bar.bottom}px ${bar.left - box.left}px round ${bar.height / 2}px)`;
  }, [origin]);
  const radius = () => (window.matchMedia('(min-width: 1024px)').matches ? 32 : 0);
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Abrir: a barra (cópia exata, por cima) se apaga enquanto o recorte cresce dela até o painel;
  // o conteúdo do chat só entra quando a forma já está quase aberta.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    setRect(origin());
    const from = clipFrom();
    if (!from || reduced()) return;
    const to = `inset(0px 0px 0px 0px round ${radius()}px)`;
    panel.current.animate([{ clipPath: from }, { clipPath: to }], { duration: 520, easing: EASE_OPEN });
    content.current?.animate([{ opacity: 0, transform: 'translateY(14px) scale(.985)' }, { opacity: 0, offset: 0.45 }, { opacity: 1, transform: 'none' }], { duration: 580, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    backdrop.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: 'ease-out', fill: 'both' });
  }, [open, clipFrom, origin]);
  useLayoutEffect(() => {
    if (!open || !ghost.current || reduced()) return;
    ghost.current.animate([{ opacity: 1 }, { opacity: 1, offset: 0.1 }, { opacity: 0 }], { duration: 190, easing: 'ease-out', fill: 'forwards' });
  }, [open, rect]);

  useEffect(() => {
    if (!closing) return;
    const done = () => { setMounted(false); setClosing(false); };
    const from = clipFrom();
    if (!panel.current || !from || reduced()) return done();
    content.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    ghost.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
    const anim = panel.current.animate([{ clipPath: `inset(0px 0px 0px 0px round ${radius()}px)` }, { clipPath: from }], { duration: 380, easing: EASE_CLOSE, fill: 'forwards' });
    backdrop.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' });
    anim.onfinish = done;
    const safety = window.setTimeout(done, 650);
    return () => window.clearTimeout(safety);
  }, [closing, clipFrom]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', esc); };
  }, [open, onClose]);

  if (!mounted) return null;
  return createPortal(
    <div className={`fixed inset-0 z-[95] ${closing ? 'pointer-events-none' : ''}`} data-closing={closing}>
      <div ref={backdrop} className="absolute inset-0 hidden bg-black/50 backdrop-blur-[6px] lg:block" onMouseDown={onClose} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label="Consultor com IA" className="fc-ask-panel">
        <div ref={content} className="h-full">
          <Suspense fallback={<div className="h-full" />}>
            <ChatPanel variant="overlay" onClose={onClose} autoFocus />
          </Suspense>
        </div>
      </div>
      {rect && (
        <div ref={ghost} aria-hidden className={`fc-ask-bar pointer-events-none ${ghostClass}`} style={{ position: 'fixed', zIndex: 2, top: rect.top, left: rect.left, width: rect.width, height: rect.height, minHeight: 0, opacity: 0 }}>
          <span className="fc-ask-icon"><Sparkles size={19} /></span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="fc-ask-send"><ArrowUp size={18} strokeWidth={2.4} /></span>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Barra do Início. No Elite (ou no teste grátis) abre o chat; nos outros planos leva à tela que explica o consultor. */
export function AskBar({ className = '' }: { className?: string }) {
  const { canAccess } = usePlanFeatures();
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLButtonElement | null>(null);
  const allowed = canAccess('tab_financial_ai');
  const origin = useCallback(() => bar.current?.getBoundingClientRect() ?? null, []);
  const close = useCallback(() => setOpen(false), []);
  const slug = (tenant as any)?.slug || localStorage.getItem('tenant_slug') || '';

  return (
    <>
      <button ref={bar} type="button" onPointerEnter={() => void loadChat()} onPointerDown={() => void loadChat()}
              onClick={() => (allowed ? setOpen(true) : navigate(`/${slug}/financial-ai`))}
              className={`fc-ask-bar ${open ? 'is-hidden' : ''} ${className}`} aria-label="Pergunte ao consultor com IA">
        <span className="fc-ask-icon"><Sparkles size={19} /></span>
        <span className="min-w-0 flex-1 truncate">Pergunte ao consultor<span className="hidden sm:inline">: “quanto vou receber este mês?”</span></span>
        {allowed ? <span className="fc-ask-send"><ArrowUp size={18} strokeWidth={2.4} /></span>
          : <span className="mr-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold" style={{ background: '#FFFAEB', color: '#B54708' }}><Lock size={12} /> Elite</span>}
      </button>
      {allowed && <AskOverlay open={open} onClose={close} origin={origin} ghostClass={className} label={typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches ? "Pergunte ao consultor: “quanto vou receber este mês?”" : "Pergunte ao consultor"} />}
    </>
  );
}
