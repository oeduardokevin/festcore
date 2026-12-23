// Menu lateral do computador (app e admin): recolhido em ícones, abre ao passar o mouse e fecha ao tirar.
// Regras:
// - Mouse em cima = menu aberto. Mouse fora = menu fechado (com pequenos atrasos para não piscar).
// - Clicar num item NÃO fecha o menu: ele continua aberto enquanto o mouse estiver em cima, para a pessoa
//   poder clicar em outro item sem precisar sair e voltar.
// - Se a troca de página redesenhar o menu, ele continua aberto (o mouse está em cima do item clicado).
// - Um vigia confere a posição real do ponteiro, porque o navegador às vezes não avisa que o mouse saiu
//   (troca de janela, saída rápida pela borda).
// - Teclado (Tab): abre enquanto o foco de teclado está no menu; Esc fecha.
import { useCallback, useEffect, useRef, useState } from 'react';

const OPEN_DELAY = 60;
const CLOSE_DELAY = 220;

// Guarda se o menu estava aberto pelo mouse. Quando a troca de página redesenha o menu, ele nasce aberto
// (o mouse continua em cima do item clicado); se o mouse estiver fora, o vigia fecha no primeiro movimento.
let lastHover = false;

export function useRail(extraOpen = false) {
  const [hover, setHoverState] = useState(() => lastHover);
  const setHover = (v: boolean) => { lastHover = v; setHoverState(v); };
  const [keyFocus, setKeyFocus] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);
  const hoverRef = useRef(false);
  hoverRef.current = hover;

  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  const later = (fn: () => void, ms: number) => { clear(); timer.current = window.setTimeout(() => { timer.current = null; fn(); }, ms); };
  const isMouse = (e: React.PointerEvent) => e.pointerType !== 'touch';

  const onPointerEnter = useCallback((e: React.PointerEvent) => {
    if (!isMouse(e)) return;
    if (hoverRef.current) { clear(); return; }
    later(() => setHover(true), OPEN_DELAY);
  }, []);
  // Mouse já dentro e menu fechado (ex.: menu redesenhado depois de trocar de página): abre no primeiro movimento
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!isMouse(e)) return;
    if (hoverRef.current) { if (timer.current) clear(); return; }
    if (!timer.current) later(() => setHover(true), OPEN_DELAY);
  }, []);
  const onPointerLeave = useCallback((e: React.PointerEvent) => {
    if (!isMouse(e)) return;
    later(() => setHover(false), CLOSE_DELAY);
  }, []);

  // Clique de mouse num item: o menu continua como está; só tira o foco do clique para não deixar contorno preso
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest('a,button') as HTMLElement | null;
    if (el && e.detail > 0) window.setTimeout(() => el.blur(), 0);
  }, []);

  const onFocus = useCallback((e: React.FocusEvent) => {
    let keyboard = false;
    try { keyboard = (e.target as HTMLElement).matches(':focus-visible'); } catch { keyboard = false; }
    if (keyboard) setKeyFocus(true);
  }, []);
  const onBlur = useCallback((e: React.FocusEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setKeyFocus(false);
  }, []);
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { clear(); setHover(false); setKeyFocus(false); (document.activeElement as HTMLElement | null)?.blur(); }
  }, []);

  const open = hover || keyFocus || extraOpen;

  // Vigia: com o menu aberto pelo mouse, fecha se o ponteiro estiver fora dele (evento de saída perdido)
  useEffect(() => {
    if (!hover) return;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') return;
      const el = panelRef.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const inside = ev.clientX >= r.left - 4 && ev.clientX <= r.right + 4 && ev.clientY >= r.top - 4 && ev.clientY <= r.bottom + 4;
      if (!inside) { if (!timer.current) later(() => setHover(false), CLOSE_DELAY); }
      else if (timer.current) clear();
    };
    const close = () => { clear(); setHover(false); };
    const onOut = (ev: MouseEvent) => { if (!ev.relatedTarget) close(); }; // ponteiro saiu da janela
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('blur', close);
    document.addEventListener('mouseout', onOut);
    document.addEventListener('visibilitychange', close);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('blur', close);
      document.removeEventListener('mouseout', onOut);
      document.removeEventListener('visibilitychange', close);
    };
  }, [hover]);

  useEffect(() => () => clear(), []);

  const panelProps = {
    ref: panelRef,
    'data-open': open,
    onPointerEnter, onPointerMove, onPointerLeave, onClickCapture, onFocus, onBlur, onKeyDown,
  };
  return { open, panelProps };
}
