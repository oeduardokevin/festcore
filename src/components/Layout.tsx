import { Link, useLocation, useNavigate } from "react-router-dom";
import { publicBase } from "@/lib/hosts";
import { LogOut, Settings, ChevronDown, Lock, Sparkles, ExternalLink, Sun, Moon } from "lucide-react";
import { activateAppTheme, useTheme } from "@/lib/theme";
import { setMoneyLocked } from "@/components/kit/finora";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useContractNotifications } from "@/hooks/useContractNotifications";
import NotificationCenter from "@/components/NotificationCenter";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileBottomNav from "@/components/MobileBottomNav";
import MobileTopBar from "@/components/MobileTopBar";
import MobileMoreMenu from "@/components/MobileMoreMenu";
import InstallAppPrompt from "@/components/pwa/InstallAppPrompt";
import GlobalSearch from "@/components/GlobalSearch";
import { QuickActionButton } from "@/components/QuickActionButton";
import { SupportWidget } from "@/components/support/SupportWidget";
import { SupportMenuItem } from "@/components/support/SupportMenuItem";
import { TrialExpiringModal } from "@/components/TrialExpiringModal";
import { useTenant } from "@/contexts/TenantContext";
import { TenantLogo } from "@/components/ui/TenantLogo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TrialExpiredGuard } from "@/components/TrialExpiredGuard";
import { TrialBanner } from "@/components/TrialBanner";
import { PlanLockedPage } from "@/components/billing/PlanLockedPage";
import { usePlanFeatures } from "@/hooks/usePlanFeatures";
import { toast } from "sonner";
import { OnboardingHost } from "@/components/onboarding/OnboardingHost";
import { NAV_GROUPS, SETTINGS_ITEM, currentSection, findNavItem, type NavItem } from "@/lib/navigation";

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  return raw as Record<string, any>;
}

