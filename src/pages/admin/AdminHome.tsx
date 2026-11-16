// Painel do administrador — Início: receita, empresas, testes grátis acabando, atividade recente
// e o cartão para ligar os avisos no iPhone (nova empresa, pagamento de assinatura, suporte).
import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight, Bell, BellRing, Building2, CheckCircle2, Clock, CreditCard, Loader2, MessageCircle, Share, Smartphone, Sparkles, TrendingUp, UserPlus,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export interface AdminTenant {
  id: string; name: string; slug: string; city?: string; state?: string; phone?: string; email?: string;
  plan_status: string; trial_ends_at?: string; created_at: string; plan_id?: string; stripe_first_paid_at?: string | null;
  billing_cycle?: string | null; plans?: { display_name: string; color: string };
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
    <section className="adm-card overflow-hidden">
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

function Kpi({ label, value, hint, icon: Icon, tone, i }: { label: string; value: string; hint?: string; icon: typeof Building2; tone: string; i: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.25 }} className="adm-card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-[#667085]">{label}</p>
        <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `${tone}14`, color: tone }}><Icon size={16} /></span>
      </div>
      <p className="mt-2 text-[26px] font-semibold tracking-tight text-[#101828] tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-[#667085]">{hint}</p>}
    </motion.div>
  );
}

