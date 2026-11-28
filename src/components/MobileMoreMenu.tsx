import { Link, useLocation } from "react-router-dom";
import { X, Lock, ChevronRight, FileText, CalendarClock, DollarSign, ScanLine, Sun, Moon, Smartphone } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { AnimatePresence, motion } from "framer-motion";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { NAV_GROUPS, SETTINGS_ITEM, currentSection, findNavItem, screenOfPath, type NavItem } from "@/lib/navigation";
import { SupportMenuItem } from "@/components/support/SupportMenuItem";

// Gaveta "Mais" do celular: criar algo novo, tema claro/escuro e as demais telas.
export default function MobileMoreMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pathname, search } = useLocation();
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const { canScreen } = useTenant();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const current = findNavItem(currentSection(pathname), search);
  const theme = useTheme();

  const Row = ({ item }: { item: NavItem }) => {
    const Icon = item.icon;
    const locked = !!item.feature && !canAccess(item.feature);
    const active = current?.to === item.to;
    const inner = (
      <>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ background: active ? "rgb(91 80 240 / 0.12)" : "var(--fc-bg)", color: active ? "var(--fc-primary)" : "var(--fc-text-500)" }}>
          <Icon size={19} />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block text-[14px] font-bold" style={{ color: locked ? "var(--fc-text-300)" : "var(--fc-text-900)" }}>{item.label}</span>
          <span className="block text-[12px] leading-snug" style={{ color: "var(--fc-text-500)" }}>{item.hint}</span>
        </span>
        {locked ? <Lock size={14} style={{ color: "var(--fc-text-300)" }} /> : <ChevronRight size={16} style={{ color: "var(--fc-text-300)" }} />}
      </>
    );
    const cls = "flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 active:scale-[0.99]";
    if (locked) {
      return <button type="button" className={cls} onClick={() => toast.error(`${item.label}: disponível em um plano superior`)}>{inner}</button>;
    }
    return <Link to={`/${tenantSlug}${item.to}`} onClick={onClose} className={cls} style={active ? { background: "rgb(91 80 240 / 0.06)" } : undefined}>{inner}</Link>;
  };

  const MAIN = ["/dashboard", "/contracts", "/agenda", "/clients"];
  const create = [
    { label: "Contrato", icon: FileText, tone: "var(--fc-contract)", path: "/contracts?new=1", feature: "tab_contracts" },
    { label: "Visita", icon: CalendarClock, tone: "var(--fc-receivable)", path: "/visits?new=1", feature: "tab_visits" },
    { label: "Entrada", icon: DollarSign, tone: "var(--fc-income)", path: "/financial?action=new", feature: "tab_financial" },
    { label: "Comprovante", icon: ScanLine, tone: "var(--fc-pending)", path: "/financial?action=receipt", feature: "ai_receipts" },
  ].filter((c) => canAccess(c.feature) && canScreen(screenOfPath(c.path)));

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] md:hidden">
          <motion.button className="absolute inset-0 bg-black/35 backdrop-blur-[3px]" onClick={onClose} aria-label="Fechar menu"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div role="dialog" aria-modal="true" aria-label="Mais"
            className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px]"
            style={{ background: "var(--fc-surface)", boxShadow: "0 -20px 60px -20px rgba(0,0,0,.35)" }}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            {/* Topo fixo (a lista rola por baixo dele, sem passar por trás do texto) */}
            <div className="shrink-0 px-5 pb-3 pt-2" style={{ borderBottom: "1px solid var(--fc-line)" }}>
              <div className="mx-auto h-1.5 w-10 rounded-full" style={{ background: "var(--fc-border-md)" }} />
              <div className="flex items-center justify-between pt-3">
                <p className="text-[20px] font-extrabold tracking-tight" style={{ color: "var(--fc-text-900)" }}>Mais</p>
                <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]" aria-label="Fechar" style={{ color: "var(--fc-text-500)" }}>
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 20px)" }}>
              {create.length > 0 && (
                <div className="mb-4">
                  <p className="px-2 pb-2 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>Criar</p>
                  <div className="grid grid-cols-4 gap-2 px-1">
                    {create.map((c) => (
                      <Link key={c.label} to={`/${tenantSlug}${c.path}`} onClick={onClose} className="fc-shortcut !py-2.5">
                        <span className="fc-shortcut-icon" style={{ background: `color-mix(in oklab, ${c.tone} 16%, transparent)`, color: c.tone }}><c.icon size={20} /></span>
                        <span className="max-w-full truncate text-[11.5px]">{c.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="mb-4 px-1">
                <p className="px-1 pb-2 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>Aparência</p>
                <div className="grid grid-cols-3 gap-1 rounded-2xl p-1" role="radiogroup" aria-label="Tema do sistema" style={{ background: "var(--fc-bg)" }}>
                  {([
                    { v: "light", label: "Claro", icon: Sun },
                    { v: "dark", label: "Escuro", icon: Moon },
                    { v: "system", label: "Automático", icon: Smartphone },
                  ] as const).map((o) => (
                    <button key={o.v} type="button" role="radio" aria-checked={theme.choice === o.v} onClick={() => theme.setTheme(o.v)}
                            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-bold transition"
                            style={theme.choice === o.v ? { background: "var(--fc-surface)", color: "var(--fc-primary)", boxShadow: "0 1px 3px rgba(16,24,40,.12)" } : { color: "var(--fc-text-500)" }}>
                      <o.icon size={17} /> {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {NAV_GROUPS.map((g) => {
                const items = g.items.filter((i) => !MAIN.includes(i.to) && canScreen(i.screen));
                if (!items.length) return null;
                return (
                  <div key={g.title} className="mb-3">
                    <p className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>{g.title}</p>
                    {items.map((i) => <Row key={i.to} item={i} />)}
                  </div>
                );
              })}
              <div className="mb-1">
                <p className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>Conta e ajuda</p>
                <Row item={SETTINGS_ITEM} />
                <SupportMenuItem variant="sheet" onClick={onClose} />
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
