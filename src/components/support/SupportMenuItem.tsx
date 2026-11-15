import { useEffect, useState } from 'react';
import { Headphones, ChevronRight } from 'lucide-react';

/** Mostra se há atendimento aberto (para o selo no menu). */
export function useSupportOpen() {
  const [open, setOpen] = useState<boolean>(() => !!(window as any).__fcSupportOpen);
  useEffect(() => {
    const on = () => setOpen(!!(window as any).__fcSupportOpen);
    window.addEventListener('fc:support-state', on);
    return () => window.removeEventListener('fc:support-state', on);
  }, []);
  return open;
}

export const openSupport = () => window.dispatchEvent(new Event('fc:open-support'));

/** Linha "Falar com o suporte" (gaveta Mais do celular e barra lateral do computador). */
export function SupportMenuItem({ variant, onClick }: { variant: 'sheet' | 'sidebar'; onClick?: () => void }) {
  const isOpen = useSupportOpen();
  const go = () => { onClick?.(); window.setTimeout(openSupport, variant === 'sheet' ? 180 : 0); };
  const badge = isOpen && (
    <span className="rounded-full px-2 py-0.5 text-[10.5px] font-extrabold" style={{ background: '#ECFDF3', color: '#027A48' }}>Aberto</span>
  );
  if (variant === 'sidebar') {
    return (
      <button type="button" onClick={go}
              className="relative flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[14px] font-medium transition hover:bg-black/[0.035] dark:hover:bg-white/[0.04]"
              style={{ color: 'var(--fc-text-700)' }} title="Ajuda e suporte" aria-label="Ajuda e suporte">
        <Headphones size={18} strokeWidth={1.8} className="shrink-0" />
        <span className="fc-rail-label flex-1 text-left">Ajuda e suporte</span>
        {isOpen && <span className="fc-rail-dot absolute left-[30px] top-2 h-2 w-2 rounded-full" style={{ background: '#12B76A' }} aria-hidden />}
        <span className="fc-rail-label">{badge}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={go} className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 active:scale-[0.99]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: 'rgb(91 80 240 / 0.12)', color: 'var(--fc-primary)' }}>
        <Headphones size={19} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Falar com o suporte</span>
        <span className="block text-[12px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>Envie sua mensagem. Respondemos em até 24 horas.</span>
      </span>
      {badge || <ChevronRight size={16} style={{ color: 'var(--fc-text-300)' }} />}
    </button>
  );
}
