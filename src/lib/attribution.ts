// Guarda de onde veio o visitante (anúncio, link, UTM) até ele criar a conta.
// Primeiro toque: não sobrescreve se já houver uma origem salva nos últimos 30 dias.

const KEY = 'fc_attribution';
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'ref'];

export interface Attribution {
  [k: string]: string | undefined;
  landing_page?: string;
  referrer?: string;
  captured_at?: string;
}

export function captureAttribution() {
  try {
    const url = new URL(window.location.href);
    const found: Attribution = {};
    PARAMS.forEach((p) => { const v = url.searchParams.get(p); if (v) found[p] = v.slice(0, 200); });
    if (!Object.keys(found).length) return;
    const prev = getAttribution();
    if (prev?.captured_at && Date.now() - Date.parse(prev.captured_at) < 30 * 86400000) return;
    found.landing_page = url.pathname;
    found.referrer = document.referrer ? document.referrer.slice(0, 300) : undefined;
    found.captured_at = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(found));
  } catch { /* sem armazenamento */ }
}

export function getAttribution(): Attribution | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
