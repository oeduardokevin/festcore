import { Link, useLocation } from "react-router-dom";
import { Home, Calendar, Users, Menu, FileText, Lock } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { currentSection } from "@/lib/navigation";

// Barra de baixo do celular: as 4 telas principais + "Mais". Criar algo novo fica no topo do "Mais".
const TABS = [
  { to: "/dashboard", label: "Início", icon: Home, feature: "", screen: "" },
  { to: "/contracts", label: "Contratos", icon: FileText, feature: "tab_contracts", screen: "contratos" },
  { to: "/agenda", label: "Agenda", icon: Calendar, feature: "tab_agenda", screen: "agenda" },
  { to: "/clients", label: "Clientes", icon: Users, feature: "tab_clients", screen: "clientes" },
];
const MORE_SECTIONS = ["/settings", "/financial", "/financial-ai", "/reports", "/budgets", "/visits", "/site"];

export const openQuickActions = () => window.dispatchEvent(new Event("fc:quick-actions"));

export default function MobileBottomNav({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { pathname } = useLocation();
  const { tenant, canScreen } = useTenant();
  const { canAccess } = usePlanFeatures();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const section = currentSection(pathname);

  const Tab = ({ item }: { item: typeof TABS[number] }) => {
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
        {TABS.filter((i) => canScreen(i.screen)).map((i) => <Tab key={i.to} item={i} />)}
        <button type="button" onClick={onOpenMenu} className={`fc-nav-item ${moreActive ? "is-active" : ""}`} aria-haspopup="dialog">
          <span className="fc-nav-pill"><Menu size={21} strokeWidth={moreActive ? 2.3 : 1.9} /></span>
          <span className="fc-nav-label">Mais</span>
        </button>
      </div>
    </nav>
  );
}
