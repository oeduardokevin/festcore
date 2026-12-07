/**
 * Pixel da Meta + API de Conversões: apresentação do FestCore (festcore.com.br)
 * e a tela de cadastro (app.festcore.com.br/cadastro), que é o destino dos anúncios.
 *
 * - Nunca roda no resto do sistema, nos sites dos espaços (festcore.com.br/nome-do-espaco),
 *   nem para quem está logado, robôs ou prévias.
 * - Só carrega depois que a pessoa aceita ("Aceitar tudo"). Sem aceite, nada é enviado à Meta.
 * - Cada evento tem um `event_id`; o navegador e o servidor mandam o mesmo id para a Meta não contar duas vezes.
 */
import { hostKind } from '@/lib/hosts';
import { slugFromPath, trackingDisabled } from '@/lib/track';
import { getAttribution } from '@/lib/attribution';

export const PIXEL_ID = '2086619251973167';
const CONSENT_KEY = 'fc-consent';
const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
type W = Window & { fbq?: Fbq; _fbq?: Fbq };

export type Consent = 'all' | 'essential' | null;

export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY) ?? consentCookie();
    return v === 'all' || v === 'essential' ? v : null;
  } catch { return null; }
}
function consentCookie(v?: string): string | undefined {
  try {
    if (v) {
      const dom = /(^|\.)festcore\.com\.br$/.test(location.hostname) ? '; domain=.festcore.com.br' : '';
      document.cookie = `${CONSENT_KEY}=${v}; path=/; max-age=${180 * 86400}; samesite=lax${dom}`;
      return v;
    }
    return cookie(CONSENT_KEY);
  } catch { return undefined; }
}
export function setConsent(v: 'all' | 'essential') {
  try { localStorage.setItem(CONSENT_KEY, v); } catch { /* sem armazenamento */ }
  consentCookie(v);
  if (v === 'all') { initPixel(); pageView(); } else { removePixel(); }
  void import('@/lib/clarity').then((c) => c.clarityConsent(v === 'all'));
}

/** Tela de cadastro do app: é o destino dos anúncios, então também é medida. */
export function isSignupPage(): boolean {
  if (typeof window === 'undefined') return false;
  if (hostKind() === 'site') return false;
  return /^\/cadastro\/?$/.test(location.pathname);
}

/**
 * Página medida: a apresentação do FestCore (não um espaço, não o sistema) ou a
 * tela de cadastro, que é para onde os anúncios mandam a pessoa.
 */
export function isMarketingPage(): boolean {
  if (typeof window === 'undefined') return false;
  if (isSignupPage()) return true;
  if (hostKind() !== 'site') return false;
  if (slugFromPath() !== null) return false;
  return /^\/(planos|para\/[^/]+|seguranca)?\/?$/.test(location.pathname);
}
export function pixelAllowed(): boolean {
  // A tela de cadastro fica no host do app, que a medição do site ignora de propósito.
  return isMarketingPage() && !trackingDisabled(isSignupPage());
}

let ready = false;
export function initPixel() {
  if (ready || !pixelAllowed() || getConsent() !== 'all') return;
  const w = window as W;
  if (!w.fbq) {
    const n: Fbq = function (...a: unknown[]) { if (n.callMethod) n.callMethod(...a); else (n.queue as unknown[]).push(a); } as Fbq;
    if (!w._fbq) w._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    w.fbq = n;
    const s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'; s.id = 'fc-fbevents';
    document.head.appendChild(s);
  }
  w.fbq!('init', PIXEL_ID);
  ready = true;
}
function removePixel() {
  ready = false;
  try { document.getElementById('fc-fbevents')?.remove(); delete (window as W).fbq; delete (window as W)._fbq; } catch { /* nada */ }
}