function SidebarLink({ item, href, active, locked, onLockedClick }: {
  item: NavItem; href: string; active: boolean; locked: boolean; onLockedClick: () => void;
}) {
  const Icon = item.icon;
  const base = "group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] w-full overflow-hidden whitespace-nowrap";
  if (locked) {
    return (
      <button type="button" data-tour={item.to} onClick={onLockedClick} title={item.label} aria-label={`${item.label} — disponível em um plano superior`}
              className={`${base} font-medium cursor-pointer hover:bg-black/[0.03]`} style={{ color: "var(--fc-text-300)" }}>
        <Icon size={18} strokeWidth={1.8} className="shrink-0" />
        <span className="fc-rail-label flex-1 text-left">{item.label}</span>
        <Lock size={12} className="fc-rail-label shrink-0" />
      </button>
    );
  }
  return (
    <Link to={href} data-tour={item.to} title={item.label} aria-label={item.label} aria-current={active ? "page" : undefined}
          className={`${base} ${active ? "fc-nav-active font-bold" : "font-medium hover:bg-black/[0.035] dark:hover:bg-white/[0.04]"}`}
          style={active ? undefined : { color: "var(--fc-text-700)" }}>
      {active && (
        <motion.span layoutId="fc-nav-indicator" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full"
                     style={{ background: "var(--fc-primary)" }} transition={{ type: "spring", stiffness: 500, damping: 40 }} />
      )}
      <Icon size={18} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
      <span className="fc-rail-label flex-1">{item.label}</span>
    </Link>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  // Menu lateral do computador: recolhido em ícones; abre ao passar o mouse e fecha ao tirar
  const [railHover, setRailHover] = useState(false);
  const [railFocus, setRailFocus] = useState(false);
  const [railTour, setRailTour] = useState(false);
  const railTimer = useRef<number | null>(null);
  const railEnter = () => { if (railTimer.current) window.clearTimeout(railTimer.current); railTimer.current = window.setTimeout(() => setRailHover(true), 60); };
  const railLeave = () => { if (railTimer.current) window.clearTimeout(railTimer.current); railTimer.current = window.setTimeout(() => setRailHover(false), 120); };
  useEffect(() => {
    const onTour = (e: Event) => setRailTour(!!(e as CustomEvent).detail);
    window.addEventListener("fc:tour", onTour);
    return () => { window.removeEventListener("fc:tour", onTour); if (railTimer.current) window.clearTimeout(railTimer.current); };
  }, []);
  const railOpen = railHover || railFocus || railTour;
  const theme = useTheme();
  useEffect(() => { activateAppTheme(true); return () => activateAppTheme(false); }, []);
  const { user, signOut } = useAuth();
  const isMobile = useIsMobile();
  const { tenant, isTrialing, trialDaysLeft, canScreen, loading: tenantLoading } = useTenant();
  const { canAccess, requiredPlan } = usePlanFeatures();
  useContractNotifications();

  const brandSettings = parseSettings(tenant?.settings);
  const brandColor = brandSettings.primary_color || "#5B50F0";
  const brandAccent = brandSettings.accent_color || "#7A5AF8";

  const tenantSlug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const tenantPath = (path: string) => `/${tenantSlug}${path}`;

  const fullName = (user?.user_metadata?.full_name as string) || "";
  const initials = fullName.trim()
    ? fullName.trim().split(/\s+/).slice(0, 2).map((w: string) => w[0].toUpperCase()).join("")
    : (user?.email?.[0] || "U").toUpperCase();
  const displayName = fullName.trim().split(/\s+/)[0] || user?.email?.split("@")[0] || "Usuário";

  const section = currentSection(location.pathname);
  const current = findNavItem(section, location.search);
  const isActive = (item: NavItem) => current?.to === item.to;
  const isLocked = (item: NavItem) => !!item.feature && !canAccess(item.feature);
  // Permissões da equipe (Etapa P): tela não liberada para esta pessoa → volta ao Início
  const blocked = !!current?.screen && !canScreen(current.screen);
  const canMoney = canScreen('financeiro');
  useEffect(() => { setMoneyLocked(!canMoney); return () => setMoneyLocked(false); }, [canMoney]);
  useEffect(() => {
    if (tenantLoading || !blocked || !tenantSlug) return;
    toast(`Você não tem acesso a ${current?.label}`, { description: 'Peça ao dono do espaço para liberar em Configurações → Equipe.' });
    navigate(tenantPath('/dashboard'), { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked, tenantLoading]);
  const lockedToast = (item: NavItem) =>
    toast(`${item.label} faz parte de um plano superior`, {
      description: item.hint,
      action: { label: "Ver planos", onClick: () => navigate(tenantPath("/settings?tab=plan")) },
    });

  return (
    <TrialExpiredGuard>
      <div className="relative flex min-h-screen" style={{ background: "var(--fc-bg)" }}>
        <div className="fc-aurora" aria-hidden="true"><span /></div>

        {/* ─── Menu lateral (computador) ─── */}
        {!isMobile && (
          <aside className="fc-rail relative z-40 hidden md:block sticky top-0 h-screen shrink-0" aria-label="Menu lateral">
            <div className="fc-rail-panel glass-strong flex flex-col rounded-[22px] overflow-hidden" data-open={railOpen}
                 onMouseEnter={railEnter} onMouseLeave={railLeave}
                 onFocus={() => setRailFocus(true)}
                 onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setRailFocus(false); }}>
              <div className="fc-rail-logo flex items-center gap-2.5 px-[12px] pt-5 pb-4">
                <TenantLogo logo={tenant?.logo_url} name={tenant?.name} color={brandColor} size={40} />
                <span className="fc-rail-label min-w-0 leading-tight">
                  <span className="block truncate text-[14px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>{tenant?.name || "FestCore"}</span>
                  <span className="block text-[11px] font-semibold" style={{ color: "var(--fc-text-500)" }}>FestCore</span>
                </span>
              </div>

              <nav className="fc-rail-nav flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3 space-y-5 min-h-0" aria-label="Menu principal">
                {NAV_GROUPS.filter((group) => group.items.some((item) => canScreen(item.screen))).map((group) => (
                  <div key={group.title}>
                    <p className="fc-rail-title px-3 mb-1.5 h-4 text-[10.5px] font-bold uppercase tracking-[0.12em] whitespace-nowrap" style={{ color: "var(--fc-text-300)" }}>
                      <span className="fc-rail-label">{group.title}</span>
                    </p>
                    <div className="space-y-0.5">
                      {group.items.filter((item) => canScreen(item.screen)).map((item) => (
                        <SidebarLink key={item.to} item={item} href={tenantPath(item.to)} active={isActive(item)}
                                     locked={isLocked(item)} onLockedClick={() => lockedToast(item)} />
                      ))}
                    </div>
                  </div>
                ))}
              </nav>

              <div className="px-2.5 pb-3 pt-2 space-y-1.5" style={{ borderTop: "1px solid var(--fc-glass-edge)" }}>
                {isTrialing && (
                  <button type="button" onClick={() => navigate(tenantPath("/settings?tab=plan"))}
                          className="w-full overflow-hidden rounded-xl px-3 py-2.5 text-left transition-transform hover:scale-[1.01]" title="Teste grátis · ver planos"
                          style={{ background: "linear-gradient(135deg, rgb(91 80 240 / 0.12), rgb(251 146 60 / 0.12))" }}>
                    <span className="flex items-center gap-1.5 text-[12px] font-bold whitespace-nowrap" style={{ color: "var(--fc-primary)" }}>
                      <Sparkles size={13} className="shrink-0" /> <span className="fc-rail-label">Teste grátis</span>
                    </span>
                    <span className="fc-rail-label block text-[11.5px] mt-0.5 whitespace-nowrap" style={{ color: "var(--fc-text-500)" }}>
                      {trialDaysLeft > 0 ? `Faltam ${trialDaysLeft} dia${trialDaysLeft !== 1 ? "s" : ""} · ver planos` : "Termina hoje · ver planos"}
                    </span>
                  </button>
                )}
                <SidebarLink item={SETTINGS_ITEM} href={tenantPath(SETTINGS_ITEM.to)} active={isActive(SETTINGS_ITEM)}
                             locked={false} onLockedClick={() => {}} />
                <SupportMenuItem variant="sidebar" />
              </div>
            </div>
          </aside>
        )}

        {/* ─── Conteúdo ─── */}
        <main className="relative z-10 flex-1 min-w-0 flex flex-col overflow-x-clip">
          {!isMobile && (
            <header className="sticky top-0 z-20 px-6 lg:px-8 pt-3">
              <div className="glass mx-auto flex w-full max-w-7xl items-center justify-between gap-4 h-[60px] px-4 rounded-2xl">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-extrabold leading-tight truncate" style={{ color: "var(--fc-text-900)" }}>
                    {current?.label || ""}
                  </h2>
                  {current?.hint && (
                    <p className="text-[12px] leading-tight truncate mt-0.5" style={{ color: "var(--fc-text-500)" }}>{current.hint}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {tenantSlug && (
                    <a href={publicBase(tenantSlug)} target="_blank" rel="noopener noreferrer"
                       className="hidden lg:flex items-center gap-1.5 h-9 px-3 rounded-xl text-[12.5px] font-semibold whitespace-nowrap hover:bg-black/[0.04]"
                       style={{ color: "var(--fc-text-700)" }} title="Abrir o site de reservas do seu espaço">
                      <ExternalLink size={14} /> Ver meu site
                    </a>
                  )}
                  <GlobalSearch />
                  <button type="button" onClick={() => theme.setTheme(theme.resolved === "dark" ? "light" : "dark")}
                          aria-label={theme.resolved === "dark" ? "Usar tema claro" : "Usar tema escuro"} title={theme.resolved === "dark" ? "Tema claro" : "Tema escuro"}
                          className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-xl transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06]" style={{ color: "var(--fc-text-500)" }}>
                    <Sun size={18} className="absolute transition-all duration-300" style={{ opacity: theme.resolved === "dark" ? 1 : 0, transform: theme.resolved === "dark" ? "rotate(0) scale(1)" : "rotate(-90deg) scale(.5)" }} />
                    <Moon size={18} className="absolute transition-all duration-300" style={{ opacity: theme.resolved === "dark" ? 0 : 1, transform: theme.resolved === "dark" ? "rotate(90deg) scale(.5)" : "rotate(0) scale(1)" }} />
                  </button>
                  <NotificationCenter />
                  <div className="w-px h-6" style={{ background: "var(--fc-border)" }} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-black/[0.04] outline-none">
                        <span className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                              style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandAccent})` }}>
                          {initials}
                        </span>
                        <span className="text-left hidden lg:block">
                          <span className="block text-[13px] font-bold leading-tight" style={{ color: "var(--fc-text-900)" }}>{displayName}</span>
                          <span className="block text-[11px] leading-tight max-w-[140px] truncate" style={{ color: "var(--fc-text-500)" }}>{tenant?.name}</span>
                        </span>
                        <ChevronDown size={13} style={{ color: "var(--fc-text-500)" }} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => navigate(tenantPath("/settings"))}>
                        <Settings size={14} className="mr-2" /> Configurações
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={signOut} className="text-red-600 focus:text-red-600">
                        <LogOut size={14} className="mr-2" /> Sair
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </header>
          )}

          {isMobile && <MobileTopBar />}

          <div
            key={location.pathname}
            className={`page-enter mx-auto w-full max-w-[83rem] lg:max-w-[84rem] min-w-0 ${
              isMobile
                ? "px-4 pt-[calc(var(--safe-top)+var(--mobile-header-h)+12px)] pb-[calc(var(--safe-bottom)+var(--mobile-bottom-h)+24px)]"
                : "px-6 lg:px-8 py-6"
            }`}
          >
            {!blocked && <TrialBanner />}
            {blocked ? null : current && isLocked(current)
              ? <PlanLockedPage item={current} plan={requiredPlan(current.feature!)} plansHref={tenantPath("/settings?tab=plan")} />
              : children}
          </div>
        </main>

        {isMobile && <MobileBottomNav onOpenMenu={() => setMobileMoreOpen(true)} />}
        {isMobile && <MobileMoreMenu open={mobileMoreOpen} onClose={() => setMobileMoreOpen(false)} />}
        <InstallAppPrompt />
        <QuickActionButton />
        <SupportWidget />
        <TrialExpiringModal />
        <OnboardingHost />
      </div>
    </TrialExpiredGuard>
  );
}
