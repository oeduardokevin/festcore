// Painel do administrador — Pagamentos das assinaturas (cartão e Pix), no visual do app das empresas.
import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CreditCard, Search, TrendingUp, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { HideValuesButton, Money, MonthBars, PillTabs, Tile } from '@/components/kit/finora';
import { PixIcon } from '@/components/billing/PricingTable';
import type { AdminPlan, AdminTenant } from './AdminHome';

interface PaidEvent { id: string; tenant_id: string | null; created_at: string; livemode: boolean; summary: { amount?: number | null; object?: string; plan?: string; cycle?: string; until?: string } }
type Filter = 'all' | 'card' | 'pix' | 'test';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const amt = (e: PaidEvent) => (Number(e.summary?.amount) || 0) / 100;
const isPix = (e: PaidEvent) => e.summary?.object === 'pix';

export default function AdminPayments({ tenants, plans, embedded = false }: { tenants: AdminTenant[]; plans: AdminPlan[]; embedded?: boolean }) {
  const [events, setEvents] = useState<PaidEvent[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    (supabase as any).from('billing_events').select('id, tenant_id, created_at, livemode, summary')
      .eq('type', 'invoice.paid').order('created_at', { ascending: false }).limit(1000)
      .then(({ data }: any) => setEvents(((data as PaidEvent[]) || []).filter((e) => amt(e) > 0)));
  }, []);

  const byId = useMemo(() => Object.fromEntries(tenants.map((t) => [t.id, t])), [tenants]);
  const live = useMemo(() => (events || []).filter((e) => e.livemode), [events]);

  const s = useMemo(() => {
    const today = new Date();
    const thisM = ym(today);
    const month = live.filter((e) => e.created_at.slice(0, 7) === thisM);
    const received = month.reduce((x, e) => x + amt(e), 0);
    const last30 = live.filter((e) => Date.now() - new Date(e.created_at).getTime() < 30 * 86400000).reduce((x, e) => x + amt(e), 0);
    const pixMonth = month.filter(isPix).reduce((x, e) => x + amt(e), 0);
    const bars = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - 5 + i, 1);
      const k = ym(d);
      return { key: k, label: MONTHS[d.getMonth()], value: live.filter((e) => e.created_at.slice(0, 7) === k).reduce((x, e) => x + amt(e), 0) };
    });
    const pixDue = tenants
      .filter((t) => t.billing_method === 'pix' && t.plan_status === 'active' && t.plan_expires_at)
      .sort((a, b) => a.plan_expires_at!.localeCompare(b.plan_expires_at!));
    return { received, count: month.length, last30, pixMonth, bars, pixDue };
  }, [live, tenants]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (events || []).filter((e) => {
      if (filter === 'test' ? e.livemode : !e.livemode) return false;
      if (filter === 'pix' && !isPix(e)) return false;
      if (filter === 'card' && isPix(e)) return false;
      if (term && !(byId[e.tenant_id || '']?.name || '').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [events, filter, q, byId]);

  const planName = (key?: string, tenantId?: string | null) =>
    plans.find((p: any) => p.name === key)?.display_name || byId[tenantId || '']?.plans?.display_name || 'Plano';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      {!embedded && (
      <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em]" style={{ color: 'var(--fc-text-900)' }}>Pagamentos</h1>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Assinaturas pagas pelas empresas, no cartão e no Pix.</p>
        </div>
        <HideValuesButton />
      </header>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile i={0} title="Recebido este mês" className="min-h-[9.5rem]">
          <span className="mt-1 grid h-10 w-10 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-income) 13%, transparent)', color: 'var(--fc-income)' }}><Wallet size={18} /></span>
          <div className="mt-auto pt-3"><Money value={s.received} className="text-[22px] font-extrabold tracking-tight" /></div>
          <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{s.count} {s.count === 1 ? 'pagamento' : 'pagamentos'}</span>
        </Tile>
        <Tile i={1} title="Últimos 30 dias" className="min-h-[9.5rem]">
          <span className="mt-1 grid h-10 w-10 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-primary) 13%, transparent)', color: 'var(--fc-primary)' }}><TrendingUp size={18} /></span>
          <div className="mt-auto pt-3"><Money value={s.last30} className="text-[22px] font-extrabold tracking-tight" /></div>
          <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Cartão + Pix</span>
        </Tile>
        <Tile i={2} title="No Pix este mês" className="min-h-[9.5rem]">
          <span className="mt-1 grid h-10 w-10 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-income) 13%, transparent)', color: 'var(--fc-income)' }}><PixIcon size={18} /></span>
          <div className="mt-auto pt-3"><Money value={s.pixMonth} className="text-[22px] font-extrabold tracking-tight" /></div>
          <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Sem renovação automática</span>
        </Tile>
        <Tile i={3} title="Pix vencendo" className="min-h-[9.5rem]">
          <span className="mt-1 grid h-10 w-10 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-pending) 14%, transparent)', color: 'var(--fc-pending)' }}><CalendarClock size={18} /></span>
          <div className="mt-auto pt-3 text-[22px] font-extrabold tracking-tight fc-num" style={{ color: 'var(--fc-text-900)' }}>
            {s.pixDue.filter((t) => new Date(t.plan_expires_at!).getTime() - Date.now() < 5 * 86400000).length}
          </div>
          <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Vencem em até 5 dias</span>
        </Tile>
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Tile i={4} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Recebido por mês</span>}>
          <p className="mb-4 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Últimos 6 meses (só pagamentos reais).</p>
          <MonthBars data={s.bars} />
        </Tile>
        <Tile i={5} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Próximos vencimentos no Pix</span>}>
          {s.pixDue.length === 0 ? (
            <p className="py-8 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma empresa pagando no Pix ainda.</p>
          ) : (
            <ul className="-mx-2 mt-1">
              {s.pixDue.slice(0, 6).map((t) => {
                const days = Math.ceil((new Date(t.plan_expires_at!).getTime() - Date.now()) / 86400000);
                const late = days <= 5;
                return (
                  <li key={t.id} className="flex items-center gap-3 rounded-2xl p-2">
                    <Avatar name={t.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{t.name}</span>
                      <span className="block text-[12px]" style={{ color: late ? 'var(--fc-expense)' : 'var(--fc-text-500)' }}>
                        {days <= 0 ? 'Vence hoje' : `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`} · {new Date(t.plan_expires_at!).toLocaleDateString('pt-BR')}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Tile>
      </div>

      <Tile i={6} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Histórico</span>}>
        <div className="mt-2 flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
          <PillTabs<Filter> value={filter} onChange={setFilter} options={[
            { value: 'all', label: 'Todos' }, { value: 'card', label: 'Cartão' }, { value: 'pix', label: 'Pix' }, { value: 'test', label: 'Testes' },
          ]} />
          <label className="relative block w-full sm:w-64">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empresa" aria-label="Buscar empresa"
                   className="h-11 w-full rounded-full border bg-transparent pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--fc-primary)]/30"
                   style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
          </label>
        </div>
        {events === null ? (
          <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/[0.05]" />)}</div>
        ) : list.length === 0 ? (
          <p className="py-10 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhum pagamento por aqui.</p>
        ) : (
          <ul className="-mx-2 mt-3 divide-y" style={{ borderColor: 'var(--fc-line)' }}>
            {list.slice(0, 100).map((e) => {
              const t = byId[e.tenant_id || ''];
              const pix = isPix(e);
              return (
                <li key={e.id} className="flex items-center gap-3 px-2 py-2.5" style={{ borderColor: 'var(--fc-line)' }}>
                  <Avatar name={t?.name || '?'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{t?.name || 'Empresa removida'}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
                      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: pix ? 'var(--fc-income)' : 'var(--fc-text-700)' }}>
                        {pix ? <PixIcon size={12} /> : <CreditCard size={12} />}{pix ? 'Pix' : 'Cartão'}
                      </span>
                      <span>{new Date(e.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                      {pix && e.summary?.plan && <span>· {planName(e.summary.plan, e.tenant_id)} {e.summary.cycle === 'yearly' ? 'anual' : 'mensal'}</span>}
                      {!e.livemode && <span className="rounded-full px-1.5 text-[10.5px] font-bold" style={{ background: 'var(--fc-line)' }}>teste</span>}
                    </span>
                  </span>
                  <Money value={amt(e)} cents className="text-[14.5px] font-extrabold" />
                </li>
              );
            })}
          </ul>
        )}
      </Tile>
    </div>
  );
}

export function Avatar({ name, logo, size = 40 }: { name: string; logo?: string | null; size?: number }) {
  return logo ? (
    <img src={logo} alt="" className="shrink-0 rounded-full border bg-white object-contain p-1" style={{ width: size, height: size, borderColor: 'var(--fc-line)' }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full text-[13px] font-extrabold" style={{ width: size, height: size, background: 'var(--fc-purple-bg)', color: 'var(--fc-contract)' }}>
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  );
}
