/**
 * Microsoft Clarity (mapa de calor e gravação de sessões) na apresentação do FestCore
 * e na tela de cadastro. Mesmas páginas do Pixel: nunca no sistema, nos sites dos espaços,
 * para quem está logado, robôs ou prévias.
 *
 * - Carrega sem cookies; os cookies só são liberados quando a pessoa toca em "Aceitar tudo"
 *   (consentv2). Assim o mapa de calor mede todo mundo, e o rastreio entre visitas fica só para quem aceitou.
 * - O Clarity já esconde o que é digitado nos campos (e-mail, senha, WhatsApp).
 */
import { getConsent, isMarketingPage, pixelAllowed } from '@/lib/metaPixel';

export const CLARITY_ID = (import.meta.env.VITE_CLARITY_ID as string | undefined) || 'zhwbjsds79';

type Clarity = ((...a: unknown[]) => void) & { q?: unknown[] };
type W = Window & { clarity?: Clarity };

let loaded = false;

export function clarityAllowed(): boolean {
  return !!CLARITY_ID && isMarketingPage() && pixelAllowed();
}

export function initClarity() {
  if (loaded || !clarityAllowed()) return;
  loaded = true;
  const w = window as W;
  w.clarity = w.clarity || (function (...a: unknown[]) { ((w.clarity as Clarity).q = (w.clarity as Clarity).q || []).push(a); } as Clarity);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
  document.head.appendChild(s);
  clarityConsent(getConsent() === 'all');
}

export function clarityConsent(granted: boolean) {
  const w = window as W;
  if (!w.clarity) return;
  w.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: granted ? 'granted' : 'denied' });
}

/** Marca um momento na gravação (ex.: clique em "Testar grátis") para filtrar no painel do Clarity. */
export function clarityEvent(name: string) {
  const w = window as W;
  if (loaded && w.clarity) w.clarity('event', name);
}
