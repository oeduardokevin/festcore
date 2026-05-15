import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, FileText, BarChart3, LogOut, Settings,
  CalendarClock, Receipt, Calendar, Wallet, Sparkles, Megaphone,
  ChevronDown, Lock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, useEffect } from "react";
import { useContractNotifications } from "@/hooks/useContractNotifications";
import NotificationCenter from "@/components/NotificationCenter";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileBottomNav from "@/components/MobileBottomNav";
import MobileTopBar from "@/components/MobileTopBar";
import MobileMoreMenu from "@/components/MobileMoreMenu";
import IOSInstallBanner from "@/components/IOSInstallBanner";
import { supabase } from "@/integrations/supabase/client";
import GlobalSearch from "@/components/GlobalSearch";
import { QuickActionButton } from "@/components/QuickActionButton";
import { TrialExpiringModal } from "@/components/TrialExpiringModal";
import { useTenant } from "@/contexts/TenantContext";
import { FestCoreLogo } from "@/components/ui/fc-components";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
// Import removido
import { TrialExpiredGuard } from "@/components/TrialExpiredGuard";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { TourOverlay } from "@/components/onboarding/TourOverlay";

type NavItem = { to: string; label: string; icon: LucideIcon };

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  return raw as Record<string, any>;
}

const ROUTE_FEATURES: Record<string, string> = {
  '/dashboard': '',
  '/clients': 'tab_clients',
  '/contracts': 'tab_contracts',
  '/financial': 'tab_financial',
  '/visits': 'tab_visits',
  '/budgets': 'tab_budgets',
  '/agenda': 'tab_agenda',
  '/reports': 'tab_reports',
  '/marketing': 'tab_marketing',
  '/financial-ai': 'tab_financial_ai',
};

const mainNav: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/clients", label: "Clientes", icon: Users },
  { to: "/visits", label: "Visitas", icon: CalendarClock },
  { to: "/contracts", label: "Contratos", icon: FileText },
  { to: "/budgets", label: "Orçamentos", icon: Receipt },
  { to: "/agenda", label: "Agenda", icon: Calendar },
];

const financialNav: NavItem[] = [
  { to: "/financial", label: "Financeiro", icon: Wallet },
  { to: "/financial-ai", label: "IA Financeira", icon: Sparkles },
];

const growthNav: NavItem[] = [
  { to: "/marketing", label: "Marketing", icon: Megaphone },
  { to: "/reports", label: "Relatórios", icon: BarChart3 },
];

const allNav: NavItem[] = [
  ...mainNav,
  ...financialNav,
  ...growthNav,
  { to: "/settings", label: "Configurações", icon: Settings },
];

