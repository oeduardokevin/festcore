import { hostKind } from '@/lib/hosts';
// App instalável (PWA): tela de abertura, service worker, aviso de nova versão
// e o convite "Instalar app" (Android/computador pelo botão nativo; iPhone com passo a passo).

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferredPrompt: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function onInstallAvailabilityChange(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function canPromptInstall() {
  return !!deferredPrompt;
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const ev = deferredPrompt;
  deferredPrompt = null;
  notify();
  await ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  return choice.outcome === 'accepted';
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function isIOS() {
  const ua = navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
}

export function isIOSSafari() {
  return isIOS() && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
}

/** Esconde a tela de abertura do index.html com a animação de saída.
 *  Espera a animação de entrada terminar (~0,7s) para não "piscar". */
/** Mostra a abertura do app de novo (logo depois do login) e some quando o painel aparecer. */
export function showSplash() {
  if (document.getElementById('fc-splash')) return;
  const el = document.createElement('div');
  el.id = 'fc-splash';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Carregando');
  el.innerHTML = '<div class="fc-mark"><img src="/brand/festcore-mark-160.png" alt="" /></div>';
  document.body.appendChild(el);
  const started = Date.now();
  const tick = () => {
    const root = document.getElementById('root');
    const ready = Date.now() - started > 900 && !!root && !root.querySelector('[data-fc-loader]') && !/\/(auth|login)(\/|$)/.test(location.pathname);
    if (ready || Date.now() - started > 6000) {
      el.classList.add('fc-hide');
      window.setTimeout(() => el.remove(), 550);
    } else window.setTimeout(tick, 120);
  };
  window.setTimeout(tick, 120);
}

export function hideSplash() {
  const el = document.getElementById('fc-splash');
  if (!el || el.classList.contains('fc-hide')) return;
  const wait = Math.max(0, 750 - performance.now());
  window.setTimeout(() => {
    el.classList.add('fc-hide');
    window.setTimeout(() => el.remove(), 550);
  }, wait);
}

/** Avisa a interface que há uma versão nova esperando (o app mostra "Atualizar"). */
function announceUpdate(reg: ServiceWorkerRegistration) {
  window.dispatchEvent(new CustomEvent('fc:update-available', { detail: reg }));
}

export function applyUpdate(reg: ServiceWorkerRegistration) {
  const waiting = reg.waiting;
  if (!waiting) { window.location.reload(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function setupPWA() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    try { localStorage.setItem('fc-app-installed', '1'); } catch { /* sem armazenamento */ }
    notify();
  });

  // O app instalável mora em app.festcore.com.br. No site principal (apresentação e sites dos
  // espaços) não há instalação nem cache offline: remove o manifesto e desliga o service worker antigo.
  if (hostKind() === 'site') {
    document.querySelector('link[rel="manifest"]')?.remove();
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => undefined);
    if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => undefined);
    return;
  }

  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) announceUpdate(reg);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) announceUpdate(reg);
        });
      });
      // Procura versão nova ao voltar para o app e a cada 30 minutos
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => undefined); });
      window.setInterval(() => reg.update().catch(() => undefined), 30 * 60 * 1000);
    }).catch((err) => console.warn('[PWA] service worker não registrado:', err));
  });
}
