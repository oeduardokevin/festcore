/**
 * Métricas do site (medição própria e anônima, sem Google Analytics).
 *
 * - Visitante: código aleatório guardado no navegador (nunca nome, telefone ou e-mail).
 * - Visita: termina depois de 30 min parada; uma visita nova pode ter outra origem.
 * - Origem: utm_* do link (ex.: link da bio do Instagram) ou o site de onde a pessoa veio.
 * - Cada evento vai para o site do espaço (pelo endereço) ou para a apresentação do FestCore.
 * - Não conta: quem está logado no sistema, o próprio sistema (app), robôs e testes automáticos.
 */
import { hostKind } from '@/lib/hosts';
import { RESERVED_SLUGS } from '@/lib/hosts';

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const VID_KEY = 'fc-vid';
const SES_KEY = 'fc-ses';
const IDLE_MS = 30 * 60_000;

export type TrackName =
  | 'pagina' | 'data' | 'galeria' | 'whatsapp' | 'instagram' | 'reservar' | 'visita_aberta' | 'visita_etapa'
  | 'visita_agendada' | 'orcamento_aberto' | 'orcamento_aprovado' | 'contrato_aberto' | 'contrato_assinado' | 'cta_teste' | 'cadastro';

type Ev = { n: TrackName; s?: string; p?: Record<string, string | number | boolean | null> };
type Meta = {
  channel: string; source: string | null; medium: string | null; campaign: string | null; referrer: string | null; landing: string; device: string; in_app: string | null;
  content?: string | null; term?: string | null; fbclid?: string | null; gclid?: string | null; campaign_id?: string | null; adset_id?: string | null; ad_id?: string | null;
};
type Session = { id: string; last: number; meta: Meta; slug: string | null };

let queue: Ev[] = [];
let timer: number | undefined;

const uuid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

function read<T>(key: string): T | null { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; } }
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* navegação privada */ } }

/** Espaço do endereço atual: festcore.com.br/<slug>/... ou /p/<slug>/... (null = apresentação). */
export function slugFromPath(path = typeof location !== 'undefined' ? location.pathname : '/'): string | null {
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'p' && parts[1]) return parts[1];
  if (hostKind() === 'site' && parts[0] && !RESERVED_SLUGS.has(parts[0])) return parts[0];
  return null;
}

/** Tela de cadastro da empresa (app.festcore.com.br/cadastro). */
export function isSignupPath(path = typeof location !== 'undefined' ? location.pathname : '/'): boolean {
  return /^\/cadastro\/?$/.test(path);
}
const OWN_SITE = /(^|\.)festcore\.com\.br$/i;

export function trackingDisabled(allowApp = false): boolean {
  if (typeof window === 'undefined' || !URL_ || !KEY) return true;
  try { if (localStorage.getItem('fc-track-dev') === '1') return false; } catch { /* segue */ }
  if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return true;
  if (/bot|crawl|spider|slurp|preview|headless|lighthouse|vercel/i.test(navigator.userAgent)) return true;
  if (/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)) return true;
  // No app, só a tela de cadastro é medida (anúncios podem levar direto para ela).
  if (!allowApp && hostKind() === 'app' && !isSignupPath()) return true;
  if (window.self !== window.top) return true; // prévia dentro do sistema
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (/^sb-.*-auth-token$/.test(k)) return true; // alguém da equipe logado neste aparelho
    }
    if (localStorage.getItem('fc-notrack') === '1') return true;
  } catch { /* sem armazenamento: conta normalmente */ }
  return false;
}

export function channelOf(source: string | null, refHost: string | null): string {
  const s = (source || refHost || '').toLowerCase();
  if (!s) return 'Direto';
  if (/(^|\.)(ig|insta|instagram)($|\.)|instagram\.com/.test(s)) return 'Instagram';
  if (/(^|\.)(fb|facebook|meta)($|\.)|facebook\.com|fb\.me|messenger/.test(s)) return 'Facebook';
  if (/whats|wa\.me/.test(s)) return 'WhatsApp';
  if (/google|gclid/.test(s)) return 'Google';
  if (/tiktok/.test(s)) return 'TikTok';
  if (/bing|yahoo|duckduckgo/.test(s)) return 'Busca';
  return source ? source.slice(0, 40) : (refHost || 'Outro').replace(/^www\./, '').slice(0, 40);
}

