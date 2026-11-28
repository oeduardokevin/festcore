import { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { getConsent, initPixel, isMarketingPage, pageView, pixelAllowed, setConsent } from '@/lib/metaPixel';
import { initClarity } from '@/lib/clarity';

/**
 * Aviso de cookies + Pixel da Meta. Só na apresentação do FestCore (festcore.com.br),
 * nunca no sistema nem nos sites dos espaços.
 */
export default function MarketingTags() {
  const { pathname } = useLocation();
  const [consent, setLocal] = useState(getConsent());
  // O aviso só aparece depois que a pessoa começa a ler (rolou a página ou 8 s).
  // Antes do aceite nada de anúncio é carregado; assim o aviso não cobre o botão logo na chegada.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (consent) return;
    const show = () => setReady(true);
    const t = window.setTimeout(show, 8000);
    const onScroll = () => { if (window.scrollY > 240) show(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.clearTimeout(t); window.removeEventListener('scroll', onScroll); };
  }, [consent]);

  useEffect(() => {
    if (!pixelAllowed()) return;
    initClarity();
    if (getConsent() === 'all') { initPixel(); pageView(); }
  }, [pathname]);

  if (!isMarketingPage() || !pixelAllowed() || consent || !ready) return null;

  const choose = (v: 'all' | 'essential') => { setConsent(v); setLocal(v); };

  return (
    <div role="dialog" aria-label="Aviso de cookies"
      className="fixed inset-x-2 top-2 z-[60] mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-black/10 bg-white/95 p-2.5 pl-3.5 text-[12.5px] leading-snug text-slate-700 shadow-[0_12px_40px_rgba(15,23,42,.18)] backdrop-blur sm:bottom-5 sm:top-auto">
      <p className="min-w-0 flex-1">
        Usamos cookies para medir o site e os anúncios.{' '}
        <Link to="/privacidade" className="font-semibold text-[#5b50f0] underline underline-offset-2">Saiba mais</Link>
      </p>
      <div className="flex shrink-0 gap-1.5">
        <button type="button" onClick={() => choose('essential')}
          className="min-h-[40px] rounded-xl border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50">
          Recusar
        </button>
        <button type="button" onClick={() => choose('all')}
          className="min-h-[40px] rounded-xl bg-[#5b50f0] px-3 font-semibold text-white hover:brightness-110">
          Aceitar
        </button>
      </div>
    </div>
  );
}
