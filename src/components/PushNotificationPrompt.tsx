import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { useNotificationPermission } from "@/hooks/useContractNotifications";
import { useTenant } from "@/contexts/TenantContext";
import { isOtherPromptVisible, setPromptVisible } from "@/components/pwa/InstallAppPrompt";

const DISMISS_KEY = "fc-push-prompt-dismissed-at";
const DISMISS_DAYS = 5;

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 86400000;
  } catch { return false; }
}

/** Convite para ligar as notificações desta empresa neste aparelho. */
export function PushNotificationPrompt() {
  const { tenant } = useTenant();
  const { permission, isSubscribed, busy, support, subscribeToPush } = useNotificationPermission();
  const [dismissed, setDismissed] = useState(recentlyDismissed);
  const [ready, setReady] = useState(false);
  const [otherVisible, setOtherVisible] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 6000);
    const onPrompts = () => setOtherVisible(isOtherPromptVisible("push"));
    window.addEventListener("fc:prompts", onPrompts);
    return () => { window.clearTimeout(t); window.removeEventListener("fc:prompts", onPrompts); };
  }, []);

  const open = ready && !dismissed && !otherVisible && support === "ok" && !!tenant
    && !isSubscribed && permission !== "denied";

  useEffect(() => { setPromptVisible("push", open); }, [open]);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* sem armazenamento */ }
    setDismissed(true);
  };

  const activate = async () => {
    const ok = await subscribeToPush();
    if (ok) {
      toast.success("Notificações ligadas!", { description: "Você vai receber os avisos mesmo com o app fechado." });
      setDismissed(true);
    } else if (Notification.permission === "denied") {
      toast.error("As notificações foram bloqueadas", { description: "Libere nas configurações do navegador ou do celular para receber os avisos." });
      setDismissed(true);
    } else {
      toast.error("Não foi possível ligar agora", { description: "Tente de novo em Configurações → Notificações." });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-label="Ligar notificações"
          className="fixed z-[64] left-3 right-3 md:left-auto md:right-6 md:w-[360px]"
          style={{ bottom: "calc(var(--safe-bottom) + var(--mobile-bottom-h) + 20px)" }}
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}>
          <div className="glass-strong rounded-3xl p-4">
            <div className="flex items-start gap-3">
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: "#F4F3FF", color: "#5B50F0" }}>
                <Bell size={22} />
                <span className="absolute top-2.5 right-3 h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: "#F97316" }} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>Ligar as notificações?</p>
                <p className="mt-0.5 text-[13px] leading-snug" style={{ color: "var(--fc-text-500)" }}>
                  Saiba na hora quando alguém agendar uma visita, assinar um contrato ou pagar o sinal em {tenant?.name}.
                </p>
              </div>
              <button type="button" onClick={dismiss} aria-label="Agora não" className="h-8 w-8 -mr-1 -mt-1 flex items-center justify-center rounded-xl hover:bg-black/[0.05]">
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={dismiss} className="h-11 flex-1 rounded-2xl text-sm font-semibold hover:bg-black/[0.04]" style={{ color: "var(--fc-text-500)" }}>
                Agora não
              </button>
              <button type="button" onClick={activate} disabled={busy}
                      className="h-11 flex-[1.4] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]"
                      style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)", boxShadow: "0 8px 20px -8px rgba(91,80,240,0.6)" }}>
                <Bell size={16} /> {busy ? "Ligando..." : "Ligar notificações"}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