function device(): string {
  const ua = navigator.userAgent;
  if (/ipad|tablet/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'tablet';
  if (/mobi|iphone|android/i.test(ua)) return 'celular';
  return 'computador';
}
function inApp(): string | null {
  const ua = navigator.userAgent;
  if (/instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/tiktok|musical_ly|bytedance/i.test(ua)) return 'TikTok';
  return null;
}

const numId = (v: string | null) => (v && /^\d{5,25}$/.test(v) ? v : null);

function newMeta(): Meta {
  const q = new URLSearchParams(location.search);
  let refHost: string | null = null;
  try { const r = document.referrer ? new URL(document.referrer) : null; if (r && r.host !== location.host) refHost = r.host; } catch { refHost = null; }
  const app = inApp();
  const source = q.get('utm_source') || (q.get('gclid') ? 'google' : q.get('fbclid') ? (app === 'Instagram' ? 'instagram' : 'facebook') : null);
  // Veio da apresentação do FestCore para o cadastro (outro endereço, mesma pessoa): não é um canal novo.
  const fromOwnSite = !!refHost && OWN_SITE.test(refHost);
  return {
    channel: !source && fromOwnSite ? 'Site FestCore' : channelOf(source, refHost ?? (app ? app.toLowerCase() : null)),
    source: source?.slice(0, 60) ?? null,
    medium: q.get('utm_medium')?.slice(0, 60) ?? null,
    campaign: q.get('utm_campaign')?.slice(0, 80) ?? null,
    content: q.get('utm_content')?.slice(0, 80) ?? null,
    term: q.get('utm_term')?.slice(0, 80) ?? null,
    fbclid: q.get('fbclid')?.slice(0, 200) ?? null,
    gclid: q.get('gclid')?.slice(0, 200) ?? null,
    // Ids dinâmicos da Meta (parâmetros de URL do anúncio: campaign_id={{campaign.id}} etc.). Só números.
    campaign_id: numId(q.get('campaign_id')), adset_id: numId(q.get('adset_id')), ad_id: numId(q.get('ad_id')),
    referrer: refHost,
    landing: location.pathname.replace(/\/(contrato|orcamento|assinar|visita)\/[^/]+/, '/$1').slice(0, 120),
    device: device(),
    in_app: app,
  };
}

function session(slug: string | null): Session {
  const now = Date.now();
  const utm = new URLSearchParams(location.search).get('utm_source')?.slice(0, 60);
  let s = read<Session>(SES_KEY);
  // Visita nova: 30 min parada, outro site (outro espaço) ou chegou por um link com outra campanha.
  if (!s || now - s.last > IDLE_MS || s.slug !== slug || (utm && s.meta.source !== utm)) {
    s = { id: uuid(), last: now, meta: newMeta(), slug };
  }
  s.last = now;
  write(SES_KEY, s);
  return s;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Código do visitante que veio do site (?fcv=) para o cadastro: mantém a mesma pessoa nos dois endereços. */
function adoptVisitor() {
  try {
    const u = new URL(location.href);
    const v = u.searchParams.get('fcv');
    if (!v) return;
    if (UUID_RE.test(v) && !read<string>(VID_KEY)) write(VID_KEY, v);
    u.searchParams.delete('fcv');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } catch { /* segue */ }
}
/** Código anônimo do visitante, para ligar a visita à empresa criada (só um código aleatório). */
export function visitorIdForSignup(): string | null {
  try { if (trackingDisabled()) return null; adoptVisitor(); return visitor(); } catch { return null; }
}
function visitor(): string { let v = read<string>(VID_KEY); if (!v) { v = uuid(); write(VID_KEY, v); } return v; }

function flush(beacon = false) {
  window.clearTimeout(timer); timer = undefined;
  if (!queue.length || trackingDisabled()) { queue = []; return; }
  const slug = slugFromPath();
  const events = queue.splice(0, 30);
  const s = session(slug);
  const body = JSON.stringify({ p: { sid: s.id, vid: visitor(), slug, meta: s.meta, events } });
  try {
    void fetch(`${URL_}/rest/v1/rpc/track_site`, {
      method: 'POST', keepalive: beacon || body.length < 60_000,
      headers: { 'Content-Type': 'application/json', apikey: KEY!, Authorization: `Bearer ${KEY}` }, body,
    }).catch(() => undefined);
  } catch { /* medição nunca atrapalha o site */ }
  if (queue.length) flush(beacon);
}

let wired = false;
function wire() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  window.addEventListener('pagehide', () => flush(true));
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    if (/wa\.me|whatsapp\.com/i.test(a.href)) track('whatsapp', pageName());
    else if (/instagram\.com/i.test(a.href)) track('instagram', pageName());
  }, true);
}

export function pageName(path = location.pathname): string {
  const parts = path.split('/').filter(Boolean);
  const rest = parts[0] === 'p' ? parts.slice(2) : slugFromPath(path) ? parts.slice(1) : parts;
  if (!rest.length) return slugFromPath(path) ? 'datas' : 'inicio';
  return rest[0].slice(0, 30);
}

/** Registra um acontecimento. Nunca joga erro e nunca atrasa a tela. */
export function track(n: TrackName, s?: string, p?: Ev['p']) {
  try {
    if (trackingDisabled()) return;
    adoptVisitor();
    wire();
    session(slugFromPath());
    queue.push({ n, s, p });
    if (n === 'visita_agendada' || n === 'contrato_assinado' || n === 'whatsapp' || n === 'cta_teste' || n === 'cadastro' || queue.length >= 20) flush(true);
    else if (!timer) timer = window.setTimeout(() => flush(), 2500);
  } catch { /* ignora */ }
}
