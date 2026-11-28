// Prévia ao vivo do site de reservas, num "celular". A página pública recebe o rascunho por mensagem
// (sem publicar); quando valores, fotos ou o que está incluso são salvos, a prévia recarrega sozinha.
import { useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, RotateCw } from 'lucide-react';
import { publicBase } from '@/lib/hosts';
import type { SiteDesign } from '@/lib/siteDesign';
import type { BuildState } from './useSiteDraft';

const STEPS_IA = ['Juntando os dados do espaço', 'Lendo a logo e olhando as fotos', 'Escolhendo modelo e cores', 'Escrevendo os textos', 'Montando os blocos e as dúvidas'];
const STEPS_AUTO = ['Juntando os dados do espaço', 'Lendo a logo e as cores', 'Escolhendo o modelo', 'Escrevendo os textos', 'Montando os blocos e as dúvidas'];
export const buildSteps = (b: BuildState) => (b?.source === 'auto' ? STEPS_AUTO : STEPS_IA);

export default function SitePreview({ slug, page = 'agenda', design, name, logo, reloadKey, building, className = '' }: {
  slug?: string | null; page?: 'agenda' | 'visita'; design: SiteDesign | null; name: string; logo?: string | null; reloadKey: string; building: BuildState; className?: string;
}) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const post = useCallback(() => {
    if (!frame.current?.contentWindow || !design) return;
    frame.current.contentWindow.postMessage({ type: 'fc-site-design', design, name, logo_url: logo || null }, '*');
  }, [design, name, logo]);
  useEffect(() => { post(); }, [post]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'fc-preview-ready' && e.source === frame.current?.contentWindow) post(); };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [post]);

  // Aba Visitas: mostra a página de agendar visita, com as mesmas cores do Visual
  const url = slug ? `${publicBase(slug)}${page === 'visita' ? '/agendar-visita' : ''}?preview=1` : '';
  const steps = buildSteps(building);
  return (
    <div className={`relative mx-auto flex flex-col overflow-hidden rounded-[38px] border-[10px] bg-white shadow-2xl ${className}`} style={{ borderColor: '#111' }}>
      <div className="relative h-7 shrink-0 bg-white" aria-hidden><span className="absolute left-1/2 top-1.5 h-5 w-24 -translate-x-1/2 rounded-full bg-black" /></div>
      {url ? (
        <iframe key={`${reloadKey}-${page}`} ref={frame} title="Prévia do seu site" src={url} className="w-full flex-1" onLoad={post} />
      ) : <div className="grid h-full place-items-center p-6 text-center text-[13px] text-stone-500">O endereço do seu site ainda não foi criado.</div>}
      <AnimatePresence>
        {building && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/80 p-3 text-white backdrop-blur">
            <p className="flex items-center gap-2 text-[12.5px] font-bold">{building.step >= 5 ? <Check size={15} /> : <Loader2 size={15} className="animate-spin" />}{building.step >= 5 ? 'Site montado' : steps[Math.min(building.step, 4)]}…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PreviewLabel({ onReload }: { onReload?: () => void }) {
  return (
    <p className="mb-2 flex items-center justify-center gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: 'var(--fc-income)' }} /><span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: 'var(--fc-income)' }} /></span>
      Prévia ao vivo
      {onReload && <button type="button" onClick={onReload} aria-label="Recarregar prévia" className="ml-1 grid h-7 w-7 place-items-center rounded-full hover:bg-black/5"><RotateCw size={13} /></button>}
    </p>
  );
}