function SidebarNavLink({
  item,
  active,
  onClick,
  locked,
  href,
  badge,
}: {
  item: NavItem;
  active: boolean;
  onClick?: () => void;
  locked?: boolean;
  href: string;
  badge?: number;
}) {
  const Icon = item.icon;

  if (locked) {
    return (
      <button
        onClick={onClick}
        className="flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] text-[13px] font-medium w-full cursor-not-allowed"
        style={{ color: '#D0D5DD' }}
      >
        <Icon size={16} strokeWidth={1.8} />
        <span className="flex-1 text-left">{item.label}</span>
        <Lock size={12} style={{ color: '#98A2B3', flexShrink: 0 }} />
      </button>
    );
  }

  return (
    <Link
      to={href}
      onClick={onClick}
      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] text-[13px] w-full ${
        active
          ? "font-semibold fc-sidebar-active"
          : "fc-sidebar-inactive font-medium"
      }`}
    >
      <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />
      <span className="flex-1">{item.label}</span>
      {badge != null && badge > 0 && (
        <span className="min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1 shrink-0">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const { user, signOut } = useAuth();
  const isMobile = useIsMobile();
  const { tenant, isTrialing, trialDaysLeft } = useTenant();
  useContractNotifications();

  const brandSettings = parseSettings(tenant?.settings);
  const brandColor = brandSettings.primary_color || "#5B50F0";
  const brandAccent = brandSettings.accent_color || brandColor;

  const companyName = tenant?.name || "Minha Empresa";
  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const tenantPath = (path: string) => `/${tenantSlug}${path}`;

  const { canAccess } = usePlanFeatures();

  const fullName = (user?.user_metadata?.full_name as string) || "";
  const initials = fullName.trim()
    ? fullName.trim().split(/\s+/).slice(0, 2).map((w: string) => w[0].toUpperCase()).join("")
    : (user?.email?.[0] || "U").toUpperCase();
  const displayName =
    fullName.trim().split(/\s+/)[0] || user?.email?.split("@")[0] || "Usuário";

  const currentPath =
  "/" + (location.pathname.split("/")[2] || "dashboard");

const currentLabel =
  allNav.find(
    (i) => i.to === currentPath
  )?.label || "";

  return (
    <TrialExpiredGuard>
    <div className="flex min-h-screen" style={{ background: "var(--fc-bg)" }}>
      {/* Mobile overlay */}
      {mobileOpen && !isMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ─── Sidebar ─── */}
      <aside
        className={`z-50 flex shrink-0 flex-col w-[220px] ${
          isMobile
            ? "hidden"
            : "md:sticky md:top-0 md:h-screen"
        }`}
        style={{ background: 'var(--fc-surface)', borderRight: '1px solid var(--fc-border)' }}
      >
        {/* Logo */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 shrink-0">
          <FestCoreLogo />
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-lg text-[#667085] hover:bg-[#F7F8FA] transition-colors"
              aria-label="Fechar menu"
            >
              ×
            </button>
          )}
        </div>

        <div className="mx-5 h-px mb-4 shrink-0" style={{ background: 'var(--fc-border)' }} />

        {/* Mini profile */}
        <div className="px-3 mb-4 shrink-0">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
              style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandAccent})` }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-bold truncate" style={{ color: "var(--fc-text-900)" }}>
                {displayName}
              </p>
              <p className="text-[11px] truncate" style={{ color: "var(--fc-text-500)" }}>
                {tenant?.name || companyName}
              </p>
            </div>
          </div>
        </div>

        <div className="mx-5 h-px mb-3 shrink-0" style={{ background: 'var(--fc-border)' }} />

        {/* Nav */}
        <nav className="flex-1 px-3 overflow-y-auto space-y-4 min-h-0">
          {/* Main items */}
          <div className="space-y-0.5">
            {mainNav.map((item) => {
  const featureId =
    ROUTE_FEATURES[item.to] ?? '';

  const locked =
    !!featureId &&
    !canAccess(featureId);

  return (
    <SidebarNavLink
      key={item.to}
      item={item}
      active={currentPath === item.to}
      locked={locked}
      href={tenantPath(item.to)}
      badge={undefined}
      onClick={() => {

        if (locked) {

          toast.error(
            'Disponível no plano superior'
          );

          return;
        }

        setMobileOpen(false);
      }}
    />
  );
})}
          </div>

          {/* Financeiro */}
          <div>
            <p
              className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--fc-text-300)" }}
            >
              Financeiro
            </p>
            <div className="space-y-0.5">
              {financialNav.map((item) => {
  const featureId =
    ROUTE_FEATURES[item.to] ?? '';

  const locked =
    !!featureId &&
    !canAccess(featureId);

  return (
    <SidebarNavLink
      key={item.to}
      item={item}
      active={currentPath === item.to}
      locked={locked}
      href={tenantPath(item.to)}
      onClick={() => {

        if (locked) {

          toast.error(
            'Disponível no plano superior'
          );

          return;
        }

        setMobileOpen(false);
      }}
    />
  );
})}
            </div>
          </div>

          {/* Crescimento */}
          <div>
            <p
              className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--fc-text-300)" }}
            >
              Crescimento
            </p>
            <div className="space-y-0.5">
              {growthNav.map((item) => {
  const featureId =
    ROUTE_FEATURES[item.to] ?? '';

  const locked =
    !!featureId &&
    !canAccess(featureId);

  return (
    <SidebarNavLink
      key={item.to}
      item={item}
      active={currentPath === item.to}
      locked={locked}
      href={tenantPath(item.to)}
      onClick={() => {

        if (locked) {

          toast.error(
            'Disponível no plano superior'
          );

          return;
        }

        setMobileOpen(false);
      }}
    />
  );
})}
            </div>
          </div>
        </nav>

        {/* Footer */}
        <div className="shrink-0 px-3 pb-5 pt-3">
          <div className="mx-2 h-px mb-3" style={{ background: 'var(--fc-border)' }} />

          {isTrialing && (
            <button
              onClick={() => navigate(tenantPath("/settings?tab=plano"))}
              className="mb-3 w-full flex items-center justify-center px-3 py-1.5"
              style={{
                background: "#FFFAEB",
                border: "1px solid #FEDF89",
                borderRadius: 20,
              }}
            >
              <span style={{ color: "#B54708", fontSize: 11, fontWeight: 600 }}>
                Trial · {trialDaysLeft} dia{trialDaysLeft !== 1 ? "s" : ""}
              </span>
            </button>
          )}

          <SidebarNavLink
            item={{ to: "/settings", label: "Configurações", icon: Settings }}
            active={currentPath === "/settings"}
            href={tenantPath("/settings")}
            onClick={() => setMobileOpen(false)}
          />
          <button
            onClick={signOut}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] text-[13px] font-medium fc-sidebar-inactive transition-colors w-full mt-0.5"
          >
            <LogOut size={16} strokeWidth={1.8} />
            Sair
          </button>
        </div>
      </aside>

      {/* ─── Main ─── */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Trial warning banner */}
        {/* Trial banner laranja removido */}

        {/* Desktop topbar */}
        <header
          className="hidden md:flex items-center justify-between px-6 h-16 sticky top-0 z-30 transition-colors"
          style={{ background: 'var(--fc-surface)', borderBottom: '1px solid var(--fc-border)', boxShadow: "var(--fc-shadow-xs)" }}
        >
          <div className="flex items-center gap-3">
            <h2 className="text-[15px] font-bold" style={{ color: "var(--fc-text-900)" }}>
              {currentLabel}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <GlobalSearch />
            <NotificationCenter />
            <div className="w-px h-6 bg-[#EAECF0]" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#F7F8FA] transition-colors outline-none">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandAccent})` }}
                  >
                    {initials}
                  </div>
                  <span
                    className="text-[13px] font-semibold hidden lg:block"
                    style={{ color: "#0F1117" }}
                  >
                    {displayName}
                  </span>
                  <ChevronDown size={13} style={{ color: "#667085" }} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => navigate(tenantPath("/settings"))}>
                  <Settings size={14} className="mr-2" /> Configurações
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={signOut}
                  className="text-red-600 focus:text-red-600"
                >
                  <LogOut size={14} className="mr-2" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Mobile header */}
        {isMobile && <MobileTopBar />}

        {/* Content */}
        <div
          key={location.pathname}
          className={`page-enter w-full max-w-[1440px] min-w-0 ${
            isMobile
              ? "px-4 pt-[calc(var(--safe-top)+var(--mobile-header-h)+8px)] pb-[calc(var(--safe-bottom)+var(--mobile-bottom-h)+16px)]"
              : "p-6 md:p-8"
          }`}
        >
          {children}
        </div>
      </main>

      {isMobile && <MobileBottomNav onOpenMenu={() => setMobileMoreOpen(true)} />}
      {isMobile && <MobileMoreMenu open={mobileMoreOpen} onClose={() => setMobileMoreOpen(false)} />}
      {isMobile && <IOSInstallBanner />}
      <QuickActionButton />
      <TrialExpiringModal />
      <OnboardingWizard />
      <TourOverlay />
    </div>
    </TrialExpiredGuard>
  );
}
