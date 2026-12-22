// Menu lateral do computador (app e admin): recolhido em ícones, abre ao passar o mouse e fecha ao tirar.
// Regras para não "travar aberto" nem "piscar":
// - Mouse: abre com um pequeno atraso e fecha com outro; um vigia confere a posição real do ponteiro,
//   porque o navegador às vezes não avisa que o mouse saiu (troca de página, troca de janela, saída rápida pela borda).
// - Clique num item fecha o menu (a pessoa já escolheu para onde ir).
// - Teclado (Tab): o menu abre enquanto o foco está nele, mas só para foco de teclado; foco de clique não trava o menu aberto.
import { useCallback, useEffect, useRef, useState } from 'react';

const OPEN_DELAY = 80;
const CLOSE_DELAY = 160;

export function useRail(extraOpen = false) {
  const [hover, setHover] = useState(false);
  const [keyFocus, setKeyFocus] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);
  const suppressed = useRef(false); // depois de um clique, só volta a abrir quando o mouse sair e entrar de novo

  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  const later = (fn: () => void, ms: number) => { clear(); timer.current = window.setTimeout(() => { timer.current = null; fn(); }, ms); };

  const onPointerEnter = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || suppressed.current) return;
    later(() => setHover(true), OPEN_DELAY);
  }, []);
  const onPointerLeave = useCallback(() => {
    suppressed.current = false;
    later(() => setHover(false), CLOSE_DELAY);
  }, []);

  // Clique num link ou botão do menu: fecha na hora e solta o foco do clique
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest('a,button');
    if (!el) return;
    suppressed.current = true;
    clear(); setHover(false); setKeyFocus(false);
    if (e.detail > 0) window.setTimeout(() => (el as HTMLElement).blur(), 0); // só clique de mouse; Enter no teclado mantém o foco
  }, []);

  const onFocus = useCallback((e: React.FocusEvent) => {
    const t = e.target as HTMLElement;
    let keyboard = false;
    try { keyboard = t.matches(':focus-visible'); } catch { keyboard = false; }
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
    const check = (x: number, y: number) => {
      const el = panelRef.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const inside = x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
      if (!inside) later(() => setHover(false), CLOSE_DELAY);
      else if (timer.current) clear();
    };
    const onMove = (ev: PointerEvent) => check(ev.clientX, ev.clientY);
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
    onPointerEnter, onPointerLeave, onClickCapture, onFocus, onBlur, onKeyDown,
  };
  return { open, panelProps };
}
