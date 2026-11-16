// Painel do administrador da plataforma (FestCore): visão geral, métricas do site, empresas, mapa,
// suporte, planos, pagamentos e configurações. Visual limpo; no celular, barra inferior + "Mais".
import { useState, useEffect, useRef, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import StripeSetupCard from '@/components/admin/StripeSetupCard';
import AdminPayments, { Avatar } from './admin/AdminPayments';
import AdminHome from './admin/AdminHome';
import AdminSiteMetrics from './admin/AdminSiteMetrics';
import CommandCenter from './admin/hq/CommandCenter';
import Finance from './admin/hq/Finance';
import Goals from './admin/hq/Goals';
import Agents from './admin/hq/Agents';
import Sales from './admin/hq/Sales';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTenant } from '@/contexts/TenantContext';
import { supabase } from '@/integrations/supabase/client';
import {
  LayoutDashboard, Map, Building2, CreditCard,
  Settings, LogOut, TrendingUp, Users, Zap,
  DollarSign, Plus, Trash2, ChevronDown,
  CheckCircle2, AlertTriangle, XCircle,
  Edit2, Eye, X, Save, ArrowLeft, BarChart3, MoreHorizontal, ChevronRight, Search, MapPin, Phone, Mail, Navigation, RefreshCw,
  Gauge, Wallet, Target, Bot, Briefcase,
} from 'lucide-react';
import { FestCoreLogo } from '@/components/ui/fc-components';
import { Sheet } from '@/components/kit/Sheet';
import { PillTabs } from '@/components/kit/finora';
import { AdminSupportDock, AdminSupportInbox, SupportIcon, SupportNavBadge, useAdminTickets } from '@/components/support/AdminSupport';
import type { SupportTicket } from '@/lib/support';

// ── Tipos ─────────────────────────────────────────────────
interface Tenant {
  id: string;
  name: string;
  slug: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  email?: string;
  phone?: string;
  logo_url?: string;
  plan_status: string;
  trial_ends_at?: string;
  created_at: string;
  latitude?: number;
  longitude?: number;
  is_active: boolean;
  plan_id?: string;
  stripe_first_paid_at?: string | null;
  plans?: { display_name: string; color: string };
}

interface Plan {
  id: string;
  name: string;
  display_name: string;
  price_monthly: number;
  feature_ids: string[];
  max_users_count: number;
  color: string;
  description: string;
  is_active: boolean;
  sort_order: number;
}

interface SystemFeature {
  id: string;
  name: string;
  description: string;
  category: string;
  sort_order: number;
}

type AdminTab = 'command' | 'finance' | 'goals' | 'sales' | 'agents' | 'overview' | 'metrics' | 'map' | 'companies' | 'plans' | 'payments' | 'support' | 'settings';
const TAB_IDS: AdminTab[] = ['command', 'finance', 'goals', 'sales', 'agents', 'overview', 'metrics', 'map', 'companies', 'plans', 'payments', 'support', 'settings'];

type AdminNavItem = { id: AdminTab; label: string; short?: string; hint: string; icon: any };
const NAV: { group: string; items: AdminNavItem[] }[] = [
  { group: 'Central do CEO', items: [
    { id: 'command', label: 'Central de comando', short: 'Comando', hint: 'Saúde da empresa, alertas e o que fazer hoje', icon: Gauge },
    { id: 'finance', label: 'Financeiro', hint: 'Receitas, despesas, caixa, indicadores e projeções', icon: Wallet },
    { id: 'goals', label: 'Metas', hint: 'Metas, marcos de clientes e plano de execução', icon: Target },
    { id: 'sales', label: 'Comercial', hint: 'Prospecção, funil de vendas e pesquisas de mercado', icon: Briefcase },
    { id: 'agents', label: 'Agentes de IA', short: 'Agentes', hint: 'CEO Copilot, especialistas, tarefas e aprovações', icon: Bot },
  ] },
  { group: 'Plataforma', items: [
    { id: 'overview', label: 'Visão da plataforma', short: 'Plataforma', hint: 'Cadastros, testes e pagamentos das empresas', icon: LayoutDashboard },
    { id: 'metrics', label: 'Métricas do site', short: 'Métricas', hint: 'Visitas e cadastros vindos de festcore.com.br', icon: BarChart3 },
  ] },
  { group: 'Clientes', items: [
    { id: 'companies', label: 'Empresas', hint: 'Todas as empresas cadastradas, plano e situação', icon: Building2 },
    { id: 'map', label: 'Mapa', hint: 'Onde estão as empresas que usam o FestCore', icon: Map },
    { id: 'support', label: 'Suporte', hint: 'Conversas abertas com as empresas', icon: SupportIcon },
  ] },
  { group: 'Receita', items: [
    { id: 'payments', label: 'Pagamentos', hint: 'Assinaturas pagas no cartão e no Pix', icon: DollarSign },
    { id: 'plans', label: 'Planos', hint: 'Preços e funções de cada plano', icon: CreditCard },
  ] },
  { group: 'Sistema', items: [
    { id: 'settings', label: 'Configurações', hint: 'Stripe e ajustes gerais da plataforma', icon: Settings },
  ] },
];
const ALL_ITEMS = NAV.flatMap((g) => g.items);
const MOBILE_MAIN: AdminTab[] = ['command', 'finance', 'agents', 'support'];

