import { Link, useLocation } from "react-router-dom";
import { X, Lock, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { NAV_GROUPS, SETTINGS_ITEM, currentSection, findNavItem, type NavItem } from "@/lib/navigation";
import { SupportMenuItem } from "@/components/support/SupportMenuItem";

// Gaveta "Mais" do celular: todas as telas, cada uma com a frase do que faz.
export default function MobileMoreMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pathname, search } = useLocation();
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const current = findNavItem(currentSection(pathname), search);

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

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] md:hidden">
          <motion.button className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} aria-label="Fechar menu"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div role="dialog" aria-label="Todas as telas"
            className="glass-strong absolute inset-x-0 bottom-0 max-h-[86vh] overflow-y-auto rounded-t-[28px] px-3 pt-2"
            style={{ paddingBottom: "calc(var(--safe-bottom) + 20px)" }}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="sticky top-0 z-10 -mx-3 px-3 pt-1 pb-2" style={{ background: "var(--fc-glass-bg-strong)" }}>
              <div className="mx-auto h-1.5 w-10 rounded-full" style={{ background: "var(--fc-border-md)" }} />
              <div className="flex items-center justify-between px-2 pt-3">
                <p className="text-lg font-extrabold" style={{ color: "var(--fc-text-900)" }}>Todas as telas</p>
                <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-black/[0.05]" aria-label="Fechar">
                  <X size={18} />
                </button>
              </div>
            </div>
            {NAV_GROUPS.map((g) => (
              <div key={g.title} className="mb-3">
                <p className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>{g.title}</p>
                {g.items.map((i) => <Row key={i.to} item={i} />)}
              </div>
            ))}
            <div className="mb-3">
              <p className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--fc-text-300)" }}>Conta e ajuda</p>
              <Row item={SETTINGS_ITEM} />
              <SupportMenuItem variant="sheet" onClick={onClose} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
