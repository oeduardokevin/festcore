import { useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import NotificationCenter from "@/components/NotificationCenter";
import GlobalSearch from "@/components/GlobalSearch";
import { useTenant } from "@/contexts/TenantContext";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "",
  "/clients": "Clientes",
  "/contracts": "Contratos",
  "/financial": "Financeiro",
  "/agenda": "Agenda",
  "/reports": "Relatórios",
  "/visits": "Visitas",
  "/settings": "Configurações",
  "/budgets": "Orçamentos",
  "/marketing": "Marketing",
};

export default function MobileTopBar({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { pathname } = useLocation();
  const { tenant } = useTenant();
  const companyName = tenant?.name || "Dashboard";
  const currentPath = "/" + (pathname.split("/")[2] || "dashboard");
  const title = PAGE_TITLES[currentPath] || companyName;

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 md:hidden border-b border-border bg-card/95 backdrop-blur-lg"
      style={{
        paddingTop: "var(--safe-top)",
        height: "calc(var(--safe-top) + var(--mobile-header-h))",
      }}
    >
      <div
        className="flex items-center gap-3 px-4"
        style={{ height: "var(--mobile-header-h)" }}
      >
        <button
          onClick={onOpenMenu}
          className="relative flex items-center justify-center w-10 h-10 -ml-1 rounded-2xl text-white shadow-sm active:scale-95 transition-transform"
          style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}
          aria-label="Abrir menu"
        >
          <Menu size={22} />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-300 ring-2 ring-white" />
        </button>
        <h1
          className="text-base font-semibold tracking-tight truncate flex-1"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h1>

        {/* Global search (icon trigger) */}
        <GlobalSearch variant="icon" />

        {/* Notification center */}
        <NotificationCenter />
      </div>
    </header>
  );
}