// ── Componente principal ───────────────────────────────────
export default function AdminPanel() {
  const { isPlatformAdmin, loading: tenantLoading } = useTenant();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') as AdminTab;
  const [activeTab, setActiveTabState] = useState<AdminTab>(TAB_IDS.includes(initialTab) ? initialTab : 'command');
  // Pergunta enviada da central de comando/metas para o chat dos agentes
  const [agentSeed, setAgentSeed] = useState<{ q?: string; agent?: string; n: number } | undefined>();
  const [moreOpen, setMoreOpen] = useState(false);
  const setActiveTab = (t: AdminTab) => {
    setActiveTabState(t); setMoreOpen(false);
    const next = new URLSearchParams(searchParams); next.set('tab', t); setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0 });
  };
  // Menu lateral: recolhido em ícones, abre ao passar o mouse (igual ao app das empresas)
  const [railHover, setRailHover] = useState(false);
  const [railFocus, setRailFocus] = useState(false);
  const railTimer = useRef<number | null>(null);
  const railEnter = () => { if (railTimer.current) window.clearTimeout(railTimer.current); railTimer.current = window.setTimeout(() => setRailHover(true), 60); };
  const railLeave = () => { if (railTimer.current) window.clearTimeout(railTimer.current); railTimer.current = window.setTimeout(() => setRailHover(false), 120); };
  const railOpen = railHover || railFocus;

  // Suporte: conversas em tempo real + janela flutuante que fica minimizada até encerrar
  const support = useAdminTickets();
  const [chat, setChat] = useState<SupportTicket | null>(null);
  const [chatMin, setChatMin] = useState(false);
  const openChat = (t: SupportTicket) => { setChat(t); setChatMin(false); };
  // Link da notificação: /admin?tab=support&ticket=<id>
  useEffect(() => {
    const id = searchParams.get('ticket');
    if (!id || support.loading) return;
    const t = support.tickets.find((x) => x.id === id);
    if (t) openChat(t);
    const next = new URLSearchParams(searchParams); next.delete('ticket'); setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, support.loading]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [features, setFeatures] = useState<SystemFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<{ name: string; email: string } | null>(null);

  useEffect(() => {
    if (!tenantLoading && !isPlatformAdmin) navigate('/');
  }, [isPlatformAdmin, tenantLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadData();
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user;
      if (u) setMe({ name: (u.user_metadata as any)?.full_name || u.email?.split('@')[0] || 'Admin', email: u.email || '' });
    });
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    const [
      { data: tenantsData, error: tenantsError },
      { data: plansData },
      { data: featuresData },
    ] = await Promise.all([
      (supabase as any).from('tenants')
        .select('*, plans(display_name, color)')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      (supabase as any).from('plans').select('*').eq('is_active', true).order('sort_order'),
      (supabase as any).from('system_features').select('*').order('sort_order'),
    ]);
    if (tenantsError) console.error('[AdminPanel] Erro ao carregar tenants:', tenantsError);
    if (tenantsData) setTenants(tenantsData as any);
    if (plansData) setPlans(plansData as any);
    if (featuresData) {
      const filtered = (featuresData as any[]).filter(f => {
        const text = `${f.id ?? ''} ${f.name ?? ''} ${f.description ?? ''}`.toLowerCase();
        return !text.includes('pixel') && !text.includes('facebook pixel') && !text.includes('meta_pixel');
      });
      setFeatures(filtered as any);
    }
    setLoading(false);
  };

  // Atualiza os dados sem mostrar a tela de carregamento
  const refreshData = () => loadData(true);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  const handleBackToCrm = () => {
    const storedSlug = localStorage.getItem('tenant_slug');
    const storedTenant = storedSlug ? tenants.find((tenant) => tenant.slug === storedSlug && tenant.is_active !== false) : null;
    const targetTenant =
      storedTenant ||
      tenants.find((tenant) => tenant.plan_status === 'active' && tenant.is_active !== false) ||
      tenants.find((tenant) => tenant.is_active !== false) ||
      tenants[0];
    if (!targetTenant?.slug) { navigate('/auth', { replace: true }); return; }
    localStorage.setItem('tenant_slug', targetTenant.slug);
    navigate(`/${targetTenant.slug}/dashboard`);
  };

  const current = ALL_ITEMS.find((i) => i.id === activeTab)!;
  const initials = (me?.name || 'A').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

  const RailButton = ({ item }: { item: AdminNavItem }) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    return (
      <button type="button" onClick={() => setActiveTab(item.id)} title={item.label} aria-label={item.label} aria-current={active ? 'page' : undefined}
              className={`group relative flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] ${active ? 'fc-nav-active font-bold' : 'font-medium hover:bg-black/[0.035]'}`}
              style={active ? undefined : { color: 'var(--fc-text-700)' }}>
        {active && <motion.span layoutId="adm-nav-indicator" className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full" style={{ background: 'var(--fc-primary)' }}
                                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }} />}
        <span className="relative shrink-0">
          <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
          {item.id === 'support' && support.unread > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#F04438]" />}
        </span>
        <span className="fc-rail-label flex-1 text-left">{item.label}</span>
        {item.id === 'support' && <span className="fc-rail-label"><SupportNavBadge count={support.unread} /></span>}
      </button>
    );
  };

  return (
    <div className="relative flex min-h-screen" style={{ background: 'var(--fc-bg)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>

      {/* ─── Menu lateral (computador) ─── */}
      <aside className="fc-rail relative z-40 hidden h-screen shrink-0 md:sticky md:top-0 md:block" aria-label="Menu do admin">
        <div className="fc-rail-panel glass-strong flex flex-col overflow-hidden rounded-[22px]" data-open={railOpen}
             onMouseEnter={railEnter} onMouseLeave={railLeave}
             onFocus={() => setRailFocus(true)}
             onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setRailFocus(false); }}>
          <div className="fc-rail-logo flex items-center gap-2 px-[15px] pb-4 pt-5">
            <FestCoreLogo />
            <span className="fc-rail-label rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}>Admin</span>
          </div>
          <nav className="fc-rail-nav min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-2.5 pb-3">
            {NAV.map((g) => (
              <div key={g.group}>
                <p className="fc-rail-title mb-1.5 h-4 whitespace-nowrap px-3 text-[10.5px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--fc-text-300)' }}>
                  <span className="fc-rail-label">{g.group}</span>
                </p>
                <div className="space-y-0.5">{g.items.map((i) => <RailButton key={i.id} item={i} />)}</div>
              </div>
            ))}
          </nav>
          <div className="space-y-1 px-2.5 pb-3 pt-2" style={{ borderTop: '1px solid var(--fc-glass-edge)' }}>
            <button type="button" onClick={handleBackToCrm} title="Voltar ao CRM" className="flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] font-medium hover:bg-black/[0.035]" style={{ color: 'var(--fc-text-700)' }}>
              <ArrowLeft size={18} className="shrink-0" /><span className="fc-rail-label">Voltar ao CRM</span>
            </button>
            <button type="button" onClick={handleSignOut} title="Sair" className="flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[#D92D20] hover:bg-red-50">
              <LogOut size={18} className="shrink-0" /><span className="fc-rail-label">Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ─── Conteúdo ─── */}
      <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Topo (computador) */}
        <header className="sticky top-0 z-20 hidden px-6 pt-3 md:block lg:px-8">
          <div className="glass mx-auto flex h-[60px] w-full max-w-7xl items-center justify-between gap-4 rounded-2xl px-4">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{current.label}</h2>
              <p className="mt-0.5 truncate text-[12px] leading-tight" style={{ color: 'var(--fc-text-500)' }}>{current.hint}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleBackToCrm} className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[12.5px] font-semibold hover:bg-black/[0.04] lg:flex" style={{ color: 'var(--fc-text-700)' }}>
                <ArrowLeft size={14} /> Voltar ao CRM
              </button>
              <div className="h-6 w-px" style={{ background: 'var(--fc-border)' }} />
              <div className="flex items-center gap-2 px-1.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>{initials}</span>
                <span className="hidden text-left lg:block">
                  <span className="block text-[13px] font-bold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{me?.name || 'Admin'}</span>
                  <span className="block max-w-[160px] truncate text-[11px] leading-tight" style={{ color: 'var(--fc-text-500)' }}>Administrador da plataforma</span>
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Topo (celular) */}
        <header className="fc-mhead fixed left-0 right-0 top-0 z-50 md:hidden" style={{ paddingTop: 'var(--safe-top)', height: 'calc(var(--safe-top) + var(--mobile-header-h))' }}>
          <div className="flex items-center gap-2.5 px-4" style={{ height: 'var(--mobile-header-h)' }}>
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[14px]" style={{ background: 'var(--fc-surface)', boxShadow: '0 4px 14px -6px rgba(91,80,240,.5)' }}>
              <img src="/brand/festcore-mark-160.png" alt="" className="h-full w-full object-contain p-1.5" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{current.label}</p>
              <p className="truncate text-[11.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>FestCore · Admin</p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }} aria-hidden>{initials}</span>
          </div>
        </header>

        <div className="mx-auto w-full min-w-0 max-w-[83rem] px-4 pb-[calc(var(--safe-bottom)+var(--mobile-bottom-h)+24px)] pt-[calc(var(--safe-top)+var(--mobile-header-h)+12px)] md:px-6 md:py-6 lg:max-w-[84rem] lg:px-8">
          {loading ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
              <div className="h-10 w-56 animate-pulse rounded-xl bg-black/[0.06]" />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="fc-tile h-36 animate-pulse" />)}</div>
              <div className="fc-tile h-64 animate-pulse" />
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={activeTab} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.18 }}>
                {activeTab === 'command'   && <CommandCenter me={me?.name} onGo={(t) => setActiveTab(t as AdminTab)} onAsk={(q, agent) => { setAgentSeed({ q: q || undefined, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'finance'   && <Finance />}
                {activeTab === 'goals'     && <Goals onAsk={(q, agent) => { setAgentSeed({ q, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'sales'     && <Sales onAsk={(q, agent) => { setAgentSeed({ q, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'agents'    && <Agents initial={agentSeed} />}
                {activeTab === 'overview'  && <AdminHome tenants={tenants as any} plans={plans as any} onGo={(t) => setActiveTab(t as AdminTab)} me={me?.name} unread={support.unread} />}
                {activeTab === 'metrics'   && <AdminSiteMetrics />}
                {activeTab === 'map'       && <AdminMap tenants={tenants} onRefresh={refreshData} />}
                {activeTab === 'companies' && <AdminCompanies tenants={tenants} plans={plans} onRefresh={refreshData} />}
                {activeTab === 'plans'     && <AdminPlans plans={plans} features={features} onRefresh={refreshData} />}
                {activeTab === 'payments'  && <AdminPayments tenants={tenants as any} plans={plans as any} />}
                {activeTab === 'support'   && <AdminSupportInbox data={support} onOpen={openChat} />}
                {activeTab === 'settings'  && <AdminSettings />}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </main>

      {/* ─── Barra flutuante (celular), igual à do app das empresas ─── */}
      <nav className="fc-bottom-nav md:hidden" aria-label="Menu do admin">
        <div className="fc-nav-bar fc-liquid-glass">
          {MOBILE_MAIN.map((id) => {
            const it = ALL_ITEMS.find((i) => i.id === id)!;
            const on = activeTab === id;
            const Icon = it.icon;
            return (
              <button key={id} type="button" onClick={() => setActiveTab(id)} className={`fc-nav-item ${on ? 'is-active' : ''}`} aria-current={on ? 'page' : undefined}>
                <span className="fc-nav-pill relative">
                  <Icon size={21} strokeWidth={on ? 2.3 : 1.9} />
                  {id === 'support' && support.unread > 0 && <span className="absolute right-1 top-0.5 h-2 w-2 rounded-full bg-[#F04438]" />}
                </span>
                <span className="fc-nav-label">{it.short || it.label}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} className={`fc-nav-item ${!MOBILE_MAIN.includes(activeTab) ? 'is-active' : ''}`} aria-haspopup="dialog">
            <span className="fc-nav-pill"><MoreHorizontal size={21} /></span>
            <span className="fc-nav-label">Mais</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Mais opções" subtitle="Painel do administrador">
        <div className="grid grid-cols-2 gap-2 pb-2">
          {ALL_ITEMS.filter((i) => !MOBILE_MAIN.includes(i.id)).map((i) => {
            const Icon = i.icon; const on = activeTab === i.id;
            return (
              <button key={i.id} type="button" onClick={() => setActiveTab(i.id)} className="flex min-h-[88px] flex-col items-start justify-between rounded-2xl p-3.5 text-left transition active:scale-[.98]"
                      style={{ background: on ? 'color-mix(in oklab, var(--fc-primary) 10%, transparent)' : 'var(--fc-bg)', border: '1px solid var(--fc-line)' }}>
                <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><Icon size={18} /></span>
                <span className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{i.label}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 space-y-1 border-t pt-2" style={{ borderColor: 'var(--fc-line)' }}>
          <button type="button" onClick={handleBackToCrm} className="flex h-12 w-full items-center gap-3 rounded-xl px-2 text-[15px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>
            <ArrowLeft size={19} style={{ color: 'var(--fc-text-500)' }} /> Voltar ao CRM <ChevronRight size={16} className="ml-auto" style={{ color: 'var(--fc-text-300)' }} />
          </button>
          <button type="button" onClick={handleSignOut} className="flex h-12 w-full items-center gap-3 rounded-xl px-2 text-[15px] font-semibold text-[#D92D20]">
            <LogOut size={19} /> Sair
          </button>
        </div>
      </Sheet>

      <AdminSupportDock ticket={chat} tickets={support.tickets} minimized={chatMin}
                        onMinimize={() => setChatMin(true)} onRestore={() => setChatMin(false)} onClose={() => { setChat(null); setChatMin(false); }} />
    </div>
  );
}

const normalizeCep = (cep?: string) => (cep || '').replace(/\D/g, '');

const isBrazilCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -34.2 &&
  lat <= 6.0 &&
  lng >= -74.0 &&
  lng <= -32.0;

const hasCoordinates = (tenant: Tenant) => {
  const lat = Number(tenant.latitude);
  const lng = Number(tenant.longitude);
  return isBrazilCoordinate(lat, lng);
};

const getTenantAddressParts = (tenant: Tenant) => [
  tenant.street,
  tenant.number,
  tenant.neighborhood,
  tenant.city,
  tenant.state,
  tenant.cep,
].filter(Boolean).map(String);

const getTenantAddressText = (tenant: Tenant) => getTenantAddressParts(tenant).join(', ');

const hasGeocodableAddress = (tenant: Tenant) =>
  Boolean(tenant.cep || (tenant.street && tenant.number && tenant.city && tenant.state));

const parseCoordinate = (value: unknown) => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value.replace(',', '.'));
  return Number.NaN;
};

const fromBrazilApiCep = async (cep: string) => {
  const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return null;

  const data = await response.json();
  const lat = parseCoordinate(data?.location?.coordinates?.latitude);
  const lng = parseCoordinate(data?.location?.coordinates?.longitude);

  if (isBrazilCoordinate(lat, lng)) return { lat, lng };
  return null;
};

const fromNominatim = async (tenant: Tenant, addressOverride?: Partial<Tenant>) => {
  const source = { ...tenant, ...addressOverride };
  const postalcode = normalizeCep(source.cep);
  const street = [source.street, source.number].filter(Boolean).join(' ');
  const city = source.city || '';
  const state = source.state || 'MG';

  const structuredAttempts = [
    { street, city, state, postalcode, country: 'Brasil' },
    { postalcode, country: 'Brasil' },
  ].filter(params => Object.values(params).some(Boolean));

  for (const params of structuredAttempts) {
    const search = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      countrycodes: 'br',
      addressdetails: '1',
      ...Object.fromEntries(Object.entries(params).filter(([, value]) => Boolean(value))),
    });

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${search.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) continue;

      const data = await response.json();
      const first = Array.isArray(data) ? data[0] : null;
      const lat = parseCoordinate(first?.lat);
      const lng = parseCoordinate(first?.lon);

      if (isBrazilCoordinate(lat, lng)) return { lat, lng };
    } catch (error) {
      console.warn('[AdminMap] Nominatim geocoding failed:', error);
    }
  }

  return null;
};

async function geocodeTenantAddress(tenant: Tenant): Promise<{ lat: number; lng: number } | null> {
  const cep = normalizeCep(tenant.cep);

  if (cep.length === 8) {
    try {
      const coords = await fromBrazilApiCep(cep);
      if (coords) return coords;
    } catch (error) {
      console.warn('[AdminMap] BrasilAPI geocoding failed:', error);
    }

    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const viaCep = await response.json();
        if (!viaCep?.erro) {
          const coords = await fromNominatim(tenant, {
            cep,
            street: viaCep.logradouro || tenant.street,
            neighborhood: viaCep.bairro || tenant.neighborhood,
            city: viaCep.localidade || tenant.city,
            state: viaCep.uf || tenant.state,
          });
          if (coords) return coords;
        }
      }
    } catch (error) {
      console.warn('[AdminMap] ViaCEP geocoding failed:', error);
    }
  }

  return fromNominatim(tenant);
}

// ── ABA: Mapa ──────────────────────────────────────────────
function AdminMap({ tenants, onRefresh }: { tenants: Tenant[]; onRefresh: () => void }) {
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocodeMessage, setGeocodeMessage] = useState<string | null>(null);
  const tenantsWithCoords = tenants.filter(hasCoordinates);
  const tenantsMissingCoords = tenants.filter(t => !hasCoordinates(t) && hasGeocodableAddress(t));
  const tenantsWithAddress = tenants.filter(hasGeocodableAddress);
  const mapKey = tenantsWithCoords
    .map(t => `${t.id}:${Number(t.latitude).toFixed(6)},${Number(t.longitude).toFixed(6)}`)
    .join('|');

  const updateCoordinates = async (forceRefresh = false) => {
    const targets = forceRefresh ? tenantsWithAddress : tenantsMissingCoords;
    if (targets.length === 0 || isGeocoding) return;

    setIsGeocoding(true);
    setGeocodeMessage(`Atualizando ${targets.length} localização${targets.length !== 1 ? 's' : ''}...`);

    let updated = 0;
    for (const tenant of targets) {
      const coords = await geocodeTenantAddress(tenant);
      if (!coords) continue;

      const { error } = await (supabase as any)
        .from('tenants')
        .update({
          latitude: coords.lat,
          longitude: coords.lng,
        })
        .eq('id', tenant.id);

      if (error) {
        console.error('[AdminMap] Erro ao salvar coordenadas:', error);
        continue;
      }
      updated += 1;
    }

    if (updated > 0) {
      setGeocodeMessage(`${updated} localização${updated !== 1 ? 's' : ''} atualizada${updated !== 1 ? 's' : ''}.`);
      onRefresh();
    } else {
      setGeocodeMessage('Não foi possível encontrar coordenadas para os endereços cadastrados.');
    }

    setIsGeocoding(false);
  };

  useEffect(() => {
    updateCoordinates(false);
  }, [tenantsMissingCoords.map(t => `${t.id}:${getTenantAddressText(t)}`).join('|')]);

  // ── Mapa (Leaflet, mapa claro da CARTO) ──
  type Sit = 'paying' | 'trial' | 'off';
  const sitOf = (t: Tenant): Sit => {
    const exp = (t as any).plan_expires_at ? new Date((t as any).plan_expires_at).getTime() : null;
    if (['active', 'past_due'].includes(t.plan_status) && (!exp || exp > Date.now())) return 'paying';
    if (t.plan_status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > Date.now()) return 'trial';
    return 'off';
  };
  const SIT_COLOR: Record<Sit, string> = { paying: '#12B76A', trial: '#F79009', off: '#98A2B3' };
  const SIT_LABEL: Record<Sit, string> = { paying: 'Pagante', trial: 'Teste grátis', off: 'Vencida' };
  const [filter, setFilter] = useState<'all' | Sit>('all');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const markers = useRef<Record<string, any>>({});
  const [ready, setReady] = useState(false);

  const visible = useMemo(() => tenantsWithCoords.filter((t) => filter === 'all' || sitOf(t) === filter), [mapKey, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const listed = useMemo(() => {
    const term = q.trim().toLowerCase();
    return visible.filter((t) => !term || t.name.toLowerCase().includes(term) || (t.city || '').toLowerCase().includes(term) || (t.state || '').toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [visible, q]);
  const byState = useMemo(() => {
    const m: Record<string, number> = {};
    tenants.forEach((t) => { const k = (t.state || '').toUpperCase() || '—'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).filter(([k]) => k !== '—').sort((a, b) => b[1] - a[1]);
  }, [tenants]);
  const cities = useMemo(() => new Set(tenants.filter((t) => t.city).map((t) => `${t.city}-${t.state}`)).size, [tenants]);

  const esc = (v?: string | null) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

  // Cria o mapa uma vez
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!mapEl.current || mapRef.current) return;
      const L = (await import('leaflet')).default ?? (await import('leaflet'));
      await import('leaflet/dist/leaflet.css');
      if (cancelled || !mapEl.current) return;
      LRef.current = L;
      const map = L.map(mapEl.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView([-15.78, -47.93], 4);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap · © CARTO', subdomains: 'abcd', maxZoom: 19,
      }).addTo(map);
      map.on('click', () => setSelected(null));
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      setReady(true);
      setTimeout(() => map.invalidateSize(), 200);
    })();
    return () => { cancelled = true; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, [tenantsWithCoords.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Marcadores conforme o filtro
  useEffect(() => {
    const L = LRef.current, map = mapRef.current, layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    markers.current = {};
    visible.forEach((t) => {
      const sit = sitOf(t);
      const color = SIT_COLOR[sit];
      const initial = esc(t.name.trim().charAt(0).toUpperCase());
      const icon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:38px;height:46px">
                 <div style="width:38px;height:38px;border-radius:50%;background:#fff;box-shadow:0 6px 16px -4px rgba(16,24,40,.35);display:grid;place-items:center;border:2.5px solid ${color};overflow:hidden">
                   ${t.logo_url ? `<img src="${esc(t.logo_url)}" style="width:100%;height:100%;object-fit:contain;padding:3px"/>` : `<span style="font:800 15px 'Plus Jakarta Sans',sans-serif;color:${color}">${initial}</span>`}
                 </div>
                 <div style="position:absolute;left:50%;bottom:0;width:10px;height:10px;transform:translateX(-50%) rotate(45deg);background:${color};border-radius:2px"></div>
               </div>`,
        iconSize: [38, 46], iconAnchor: [19, 46], popupAnchor: [0, -44],
      });
      const m = L.marker([Number(t.latitude), Number(t.longitude)], { icon, title: t.name })
        .bindPopup(`<div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:190px">
            <p style="font-weight:800;font-size:14px;color:#101828;margin:0">${esc(t.name)}</p>
            <p style="font-size:12px;color:#667085;margin:2px 0 8px">${esc([t.city, t.state].filter(Boolean).join(' - '))}</p>
            <span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${color}22;color:${color}">${SIT_LABEL[sit]}</span>
            <a href="/${esc(t.slug)}" target="_blank" rel="noopener" style="display:block;margin-top:10px;font-size:12.5px;font-weight:700;color:#5B50F0;text-decoration:none">Ver site →</a>
          </div>`, { closeButton: false, maxWidth: 260 })
        .on('click', () => setSelected(t.id))
        .addTo(layer);
      markers.current[t.id] = m;
    });
    if (visible.length) {
      const b = L.latLngBounds(visible.map((t) => [Number(t.latitude), Number(t.longitude)]));
      map.fitBounds(b.pad(0.25), { maxZoom: 12 });
    }
  }, [ready, visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const focus = (t: Tenant) => {
    setSelected(t.id);
    const map = mapRef.current, m = markers.current[t.id];
    if (!map || !m) return;
    map.flyTo([Number(t.latitude), Number(t.longitude)], Math.max(map.getZoom(), 13), { duration: 0.6 });
    setTimeout(() => m.openPopup(), 650);
    if (window.innerWidth < 1024) mapEl.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const countBy = (f: 'all' | Sit) => tenantsWithCoords.filter((t) => f === 'all' || sitOf(t) === f).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Mapa das empresas</h1>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
            {tenantsWithCoords.length} no mapa · {byState.length} {byState.length === 1 ? 'estado' : 'estados'} · {cities} {cities === 1 ? 'cidade' : 'cidades'}
          </p>
          {geocodeMessage && <p className="mt-1 text-[12px]" style={{ color: isGeocoding ? 'var(--fc-primary)' : 'var(--fc-text-500)' }}>{geocodeMessage}</p>}
        </div>
        <button type="button" onClick={() => updateCoordinates(true)} disabled={isGeocoding || tenantsWithAddress.length === 0}
                className="inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-bold disabled:opacity-50"
                style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
          <RefreshCw size={15} className={isGeocoding ? 'animate-spin' : ''} /> {isGeocoding ? 'Atualizando…' : 'Atualizar localizações'}
        </button>
      </header>

      {tenantsMissingCoords.length > 0 && !isGeocoding && (
        <p className="fc-rise rounded-2xl px-4 py-3 text-[13px]" style={{ background: 'color-mix(in oklab, var(--fc-pending) 10%, transparent)', color: 'var(--fc-text-700)' }}>
          {tenantsMissingCoords.length} {tenantsMissingCoords.length === 1 ? 'empresa tem endereço mas ainda não foi localizada' : 'empresas têm endereço mas ainda não foram localizadas'}. Toque em “Atualizar localizações”.
        </p>
      )}

      <PillTabs<'all' | Sit> className="justify-self-start" value={filter} onChange={setFilter} options={[
        { value: 'all', label: `Todas ${countBy('all')}` }, { value: 'paying', label: `Pagantes ${countBy('paying')}` },
        { value: 'trial', label: `Em teste ${countBy('trial')}` }, { value: 'off', label: `Vencidas ${countBy('off')}` },
      ]} />

      {tenantsWithCoords.length === 0 ? (
        <section className="fc-tile fc-rise py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><MapPin size={26} /></span>
          <p className="mt-3 text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Nenhuma empresa no mapa ainda</p>
          <p className="mx-auto mt-1 max-w-sm text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Aparecem aqui as empresas que cadastram endereço com CEP em Configurações → Dados do espaço.</p>
        </section>
      ) : (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="fc-tile fc-rise relative !p-0 overflow-hidden">
            <div ref={mapEl} className="h-[380px] w-full sm:h-[460px] lg:h-[calc(100dvh-260px)] lg:min-h-[520px]" role="region" aria-label="Mapa das empresas" />
            <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap gap-1.5">
              {(['paying', 'trial', 'off'] as Sit[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11.5px] font-bold shadow-sm backdrop-blur" style={{ color: '#344054' }}>
                  <i className="h-2.5 w-2.5 rounded-full" style={{ background: SIT_COLOR[k] }} />{SIT_LABEL[k]}
                </span>
              ))}
            </div>
          </section>

          <section className="fc-tile fc-rise flex min-h-0 flex-col lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
            <label className="relative block">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empresa ou cidade" aria-label="Buscar empresa ou cidade"
                     className="h-11 w-full rounded-full border bg-transparent pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--fc-primary)]/30"
                     style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
            </label>
            <ul className="-mx-2 mt-2 max-h-[360px] min-h-0 flex-1 overflow-y-auto lg:max-h-none">
              {listed.length === 0 && <li className="py-8 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma empresa encontrada.</li>}
              {listed.map((t) => {
                const sit = sitOf(t);
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => focus(t)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-black/[0.03]"
                            style={selected === t.id ? { background: 'color-mix(in oklab, var(--fc-primary) 8%, transparent)' } : undefined}>
                      <span className="relative">
                        <Avatar name={t.name} logo={t.logo_url} />
                        <i className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white" style={{ background: SIT_COLOR[sit] }} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{t.name}</span>
                        <span className="block truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{[t.city, t.state].filter(Boolean).join(' - ') || '—'}</span>
                      </span>
                      <Navigation size={15} style={{ color: 'var(--fc-text-300)' }} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {byState.length > 0 && (
        <section className="fc-tile fc-rise">
          <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Empresas por estado</p>
          <div className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {byState.slice(0, 12).map(([uf, n]) => (
              <div key={uf} className="flex items-center gap-3">
                <span className="w-9 shrink-0 text-[13px] font-extrabold" style={{ color: 'var(--fc-text-700)' }}>{uf}</span>
                <div className="fc-track flex-1"><i style={{ width: `${(n / byState[0][1]) * 100}%`, background: 'var(--fc-primary)' }} /></div>
                <span className="w-8 text-right text-[13.5px] font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{n}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ── ABA: Empresas ──────────────────────────────────────────
function AdminCompanies({
  tenants, plans, onRefresh,
}: {
  tenants: Tenant[]; plans: Plan[]; onRefresh: () => void;
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'paying' | 'trial' | 'off'>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const situation = (t: Tenant): 'paying' | 'trial' | 'off' => {
    const exp = (t as any).plan_expires_at ? new Date((t as any).plan_expires_at).getTime() : null;
    if (['active', 'past_due'].includes(t.plan_status) && (!exp || exp > Date.now())) return 'paying';
    if (t.plan_status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > Date.now()) return 'trial';
    return 'off';
  };
  const counts = { all: tenants.length, paying: tenants.filter((t) => situation(t) === 'paying').length, trial: tenants.filter((t) => situation(t) === 'trial').length, off: tenants.filter((t) => situation(t) === 'off').length };
  const term = search.trim().toLowerCase();
  const filtered = tenants.filter(t =>
    (filter === 'all' || situation(t) === filter) &&
    (!term || t.name.toLowerCase().includes(term) || t.city?.toLowerCase().includes(term) || t.email?.toLowerCase().includes(term) || t.slug.includes(term))
  );

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    const deletingTenant = confirmDelete;
    const { data, error } = await supabase.functions.invoke('admin-delete-tenant', {
      body: { tenantId: confirmDelete.id },
    });
    setConfirmDelete(null);
    if (error) {
      alert(`Erro ao excluir empresa: ${error.message}`);
    } else {
      if ((data as any)?.alreadyDeleted) {
        console.info(`[AdminPanel] Empresa ${deletingTenant.name} já não existia mais no Supabase.`);
      }
      onRefresh(); // silent refresh
    }
    setDeletingId(null);
  };

  const handleAssignPlan = async (tenantId: string, planId: string) => {
    setAssigningId(tenantId);

    await (supabase as any).from('tenants').update({
      plan_id: planId || null,
      plan_status: planId ? 'active' : 'trial',
      plan_expires_at: planId
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : null,
      access_blocked: false,
    }).eq('id', tenantId);

    if (planId) {
      const { data: existing } = await (supabase as any)
        .from('tenant_onboarding')
        .select('id')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (existing) {
        await (supabase as any).from('tenant_onboarding').update({
          plan_upgraded_at: new Date().toISOString(),
          upgrade_onboarding_shown: false,
          updated_at: new Date().toISOString(),
        }).eq('tenant_id', tenantId);
      } else {
        await (supabase as any).from('tenant_onboarding').insert({
          tenant_id: tenantId,
          completed: false,
          completed_steps: [],
          plan_upgraded_at: new Date().toISOString(),
          upgrade_onboarding_shown: false,
        });
      }
    }

    onRefresh(); // silent refresh — select updates without spinner
    setAssigningId(null);
  };

  const SIT = {
    paying: { label: 'Pagante', color: 'var(--fc-income)', bg: 'color-mix(in oklab, var(--fc-income) 12%, transparent)' },
    trial: { label: 'Teste grátis', color: 'var(--fc-pending)', bg: 'color-mix(in oklab, var(--fc-pending) 14%, transparent)' },
    off: { label: 'Vencida', color: 'var(--fc-text-500)', bg: 'var(--fc-line)' },
  } as const;
  const detail = (t: Tenant) => {
    const sit = situation(t);
    const tt: any = t;
    if (sit === 'trial') { const d = Math.max(0, Math.ceil((new Date(t.trial_ends_at!).getTime() - Date.now()) / 86400000)); return `Teste acaba em ${d} ${d === 1 ? 'dia' : 'dias'}`; }
    if (sit === 'paying') return `${t.plans?.display_name || 'Plano'} · ${tt.billing_method === 'pix' ? 'Pix' : tt.billing_method === 'pix_auto' ? 'Pix Automático' : 'Cartão'}${tt.plan_expires_at ? ` · até ${new Date(tt.plan_expires_at).toLocaleDateString('pt-BR')}` : ''}`;
    return tt.plan_expires_at ? `Venceu em ${new Date(tt.plan_expires_at).toLocaleDateString('pt-BR')}` : t.trial_ends_at ? `Teste acabou em ${new Date(t.trial_ends_at).toLocaleDateString('pt-BR')}` : 'Sem plano';
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <header className="pb-1">
        <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Empresas</h1>
        <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{tenants.length} {tenants.length === 1 ? 'empresa cadastrada' : 'empresas cadastradas'} · {counts.paying} pagantes · {counts.trial} em teste</p>
      </header>

      <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <PillTabs<'all' | 'paying' | 'trial' | 'off'> value={filter} onChange={setFilter} options={[
          { value: 'all', label: `Todas ${counts.all}` }, { value: 'paying', label: `Pagantes ${counts.paying}` },
          { value: 'trial', label: `Em teste ${counts.trial}` }, { value: 'off', label: `Vencidas ${counts.off}` },
        ]} />
        <label className="relative block w-full sm:w-72">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, cidade ou e-mail" aria-label="Buscar empresa"
                 className="h-11 w-full rounded-full border pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--fc-primary)]/30"
                 style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)', background: 'var(--fc-surface)' }} />
        </label>
      </div>

      <section className="fc-tile fc-rise !p-0 overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-4 py-14 text-center text-[14px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma empresa encontrada.</p>
        ) : (
          <>
            {/* Cabeçalho (computador) */}
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_150px_44px] gap-4 border-b px-5 py-3 text-[11.5px] font-bold uppercase tracking-wide lg:grid"
                 style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-300)' }}>
              <span>Empresa</span><span>Cidade</span><span>Situação</span><span>Plano</span><span />
            </div>
            <ul>
              {filtered.map((tenant) => {
                const sit = situation(tenant);
                const conf = SIT[sit];
                const open = openId === tenant.id;
                const phone = (tenant.phone || '').replace(/\D/g, '');
                return (
                  <li key={tenant.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--fc-line)' }}>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_150px_44px] lg:gap-4">
                      <button type="button" onClick={() => setOpenId(open ? null : tenant.id)} className="flex min-w-0 items-center gap-3 text-left" aria-expanded={open}>
                        <Avatar name={tenant.name} logo={tenant.logo_url} />
                        <span className="min-w-0">
                          <span className="block truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{tenant.name}</span>
                          <span className="block truncate text-[12px] lg:hidden" style={{ color: 'var(--fc-text-500)' }}>{[tenant.city, tenant.state].filter(Boolean).join(' - ') || tenant.slug}</span>
                          <span className="hidden truncate text-[12px] lg:block" style={{ color: 'var(--fc-text-500)' }}>festcore.com.br/{tenant.slug}</span>
                        </span>
                      </button>
                      <span className="hidden truncate text-[13.5px] lg:block" style={{ color: 'var(--fc-text-700)' }}>{[tenant.city, tenant.state].filter(Boolean).join(' - ') || '—'}</span>
                      <span className="hidden min-w-0 lg:block">
                        <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: conf.bg, color: conf.color }}>{conf.label}</span>
                        <span className="mt-0.5 block truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{detail(tenant)}</span>
                      </span>
                      <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-bold lg:hidden" style={{ background: conf.bg, color: conf.color }}>{conf.label}</span>
                      <select value={tenant.plan_id ?? ''} onChange={(e) => handleAssignPlan(tenant.id, e.target.value)} disabled={assigningId === tenant.id}
                              aria-label={`Plano de ${tenant.name}`}
                              className="hidden h-10 rounded-xl border px-2 text-[13px] font-semibold outline-none lg:block"
                              style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
                        <option value="">Sem plano</option>
                        {plans.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                      </select>
                      <button type="button" onClick={() => setOpenId(open ? null : tenant.id)} aria-label={open ? 'Fechar detalhes' : 'Ver detalhes'}
                              className="hidden h-10 w-10 place-items-center rounded-full hover:bg-black/[0.04] lg:grid">
                        <ChevronDown size={17} className="transition-transform" style={{ color: 'var(--fc-text-500)', transform: open ? 'rotate(180deg)' : undefined }} />
                      </button>
                    </div>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                          <div className="grid gap-3 px-4 pb-4 sm:px-5 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
                            <div className="rounded-2xl p-3 text-[13px]" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)' }}>
                              <p className="font-bold" style={{ color: 'var(--fc-text-900)' }}>{detail(tenant)}</p>
                              <p className="mt-1">Cadastro em {new Date(tenant.created_at).toLocaleDateString('pt-BR')}</p>
                              {tenant.email && <p className="mt-1 flex items-center gap-1.5 truncate"><Mail size={13} /> {tenant.email}</p>}
                              {tenant.phone && <p className="mt-1 flex items-center gap-1.5"><Phone size={13} /> {tenant.phone}</p>}
                            </div>
                            <label className="block lg:hidden">
                              <span className="mb-1 block text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Plano (liberar manualmente)</span>
                              <select value={tenant.plan_id ?? ''} onChange={(e) => handleAssignPlan(tenant.id, e.target.value)} disabled={assigningId === tenant.id}
                                      className="h-11 w-full rounded-xl border px-3 text-[14px] font-semibold outline-none" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
                                <option value="">Sem plano</option>
                                {plans.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                              </select>
                            </label>
                            <div className="flex flex-wrap gap-2 lg:col-start-3">
                              <a href={`/${tenant.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[13px] font-bold" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}>
                                <Eye size={15} /> Ver site
                              </a>
                              {phone && (
                                <a href={`https://wa.me/${phone.startsWith('55') ? phone : `55${phone}`}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-income) 12%, transparent)', color: 'var(--fc-income)' }}>
                                  <Phone size={15} /> WhatsApp
                                </a>
                              )}
                              <button type="button" onClick={() => setConfirmDelete({ id: tenant.id, name: tenant.name })} disabled={deletingId === tenant.id}
                                      className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold text-[#D92D20] hover:bg-red-50 disabled:opacity-40">
                                <Trash2 size={15} /> Excluir
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {confirmDelete && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4"
             style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }}>
          <div className="bg-white rounded-3xl p-7 max-w-sm w-full"
               style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
                 style={{ background: '#FFF1F3' }}>
              <Trash2 size={26} color="#E11D48" />
            </div>
            <h3 className="text-lg font-extrabold text-center mb-1" style={{ color: '#0F1117' }}>
              Excluir empresa?
            </h3>
            <p className="text-sm text-center mb-6" style={{ color: '#667085' }}>
              Tem certeza que deseja excluir <strong>{confirmDelete.name}</strong>?
              Esta ação remove a empresa do Supabase e não pode ser desfeita.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-3 rounded-xl text-sm font-semibold border"
                style={{ borderColor: '#EAECF0', color: '#667085' }}>
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={!!deletingId}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #E11D48, #BE123C)' }}>
                {deletingId ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── ABA: Planos ────────────────────────────────────────────
function AdminPlans({
  plans, features, onRefresh,
}: {
  plans: Plan[]; features: SystemFeature[]; onRefresh: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Excluir o plano "${name}"?`)) return;
    const { error } = await (supabase as any).from('plans').update({ is_active: false }).eq('id', id);
    if (error) { alert(`Erro ao excluir: ${error.message}`); return; }
    onRefresh(); // silent refresh — no loading spinner
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em] text-[#101828]">
            Gerenciar Planos
          </h1>
          <p className="text-sm mt-1" style={{ color: '#667085' }}>
            Crie e gerencie planos customizáveis para vender às empresas
          </p>
        </div>
        <button
          onClick={() => { setEditingPlan(null); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          <Plus size={16} /> Criar Plano
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {plans.map(plan => {
          const featureNames = plan.feature_ids
            ?.map(fid => features.find(f => f.id === fid)?.name)
            .filter(Boolean) ?? [];

          return (
            <div key={plan.id} className="bg-white rounded-2xl border p-5"
                 style={{ borderColor: '#EAECF0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                       style={{ background: `${plan.color}22` }}>
                    <CreditCard size={20} color={plan.color || '#5B50F0'} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold" style={{ color: '#0F1117' }}>{plan.display_name}</h3>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full"
                            style={{ background: '#F7F8FA', color: '#667085' }}>
                        {plan.name}
                      </span>
                    </div>
                    <p className="text-sm" style={{ color: '#667085' }}>
                      {plan.price_monthly === 0 ? 'Gratuito' : `R$ ${plan.price_monthly.toLocaleString('pt-BR')}/mês`}
                      {' · '}{plan.max_users_count === 999 ? 'Usuários ilimitados' : `${plan.max_users_count} usuário${plan.max_users_count > 1 ? 's' : ''}`}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setEditingPlan(plan); setShowModal(true); }}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-colors">
                    <Edit2 size={15} color="#667085" />
                  </button>
                  <button onClick={() => handleDelete(plan.id, plan.display_name)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-red-50 transition-colors">
                    <Trash2 size={15} color="#F63D68" />
                  </button>
                </div>
              </div>

              {featureNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {featureNames.slice(0, 10).map(name => (
                    <span key={name} className="px-2 py-0.5 rounded-full text-xs font-medium"
                          style={{ background: '#F7F8FA', color: '#667085', border: '1px solid #EAECF0' }}>
                      {name}
                    </span>
                  ))}
                  {featureNames.length > 10 && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                          style={{ background: '#EEF0FD', color: '#5B50F0' }}>
                      +{featureNames.length - 10} mais
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showModal && (
        <PlanModal
          plan={editingPlan}
          features={features}
          plansCount={plans.length}
          onClose={() => setShowModal(false)}
          onSave={() => { setShowModal(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ── Modal de Criar/Editar Plano ────────────────────────────
function PlanModal({
  plan, features, plansCount, onClose, onSave,
}: {
  plan: Plan | null;
  features: SystemFeature[];
  plansCount: number;
  onClose: () => void;
  onSave: () => void;
}) {
  const isNew = !plan;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name:            plan?.name ?? '',
    display_name:    plan?.display_name ?? '',
    price_monthly:   plan?.price_monthly ?? 0,
    description:     plan?.description ?? '',
    color:           plan?.color ?? '#5B50F0',
    max_users_count: plan?.max_users_count ?? 1,
    feature_ids:     plan?.feature_ids ?? [] as string[],
  });

  const categories = [...new Set(features.map(f => f.category))];

  const toggleFeature = (id: string) => {
    setForm(prev => ({
      ...prev,
      feature_ids: prev.feature_ids.includes(id)
        ? prev.feature_ids.filter(f => f !== id)
        : [...prev.feature_ids, id],
    }));
  };

  const handleSave = async () => {
    if (!form.name || !form.display_name) return;
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        ...form,
        // BUG #2: always include sort_order so NOT NULL constraint is satisfied
        sort_order: plan?.sort_order ?? plansCount + 1,
        features: form.feature_ids
          .map(fid => features.find(f => f.id === fid)?.name)
          .filter(Boolean),
        is_active: true,
      };
      if (isNew) {
        const { error } = await (supabase as any).from('plans').insert(payload);
        if (error) throw new Error(`Erro ao criar plano: ${error.message}`);
      } else {
        const { error } = await (supabase as any).from('plans').update(payload).eq('id', plan!.id);
        if (error) throw new Error(`Erro ao salvar plano: ${error.message}`);
      }
      onSave(); // closes modal + triggers refreshData()
    } catch (err: any) {
      console.error('[PlanModal] save error:', err);
      setSaveError(err?.message ?? 'Erro desconhecido ao salvar plano.');
    } finally {
      setSaving(false);
    }
  };

  const categoryLabels: Record<string, string> = {
    core:        '📋 Módulos Principais',
    integration: '🔗 Integrações',
    advanced:    '⚡ Funcionalidades Avançadas',
    limit:       '👥 Limites',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
         style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="w-full max-w-2xl bg-white rounded-3xl overflow-hidden flex flex-col"
           style={{ maxHeight: '90vh', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-7 pt-6 pb-4"
             style={{ borderBottom: '1px solid #EAECF0' }}>
          <div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F1117' }}>
              {isNew ? '+ Criar novo plano' : `Editar plano: ${plan.display_name}`}
            </h2>
            <p className="text-sm mt-0.5" style={{ color: '#667085' }}>
              Defina as funcionalidades que este plano vai incluir
            </p>
          </div>
          <button onClick={onClose}
                  className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-gray-100">
            <X size={18} color="#98A2B3" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-7 py-5 space-y-5">
          {/* Informações básicas */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Nome interno *
              </label>
              <input value={form.name}
                     onChange={e => setForm(p => ({ ...p, name: e.target.value.toLowerCase().replace(/\s+/g, '_') }))}
                     placeholder="ex: starter_plus"
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Nome de exibição *
              </label>
              <input value={form.display_name}
                     onChange={e => setForm(p => ({ ...p, display_name: e.target.value }))}
                     placeholder="ex: Starter Plus"
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Preço mensal (R$)
              </label>
              <input type="number" min={0} value={form.price_monthly}
                     onChange={e => setForm(p => ({ ...p, price_monthly: Number(e.target.value) }))}
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Máx. usuários
              </label>
              <input type="number" min={1} max={999} value={form.max_users_count}
                     onChange={e => setForm(p => ({ ...p, max_users_count: Number(e.target.value) }))}
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
              <p className="text-xs" style={{ color: '#98A2B3' }}>999 = ilimitado</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Cor do plano
              </label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.color}
                       onChange={e => setForm(p => ({ ...p, color: e.target.value }))}
                       className="w-10 h-10 rounded-lg border cursor-pointer p-1"
                       style={{ borderColor: '#EAECF0' }} />
                <input value={form.color}
                       onChange={e => setForm(p => ({ ...p, color: e.target.value }))}
                       className="flex-1 border rounded-xl px-3 py-2.5 text-sm outline-none font-mono"
                       style={{ borderColor: '#EAECF0' }} />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
              Descrição
            </label>
            <input value={form.description}
                   onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                   placeholder="ex: Para espaços em crescimento"
                   className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
          </div>

          {/* Seleção de features por categoria */}
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>
              Funcionalidades incluídas ({form.feature_ids.length} selecionadas)
            </p>
            <div className="space-y-4">
              {categories.map(cat => (
                <div key={cat}>
                  <p className="text-sm font-bold mb-2" style={{ color: '#344054' }}>
                    {categoryLabels[cat] ?? cat}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {features.filter(f => f.category === cat).map(feature => {
                      const selected = form.feature_ids.includes(feature.id);
                      return (
                        <label key={feature.id}
                               className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all"
                               style={{
                                 background: selected ? '#EEF0FD' : 'white',
                                 borderColor: selected ? '#C7D2FE' : '#EAECF0',
                               }}>
                          <input type="checkbox" checked={selected}
                                 onChange={() => toggleFeature(feature.id)}
                                 className="mt-0.5 accent-[#5B50F0]" />
                          <div>
                            <p className="text-sm font-semibold" style={{ color: selected ? '#5B50F0' : '#344054' }}>
                              {feature.name}
                            </p>
                            <p className="text-xs" style={{ color: '#98A2B3' }}>
                              {feature.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-7 py-4 space-y-3" style={{ borderTop: '1px solid #EAECF0' }}>
          {saveError && (
            <div className="flex items-center gap-2 p-3 rounded-xl text-sm"
                 style={{ background: '#FFF1F3', color: '#E11D48', border: '1px solid #FECDD3' }}>
              <AlertTriangle size={15} className="flex-shrink-0" />
              {saveError}
            </div>
          )}
          <div className="flex gap-3">
            <button onClick={onClose}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all"
                    style={{ borderColor: '#EAECF0', color: '#667085' }}>
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving || !form.name || !form.display_name}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
              <Save size={16} />
              {saving ? 'Salvando...' : isNew ? 'Criar Plano' : 'Salvar Alterações'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── ABA: Configurações Globais ─────────────────────────────
function AdminSettings() {
  return (
    <div>
      <div className="mb-7">
        <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em] text-[#101828]">
          Configurações Globais
        </h1>
        <p className="text-sm mt-1" style={{ color: '#667085' }}>
          Ajustes gerais da plataforma
        </p>
      </div>

      <div className="space-y-4 max-w-lg">
        <StripeSetupCard />
        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <h3 className="font-bold text-sm mb-1" style={{ color: '#0F1117' }}>Duração do Trial</h3>
          <p className="text-xs mb-3" style={{ color: '#667085' }}>
            Período gratuito para novas empresas (atualmente: 7 dias)
          </p>
          <div className="flex items-center gap-3">
            <input type="number" defaultValue={7} min={1} max={30}
                   className="w-24 border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
            <span className="text-sm" style={{ color: '#667085' }}>dias</span>
            <button className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white ml-auto"
                    style={{ background: '#5B50F0' }}>
              Salvar
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <h3 className="font-bold text-sm mb-1" style={{ color: '#0F1117' }}>Nome da Plataforma</h3>
          <p className="text-xs mb-3" style={{ color: '#667085' }}>
            Nome exibido nas páginas públicas e e-mails
          </p>
          <div className="flex items-center gap-3">
            <input type="text" defaultValue="FestCore CRM"
                   className="flex-1 border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
            <button className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
                    style={{ background: '#5B50F0' }}>
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
