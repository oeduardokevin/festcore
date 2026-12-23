// Painel do administrador da plataforma (FestCore): início, financeiro, metas, comercial, agentes, empresas,
// mapa, métricas do site e configurações (com planos). Suporte é o ícone do topo. No celular: barra inferior + "Mais".
import { useState, useEffect, useRef, useMemo } from 'react';
import { useRail } from '@/hooks/useRail';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import StripeSetupCard from '@/components/admin/StripeSetupCard';
import { Avatar } from './admin/AdminPayments';
import AdminHome from './admin/AdminHome';
import AdminSiteMetrics from './admin/AdminSiteMetrics';
import Finance from './admin/hq/Finance';
import Goals from './admin/hq/Goals';
import Agents from './admin/hq/Agents';
import Sales from './admin/hq/Sales';
import Marketing from './admin/hq/Marketing';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import {
  LayoutDashboard, Map, Building2, CreditCard,
  Settings, LogOut, TrendingUp, Users, Zap,
  DollarSign, Plus, Trash2, ChevronDown,
  CheckCircle2, AlertTriangle, XCircle,
  Edit2, Eye, X, Save, ArrowLeft, BarChart3, MoreHorizontal, ChevronRight, Search, MapPin, Phone, Mail, Navigation, RefreshCw,
  Home, Wallet, Target, Bot, Briefcase, Megaphone, MessageCircle, FlaskConical, Loader2, ShieldCheck,
} from 'lucide-react';
import { FestCoreLogo } from '@/components/ui/fc-components';
import { Sheet } from '@/components/kit/Sheet';
import { PillTabs } from '@/components/kit/finora';
import { AdminSupportDock, AdminSupportBell, useAdminTickets } from '@/components/support/AdminSupport';
import TenantsMap, { type MapPoint, type TenantsMapHandle } from '@/components/admin/TenantsMap';
import { geocodeAddress, isBrazilCoordinate, onlyDigits, ufName } from '@/lib/brazilLocations';
import type { SupportTicket } from '@/lib/support';
import { LAB_NAME, isLabSlug } from '@/lib/testLab';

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

type AdminTab = 'overview' | 'finance' | 'goals' | 'sales' | 'marketing' | 'agents' | 'companies' | 'map' | 'metrics' | 'settings';
const TAB_IDS: AdminTab[] = ['overview', 'finance', 'goals', 'sales', 'marketing', 'agents', 'companies', 'map', 'metrics', 'settings'];
// Endereços antigos (links salvos, avisos) continuam funcionando
const LEGACY_TABS: Record<string, AdminTab> = { command: 'overview', payments: 'finance', plans: 'settings', support: 'overview' };
const resolveTab = (raw: string | null): AdminTab => (TAB_IDS.includes(raw as AdminTab) ? (raw as AdminTab) : LEGACY_TABS[raw ?? ''] ?? 'overview');

type AdminNavItem = { id: AdminTab; label: string; short?: string; hint: string; icon: any };
const NAV: { group: string; items: AdminNavItem[] }[] = [
  { group: 'Gestão', items: [
    { id: 'overview', label: 'Início', hint: 'Saúde da empresa, receita, cadastros e o que precisa de você hoje', icon: Home },
    { id: 'finance', label: 'Financeiro', hint: 'Assinaturas, despesas, caixa, indicadores e projeções', icon: Wallet },
    { id: 'goals', label: 'Metas', hint: 'Metas, marcos de clientes e plano de execução', icon: Target },
    { id: 'sales', label: 'Comercial', hint: 'Prospecção, funil de vendas e pesquisas de mercado', icon: Briefcase },
    { id: 'marketing', label: 'Marketing', hint: 'Contas de anúncios, campanhas e anúncios do Meta Ads', icon: Megaphone },
    { id: 'agents', label: 'Agentes de IA', short: 'Agentes', hint: 'CEO Copilot, especialistas, tarefas e aprovações', icon: Bot },
  ] },
  { group: 'Plataforma', items: [
    { id: 'companies', label: 'Empresas', hint: 'Todas as empresas cadastradas, plano e situação', icon: Building2 },
    { id: 'map', label: 'Mapa', hint: 'Onde estão as empresas que usam o FestCore', icon: Map },
    { id: 'metrics', label: 'Métricas do site', short: 'Métricas', hint: 'Visitas e cadastros vindos de festcore.com.br', icon: BarChart3 },
  ] },
  { group: 'Sistema', items: [
    { id: 'settings', label: 'Configurações', short: 'Ajustes', hint: 'Planos, preços, Stripe e ajustes da plataforma', icon: Settings },
  ] },
];
const ALL_ITEMS = NAV.flatMap((g) => g.items);
const MOBILE_MAIN: AdminTab[] = ['overview', 'finance', 'agents', 'companies'];

