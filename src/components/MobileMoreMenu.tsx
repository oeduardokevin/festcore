import { Link, useLocation } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  FileText,
  Lock,
  Megaphone,
  Receipt,
  Settings,
  Sparkles,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/contexts/TenantContext";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";

type MoreItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  feature?: string;
};

const moreItems: MoreItem[] = [
  { to: "/agenda", label: "Agenda", icon: Calendar, feature: "tab_agenda" },
  { to: "/budgets", label: "Orçamentos", icon: Receipt, feature: "tab_budgets" },
  { to: "/financial", label: "Financeiro", icon: Wallet, feature: "tab_financial" },
  { to: "/financial-ai", label: "IA Financeira", icon: Sparkles, feature: "tab_financial_ai" },
  { to: "/marketing", label: "Marketing", icon: Megaphone, feature: "tab_marketing" },
  { to: "/reports", label: "Relatórios", icon: BarChart3, feature: "tab_reports" },
  { to: "/settings", label: "Configurações", icon: Settings },
];

export default function MobileMoreMenu({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { pathname } = useLocation();
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const currentPath = "/" + (pathname.split("/")[2] || "dashboard");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] md:hidden">
      <button
        className="absolute inset-0 bg-black/25 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Fechar menu"
      />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-[28px] border border-border bg-white shadow-2xl"
        style={{
          paddingBottom: "calc(var(--safe-bottom) + var(--mobile-bottom-h) + 12px)",
        }}
      >
        <div className="flex justify-center pt-2 pb-1">
          <div className="h-1 w-10 rounded-full bg-border" />
        </div>
        <div className="flex items-center justify-between px-5 py-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Mais opções
            </p>
            <h2 className="text-lg font-extrabold text-[#0F1117]">Navegação</h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 px-4 pb-3">
          {moreItems.map((item) => {
            const Icon = item.icon;
            const locked = !!item.feature && !canAccess(item.feature);
            const active = currentPath === item.to;
            const content = (
              <>
                <span
                  className="relative mb-2 flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{
                    background: active ? "#EEF0FD" : "#F7F8FA",
                    color: active ? "#5B50F0" : "#667085",
                  }}
                >
                  <Icon size={20} />
                  {locked && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#98A2B3] shadow-sm">
                      <Lock size={11} />
                    </span>
                  )}
                </span>
                <span className="text-center text-[11px] font-semibold leading-tight">
                  {item.label}
                </span>
              </>
            );

            if (locked) {
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => toast.error("Disponível no plano superior")}
                  className="flex min-h-[92px] flex-col items-center justify-center rounded-3xl border border-border bg-white px-2 text-muted-foreground/55"
                >
                  {content}
                </button>
              );
            }

            return (
              <Link
                key={item.to}
                to={`/${tenantSlug}${item.to}`}
                onClick={onClose}
                className={`flex min-h-[92px] flex-col items-center justify-center rounded-3xl border px-2 transition-all ${
                  active
                    ? "border-[#D9D6FE] bg-[#F4F3FF] text-[#5B50F0]"
                    : "border-border bg-white text-[#475467]"
                }`}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
