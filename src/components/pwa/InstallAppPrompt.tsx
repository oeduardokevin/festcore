import { useEffect, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Share, SquarePlus, X, Smartphone, Check } from 'lucide-react';
import { canPromptInstall, isIOS, isStandalone, onInstallAvailabilityChange, promptInstall } from '@/lib/pwa';

const DISMISS_KEY = 'fc-install-dismissed-at';
const DISMISS_DAYS = 7;

/** Diz se dá para instalar o app agora (botão nativo) e se é iPhone. */
export function useInstallApp() {
  const available = useSyncExternalStore(onInstallAvailabilityChange, canPromptInstall, () => false);
  return { canInstall: available, ios: isIOS(), installed: isStandalone(), install: promptInstall };
}

export function setPromptVisible(name: string, visible: boolean) {
  const w = window as any;
  w.__fcPrompts = { ...(w.__fcPrompts || {}), [name]: visible };
  window.dispatchEvent(new Event('fc:prompts'));
}
export function isOtherPromptVisible(name: string) {
  const p = (window as any).__fcPrompts || {};
  return Object.entries(p).some(([k, v]) => k !== name && v);
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 86400000;
  } catch { return false; }
}

/** Convite para instalar o FestCore na tela inicial do celular ou do computador. */
export default function InstallAppPrompt() {
  const { canInstall, ios, installed, install } = useInstallApp();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 20000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const should = ready && !installed && !recentlyDismissed() && (canInstall || ios);
    setOpen(should);
  }, [ready, installed, canInstall, ios]);

  useEffect(() => { setPromptVisible('install', open); }, [open]);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* sem armazenamento */ }
    setOpen(false);
  };

  const onInstall = async () => {
    if (ios) { setShowSteps(true); return; }
    const ok = await install();
    if (ok) setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-label="Instalar o app FestCore"
          className="fixed z-[65] left-3 right-3 md:left-auto md:right-6 md:w-[360px]"
          style={{ bottom: 'calc(var(--safe-bottom) + var(--mobile-bottom-h) + 20px)' }}
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
          <div className="glass-strong rounded-3xl p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#F4F3FF' }}>
                <img src="/icons/icon-192.png" alt="" className="h-9 w-9 object-contain" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Instale o FestCore</p>
                <p className="mt-0.5 text-[13px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>
                  Abra com um toque, como um aplicativo, e receba os avisos de visitas, contratos e pagamentos.
                </p>
              </div>
              <button type="button" onClick={dismiss} aria-label="Agora não" className="h-8 w-8 -mr-1 -mt-1 flex items-center justify-center rounded-xl hover:bg-black/[0.05]">
                <X size={16} />
              </button>
            </div>

            {showSteps ? (
              <ol className="mt-4 space-y-2.5">
                {[
                  { icon: Share, text: <>Toque em <b>Compartilhar</b> na barra do Safari</> },
                  { icon: SquarePlus, text: <>Escolha <b>Adicionar à Tela de Início</b></> },
                  { icon: Check, text: <>Toque em <b>Adicionar</b>. Pronto!</> },
                ].map((s, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-2xl px-3 py-2.5" style={{ background: 'var(--fc-bg)' }}>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold text-white" style={{ background: '#5B50F0' }}>{i + 1}</span>
                    <s.icon size={18} style={{ color: '#5B50F0' }} />
                    <span className="text-[13px]" style={{ color: 'var(--fc-text-700)' }}>{s.text}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={dismiss} className="h-11 flex-1 rounded-2xl text-sm font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>
                  Agora não
                </button>
                <button type="button" onClick={onInstall}
                        className="h-11 flex-[1.4] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 active:scale-[0.98]"
                        style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 8px 20px -8px rgba(91,80,240,0.6)' }}>
                  {ios ? <Smartphone size={16} /> : <Download size={16} />} {ios ? 'Como instalar' : 'Instalar app'}
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
