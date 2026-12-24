// Peças comuns das páginas públicas do espaço (agenda e agendar visita):
// carregamento sem "piscar" o visual antigo, topo com Mensagem e o selo "Feito com FestCore".
import { useEffect, useState, type ReactNode } from 'react';
import { MessageCircle } from 'lucide-react';
import { FONTS, type FontId } from '@/lib/siteDesign';

// ── Cache do visual por espaço: na próxima visita a tela de carregamento já sai com a cor e a logo dele ──
type Snapshot = { name?: string; logo?: string | null; primary?: string; bg?: string };
const key = (slug: string) => `fc-site-look:${slug}`;
export function readSiteLook(slug?: string | null): Snapshot | null {
  if (!slug) return null;
  try { return JSON.parse(localStorage.getItem(key(slug)) || 'null'); } catch { return null; }
}
export function saveSiteLook(slug: string | null | undefined, s: Snapshot) {
  if (!slug) return;
  try { localStorage.setItem(key(slug), JSON.stringify(s)); } catch { /* sem storage */ }
}

/** Espera a fonte do site carregar (até 1,5 s) para a página não trocar de letra na frente do cliente. */
export function useFontReady(font: FontId | undefined, enabled = true) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const fam = font ? FONTS[font]?.css.match(/'([^']+)'/)?.[1] : null;
    if (!fam || !FONTS[font!]?.google || typeof document === 'undefined' || !(document as any).fonts) { setReady(true); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; setReady(true); } };
    const t = setTimeout(finish, 1500);
    Promise.all([(document as any).fonts.load(`700 1em "${fam}"`), (document as any).fonts.load(`400 1em "${fam}"`)]).then(finish, finish);
    return () => clearTimeout(t);
  }, [font, enabled]);
  return ready;
}

/** Tela de carregamento do site do espaço (sem o visual padrão aparecendo antes do visual do espaço). */
export function SiteLoading({ look }: { look?: Snapshot | null }) {
  const color = look?.primary || '#a8a29e';
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6" style={{ background: look?.bg || '#FAF9F7' }} aria-busy="true" aria-label="Carregando">
      {look?.logo
        ? <img src={look.logo} alt="" className="h-16 w-16 animate-pulse rounded-2xl object-cover ring-1 ring-black/5" />
        : <span className="h-12 w-12 animate-spin rounded-full border-[3px] border-black/10" style={{ borderTopColor: color }} />}
      {look?.name && <p className="text-[15px] font-bold text-stone-700">{look.name}</p>}
    </div>
  );
}

/** Topo das páginas públicas: logo, nome, subtítulo e o botão Mensagem (WhatsApp). */
export function SiteTopBar({ name, logo, subtitle, whatsappHref, wide = true }: { name: string; logo?: string | null; subtitle: string; whatsappHref?: string | null; wide?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
      <div className={`mx-auto flex max-w-md items-center gap-3 px-4 py-3 ${wide ? 'lg:max-w-6xl lg:px-8' : ''}`}>
        {logo && <img src={logo} alt="" className="h-10 w-10 rounded-xl object-cover ring-1 ring-black/5" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold" style={{ color: 'var(--sp)', fontFamily: 'var(--sfont)' }}>{name}</p>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-stone-400">{subtitle}</p>
        </div>
        {whatsappHref && (
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer"
             className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold shadow-sm"
             style={{ background: 'var(--sp)', color: 'var(--sp-on)' }}>
            <MessageCircle className="h-4 w-4" /> Mensagem
          </a>
        )}
      </div>
    </header>
  );
}

const LANDING = 'https://festcore.com.br/?utm_source=site_espaco&utm_medium=powered_by&utm_campaign=selo';

/** Selo "Feito com FestCore": leva quem visita o site do espaço para a apresentação do FestCore. */
export function PoweredByFestCore({ tone = 'light', source }: { tone?: 'light' | 'dark'; source?: string }) {
  const href = source ? LANDING.replace('utm_campaign=selo', `utm_campaign=${encodeURIComponent(source)}`) : LANDING;
  const dark = tone === 'dark';
  return (
    <a href={href} target="_blank" rel="noopener"
       className={`group mx-auto inline-flex items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-3.5 text-left transition hover:-translate-y-0.5 ${dark ? 'border-white/15 bg-white/[0.06] hover:bg-white/10' : 'border-black/[0.07] bg-white shadow-sm hover:shadow-md'}`}
       aria-label="Feito com FestCore — conheça o sistema para espaços de festa">
      <img src={dark ? "/brand/festcore-mark-claro-160.png" : "/brand/festcore-mark-160.png"} alt="" className="h-7 w-7 rounded-full" />
      <span className="leading-tight">
        <span className={`block text-[10.5px] font-semibold uppercase tracking-[0.12em] ${dark ? 'text-white/50' : 'text-stone-400'}`}>Feito com</span>
        <span className={`block text-[13.5px] font-extrabold ${dark ? 'text-white' : 'text-stone-800'}`}>FestCore <span className={`font-semibold ${dark ? 'text-white/60' : 'text-stone-500'}`}>· reservas e contratos para espaços de festa</span></span>
      </span>
    </a>
  );
}

/** Rodapé das páginas públicas: © do espaço, privacidade e o selo (o selo some no plano sem a marca FestCore). */
export function SiteFooter({ name, privacyHref, hideBranding, children }: { name: string; privacyHref?: string | null; hideBranding?: boolean; children?: ReactNode }) {
  return (
    <footer className="mt-10 flex flex-col items-center gap-3 pb-6 text-center">
      {children}
      {!hideBranding && <PoweredByFestCore source="site_espaco" />}
      <p className="text-[11px] text-stone-400">
        © {new Date().getFullYear()} {name}{privacyHref && <> · <a href={privacyHref} className="underline-offset-2 hover:underline">Privacidade</a></>}
      </p>
    </footer>
  );
}
