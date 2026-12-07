// Eventos de conversão. Só disparam se o Pixel da Meta (fbq) ou o gtag estiverem na página.
import { track } from '@/lib/track';
import { sendPixelEvent } from '@/lib/metaPixel';
import { clarityEvent } from '@/lib/clarity';
type W = Window & { fbq?: (...a: unknown[]) => void; gtag?: (...a: unknown[]) => void };

export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  try {
    const w = window as W;
    if (typeof w.fbq === 'function') w.fbq('trackCustom', name, params);
    if (typeof w.gtag === 'function') w.gtag('event', name, params);
  } catch { /* nada */ }
}

/** Clique num botão de "testar grátis" da landing. */
export function trackLead(where: string) {
  trackSignupClick(where);
}

/** Clique em começar cadastro: não é um lead nem uma conta criada. */
export function trackSignupClick(where: string) {
  const params = { content_name: 'Testar grátis', local: where };
  sendPixelEvent('CTA_TesteGratis', params, false);
  try { (window as W).gtag?.('event', 'CTA_TesteGratis', params); } catch { /* nada */ }
  track('cta_teste', where.slice(0, 40));
  clarityEvent('cta_teste');
}

/** Interesse em falar com a equipe; fica fora do funil de cadastros. */
export function trackDemoClick(where: string) {
  const params = { content_name: 'Agendar demonstração', local: where };
  sendPixelEvent('CTA_Demonstracao', params, false);
  try { (window as W).gtag?.('event', 'CTA_Demonstracao', params); } catch { /* nada */ }
  clarityEvent('cta_demonstracao');
}
