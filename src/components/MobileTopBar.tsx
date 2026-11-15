import { useLocation, useNavigate } from "react-router-dom";
import NotificationCenter from "@/components/NotificationCenter";
import GlobalSearch from "@/components/GlobalSearch";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/hooks/useAuth";
import { LogOut, Settings } from "lucide-react";
import { useState } from "react";
import { currentSection, findNavItem } from "@/lib/navigation";



export default function MobileTopBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const { user, signOut } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const companyName = tenant?.name || "Dashboard";
  const { search } = useLocation();
  const section = currentSection(pathname);
  const title = section === "/dashboard" ? companyName : (findNavItem(section, search)?.label || companyName);
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const fullName = (user?.user_metadata?.full_name as string) || "";
  const initials = fullName.trim()
    ? fullName.trim().split(/\s+/).slice(0, 2).map((w: string) => w[0].toUpperCase()).join("")
    : (user?.email?.[0] || "U").toUpperCase();
  const displayName = fullName.trim().split(/\s+/)[0] || user?.email?.split("@")[0] || "Usuário";

  const logo = tenant?.logo_url;
  const eyebrow = section === "/dashboard" ? "Início" : companyName;

  return (
    <>
    <header className="fc-mhead fixed top-0 left-0 right-0 z-50 md:hidden" style={{ paddingTop: "var(--safe-top)", height: "calc(var(--safe-top) + var(--mobile-header-h))" }}>
      <div className="flex items-center gap-2.5 px-4" style={{ height: "var(--mobile-header-h)" }}>
        <button type="button" onClick={() => tenantSlug && navigate(`/${tenantSlug}/dashboard`)} aria-label="Ir para o Início"
                className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[14px]" style={{ background: logo ? "var(--fc-surface)" : "linear-gradient(135deg, #5B50F0, #7A5AF8)", boxShadow: "0 4px 14px -6px rgba(91,80,240,.5)" }}>
          {logo ? <img src={logo} alt="" className="h-full w-full object-contain p-1" /> : <span className="text-[15px] font-extrabold text-white">{(companyName[0] || "F").toUpperCase()}</span>}
        </button>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[11.5px] font-semibold" style={{ color: "var(--fc-text-500)" }}>{eyebrow}</p>
          <h1 className="truncate text-[17px] font-extrabold tracking-tight" style={{ color: "var(--fc-text-900)" }}>{title}</h1>
        </div>
        <div className="fc-mhead-group flex items-center">
          <GlobalSearch variant="icon" />
          <span className="h-5 w-px" style={{ background: "var(--fc-line)" }} aria-hidden />
          <NotificationCenter />
        </div>
        <button type="button" onClick={() => setProfileOpen(true)} aria-label="Abrir perfil"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[12.5px] font-bold text-white"
                style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)", boxShadow: "0 0 0 2px var(--fc-surface), 0 4px 12px -4px rgba(91,80,240,.6)" }}>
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
