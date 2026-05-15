import { useLocation, useNavigate } from "react-router-dom";
import NotificationCenter from "@/components/NotificationCenter";
import GlobalSearch from "@/components/GlobalSearch";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/hooks/useAuth";
import { LogOut, Settings } from "lucide-react";
import { useState } from "react";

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

export default function MobileTopBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const { user, signOut } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const companyName = tenant?.name || "Dashboard";
  const currentPath = "/" + (pathname.split("/")[2] || "dashboard");
  const title = PAGE_TITLES[currentPath] || companyName;
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const fullName = (user?.user_metadata?.full_name as string) || "";
  const initials = fullName.trim()
    ? fullName.trim().split(/\s+/).slice(0, 2).map((w: string) => w[0].toUpperCase()).join("")
    : (user?.email?.[0] || "U").toUpperCase();
  const displayName = fullName.trim().split(/\s+/)[0] || user?.email?.split("@")[0] || "Usuário";

  return (
    <>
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


        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm"
          style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}
          aria-label="Abrir perfil"
        >
          {initials}
        </button>
      </div>
    </header>
    {profileOpen && (
      <div className="fixed inset-0 z-[90] md:hidden">
        <button
          className="absolute inset-0 bg-black/25 backdrop-blur-[3px]"
          onClick={() => setProfileOpen(false)}
          aria-label="Fechar perfil"
        />
        <div
          className="fc-panel-enter absolute right-3 left-3 rounded-3xl border p-4 shadow-2xl"
          style={{
            top: "calc(var(--safe-top) + var(--mobile-header-h) + 10px)",
            background: 'var(--fc-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div className="flex items-center gap-3 pb-4" style={{ borderBottom: '1px solid var(--fc-border)' }}>
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="font-bold truncate" style={{ color: 'var(--fc-text-900)' }}>{displayName}</p>
              <p className="text-xs text-muted-foreground truncate">{tenant?.name || companyName}</p>
            </div>
          </div>

          <div className="grid gap-2 pt-3">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                if (tenantSlug) navigate(`/${tenantSlug}/settings`);
              }}
              className="flex h-12 items-center gap-3 rounded-2xl px-3 text-sm font-semibold hover:bg-muted transition-colors"
              style={{ color: 'var(--fc-text-700)' }}
            >
              <Settings size={18} /> Configurações
            </button>
            <button
              type="button"
              onClick={async () => {
                setProfileOpen(false);
                await signOut();
                navigate("/auth", { replace: true });
              }}
              className="flex h-12 items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-destructive hover:bg-destructive/10 transition-colors"
            >
              <LogOut size={18} /> Sair da conta
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
