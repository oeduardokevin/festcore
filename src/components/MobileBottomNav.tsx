import { Link, useLocation } from "react-router-dom";
import { Home, Calendar, Users, Menu, Plus, Lock } from "lucide-react";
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
    if (locked) {
      return (
        <button type="button" onClick={() => toast.error("Disponível em um plano superior")} className="fc-nav-item" style={{ opacity: 0.55 }} aria-label={`${item.label} (plano superior)`}>
          <span className="fc-nav-pill relative"><Icon size={21} strokeWidth={1.8} /><Lock size={10} className="absolute -right-0.5 top-0" /></span>
          <span className="fc-nav-label">{item.label}</span>
        </button>
      );
    }
    return (
      <Link to={`/${tenantSlug}${item.to}`} className={`fc-nav-item ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined}>
        <span className="fc-nav-pill"><Icon size={21} strokeWidth={active ? 2.3 : 1.9} /></span>
        <span className="fc-nav-label">{item.label}</span>
      </Link>
    );
  };
  const moreActive = MORE_SECTIONS.includes(section);

  return (
    <nav className="fc-bottom-nav md:hidden" aria-label="Menu">
      <div className="fc-nav-bar fc-liquid-glass">
        {LEFT.map((i) => <Tab key={i.to} item={i} />)}
        <button type="button" onClick={openQuickActions} aria-label="Criar novo: reserva, cliente, visita ou lançamento" className="fc-nav-fab">
          <Plus size={26} strokeWidth={2.6} />
        </button>
        {RIGHT.map((i) => <Tab key={i.to} item={i} />)}
        <button type="button" onClick={onOpenMenu} className={`fc-nav-item ${moreActive ? "is-active" : ""}`} aria-haspopup="dialog">
          <span className="fc-nav-pill"><Menu size={21} strokeWidth={moreActive ? 2.3 : 1.9} /></span>
          <span className="fc-nav-label">Mais</span>
        </button>
      </div>
    </nav>
  );
}
