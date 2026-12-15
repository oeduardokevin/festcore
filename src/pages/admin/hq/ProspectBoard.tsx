// Funil em colunas com arrastar e soltar (mouse e toque), sem biblioteca externa.
// Mouse: segure e arraste. Celular: segure o card por um instante e arraste (rolar a tela continua funcionando).
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical } from 'lucide-react';
import { Pill } from '@/components/hq/ui';
import { SPACE_TYPES, fmtDay, todayBR, type Prospect } from '@/lib/hq';

type Stage = { id: string; label: string; short: string };
type Drag = { id: string; x: number; y: number; dx: number; dy: number; w: number; over: string | null };

const scoreTone = (n: number) => (n >= 70 ? 'good' : n >= 40 ? 'info' : 'warn') as 'good' | 'info' | 'warn';

function CardBody({ p }: { p: Prospect }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{p.name}</p>
        {p.score != null && <Pill tone={scoreTone(p.score)}>{p.score}</Pill>}
      </div>
      <p className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{[p.city, SPACE_TYPES[p.space_type ?? ''] ?? null].filter(Boolean).join(' · ')}</p>
      {p.next_action_at && <p className="mt-1 text-[11.5px] font-semibold" style={{ color: p.next_action_at <= todayBR() ? 'var(--fc-pink)' : 'var(--fc-text-500)' }}>Próxima ação {fmtDay(p.next_action_at)}</p>}
    </>
  );
}

export default function ProspectBoard({ stages, items, onOpen, onMove }: {
  stages: Stage[]; items: Prospect[]; onOpen: (p: Prospect) => void; onMove: (p: Prospect, stage: string) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const live = useRef<Drag | null>(null);
  const moved = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  const raf = useRef(0);
  useEffect(() => () => { cleanup.current?.(); cancelAnimationFrame(raf.current); }, []);

  const overOf = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-stage]')?.dataset.stage ?? null;

  const begin = useCallback((e: React.PointerEvent, p: Prospect) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    cleanup.current?.();
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, touch = e.pointerType !== 'mouse';
    let started = false, timer = 0, last = { x: sx, y: sy };

    const start = () => {
      started = true; moved.current = true;
      document.body.style.userSelect = 'none'; document.body.style.cursor = 'grabbing';
      window.addEventListener('touchmove', block, { passive: false });
      const d: Drag = { id: p.id, x: last.x, y: last.y, dx: sx - rect.left, dy: sy - rect.top, w: rect.width, over: overOf(last.x, last.y) };
      live.current = d; setDrag(d);
      if (touch) navigator.vibrate?.(12);
      tick();
    };
    const block = (ev: TouchEvent) => { if (started) ev.preventDefault(); };
    const tick = () => {
      const d = live.current, sc = scroller.current;
      if (d && sc) {
        const r = sc.getBoundingClientRect();
        if (d.x > r.right - 56) sc.scrollLeft += 16; else if (d.x < r.left + 56) sc.scrollLeft -= 16;
        const over = overOf(d.x, d.y);
        if (over !== d.over) { live.current = { ...d, over }; setDrag(live.current); }
      }
      raf.current = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      last = { x: ev.clientX, y: ev.clientY };
      if (!started) {
        const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
        if (touch) { if (dist > 8) end(false); } else if (dist > 5) start();
        return;
      }
      const d = live.current!; live.current = { ...d, x: ev.clientX, y: ev.clientY }; setDrag(live.current);
    };
    const end = (drop: boolean) => {
      clearTimeout(timer); cancelAnimationFrame(raf.current);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel); window.removeEventListener('touchmove', block);
      document.body.style.userSelect = ''; document.body.style.cursor = '';
      cleanup.current = null;
      const d = live.current; live.current = null; setDrag(null);
      if (started && drop && d?.over && d.over !== p.stage) onMove(p, d.over);
      if (started) setTimeout(() => { moved.current = false; }, 0);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    cleanup.current = () => end(false);
    if (touch) timer = window.setTimeout(start, 260);
  }, [onMove]);

  const dragged = drag ? items.find((p) => p.id === drag.id) : null;

  return (
    <>
      <div ref={scroller} className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {stages.map((st) => {
          const col = items.filter((p) => p.stage === st.id);
          const target = !!drag && drag.over === st.id && dragged?.stage !== st.id;
          return (
            <section key={st.id} data-stage={st.id} className="flex w-[260px] shrink-0 flex-col rounded-2xl p-2.5 transition-colors duration-150"
                     style={{ background: target ? 'color-mix(in srgb, var(--fc-primary) 9%, var(--fc-bg))' : 'var(--fc-bg)', border: target ? '1.5px dashed var(--fc-primary)' : '1px solid var(--fc-border)' }}>
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-[12.5px] font-extrabold" style={{ color: 'var(--fc-text-700)' }}>{st.short}</p>
                <span className="fc-num text-[12px] font-bold" style={{ color: 'var(--fc-text-300)' }}>{col.length}</span>
              </div>
              <ul className="grid max-h-[520px] min-h-[64px] content-start gap-2 overflow-y-auto">
                {col.map((p) => {
                  const lifted = drag?.id === p.id;
                  return (
                    <li key={p.id}>
                      <div role="button" tabIndex={0} onPointerDown={(e) => begin(e, p)}
                           onClick={() => { if (!moved.current) onOpen(p); }} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(p); }}
                           className="group relative w-full cursor-grab touch-pan-x touch-pan-y select-none rounded-xl p-2.5 pl-3 text-left transition-[opacity,box-shadow,transform] duration-150 hover:shadow-[0_4px_14px_rgba(16,24,40,.08)] focus-visible:outline-2"
                           style={{ background: lifted ? 'transparent' : 'var(--fc-surface)', border: lifted ? '1.5px dashed var(--fc-border)' : '1px solid var(--fc-border)', opacity: lifted ? 0.55 : 1 }}>
                        <GripVertical size={13} className="absolute left-0.5 top-3 opacity-0 transition-opacity group-hover:opacity-60" style={{ color: 'var(--fc-text-300)' }} aria-hidden />
                        <div className={lifted ? 'invisible' : ''}><CardBody p={p} /></div>
                      </div>
                    </li>
                  );
                })}
                {target && <li aria-hidden className="grid h-14 place-items-center rounded-xl text-[12px] font-bold" style={{ border: '1.5px dashed var(--fc-primary)', color: 'var(--fc-primary)', background: 'var(--fc-primary-lt)' }}>Soltar em {st.short}</li>}
                {!col.length && !target && <li aria-hidden className="grid h-14 place-items-center rounded-xl text-[12px]" style={{ color: 'var(--fc-text-300)', border: '1px dashed var(--fc-border)' }}>{drag ? 'Soltar aqui' : 'Vazio'}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {drag && dragged && createPortal(
        <div aria-hidden className="pointer-events-none fixed left-0 top-0 z-[9999] rounded-xl p-2.5 pl-3"
             style={{ width: drag.w, transform: `translate3d(${drag.x - drag.dx}px, ${drag.y - drag.dy}px, 0) rotate(2.5deg) scale(1.03)`, background: 'var(--fc-surface)', border: '1px solid var(--fc-border)', boxShadow: '0 18px 40px rgba(16,24,40,.22), 0 4px 10px rgba(16,24,40,.10)', cursor: 'grabbing' }}>
          <CardBody p={dragged} />
        </div>, document.body)}
    </>
  );
}
