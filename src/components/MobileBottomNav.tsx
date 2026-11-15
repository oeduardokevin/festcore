import { Link, useLocation } from "react-router-dom";
import { Home, Calendar, Users, Menu, Plus, Lock } from "lucide-react";
import { motion } from "framer-motion";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { currentSection } from "@/lib/navigation";

// Barra de baixo do celular: 4 atalhos + botão central "+" (ações rápidas).
const LEFT = [
  { to: "/dashboard", label: "Início", icon: Home, feature: "" },
  { to: "/agenda", label: "Agenda", icon: Calendar, feature: "tab_agenda" },
];
const RIGHT = [
  { to: "/clients", label: "Clientes", icon: Users, feature: "tab_clients" },
];
const MORE_SECTIONS = ["/settings", "/financial", "/financial-ai", "/reports", "/budgets", "/marketing", "/visits", "/contracts"];

export const openQuickActions = () => window.dispatchEvent(new Event("fc:quick-actions"));

export default function MobileBottomNav({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { pathname } = useLocation();
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const section = currentSection(pathname);

  const Tab = ({ item }: { item: typeof LEFT[number] }) => {
    const Icon = item.icon;
    const active = section === item.to;
    const locked = !!item.feature && !canAccess(item.feature);
    const cls = "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold min-h-[48px]";
    if (locked) {
      return (
        <button type="button" onClick={() => toast.error("Disponível em um plano superior")} className={cls} style={{ color: "var(--fc-text-300)" }}>
          <Icon size={22} strokeWidth={1.7} />
          <span>{item.label}</span>
          <Lock size={10} className="absolute top-1.5 right-[26%]" />
        </button>
      );
    }
    return (
      <Link to={`/${tenantSlug}${item.to}`} className={cls} aria-current={active ? "page" : undefined}
            style={{ color: active ? "var(--fc-primary)" : "var(--fc-text-500)" }}>
        {active && (
          <motion.span layoutId="fc-tab-pill" className="absolute inset-x-3 top-1 bottom-1 rounded-2xl -z-10"
                       style={{ background: "rgb(91 80 240 / 0.10)" }} transition={{ type: "spring", stiffness: 500, damping: 38 }} />
        )}
        <Icon size={22} strokeWidth={active ? 2.3 : 1.7} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <nav className="fixed bottom-0 inset-x-0 z-50 md:hidden px-3"
         style={{ paddingBottom: "calc(var(--safe-bottom) + 8px)" }} aria-label="Menu">
      <div className="glass-strong relative flex items-stretch rounded-[22px] px-1" style={{ height: "var(--mobile-bottom-h)" }}>
        {LEFT.map((i) => <Tab key={i.to} item={i} />)}

        <div className="flex flex-1 items-center justify-center">
          <button type="button" onClick={openQuickActions} aria-label="Criar novo: reserva, cliente, visita ou lançamento"
                  className="-mt-7 h-14 w-14 rounded-2xl flex items-center justify-center text-white active:scale-95 transition-transform"
                  style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)", boxShadow: "0 10px 24px -6px rgba(91,80,240,0.55)" }}>
            <Plus size={26} strokeWidth={2.6} />
          </button>
        </div>

        {RIGHT.map((i) => <Tab key={i.to} item={i} />)}

        <button type="button" onClick={onOpenMenu}
                className="relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold min-h-[48px]"
                style={{ color: MORE_SECTIONS.includes(section) ? "var(--fc-primary)" : "var(--fc-text-500)" }}>
          <Menu size={22} strokeWidth={1.8} />
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
