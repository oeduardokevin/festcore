// Endereços do FestCore:
//  • festcore.com.br (e www)      → apresentação + site público de cada espaço (festcore.com.br/nome-do-espaco)
//  • app.festcore.com.br          → o sistema (login, painel, admin) e o app instalado (PWA)
// Em localhost e nas prévias da Vercel tudo funciona num endereço só (modo "combined"),
// com o site público em /p/nome-do-espaco, como antes.
import { getAttribution } from '@/lib/attribution';

export const SITE_ORIGIN = 'https://festcore.com.br';
export const APP_ORIGIN = 'https://app.festcore.com.br';

export type HostKind = 'site' | 'app' | 'combined';

export function hostKind(hostname = typeof window !== 'undefined' ? window.location.hostname : ''): HostKind {
  const h = hostname.toLowerCase();
  if (h === 'app.festcore.com.br') return 'app';
  if (h === 'festcore.com.br' || h === 'www.festcore.com.br') return 'site';
  return 'combined';
}

const here = () => (typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN);

/** Endereço completo do site público do espaço (para copiar, enviar e abrir em nova aba). */
export function publicBase(slug?: string | null): string {
  if (!slug) return here();
  return hostKind() === 'combined' ? `${here()}/p/${slug}` : `${SITE_ORIGIN}/${slug}`;
}

/** Caminho do site público para navegar dentro das próprias páginas públicas. */
export function publicPath(slug?: string | null): string {
  if (!slug) return '';
  return hostKind() === 'site' ? `/${slug}` : `/p/${slug}`;
}

/** Endereço completo dentro do sistema (login, cadastro, painel). */
export function appUrl(path = '/'): string {
  return hostKind() === 'combined' ? `${here()}${path}` : `${APP_ORIGIN}${path}`;
}

/** Leva o visitante para o mesmo caminho no outro endereço, levando junto a origem do anúncio (UTM). */
export function crossTo(origin: string, path: string, search = '', hash = '') {
  const url = new URL(`${origin}${path}${search}${hash}`);
  const attr = getAttribution();
  if (attr && origin === APP_ORIGIN) {
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'ref']) {
      const v = attr[k];
      if (v && !url.searchParams.has(k)) url.searchParams.set(k, v);
    }
  }
  // Mesmo visitante anônimo no site e no cadastro (só um código aleatório, nunca dados pessoais).
  if (origin === APP_ORIGIN && /^\/cadastro\/?$/.test(path)) {
    let vid: string | null = null;
    try { vid = JSON.parse(localStorage.getItem('fc-vid') || 'null'); } catch { vid = null; }
    if (vid && !url.searchParams.has('fcv')) url.searchParams.set('fcv', vid);
  }
  window.location.replace(url.toString());
}

/** Primeiro trecho do endereço que não pode ser nome de espaço (são páginas do próprio FestCore). */
import { SEO_SLUGS } from '@/pages/seo/slugs';

export const RESERVED_SLUGS = new Set([
  'app', 'api', 'www', 'admin', 'auth', 'login', 'cadastro', 'convite', 'redefinir-senha', 'termos', 'privacidade',
  'planos', 'precos', 'p', 'sign', 'assinar', 'agendar-visita', 'datas-eventos', 'orcamento', 'pagamento', 'contrato',
  'termo-chaves', 'visita', 'brand', 'icons', 'images', 'assets', 'static', 'manifest', 'sw', 'suporte', 'ajuda', 'blog',
  'site', 'festcore', 'dashboard', 'settings', 'para', 'seguranca', 'demonstracao', 'contato', 'sobre',
  ...SEO_SLUGS,
]);