export default function AdminHome({ tenants, plans, onGo }: { tenants: AdminTenant[]; plans: AdminPlan[]; onGo: (tab: string) => void }) {
  const [events, setEvents] = useState<BillingEvent[] | null>(null);
  useEffect(() => {
    (supabase as any).from('billing_events').select('id, type, tenant_id, created_at, livemode, summary')
      .eq('type', 'invoice.paid').order('created_at', { ascending: false }).limit(200)
      .then(({ data }: any) => setEvents((data as BillingEvent[]) || []));
  }, []);

  const now = Date.now();
  const s = useMemo(() => {
    const paying = tenants.filter((t) => t.plan_status === 'active' || t.plan_status === 'past_due');
    const trial = tenants.filter((t) => t.plan_status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now);
    const ending = trial.filter((t) => new Date(t.trial_ends_at!).getTime() - now < 3 * dayMs).sort((a, b) => a.trial_ends_at!.localeCompare(b.trial_ends_at!));
    const mrr = paying.reduce((sum, t) => sum + (plans.find((p) => p.id === t.plan_id)?.price_monthly ?? 0), 0);
    const last30 = tenants.filter((t) => now - new Date(t.created_at).getTime() < 30 * dayMs);
    const prev30 = tenants.filter((t) => { const a = now - new Date(t.created_at).getTime(); return a >= 30 * dayMs && a < 60 * dayMs; });
    const cohort = tenants.filter((t) => now - new Date(t.created_at).getTime() > 7 * dayMs);
    const conv = cohort.length ? Math.round((cohort.filter((t) => t.stripe_first_paid_at).length / cohort.length) * 100) : null;
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const received = (events || []).filter((e) => e.livemode && new Date(e.created_at) >= monthStart).reduce((sum, e) => sum + (Number(e.summary?.amount) || 0) / 100, 0);
    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(now - (29 - i) * dayMs); d.setHours(0, 0, 0, 0);
      const k = d.toISOString().slice(0, 10);
      return { k, d, n: tenants.filter((t) => t.created_at.slice(0, 10) === k).length };
    });
    return { paying, trial, ending, mrr, last30, prev30, conv, received, days };
  }, [tenants, plans, events, now]);

  const feed = useMemo(() => {
    const name = (id: string | null) => tenants.find((t) => t.id === id)?.name || 'Empresa';
    const a = tenants.slice(0, 20).map((t) => ({ at: t.created_at, icon: UserPlus, tone: '#5B50F0', title: `${t.name} se cadastrou`, text: [t.city, t.state].filter(Boolean).join(' - ') || 'Começou o teste grátis' }));
    const b = (events || []).slice(0, 20).map((e) => ({ at: e.created_at, icon: CreditCard, tone: '#039855', title: `${name(e.tenant_id)} pagou ${brl((Number(e.summary?.amount) || 0) / 100)}`, text: e.livemode ? 'Assinatura' : 'Pagamento de teste' }));
    return [...a, ...b].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 8);
  }, [tenants, events]);

  const maxDay = Math.max(1, ...s.days.map((d) => d.n));
  const growth = s.prev30.length ? Math.round(((s.last30.length - s.prev30.length) / s.prev30.length) * 100) : null;

  return (
    <div className="space-y-5">
      <header>
        <p className="text-[13px] font-medium text-[#667085]">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="text-[26px] font-semibold tracking-tight text-[#101828]">Visão geral</h1>
      </header>

      <AdminPushCard compact />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi i={0} label="Receita mensal (MRR)" value={brl(s.mrr)} hint={`${s.paying.length} ${s.paying.length === 1 ? 'empresa pagante' : 'empresas pagantes'}`} icon={TrendingUp} tone="#039855" />
        <Kpi i={1} label="Recebido no mês" value={events ? brl(s.received) : '…'} hint="Pagamentos de assinatura" icon={CreditCard} tone="#5B50F0" />
        <Kpi i={2} label="Em teste grátis" value={String(s.trial.length)} hint={s.ending.length ? `${s.ending.length} ${s.ending.length === 1 ? 'acaba' : 'acabam'} em até 3 dias` : 'Nenhum acabando'} icon={Clock} tone="#DC6803" />
        <Kpi i={3} label="Novas em 30 dias" value={String(s.last30.length)} hint={growth == null ? 'Primeiro mês' : `${growth >= 0 ? '+' : ''}${growth}% vs. 30 dias antes`} icon={Building2} tone="#0BA5EC" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="adm-card p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[15px] font-semibold text-[#101828]">Cadastros por dia</p>
              <p className="text-[13px] text-[#667085]">Últimos 30 dias · conversão teste → pago {s.conv == null ? '—' : `${s.conv}%`}</p>
            </div>
            <button type="button" onClick={() => onGo('metrics')} className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#5B50F0]">Métricas do site <ArrowUpRight size={14} /></button>
          </div>
          <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={`Cadastros nos últimos 30 dias: ${s.last30.length}`}>
            {s.days.map((d) => (
              <div key={d.k} className="group relative flex h-full flex-1 items-end">
                <div className="w-full rounded-t-[4px] transition-colors group-hover:bg-[#5B50F0]" style={{ height: `${Math.max(4, (d.n / maxDay) * 100)}%`, background: d.n ? '#9E97F7' : '#F2F4F7' }} />
                <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[#101828] px-2 py-1 text-[11px] text-white group-hover:block">
                  {d.d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: {d.n}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11.5px] text-[#98A2B3]">
            <span>{s.days[0].d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span><span>Hoje</span>
          </div>
        </section>

        <section className="adm-card p-5">
          <p className="mb-3 text-[15px] font-semibold text-[#101828]">Atividade recente</p>
          {feed.length === 0 ? <p className="py-8 text-center text-[13.5px] text-[#667085]">Nada por aqui ainda.</p> : (
            <ul className="space-y-3">
              {feed.map((f, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: `${f.tone}14`, color: f.tone }}><f.icon size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-[#101828]">{f.title}</span>
                    <span className="block text-[12px] text-[#667085]">{f.text} · {ago(f.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="adm-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[15px] font-semibold text-[#101828]">Testes grátis acabando</p>
            <span className="rounded-full bg-[#FFFAEB] px-2.5 py-0.5 text-[12px] font-semibold text-[#B54708]">{s.ending.length}</span>
          </div>
          {s.ending.length === 0 ? <p className="py-6 text-center text-[13.5px] text-[#667085]">Nenhum teste acaba nos próximos 3 dias.</p> : (
            <ul className="divide-y divide-[#F2F4F7]">
              {s.ending.slice(0, 6).map((t) => {
                const hours = Math.max(0, Math.round((new Date(t.trial_ends_at!).getTime() - now) / 3600000));
                const phone = (t.phone || '').replace(/\D/g, '');
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F2F4F7] text-[13px] font-semibold text-[#344054]">{t.name.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[#101828]">{t.name}</span>
                      <span className="block text-[12px] text-[#667085]">{hours < 24 ? `Acaba em ${hours} h` : `Acaba em ${Math.ceil(hours / 24)} dias`}</span>
                    </span>
                    {phone && (
                      <a href={`https://wa.me/${phone.startsWith('55') ? phone : `55${phone}`}?text=${encodeURIComponent(`Oi! Aqui é do FestCore. Vi que seu teste grátis do ${t.name} acaba em breve — posso te ajudar a continuar?`)}`}
                         target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAECF0] px-3 text-[12.5px] font-semibold text-[#039855]">
                        <MessageCircle size={14} /> WhatsApp
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="adm-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[15px] font-semibold text-[#101828]">Empresas por plano</p>
            <button type="button" onClick={() => onGo('companies')} className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#5B50F0]">Ver todas <ArrowUpRight size={14} /></button>
          </div>
          <div className="space-y-3">
            {[{ id: '__trial', display_name: 'Teste grátis', color: '#F79009', n: s.trial.length },
              ...plans.map((p) => ({ ...p, n: s.paying.filter((t) => t.plan_id === p.id).length }))].map((p) => {
              const pct = tenants.length ? (p.n / tenants.length) * 100 : 0;
              return (
                <div key={p.id} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 truncate text-[13.5px] font-medium text-[#344054]">{p.display_name}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F2F4F7]"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color || '#5B50F0' }} /></div>
                  <span className="w-8 text-right text-[13.5px] font-semibold tabular-nums text-[#101828]">{p.n}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[12.5px] text-[#667085]"><Sparkles size={13} /> {tenants.length} empresas no total</p>
        </section>
      </div>
    </div>
  );
}
