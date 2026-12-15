// Painel do administrador — Início (central de comando + visão da plataforma): saúde do negócio, receita,
// empresas, testes acabando, leitura automática dos números, atividade recente e pergunta ao CEO Copilot.
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRight, BarChart3, Bell, BellRing, Bot, Building2, CheckCircle2, ChevronRight, Clock, CreditCard, Info, Loader2, MapPin, MessageCircle, Share, Smartphone, Sparkles, Target, TrendingUp, UserPlus, Wallet,
} from 'lucide-react';
import { CumulativeChart, Donut, HideValuesButton, Money, MonthBars, Shortcut, Tile } from '@/components/kit/finora';
import { TONES } from '@/components/hq/ui';
import { buildInsights, fetchMetrics, periodRange, previousRange, type HqGoal, type HqMetrics } from '@/lib/hq';
import { supabase } from '@/integrations/supabase/client';

export interface AdminTenant {
  id: string; name: string; slug: string; city?: string; state?: string; phone?: string; email?: string;
  plan_status: string; trial_ends_at?: string; created_at: string; plan_id?: string; stripe_first_paid_at?: string | null;
  billing_cycle?: string | null; billing_method?: string | null; plan_expires_at?: string | null; plans?: { display_name: string; color: string };
}
export interface AdminPlan { id: string; display_name: string; price_monthly: number; color: string; sort_order: number }
interface BillingEvent { id: string; type: string; tenant_id: string | null; created_at: string; livemode: boolean; summary: { amount?: number | null } }

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: v % 1 ? 2 : 0 });
const dayMs = 86400000;
const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `há ${Math.max(1, m)} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};

function urlB64(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Ligar avisos do admin neste aparelho. No iPhone só funciona com o app instalado na Tela de Início (iOS 16.4+). */
export function AdminPushCard({ compact = false }: { compact?: boolean }) {
  const supported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  const [state, setState] = useState<'idle' | 'busy' | 'on' | 'denied' | 'error'>(supported && Notification.permission === 'granted' ? 'on' : supported && Notification.permission === 'denied' ? 'denied' : 'idle');
  const [tested, setTested] = useState(false);

  const enable = async () => {
    setState('busy');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState('denied'); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
      await navigator.serviceWorker.ready;
      const { data } = await supabase.functions.invoke('manage-push', { body: { action: 'get-vapid-key' } });
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(data.publicKey) as BufferSource }));
      await supabase.functions.invoke('manage-push', { body: { action: 'subscribe', subscription: sub.toJSON() } });
      await supabase.functions.invoke('manage-push', { body: { action: 'admin-test' } });
      setTested(true);
      setState('on');
    } catch { setState('error'); }
  };
  const test = async () => {
    setState('busy');
    await supabase.functions.invoke('manage-push', { body: { action: 'admin-test' } }).catch(() => undefined);
    setTested(true);
    setState('on');
  };

  const needsInstall = isIOS && !standalone;
  if (compact && state === 'on') return null;
  return (
    <section className="fc-tile fc-rise overflow-hidden !p-0">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: state === 'on' ? '#ECFDF3' : '#EEF0FD', color: state === 'on' ? '#039855' : '#5B50F0' }}>
          {state === 'on' ? <BellRing size={22} /> : <Bell size={22} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-bold text-[#101828]">{state === 'on' ? 'Avisos ligados neste aparelho' : 'Receba avisos no seu iPhone'}</p>
          <p className="text-[13.5px] text-[#667085]">
            {state === 'on' ? 'Você recebe: nova empresa cadastrada, pagamento de assinatura e mensagens do suporte.'
              : needsInstall ? 'No iPhone, os avisos só funcionam com o FestCore instalado na Tela de Início.'
              : state === 'denied' ? 'Os avisos foram bloqueados. Libere em Ajustes → Notificações → FestCore.'
              : 'Nova empresa cadastrada, pagamento de assinatura e mensagens do suporte, na hora.'}
          </p>
        </div>
        {supported && !needsInstall && state !== 'denied' && (
          <button type="button" onClick={state === 'on' ? test : enable} disabled={state === 'busy'}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold disabled:opacity-60"
                  style={state === 'on' ? { border: '1px solid #EAECF0', color: '#344054', background: '#fff' } : { background: '#101828', color: '#fff' }}>
            {state === 'busy' ? <Loader2 size={16} className="animate-spin" /> : state === 'on' ? <CheckCircle2 size={16} /> : <BellRing size={16} />}
            {state === 'on' ? (tested ? 'Aviso de teste enviado' : 'Enviar aviso de teste') : 'Ligar avisos'}
          </button>
        )}
      </div>
      {needsInstall && (
        <ol className="grid gap-2 border-t border-[#F2F4F7] bg-[#FCFCFD] p-5 text-[13.5px] text-[#344054] sm:grid-cols-3">
          {[
            [Share, 'Toque em Compartilhar', 'O quadrado com a seta, embaixo no Safari.'],
            [Smartphone, '“Adicionar à Tela de Início”', 'O ícone do FestCore aparece junto dos seus apps.'],
            [Bell, 'Abra pelo ícone e ligue', 'Volte aqui pelo ícone e toque em “Ligar avisos”.'],
          ].map(([Icon, t, d], i) => {
            const I = Icon as typeof Share;
            return (
              <li key={i} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#5B50F0] shadow-sm"><I size={15} /></span>
                <span><b className="block text-[#101828]">{i + 1}. {t as string}</b><span className="text-[12.5px] text-[#667085]">{d as string}</span></span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export default function AdminHome({ tenants, plans, onGo, onAsk, me }: { tenants: AdminTenant[]; plans: AdminPlan[]; onGo: (tab: string) => void; onAsk: (q: string, agent?: string) => void; me?: string }) {
  const [events, setEvents] = useState<BillingEvent[] | null>(null);
  const [metrics, setMetrics] = useState<{ m: HqMetrics; prev: HqMetrics } | null>(null);
  const [goals, setGoals] = useState<HqGoal[]>([]);
  const [ask, setAsk] = useState('');
  useEffect(() => {
    const range = periodRange('month');
    const p = previousRange(range, 'month');
    Promise.all([fetchMetrics(range.from, range.to), fetchMetrics(p.from, p.to)]).then(([m, prev]) => setMetrics({ m, prev })).catch(() => undefined);
    (supabase as any).from('hq_goals').select('*').eq('is_active', true)
      .then(({ data }: any) => setGoals((data ?? []).map((g: any) => ({ ...g, target: Number(g.target) }))));
  }, []);
  const insights = useMemo(() => (metrics ? buildInsights(metrics.m, metrics.prev, goals) : []), [metrics, goals]);
  useEffect(() => {
    (supabase as any).from('billing_events').select('id, type, tenant_id, created_at, livemode, summary')
      .eq('type', 'invoice.paid').order('created_at', { ascending: false }).limit(500)
      .then(({ data }: any) => setEvents((data as BillingEvent[]) || []));
  }, []);

  const now = Date.now();
  const s = useMemo(() => {
    const paying = tenants.filter((t) => (t.plan_status === 'active' || t.plan_status === 'past_due') && (!t.plan_expires_at || new Date(t.plan_expires_at).getTime() > now));
    const trial = tenants.filter((t) => t.plan_status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now);
    const ending = trial.filter((t) => new Date(t.trial_ends_at!).getTime() - now < 3 * dayMs).sort((a, b) => a.trial_ends_at!.localeCompare(b.trial_ends_at!));
    const pixDue = paying.filter((t) => t.billing_method === 'pix' && t.plan_expires_at && new Date(t.plan_expires_at).getTime() - now < 5 * dayMs);
    const expired = tenants.filter((t) => !paying.includes(t) && !trial.includes(t));
    const mrr = paying.reduce((sum, t) => {
      const p = plans.find((x) => x.id === t.plan_id);
      return sum + (p?.price_monthly ?? 0) * (t.billing_cycle === 'yearly' ? 10 / 12 : 1);
    }, 0);
    const last30 = tenants.filter((t) => now - new Date(t.created_at).getTime() < 30 * dayMs);
    const prev30 = tenants.filter((t) => { const a = now - new Date(t.created_at).getTime(); return a >= 30 * dayMs && a < 60 * dayMs; });
    const cohort = tenants.filter((t) => now - new Date(t.created_at).getTime() > 30 * dayMs);
    const conv = cohort.length ? Math.round((cohort.filter((t) => t.stripe_first_paid_at).length / cohort.length) * 100) : null;
    const live = (events || []).filter((e) => e.livemode);
    const amt = (e: BillingEvent) => (Number(e.summary?.amount) || 0) / 100;
    const today = new Date();
    const thisM = ym(today);
    const prevD = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevM = ym(prevD);
    const received = live.filter((e) => e.created_at.slice(0, 7) === thisM).reduce((x, e) => x + amt(e), 0);
    const curve = (m: string, days: number) => { const out: number[] = []; let acc = 0; for (let d = 1; d <= days; d++) { acc += live.filter((e) => e.created_at.slice(0, 7) === m && Number(e.created_at.slice(8, 10)) === d).reduce((x, e) => x + amt(e), 0); out.push(acc); } return out; };
    const daysPrev = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    const prevSameDay = live.filter((e) => e.created_at.slice(0, 7) === prevM && Number(e.created_at.slice(8, 10)) <= today.getDate()).reduce((x, e) => x + amt(e), 0);
    const bars = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - 5 + i, 1);
      const k = ym(d);
      return { key: k, label: MONTHS[d.getMonth()], value: tenants.filter((t) => t.created_at.slice(0, 7) === k).length };
    });
    return { paying, trial, ending, pixDue, expired, mrr, last30, prev30, conv, received, prevSameDay,
             curveNow: curve(thisM, today.getDate()), curvePrev: curve(prevM, daysPrev), bars };
  }, [tenants, plans, events, now]);

  const feed = useMemo(() => {
    const name = (id: string | null) => tenants.find((t) => t.id === id)?.name || 'Empresa';
    const a = tenants.slice(0, 20).map((t) => ({ at: t.created_at, icon: UserPlus, tone: 'var(--fc-primary)', title: `${t.name} se cadastrou`, text: [t.city, t.state].filter(Boolean).join(' - ') || 'Começou o teste grátis' }));
    const b = (events || []).slice(0, 20).map((e) => ({ at: e.created_at, icon: CreditCard, tone: 'var(--fc-income)', title: `${name(e.tenant_id)} pagou ${brl((Number(e.summary?.amount) || 0) / 100)}`, text: `${(e.summary as any)?.object === 'pix' ? 'Pix' : 'Cartão'}${e.livemode ? '' : ' · teste'}` }));
    return [...a, ...b].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 6);
  }, [tenants, events]);

  const growth = s.prev30.length ? Math.round(((s.last30.length - s.prev30.length) / s.prev30.length) * 100) : null;
  const delta = s.prevSameDay > 0 ? ((s.received - s.prevSameDay) / s.prevSameDay) * 100 : null;
  const first = (me || '').split(' ')[0];
  const attention = [
    ...s.ending.map((t) => ({ id: `t-${t.id}`, t, kind: 'trial' as const })),
    ...s.pixDue.map((t) => ({ id: `p-${t.id}`, t, kind: 'pix' as const })),
  ];
  const dateLabel = (() => { const x = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return x.charAt(0).toUpperCase() + x.slice(1); })();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      {/* Topo: saudação e atalhos */}
      <section className="relative pb-4 pt-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{dateLabel}</p>
            <h1 className="mt-1 text-[clamp(1.9rem,7vw,2.6rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>
              {greeting()}{first ? `, ${first}` : ''}
            </h1>
          </div>
          <HideValuesButton />
        </div>
        <nav className="mt-5 grid max-w-xl grid-cols-4 gap-2 sm:gap-3" aria-label="Atalhos">
          <Shortcut i={1} label="Empresas" icon={Building2} tone="var(--fc-contract)" onClick={() => onGo('companies')} />
          <Shortcut i={2} label="Financeiro" icon={Wallet} tone="var(--fc-income)" onClick={() => onGo('finance')} />
          <Shortcut i={3} label="Metas" icon={Target} tone="var(--fc-receivable)" onClick={() => onGo('goals')} />
          <Shortcut i={4} label="Mapa" icon={MapPin} tone="var(--fc-pending)" onClick={() => onGo('map')} />
        </nav>
        <form className="mt-4 flex max-w-2xl items-center gap-2 rounded-2xl p-1.5 pl-4 fc-tile" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) { onAsk(ask.trim()); setAsk(''); } }}>
          <Sparkles size={17} style={{ color: 'var(--fc-primary)' }} className="shrink-0" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Pergunte ao CEO Copilot: o que devo fazer hoje?" aria-label="Pergunta ao CEO Copilot"
                 className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#98A2B3]" style={{ color: 'var(--fc-text-900)' }} />
          <button type="submit" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: 'var(--fc-primary)' }} aria-label="Perguntar"><ArrowRight size={17} /></button>
        </form>
      </section>

      <AdminPushCard compact />

      {/* Dinheiro */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Tile i={0} title="Recebido este mês" onClick={() => onGo('finance')} className="min-h-44">
          {events ? <Money value={s.received} className="fc-hero-number" /> : <span className="mt-2 block h-9 w-40 animate-pulse rounded-xl bg-black/[0.06]" />}
          {delta !== null && (
            <span className="mt-1 text-[12.5px] font-bold" style={{ color: delta >= 0 ? 'var(--fc-income)' : 'var(--fc-expense)' }}>
              {delta >= 0 ? '↑' : '↓'} {Math.abs(delta).toFixed(0)}% em relação ao mesmo dia do mês passado
            </span>
          )}
          <div className="pointer-events-none -mx-1 mt-auto pt-3"><CumulativeChart current={s.curveNow} previous={s.curvePrev} height={150} /></div>
          <div className="mt-1 flex gap-4 text-[11.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>
            <span className="flex items-center gap-1.5"><i className="h-2 w-4 rounded-full" style={{ background: 'var(--fc-primary)' }} />Este mês</span>
            <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: 'var(--fc-text-300)' }} />Mês passado</span>
          </div>
        </Tile>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Tile i={1} title="Receita mensal" onClick={() => onGo('finance')} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-income) 13%, transparent)', color: 'var(--fc-income)' }}><TrendingUp size={20} /></span>
            <div className="mt-auto pt-3"><Money value={s.mrr} className="text-[22px] font-extrabold tracking-tight" /></div>
            <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{s.paying.length} {s.paying.length === 1 ? 'empresa pagante' : 'empresas pagantes'}</span>
          </Tile>
          <Tile i={2} title="Em teste grátis" onClick={() => onGo('companies')} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-pending) 14%, transparent)', color: 'var(--fc-pending)' }}><Clock size={20} /></span>
            <div className="mt-auto pt-3 text-[22px] font-extrabold tracking-tight fc-num" style={{ color: 'var(--fc-text-900)' }}>{s.trial.length}</div>
            <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{s.ending.length ? `${s.ending.length} ${s.ending.length === 1 ? 'acaba' : 'acabam'} em até 3 dias` : 'Nenhum acabando'}</span>
          </Tile>
          <Tile i={3} title="Teste → pago" onClick={() => onGo('metrics')} className="min-h-[10.5rem]">
            <Donut value={s.conv ?? 0} size={74} stroke={11} tone="var(--fc-receivable)" label={`Conversão ${s.conv ?? 0}%`}>
              <span className="text-[14px] font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{s.conv == null ? '—' : `${s.conv}%`}</span>
            </Donut>
            <span className="mt-auto pt-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Empresas com mais de 30 dias que assinaram</span>
          </Tile>
          <Tile i={4} title="Novas em 30 dias" onClick={() => onGo('companies')} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-contract) 14%, transparent)', color: 'var(--fc-contract)' }}><Building2 size={20} /></span>
            <div className="mt-auto pt-3 text-[22px] font-extrabold tracking-tight fc-num" style={{ color: 'var(--fc-text-900)' }}>{s.last30.length}</div>
            <span className="text-[12px]" style={{ color: growth == null ? 'var(--fc-text-500)' : growth >= 0 ? 'var(--fc-income)' : 'var(--fc-expense)' }}>{growth == null ? 'Primeiro mês' : `${growth >= 0 ? '+' : ''}${growth}% vs. 30 dias antes`}</span>
          </Tile>
        </div>
      </div>

      {/* Cadastros por mês */}
      <Tile i={5} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Novas empresas por mês</span>}
            action={<button type="button" onClick={() => onGo('metrics')} className="inline-flex items-center gap-1 text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><BarChart3 size={14} /> Métricas do site</button>}>
        <p className="mb-4 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Cadastros nos últimos 6 meses. Total: {tenants.length} {tenants.length === 1 ? 'empresa' : 'empresas'}.</p>
        <CountBars data={s.bars} />
      </Tile>

      {/* Atenção e atividade */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Tile i={6} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Precisa da sua atenção</span>}
              action={attention.length ? <span className="rounded-full px-2 py-0.5 text-[12px] font-extrabold text-white" style={{ background: 'var(--fc-expense)' }}>{attention.length}</span> : undefined}>
          {attention.length ? (
            <ul className="-mx-2 mt-1">
              {attention.slice(0, 6).map(({ id, t, kind }) => {
                const until = kind === 'trial' ? t.trial_ends_at! : t.plan_expires_at!;
                const hours = Math.max(0, Math.round((new Date(until).getTime() - now) / 3600000));
                const when = hours < 24 ? `em ${hours} h` : `em ${Math.ceil(hours / 24)} dias`;
                const phone = (t.phone || '').replace(/\D/g, '');
                const msg = kind === 'trial'
                  ? `Oi! Aqui é do FestCore. Vi que o teste grátis do ${t.name} acaba em breve — posso te ajudar a continuar?`
                  : `Oi! Aqui é do FestCore. O plano do ${t.name} (pago no Pix) vence em breve. Quer que eu te mande o link para pagar o próximo mês?`;
                return (
                  <li key={id} className="flex items-center gap-3 rounded-2xl p-2">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                          style={{ background: 'color-mix(in oklab, var(--fc-pending) 14%, transparent)', color: 'var(--fc-pending)' }}>
                      {kind === 'trial' ? <Clock size={18} /> : <AlertTriangle size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{t.name}</span>
                      <span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{kind === 'trial' ? `Teste grátis acaba ${when}` : `Plano no Pix vence ${when}`}</span>
                    </span>
                    {phone && (
                      <a href={`https://wa.me/${phone.startsWith('55') ? phone : `55${phone}`}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
                         className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-income) 12%, transparent)', color: 'var(--fc-income)' }}>
                        <MessageCircle size={14} /> <span className="hidden sm:inline">WhatsApp</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <span className="text-[28px]">🎉</span>
              <p className="mt-1 text-[14px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Nenhum teste ou plano vencendo nos próximos dias.</p>
            </div>
          )}
        </Tile>

        <Tile i={7} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Atividade recente</span>}>
          {feed.length === 0 ? <p className="py-8 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nada por aqui ainda.</p> : (
            <ul className="-mx-2 mt-1">
              {feed.map((f, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl p-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${f.tone} 13%, transparent)`, color: f.tone }}><f.icon size={17} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{f.title}</span>
                    <span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{f.text} · {ago(f.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tile>
      </div>

      {/* Leitura automática dos números + Pix x cartão */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
        <Tile i={8} className="lg:col-span-2" title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>O que merece sua atenção nos números</span>}
              action={<button type="button" onClick={() => onGo('agents')} className="inline-flex items-center gap-1 text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Bot size={14} /> Agentes</button>}>
          {!metrics ? (
            <div className="mt-2 space-y-2">{[0, 1].map((k) => <div key={k} className="h-14 animate-pulse rounded-2xl bg-black/[0.04]" />)}</div>
          ) : !insights.length ? (
            <p className="mt-2 rounded-2xl p-3.5 text-[14px]" style={{ background: TONES.good.bg, color: TONES.good.fg }}>Nada fora do esperado neste mês.</p>
          ) : (
            <ul className="-mx-2 mt-1">
              {insights.slice(0, 4).map((it) => {
                const t = TONES[it.tone];
                const Icon = it.tone === 'good' ? CheckCircle2 : it.tone === 'info' ? Info : AlertTriangle;
                return (
                  <li key={it.id} className="flex items-start gap-3 rounded-2xl p-2">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: t.bg, color: t.fg }}><Icon size={17} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold leading-snug" style={{ color: 'var(--fc-text-900)' }}>{it.title}</span>
                      <span className="block text-[12.5px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{it.text}</span>
                    </span>
                    {it.action && (
                      <button type="button" onClick={() => onGo(it.action!.to)} className="hidden h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold sm:inline-flex" style={{ color: 'var(--fc-primary)' }}>
                        {it.action.label}<ChevronRight size={14} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Tile>
        <Tile i={9} title="Pix x cartão" onClick={() => onGo('finance')}>
          {(() => {
            const pix = s.paying.filter((t) => t.billing_method === 'pix').length;
            const pct = s.paying.length ? Math.round((pix / s.paying.length) * 100) : 0;
            return (
              <div className="mt-1 flex items-center gap-4">
                <Donut value={pct} size={72} stroke={10} tone="var(--fc-income)" label={`${pct}% no Pix`}>
                  <span className="text-[13px] font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{pct}%</span>
                </Donut>
                <div>
                  <p className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{pix} no Pix · {s.paying.length - pix} no cartão</p>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Quem paga no Pix precisa pagar todo mês; acompanhe os vencimentos.</p>
                </div>
              </div>
            );
          })()}
        </Tile>
      </div>

      {/* Planos */}
        <Tile i={10} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Empresas por plano</span>}
              action={<button type="button" onClick={() => onGo('companies')} className="inline-flex items-center gap-1 text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>Ver todas <ChevronRight size={14} /></button>}>
          <div className="mt-2 space-y-3">
            {[{ id: '__trial', display_name: 'Teste grátis', color: '#F79009', n: s.trial.length },
              ...plans.map((p) => ({ ...p, n: s.paying.filter((t) => t.plan_id === p.id).length })),
              { id: '__off', display_name: 'Vencidas / sem plano', color: '#98A2B3', n: s.expired.length }].map((p) => {
              const pct = tenants.length ? (p.n / tenants.length) * 100 : 0;
              return (
                <div key={p.id} className="flex items-center gap-3">
                  <span className="w-32 shrink-0 truncate text-[13.5px] font-semibold sm:w-40" style={{ color: 'var(--fc-text-700)' }}>{p.display_name}</span>
                  <div className="fc-track flex-1"><i style={{ width: `${pct}%`, background: p.color || 'var(--fc-primary)' }} /></div>
                  <span className="w-8 text-right text-[14px] font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{p.n}</span>
                </div>
              );
            })}
          </div>
        </Tile>
    </div>
  );
}

/** Barras de contagem por mês (mesmo visual do Início das empresas, sem formato de dinheiro). */
function CountBars({ data, height = 150 }: { data: { key: string; label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => {
        const h = Math.max(4, (d.value / max) * (height - 34));
        const active = i === data.length - 1;
        return (
          <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5" aria-label={`${d.label}: ${d.value}`}>
            <span className="text-[11px] font-bold fc-num" style={{ color: 'var(--fc-text-500)' }}>{d.value}</span>
            <span className={`fc-grow-y w-full max-w-[38px] rounded-xl ${active ? 'fc-bar-active' : 'fc-bar-idle'}`} style={{ height: h, ['--i' as string]: i }} />
            <span className="text-[10.5px] font-bold uppercase" style={{ color: active ? 'var(--fc-text-900)' : 'var(--fc-text-300)' }}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}