// ── Componente principal ───────────────────────────────────
export default function AdminPanel() {
  const { isPlatformAdmin, loading: tenantLoading } = useTenant();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTabState] = useState<AdminTab>(() => resolveTab(searchParams.get('tab')));
  // Pergunta enviada da central de comando/metas para o chat dos agentes
  const [agentSeed, setAgentSeed] = useState<{ q?: string; agent?: string; n: number } | undefined>();
  const [moreOpen, setMoreOpen] = useState(false);
  const setActiveTab = (t: AdminTab) => {
    setActiveTabState(t); setMoreOpen(false);
    const next = new URLSearchParams(searchParams); next.set('tab', t); setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0 });
  };
  // Menu lateral: recolhido em ícones, abre ao passar o mouse (igual ao app das empresas)
  const rail = useRail();

  // Suporte: conversas em tempo real + janela flutuante que fica minimizada até encerrar
  const support = useAdminTickets();
  const [chat, setChat] = useState<SupportTicket | null>(null);
  const [chatMin, setChatMin] = useState(false);
  const openChat = (t: SupportTicket) => { setChat(t); setChatMin(false); };
  // Quando alguém escreve, o chat aparece na tela sozinho (se já há conversa aberta, só pisca a bolinha)
  const seenUnread = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    if (support.loading) return;
    const now: Record<string, number> = {};
    support.tickets.forEach((t) => { if (t.status === 'open') now[t.id] = t.unread_admin || 0; });
    const before = seenUnread.current;
    seenUnread.current = now;
    if (!before) return; // primeira carga: não abre nada
    const fresh = support.tickets.find((t) => t.status === 'open' && (t.unread_admin || 0) > (before[t.id] ?? 0));
    if (fresh && !chat) openChat(fresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [support.tickets, support.loading]);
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
    // O espaço de testes do admin não conta como cliente (fora de Empresas, Mapa e Início)
    if (tenantsData) setTenants((tenantsData as any[]).filter((t) => !isLabSlug(t.slug)) as any);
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

  // Painel de testes: abre (ou cria na primeira vez) uma empresa só do admin, separada das empresas reais
  const [labBusy, setLabBusy] = useState(false);
  const openTestLab = async () => {
    if (labBusy) return;
    setLabBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error('Sessão expirada. Entre de novo.');
      const { data: rows } = await (supabase as any).from('tenant_members').select('tenants(slug)').eq('user_id', user.id).eq('is_active', true);
      let slug: string | undefined = (rows ?? []).map((r: any) => r.tenants?.slug).find((x: string) => isLabSlug(x));
      if (!slug) {
        const { data, error } = await (supabase as any).rpc('complete_signup', {
          p_company: { name: LAB_NAME, email: user.email, phone: '', city: 'São Paulo', state: 'SP' },
        });
        if (error || !data) throw error || new Error('Não foi possível criar o painel de testes.');
        slug = data as string;
        if (!isLabSlug(slug)) throw new Error('Sua conta já pertence a outra empresa; não criei o painel de testes para não misturar dados.');
      }
      localStorage.setItem('tenant_slug', slug);
      navigate(`/${slug}/dashboard`);
    } catch (e: any) {
      toast.error(e?.message || 'Não consegui abrir o painel de testes.');
    } finally {
      setLabBusy(false);
    }
  };

  const current = ALL_ITEMS.find((i) => i.id === activeTab)!;
  const initials = (me?.name || 'A').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

  // Função (não componente): se fosse componente criado aqui dentro, cada atualização da tela trocaria o botão
  // por um novo e o clique podia se perder no meio.
  const railButton = (item: AdminNavItem) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    return (
      <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} aria-label={item.label} aria-current={active ? 'page' : undefined}
              className={`group relative flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] ${active ? 'fc-nav-active font-bold' : 'font-medium hover:bg-black/[0.035]'}`}
              style={active ? undefined : { color: 'var(--fc-text-700)' }}>
        {active && <motion.span layoutId="adm-nav-indicator" className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full" style={{ background: 'var(--fc-primary)' }}
                                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }} />}
        <span className="relative shrink-0">
          <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
        </span>
        <span className="fc-rail-label flex-1 text-left">{item.label}</span>
      </button>
    );
  };

  return (
    <div className="relative flex min-h-screen" style={{ background: 'var(--fc-bg)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>

      {/* ─── Menu lateral (computador) ─── */}
      <aside className="fc-rail relative z-40 hidden h-screen shrink-0 md:sticky md:top-0 md:block" aria-label="Menu do admin">
        <div className="fc-rail-panel glass-strong flex flex-col overflow-hidden rounded-[22px]" {...rail.panelProps}>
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
                <div className="space-y-0.5">{g.items.map((i) => railButton(i))}</div>
              </div>
            ))}
          </nav>
          <div className="space-y-1 px-2.5 pb-3 pt-2" style={{ borderTop: '1px solid var(--fc-glass-edge)' }}>
            <button type="button" onClick={openTestLab} disabled={labBusy} aria-label="Painel de testes" className="flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] font-medium hover:bg-black/[0.035] disabled:opacity-60" style={{ color: 'var(--fc-text-700)' }}>
              {labBusy ? <Loader2 size={18} className="shrink-0 animate-spin" /> : <FlaskConical size={18} className="shrink-0" />}<span className="fc-rail-label">Painel de testes</span>
            </button>
            <button type="button" onClick={handleSignOut} aria-label="Sair" className="flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[#D92D20] hover:bg-red-50">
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
              <button type="button" onClick={openTestLab} disabled={labBusy} className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[12.5px] font-semibold hover:bg-black/[0.04] disabled:opacity-60 lg:flex" style={{ color: 'var(--fc-text-700)' }}>
                {labBusy ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />} Painel de testes
              </button>
              <AdminSupportBell data={support} onOpen={openChat} />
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
            <AdminSupportBell data={support} onOpen={openChat} />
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
                {activeTab === 'overview'  && <AdminHome tenants={tenants as any} plans={plans as any} me={me?.name} onGo={(t) => setActiveTab(resolveTab(t))} onAsk={(q, agent) => { setAgentSeed({ q: q || undefined, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'finance'   && <Finance tenants={tenants as any} plans={plans as any} />}
                {activeTab === 'goals'     && <Goals onAsk={(q, agent) => { setAgentSeed({ q, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'sales'     && <Sales onAsk={(q, agent) => { setAgentSeed({ q, agent, n: Date.now() }); setActiveTab('agents'); }} />}
                {activeTab === 'marketing' && <Marketing />}
                {activeTab === 'agents'    && <Agents initial={agentSeed} />}
                {activeTab === 'metrics'   && <AdminSiteMetrics />}
                {activeTab === 'map'       && <AdminMap tenants={tenants} onRefresh={refreshData} />}
                {activeTab === 'companies' && <AdminCompanies tenants={tenants} plans={plans} onRefresh={refreshData} />}
                {activeTab === 'settings'  && <AdminConfig plans={plans} features={features} onRefresh={refreshData} />}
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
          <button type="button" onClick={openTestLab} disabled={labBusy} className="flex h-12 w-full items-center gap-3 rounded-xl px-2 text-[15px] font-semibold disabled:opacity-60" style={{ color: 'var(--fc-text-900)' }}>
            <FlaskConical size={19} style={{ color: 'var(--fc-text-500)' }} /> Painel de testes <ChevronRight size={16} className="ml-auto" style={{ color: 'var(--fc-text-300)' }} />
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

const hasCoordinates = (tenant: Tenant) => isBrazilCoordinate(Number(tenant.latitude), Number(tenant.longitude));

const addressOf = (tenant: Tenant) => ({
  cep: tenant.cep, street: tenant.street, number: tenant.number,
  neighborhood: tenant.neighborhood, city: tenant.city, state: tenant.state,
});

const getTenantAddressText = (tenant: Tenant) =>
  [tenant.street, tenant.number, tenant.neighborhood, tenant.city, tenant.state, tenant.cep].filter(Boolean).join(', ');

/** Tem endereço suficiente para procurar no mapa: CEP, ou rua + cidade, ou cidade + estado. */
const hasGeocodableAddress = (tenant: Tenant) =>
  onlyDigits(tenant.cep).length === 8 || Boolean(tenant.city && tenant.state) || Boolean(tenant.street && tenant.city);

// ── ABA: Mapa ──────────────────────────────────────────────
type Sit = 'paying' | 'trial' | 'off';
const SIT_COLOR: Record<Sit, string> = { paying: '#12B76A', trial: '#F79009', off: '#98A2B3' };
const SIT_LABEL: Record<Sit, string> = { paying: 'Pagante', trial: 'Teste grátis', off: 'Vencida' };

const sitOf = (t: Tenant): Sit => {
  const exp = (t as any).plan_expires_at ? new Date((t as any).plan_expires_at).getTime() : null;
  if (['active', 'past_due'].includes(t.plan_status) && (!exp || exp > Date.now())) return 'paying';
  if (t.plan_status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > Date.now()) return 'trial';
  return 'off';
};

function AdminMap({ tenants, onRefresh }: { tenants: Tenant[]; onRefresh: () => void }) {
  const [filter, setFilter] = useState<'all' | Sit>('all');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mapApi = useRef<TenantsMapHandle | null>(null);
  const alreadyTried = useRef<Set<string>>(new Set());

  const located = useMemo(() => tenants.filter(hasCoordinates), [tenants]);
  const missing = useMemo(() => tenants.filter((t) => !hasCoordinates(t) && hasGeocodableAddress(t)), [tenants]);
  const noAddress = useMemo(() => tenants.filter((t) => !hasCoordinates(t) && !hasGeocodableAddress(t)), [tenants]);
  const geocodable = useMemo(() => tenants.filter(hasGeocodableAddress), [tenants]);

  const visible = useMemo(
    () => located.filter((t) => filter === 'all' || sitOf(t) === filter),
    [located, filter],
  );

  // Chave estável: só refaz os pinos quando as empresas do mapa mudam de verdade.
  const pointsKey = visible.map((t) => `${t.id}:${Number(t.latitude).toFixed(5)},${Number(t.longitude).toFixed(5)}`).join('|');
  const points: MapPoint[] = useMemo(() => visible.map((t) => {
    const sit = sitOf(t);
    return {
      id: t.id,
      name: t.name,
      lat: Number(t.latitude),
      lng: Number(t.longitude),
      color: SIT_COLOR[sit],
      badge: SIT_LABEL[sit],
      subtitle: [t.city, t.state].filter(Boolean).join(' - '),
      logoUrl: t.logo_url,
      href: t.slug ? `/${t.slug}` : undefined,
    };
  }), [pointsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const listed = useMemo(() => {
    const term = q.trim().toLowerCase();
    return visible
      .filter((t) => !term || t.name.toLowerCase().includes(term) || (t.city || '').toLowerCase().includes(term) || (t.state || '').toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [visible, q]);

  const byState = useMemo(() => {
    const m: Record<string, number> = {};
    tenants.forEach((t) => { const k = (t.state || '').toUpperCase(); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [tenants]);
  const cityCount = useMemo(() => new Set(tenants.filter((t) => t.city).map((t) => `${t.city}-${t.state}`)).size, [tenants]);

  // Procura as coordenadas de quem tem endereço e ainda não está no mapa.
  const locate = async (all = false) => {
    const targets = all ? geocodable : missing.filter((t) => !alreadyTried.current.has(`${t.id}:${getTenantAddressText(t)}`));
    if (!targets.length || busy) return;

    setBusy(true);
    setMessage(`Procurando ${targets.length} endereço${targets.length !== 1 ? 's' : ''} no mapa…`);
    let saved = 0;
    let failed = 0;

    for (const tenant of targets) {
      alreadyTried.current.add(`${tenant.id}:${getTenantAddressText(tenant)}`);
      const coords = await geocodeAddress(addressOf(tenant)).catch(() => null);
      if (!coords) { failed += 1; continue; }

      const { error } = await (supabase as any)
        .from('tenants')
        .update({ latitude: coords.lat, longitude: coords.lng })
        .eq('id', tenant.id);

      if (error) {
        console.error('[AdminMap] erro ao salvar coordenadas:', error);
        failed += 1;
        continue;
      }
      saved += 1;
      // Os serviços gratuitos de busca pedem no máximo uma consulta por segundo.
      if (targets.length > 1) await new Promise((r) => setTimeout(r, 1100));
    }

    setBusy(false);
    if (saved > 0) {
      setMessage(`${saved} empresa${saved !== 1 ? 's' : ''} colocada${saved !== 1 ? 's' : ''} no mapa${failed ? ` · ${failed} sem endereço encontrado` : ''}.`);
      onRefresh();
    } else {
      setMessage('Nenhum endereço novo foi encontrado. Confira o CEP e a cidade em Empresas.');
    }
  };

  useEffect(() => { void locate(false); }, [missing.map((t) => t.id).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const focus = (t: Tenant) => {
    setSelected(t.id);
    mapApi.current?.focus(t.id);
    if (window.innerWidth < 1024) document.getElementById('fc-admin-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const countBy = (f: 'all' | Sit) => located.filter((t) => f === 'all' || sitOf(t) === f).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Mapa das empresas</h1>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
            {located.length} no mapa · {byState.length} {byState.length === 1 ? 'estado' : 'estados'} · {cityCount} {cityCount === 1 ? 'cidade' : 'cidades'}
          </p>
          {message && <p className="mt-1 text-[12px]" style={{ color: busy ? 'var(--fc-primary)' : 'var(--fc-text-500)' }}>{message}</p>}
        </div>
        <button type="button" onClick={() => locate(true)} disabled={busy || geocodable.length === 0}
                className="inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-bold disabled:opacity-50"
                style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
          <RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> {busy ? 'Procurando…' : 'Atualizar localizações'}
        </button>
      </header>

      {(missing.length > 0 || noAddress.length > 0) && !busy && (
        <p className="fc-rise rounded-2xl px-4 py-3 text-[13px]" style={{ background: 'color-mix(in oklab, var(--fc-pending) 10%, transparent)', color: 'var(--fc-text-700)' }}>
          {missing.length > 0 && <>{missing.length} com endereço ainda fora do mapa — toque em “Atualizar localizações”. </>}
          {noAddress.length > 0 && <>{noAddress.length} sem endereço cadastrado: {noAddress.slice(0, 3).map((t) => t.name).join(', ')}{noAddress.length > 3 ? '…' : ''}.</>}
        </p>
      )}

      <PillTabs<'all' | Sit> className="justify-self-start" value={filter} onChange={setFilter} options={[
        { value: 'all', label: `Todas ${countBy('all')}` }, { value: 'paying', label: `Pagantes ${countBy('paying')}` },
        { value: 'trial', label: `Em teste ${countBy('trial')}` }, { value: 'off', label: `Vencidas ${countBy('off')}` },
      ]} />

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section id="fc-admin-map" className="fc-tile fc-rise relative !p-0 overflow-hidden">
          <TenantsMap points={points} onSelect={setSelected} onReady={(api) => { mapApi.current = api; }}
                      className="h-[380px] w-full sm:h-[460px] lg:h-[calc(100dvh-260px)] lg:min-h-[520px]" />
          <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap gap-1.5">
            {(['paying', 'trial', 'off'] as Sit[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11.5px] font-bold shadow-sm backdrop-blur" style={{ color: '#344054' }}>
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: SIT_COLOR[k] }} />{SIT_LABEL[k]}
              </span>
            ))}
          </div>
          {located.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center p-6">
              <div className="pointer-events-auto max-w-sm rounded-2xl bg-white/95 p-5 text-center shadow-lg backdrop-blur">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><MapPin size={22} /></span>
                <p className="mt-2.5 text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Nenhuma empresa no mapa ainda</p>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>
                  Elas aparecem assim que cadastram o endereço — no primeiro acesso ou em Configurações → Dados do espaço.
                </p>
              </div>
            </div>
          )}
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

      {byState.length > 0 && (
        <section className="fc-tile fc-rise">
          <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Empresas por estado</p>
          <div className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {byState.slice(0, 12).map(([uf, n]) => (
              <div key={uf} className="flex items-center gap-3">
                <span className="w-9 shrink-0 text-[13px] font-extrabold" style={{ color: 'var(--fc-text-700)' }} title={ufName(uf)}>{uf}</span>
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

// ── Contas de login sem empresa ────────────────────────────
type OrphanAccount = { id: string; email: string; name: string; phone?: string; company?: string; city?: string; state?: string; createdAt: string; lastSignInAt: string | null; confirmed: boolean };

/** Link do WhatsApp a partir do telefone cadastrado (assume DDI 55). */
const waLink = (phone?: string) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length < 10) return null;
  return `https://wa.me/${d.startsWith('55') ? d : `55${d}`}`;
};

function OrphanAccounts({ refreshKey }: { refreshKey: number }) {
  const [list, setList] = useState<OrphanAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<OrphanAccount | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error: err } = await supabase.functions.invoke('admin-users', { body: { action: 'list' } });
    if (err) setError('Não deu para ler as contas de login.');
    else { setError(''); setList(((data as any)?.orphans || []) as OrphanAccount[]); }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [refreshKey]);

  const remove = async (account: OrphanAccount) => {
    setBusyId(account.id);
    const { data, error: err } = await supabase.functions.invoke('admin-users', { body: { action: 'delete', userId: account.id } });
    setConfirm(null);
    setBusyId(null);
    if (err || (data as any)?.error) {
      setError((data as any)?.error || 'Não deu para excluir esta conta.');
      return;
    }
    setList((prev) => prev.filter((a) => a.id !== account.id));
  };

  if (loading && list.length === 0 && !error) return null;

  return (
    <section className="fc-tile fc-rise">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Contas de login sem empresa</p>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>
            Cadastro que parou no meio ou empresa já excluída. Dá para falar com a pessoa pelo WhatsApp; enquanto a conta existir, o e-mail não pode ser usado em um cadastro novo.
          </p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}
                className="inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13px] font-bold disabled:opacity-50"
                style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>

      {error && <p className="mt-3 rounded-xl px-3 py-2 text-[13px]" style={{ background: '#FEF3F2', color: '#B42318' }}>{error}</p>}

      {list.length === 0 ? (
        <p className="mt-4 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma conta sobrando. Tudo certo.</p>
      ) : (
        <ul className="mt-3 divide-y" style={{ borderColor: 'var(--fc-line)' }}>
          {list.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={account.name || account.email || '?'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
                  {account.name || 'Sem nome'}
                  {account.company ? <span className="font-semibold" style={{ color: 'var(--fc-text-500)' }}> · {account.company}</span> : null}
                </span>
                <span className="block truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                  {account.email}
                  {account.phone ? ` · ${account.phone}` : ' · sem telefone'}
                  {account.city ? ` · ${account.city}${account.state ? `/${account.state}` : ''}` : ''}
                </span>
                <span className="block truncate text-[12px]" style={{ color: 'var(--fc-text-300, #98A2B3)' }}>
                  Criada em {new Date(account.createdAt).toLocaleDateString('pt-BR')}
                  {account.lastSignInAt ? ` · último acesso em ${new Date(account.lastSignInAt).toLocaleDateString('pt-BR')}` : ' · nunca entrou'}
                  {account.confirmed ? '' : ' · e-mail não confirmado'}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {waLink(account.phone) && (
                  <a href={waLink(account.phone)!} target="_blank" rel="noopener noreferrer"
                     className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold"
                     style={{ background: 'color-mix(in oklab, var(--fc-income) 14%, transparent)', color: 'var(--fc-income)' }}>
                    <MessageCircle size={14} /> Chamar
                  </a>
                )}
                <button type="button" onClick={() => setConfirm(account)} disabled={busyId === account.id}
                        className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold disabled:opacity-50"
                        style={{ background: '#FEF3F2', color: '#B42318' }}>
                  <Trash2 size={14} /> {busyId === account.id ? 'Excluindo…' : 'Excluir conta'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {confirm && createPortal((
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4"
             style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-7" style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: '#FFF1F3' }}>
              <Trash2 size={26} color="#E11D48" />
            </div>
            <h3 className="mb-1 text-center text-lg font-extrabold" style={{ color: '#0F1117' }}>Excluir esta conta?</h3>
            <p className="mb-6 text-center text-sm" style={{ color: '#667085' }}>
              A conta <strong>{confirm.email}</strong> será apagada e o e-mail ficará livre para um cadastro novo. Não dá para desfazer.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirm(null)} className="flex-1 rounded-xl border py-3 text-sm font-semibold"
                      style={{ borderColor: '#EAECF0', color: '#667085' }}>Cancelar</button>
              <button onClick={() => void remove(confirm)} disabled={!!busyId}
                      className="flex-1 rounded-xl py-3 text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                      style={{ background: 'linear-gradient(135deg, #E11D48, #BE123C)' }}>
                {busyId ? 'Excluindo…' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      ), document.body)}
    </section>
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
  const { user: me } = useAuth();

  // Administrador geral: o dono da empresa ganha os mesmos acessos do painel admin (tabela platform_admins)
  type Owner = { tenant_id: string; user_id: string; email: string; is_admin: boolean };
  const [owners, setOwners] = useState<Record<string, Owner>>({});
  const [ownersReady, setOwnersReady] = useState<'loading' | 'ok' | 'missing'>('loading');
  const [adminBusy, setAdminBusy] = useState<string | null>(null);
  const [confirmAdmin, setConfirmAdmin] = useState<{ tenant: Tenant; owner: Owner; make: boolean } | null>(null);
  const loadOwners = async () => {
    const { data, error } = await (supabase as any).rpc('admin_tenant_owners');
    if (error) { setOwnersReady('missing'); return; }
    const map: Record<string, Owner> = {};
    for (const o of (data || []) as Owner[]) map[o.tenant_id] = o;
    setOwners(map); setOwnersReady('ok');
  };
  useEffect(() => { loadOwners(); }, [tenants.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyAdmin = async () => {
    if (!confirmAdmin) return;
    const { tenant, make } = confirmAdmin;
    setAdminBusy(tenant.id);
    const { error } = await (supabase as any).rpc('admin_set_platform_admin', { p_tenant_id: tenant.id, p_make_admin: make });
    setAdminBusy(null); setConfirmAdmin(null);
    if (error) { toast.error(error.message || 'Não consegui mudar o acesso.'); return; }
    toast.success(make ? `${tenant.name}: agora é administrador geral` : `${tenant.name}: acesso de administrador retirado`);
    loadOwners();
  };
  const AdminToggle = ({ tenant, wide = false }: { tenant: Tenant; wide?: boolean }) => {
    if (ownersReady !== 'ok') return null;
    const owner = owners[tenant.id];
    if (!owner) return wide ? <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Sem dono com login para virar administrador.</p> : null;
    const self = owner.user_id === me?.id;
    const on = owner.is_admin;
    return (
      <button type="button" disabled={adminBusy === tenant.id || (on && self)}
              onClick={() => setConfirmAdmin({ tenant, owner, make: !on })}
              title={on && self ? 'Este é você: não dá para tirar o próprio acesso' : on ? 'Tirar acesso de administrador geral' : 'Dar acesso de administrador geral ao dono'}
              aria-pressed={on}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-bold transition disabled:opacity-60 ${wide ? 'h-11 w-full px-3 text-[13.5px]' : 'mt-1.5 h-8 w-full px-2 text-[11.5px]'}`}
              style={on
                ? { borderColor: 'transparent', background: 'color-mix(in oklab, var(--fc-primary) 14%, transparent)', color: 'var(--fc-primary)' }
                : { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-500)' }}>
        {adminBusy === tenant.id ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={wide ? 16 : 13} />}
        {on ? (self ? 'Admin geral (você)' : 'Admin geral') : 'Tornar admin geral'}
      </button>
    );
  };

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
                      <div className="hidden min-w-0 lg:block">
                        <select value={tenant.plan_id ?? ''} onChange={(e) => handleAssignPlan(tenant.id, e.target.value)} disabled={assigningId === tenant.id}
                                aria-label={`Plano de ${tenant.name}`}
                                className="h-10 w-full rounded-xl border px-2 text-[13px] font-semibold outline-none"
                                style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
                          <option value="">Sem plano</option>
                          {plans.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                        </select>
                        <AdminToggle tenant={tenant} />
                      </div>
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
                              {owners[tenant.id] && <p className="mt-1 flex items-center gap-1.5 truncate"><ShieldCheck size={13} /> Login do dono: {owners[tenant.id].email}{owners[tenant.id].is_admin ? ' · administrador geral' : ''}</p>}
                              {tenant.phone && <p className="mt-1 flex items-center gap-1.5"><Phone size={13} /> {tenant.phone}</p>}
                            </div>
                            <label className="block lg:hidden">
                              <span className="mb-1 block text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Plano (liberar manualmente)</span>
                              <select value={tenant.plan_id ?? ''} onChange={(e) => handleAssignPlan(tenant.id, e.target.value)} disabled={assigningId === tenant.id}
                                      className="h-11 w-full rounded-xl border px-3 text-[14px] font-semibold outline-none" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)', background: 'var(--fc-surface)' }}>
                                <option value="">Sem plano</option>
                                {plans.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                              </select>
                              <span className="mt-2 block"><AdminToggle tenant={tenant} wide /></span>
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

      <OrphanAccounts refreshKey={tenants.length} />

      {confirmAdmin && createPortal((
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="fc-admin-geral-t"
             style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }} onClick={() => !adminBusy && setConfirmAdmin(null)}>
          <div className="w-full max-w-sm rounded-3xl p-7" style={{ background: 'var(--fc-surface)', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)' }}>
              <ShieldCheck size={26} style={{ color: 'var(--fc-primary)' }} />
            </div>
            <h3 id="fc-admin-geral-t" className="mb-1 text-center text-lg font-extrabold" style={{ color: 'var(--fc-text-900)' }}>
              {confirmAdmin.make ? 'Tornar administrador geral?' : 'Tirar acesso de administrador?'}
            </h3>
            <p className="mb-2 text-center text-sm" style={{ color: 'var(--fc-text-500)' }}>
              {confirmAdmin.make
                ? <>O login <strong>{confirmAdmin.owner.email}</strong> ({confirmAdmin.tenant.name}) vai ter os mesmos acessos que você: todas as empresas, planos, financeiro, Central do CEO, agentes e configurações, inclusive excluir empresas.</>
                : <>O login <strong>{confirmAdmin.owner.email}</strong> volta a ver só a própria empresa ({confirmAdmin.tenant.name}).</>}
            </p>
            {confirmAdmin.make && <p className="mb-6 text-center text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Dê só para quem você confia, como um sócio. Dá para tirar depois aqui mesmo.</p>}
            {!confirmAdmin.make && <div className="mb-6" />}
            <div className="flex gap-3">
              <button type="button" onClick={() => setConfirmAdmin(null)} disabled={!!adminBusy}
                      className="flex-1 rounded-xl border py-3 text-sm font-semibold" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}>Cancelar</button>
              <button type="button" onClick={applyAdmin} disabled={!!adminBusy}
                      className="flex-1 rounded-xl py-3 text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                      style={{ background: confirmAdmin.make ? 'var(--fc-primary)' : 'linear-gradient(135deg, #E11D48, #BE123C)' }}>
                {adminBusy ? 'Salvando…' : confirmAdmin.make ? 'Sim, dar acesso' : 'Sim, tirar acesso'}
              </button>
            </div>
          </div>
        </div>
      ), document.body)}

      {confirmDelete && createPortal((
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
              Saem os dados, os arquivos e também a conta de login de quem só usava
              esta empresa — assim o e-mail fica livre de novo. Não dá para desfazer.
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
      ), document.body)}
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Crie e ajuste os planos vendidos às empresas: preço, limite de usuários e funções.</p>
        <button
          onClick={() => { setEditingPlan(null); setShowModal(true); }}
          className="flex shrink-0 items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          <Plus size={16} /> Criar plano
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

  return createPortal(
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
  , document.body);
}

// ── ABA: Configurações (planos + plataforma) ───────────────
function AdminConfig({ plans, features, onRefresh }: { plans: Plan[]; features: SystemFeature[]; onRefresh: () => void }) {
  const [tab, setTab] = useState<'plans' | 'platform'>('plans');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <header className="pb-1">
        <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Configurações</h1>
        <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Planos e preços, pagamentos na Stripe e ajustes da plataforma.</p>
      </header>
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <PillTabs<'plans' | 'platform'> value={tab} onChange={setTab} options={[{ value: 'plans', label: 'Planos' }, { value: 'platform', label: 'Stripe e plataforma' }]} />
      </div>
      {tab === 'plans' ? <AdminPlans plans={plans} features={features} onRefresh={onRefresh} /> : (
        <div className="max-w-xl space-y-4">
          <StripeSetupCard />
        </div>
      )}
    </div>
  );
}
