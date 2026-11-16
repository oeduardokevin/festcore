import { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { getConsent, initPixel, isMarketingPage, pageView, pixelAllowed, setConsent } from '@/lib/metaPixel';

/**
 * Aviso de cookies + Pixel da Meta. Só na apresentação do FestCore (festcore.com.br),
 * nunca no sistema nem nos sites dos espaços.
 */
export default function MarketingTags() {
  const { pathname } = useLocation();
  const [consent, setLocal] = useState(getConsent());

  useEffect(() => {
    if (!pixelAllowed()) return;
    if (getConsent() === 'all') { initPixel(); pageView(); }
  }, [pathname]);

  if (!isMarketingPage() || !pixelAllowed() || consent) return null;

  const choose = (v: 'all' | 'essential') => { setConsent(v); setLocal(v); };

  return (
    <div role="dialog" aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl rounded-2xl border border-black/10 bg-white p-4 text-[13px] leading-relaxed text-slate-700 shadow-[0_12px_40px_rgba(15,23,42,.18)] sm:bottom-5"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <p>
        Usamos cookies para medir o site e mostrar anúncios do FestCore a quem teve interesse. Você escolhe. Veja a{' '}
        <Link to="/privacidade" className="font-semibold text-[#5b50f0] underline underline-offset-2">Política de Privacidade</Link>.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => choose('essential')}
          className="min-h-[44px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700 hover:bg-slate-50">
          Só o essencial
        </button>
        <button type="button" onClick={() => choose('all')}
          className="min-h-[44px] rounded-xl bg-[#5b50f0] px-4 font-semibold text-white hover:brightness-110">
          Aceitar tudo
        </button>
      </div>
    </div>
  );
}