const eid = () => (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
function cookie(name: string): string | undefined {
  return document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.split('=')[1];
}
function fbc(): string | undefined {
  const c = cookie('_fbc'); if (c) return c;
  const id = new URLSearchParams(location.search).get('fbclid');
  return id ? `fb.1.${Date.now()}.${id}` : undefined;
}

type Std = 'PageView' | 'ViewContent' | 'Lead';

/** Evento padrão ou personalizado: Pixel no navegador + API de Conversões no servidor, com o mesmo event_id. */
export function sendPixelEvent(name: string, custom: Record<string, unknown> = {}, standard = true) {
  try {
    if (!pixelAllowed() || getConsent() !== 'all') return;
    initPixel();
    const w = window as W;
    const event_id = eid();
    w.fbq?.(standard ? 'track' : 'trackCustom', name, custom, { eventID: event_id });
    if (!URL_ || !KEY) return;
    void fetch(`${URL_}/functions/v1/fc-capi`, {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ event_name: name, event_id, event_source_url: location.href.split('#')[0], fbp: cookie('_fbp'), fbc: fbc(), custom_data: custom }),
    }).catch(() => undefined);
  } catch { /* medição nunca atrapalha o site */ }
}

export function pageView() {
  sendPixelEvent('PageView');
  if (isSignupPage()) {
    // Quem chegou na tela de cadastro: é o evento farto que a campanha usa para otimizar.
    sendPixelEvent('ViewContent', { content_name: 'Tela de cadastro', content_category: '/cadastro' });
    return;
  }
  if (/^\/(planos|para\/)/.test(location.pathname)) {
    sendPixelEvent('ViewContent', { content_name: location.pathname.startsWith('/planos') ? 'Planos' : 'Página por tipo de espaço', content_category: location.pathname });
  }
}

/**
 * Início do teste grátis (conta criada). Roda no cadastro (app.festcore.com.br), onde o Pixel não é carregado:
 * vai só pela API de Conversões, ligada ao anúncio pelos cookies _fbp/_fbc (compartilhados entre os subdomínios).
 * Só se a pessoa aceitou os cookies na apresentação.
 */
export function trackTrialStart() {
  try {
    if (!URL_ || !KEY || consentCookie() !== 'all') return;
    if (/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)) return;
    if (!/(^|\.)festcore\.com\.br$/.test(location.hostname)) return;
    void fetch(`${URL_}/functions/v1/fc-capi`, {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ event_name: 'StartTrial', event_id: eid(), event_source_url: location.origin + '/cadastro', fbp: cookie('_fbp'), fbc: fbc(), custom_data: { content_name: 'Teste grátis de 14 dias' } }),
    }).catch(() => undefined);
  } catch { /* medição nunca atrapalha o cadastro */ }
}

const SIGNUP_PENDING_KEY = 'fc-signup-pending';
const signupEventsInFlight = new Set<string>();

export function markSignupPending() {
  try { localStorage.setItem(SIGNUP_PENDING_KEY, '1'); } catch { /* sem armazenamento */ }
}

export function hasSignupPending(): boolean {
  try { return localStorage.getItem(SIGNUP_PENDING_KEY) === '1'; } catch { return false; }
}

/** Envia cadastro concluído somente depois de a empresa existir no CRM. */
export function trackSignupComplete(userId: string) {
  try {
    if (!userId || consentCookie() !== 'all' || !URL_ || !KEY) return;
    if (!/(^|\.)festcore\.com\.br$/.test(location.hostname)) return;
    const storageKey = `fc-registration-event:${userId}`;
    if (localStorage.getItem(storageKey) || signupEventsInFlight.has(userId)) return;
    signupEventsInFlight.add(userId);
    const eventId = eid();
    const attr = getAttribution();
    void fetch(`${URL_}/functions/v1/fc-capi`, {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        event_name: 'CompleteRegistration', event_id: eventId,
        event_source_url: `${location.origin}/cadastro`, fbp: cookie('_fbp'), fbc: fbc(),
        custom_data: {
          content_name: 'Cadastro concluído',
          status: 'empresa_criada',
          utm_campaign: attr?.utm_campaign || '',
          utm_content: attr?.utm_content || '',
        },
      }),
    }).then(async (response) => {
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok === true) {
        localStorage.setItem(storageKey, eventId);
        localStorage.removeItem(SIGNUP_PENDING_KEY);
      }
    }).catch(() => undefined).finally(() => signupEventsInFlight.delete(userId));
  } catch { /* medição nunca atrapalha o cadastro */ }
}
export type { Std };
