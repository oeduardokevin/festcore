import { Link, useLocation } from "react-router-dom";
import {
  ClipboardCheck,
  FileText,
  Users,
  LayoutDashboard,
  Lock,
  Menu,
} from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";

const items = [
  { to: "/dashboard", label: "Início", icon: LayoutDashboard, feature: "" },
  { to: "/clients", label: "Clientes", icon: Users, feature: "tab_clients" },
  { to: "/visits", label: "Visitas", icon: ClipboardCheck, feature: "tab_visits" },
  { to: "/contracts", label: "Contratos", icon: FileText, feature: "tab_contracts" },
];

export default function MobileBottomNav({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { pathname } = useLocation();
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const currentPath = "/" + (pathname.split("/")[2] || "dashboard");

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-border bg-card/95 backdrop-blur-lg"
      style={{
        height: "calc(var(--safe-bottom) + var(--mobile-bottom-h))",
        paddingBottom: "var(--safe-bottom)",
      }}
    >
      <div className="flex items-stretch justify-around" style={{ height: "var(--mobile-bottom-h)" }}>
        {items.map((item) => {
          const active = currentPath === item.to;
          const locked = !!item.feature && !canAccess(item.feature);
          const Icon = item.icon;
          if (locked) {
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => toast.error("Disponível no plano superior")}
                className="relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted-foreground/45"
                style={{ fontFamily: "var(--font-body)" }}
              >
                <Icon size={21} strokeWidth={1.6} />
                <span>{item.label}</span>
                <Lock size={11} className="absolute top-2 right-[22%]" />
              </button>
            );
          }
          return (
            <Link
              key={item.to}
              to={`/${tenantSlug}${item.to}`}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-150 ${
                active
                  ? "text-primary"
                  : "text-muted-foreground"
              }`}
              style={{ fontFamily: "var(--font-body)" }}
            >
              <Icon size={22} strokeWidth={active ? 2.2 : 1.6} />
              <span>{item.label}</span>
              {active && (
                <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-primary" />
              )}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenMenu}
          className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-150 ${
            ["/settings", "/financial", "/financial-ai", "/agenda", "/reports", "/budgets", "/marketing"].includes(currentPath)
              ? "text-primary"
              : "text-muted-foreground"
          }`}
          style={{ fontFamily: "var(--font-body)" }}
        >
          <span className="relative">
            <Menu size={22} />
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-300 ring-2 ring-card" />
          </span>
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
