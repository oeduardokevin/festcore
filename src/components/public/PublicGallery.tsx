// Fotos e vídeos do espaço no site público: carrossel que desliza com o dedo e abre em tela cheia.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { GalleryItem } from '@/lib/publicSite';

export function PublicGallery({ items, name, color = '#5B50F0' }: { items: GalleryItem[]; name?: string; color?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement | null>(null);
  if (!items.length) return null;

  const onScroll = () => {
    const el = track.current; if (!el) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => { const el = track.current; if (!el) return; el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };

  return (
    <section aria-label={`Fotos ${name ? `do ${name}` : 'do espaço'}`} className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(16,24,40,.05),0_10px_30px_-12px_rgba(16,24,40,.18)]">
      <div className="relative">
        <div ref={track} onScroll={onScroll} className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((it, i) => (
            <button key={it.id} type="button" onClick={() => setOpen(i)} className="relative h-full w-full shrink-0 snap-center" aria-label={`Abrir ${it.type === 'image' ? 'foto' : 'vídeo'} ${i + 1} de ${items.length}`}>
              {it.type === 'image'
                ? <img src={it.url} alt="" loading={i < 2 ? 'eager' : 'lazy'} className="h-full w-full object-cover" />
                : <>
                    <video src={`${it.url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    <span className="absolute inset-0 grid place-items-center"><span className="grid h-14 w-14 place-items-center rounded-full bg-black/55 text-white backdrop-blur"><Play size={24} fill="currentColor" /></span></span>
                  </>}
            </button>
          ))}
        </div>
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(Math.max(0, index - 1))} aria-label="Anterior" className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-stone-800 shadow sm:grid"><ChevronLeft size={18} /></button>
            <button type="button" onClick={() => go(Math.min(items.length - 1, index + 1))} aria-label="Próxima" className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-stone-800 shadow sm:grid"><ChevronRight size={18} /></button>
            <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5" aria-hidden>
              {items.map((_, i) => <span key={i} className="h-1.5 rounded-full bg-white/90 transition-all" style={{ width: i === index ? 18 : 6, opacity: i === index ? 1 : 0.6 }} />)}
            </div>
          </>
        )}
      </div>
      {open !== null && <Lightbox items={items} start={open} color={color} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Lightbox({ items, start, onClose, color }: { items: GalleryItem[]; start: number; onClose: () => void; color: string }) {
  const [i, setI] = useState(start);
  const it = items[i];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(items.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [items.length, onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Fotos do espaço" className="fixed inset-0 z-[100] flex flex-col bg-black/95">
      <div className="flex items-center justify-between p-3 text-white">
        <span className="text-[13px] font-semibold opacity-80">{i + 1} de {items.length}</span>
        <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><X size={20} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        {it.type === 'image'
          ? <img src={it.url} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
          : <video key={it.url} src={it.url} controls autoPlay playsInline className="max-h-full max-w-full rounded-xl" />}
        {i > 0 && <button type="button" onClick={() => setI(i - 1)} aria-label="Anterior" className="absolute left-2 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"><ChevronLeft size={22} /></button>}
        {i < items.length - 1 && <button type="button" onClick={() => setI(i + 1)} aria-label="Próxima" className="absolute right-2 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"><ChevronRight size={22} /></button>}
      </div>
      <div className="flex gap-2 overflow-x-auto p-3 [scrollbar-width:none]">
        {items.map((x, k) => (
          <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`Ir para ${k + 1}`} className="h-14 w-20 shrink-0 overflow-hidden rounded-lg" style={{ outline: k === i ? `2px solid ${color}` : 'none', outlineOffset: 2, opacity: k === i ? 1 : 0.6 }}>
            {x.type === 'image' ? <img src={x.url} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center bg-white/10 text-white"><Play size={16} /></span>}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
