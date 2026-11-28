// Financeiro (Etapa H3): saldo do mês, entradas x saídas, o que falta receber das festas,
// contas a pagar, despesas por categoria e a lista de lançamentos. Comprovante lido por IA em destaque.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addMonths, endOfMonth, format, isSameMonth, startOfMonth, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, CalendarClock, Check, ChevronLeft, ChevronRight, FileText,
  Landmark, Loader2, Pencil, Plus, ScanLine, Search, Trash2, Wallet, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { HideValuesButton, Money, MonthBars, PillTabs, Shortcut, Tile } from '@/components/kit/finora';
import { Sheet } from '@/components/kit/Sheet';
import { CurrencyInput } from '@/components/CurrencyInput';
import ImportReceiptModal from '@/components/ImportReceiptModal';
import BankStatementSheet from '@/components/financial/BankStatementSheet';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/financeCategories';

type Kind = 'income' | 'expense';
type Source = 'payment' | 'manual' | 'expense';
interface Tx {
  id: string; source: Source; type: Kind; description: string; amount: number; date: string;
  category?: string | null; method?: string | null; paid: boolean; dueDate?: string | null;
  clientName?: string | null; notes?: string | null;
}
interface Receivable { id: string; clientName: string; eventDate: string; remaining: number; eventType?: string | null }

const METHODS = ['Pix', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Transferência', 'Boleto'];

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const dayLabel = (s: string) => {
  const t = format(new Date(`${s}T12:00:00`), "EEEE, d 'de' MMMM", { locale: ptBR });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const shortDate = (s: string) => format(new Date(`${s}T12:00:00`), "d 'de' MMM", { locale: ptBR }).replace('.', '');
const monthTitle = (d: Date) => { const t = format(d, "MMMM 'de' yyyy", { locale: ptBR }); return t.charAt(0).toUpperCase() + t.slice(1); };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Financial() {
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const slug = (tenant as any)?.slug || localStorage.getItem('tenant_slug') || '';
  const go = (p: string) => navigate(`/${slug}${p}`);

  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [txs, setTxs] = useState<Tx[]>([]);
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<'all' | Kind>('all');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<{ type: Kind; edit?: Tx } | null>(null);
  const [detail, setDetail] = useState<Tx | null>(null);
  const [receiptChooser, setReceiptChooser] = useState(false);
  const [receiptMode, setReceiptMode] = useState<'financial' | 'expense' | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  const load = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);
    const from = ymd(startOfMonth(subMonths(month, 5)));
    const to = ymd(endOfMonth(month));
    const db = supabase as any;
    const res = await Promise.allSettled([
      db.from('payments').select('id, amount, date, description, created_at, contracts(event_type, clients(name))').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
      db.from('manual_entries').select('*').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
      db.from('expenses').select('*').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
      db.from('contracts').select('id, event_date, event_type, remaining_value, status, payment_status, clients(name)').eq('tenant_id', tenant.id)
        .neq('status', 'cancelled').gt('remaining_value', 0).order('event_date', { ascending: true }).limit(200),
    ]);
    const rows = (i: number) => {
      const r = res[i];
      if (r.status === 'fulfilled' && !r.value.error) return r.value.data ?? [];
      console.error('[Financeiro]', r.status === 'fulfilled' ? r.value.error : r.reason);
      setLoadError(true);
      return [];
    };
    setLoadError(false);
    const list: Tx[] = [
      ...rows(0).map((p: any) => ({
        id: p.id, source: 'payment' as const, type: 'income' as const, amount: Number(p.amount) || 0, date: p.date, paid: true,
        description: p.description || 'Pagamento de contrato', category: 'Pagamento de contrato',
        clientName: p.contracts?.clients?.name ?? null,
      })),
      ...rows(1).map((e: any) => ({
        id: e.id, source: 'manual' as const, type: 'income' as const, amount: Number(e.amount) || 0, date: e.date, paid: true,
        description: e.description || 'Entrada', category: e.category, method: e.payment_method, notes: e.notes,
      })),
      ...rows(2).map((e: any) => ({
        id: e.id, source: 'expense' as const, type: 'expense' as const, amount: Number(e.amount) || 0, date: e.date,
        paid: e.paid !== false, dueDate: e.due_date, description: e.description || 'Despesa', category: e.category, method: e.payment_method,
      })),
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    setTxs(list);
    setReceivables(rows(3)
      .filter((c: any) => c.payment_status !== 'paid_full')
      .map((c: any) => ({ id: c.id, clientName: c.clients?.name || 'Cliente', eventDate: c.event_date, remaining: Number(c.remaining_value) || 0, eventType: c.event_type })));
    setLoading(false);
  }, [tenant?.id, month]);

  useEffect(() => { load(); }, [load]);

  // Atalho "Lançar entrada" vindo do Início / botão +
  useEffect(() => {
    const a = searchParams.get('action');
    if (a === 'new' || a === 'expense' || a === 'receipt' || a === 'statement') {
      if (a === 'receipt') setReceiptChooser(true);
      else if (a === 'statement') setStatementOpen(true);
      else setForm({ type: a === 'expense' ? 'expense' : 'income' });
      const next = new URLSearchParams(searchParams); next.delete('action'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // ── Números do mês ──
  const m = useMemo(() => {
    const inMonth = txs.filter((t) => isSameMonth(new Date(`${t.date}T12:00:00`), month));
    const income = inMonth.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const spent = inMonth.filter((t) => t.type === 'expense' && t.paid).reduce((s, t) => s + t.amount, 0);
    const toPayList = inMonth.filter((t) => t.type === 'expense' && !t.paid);
    const toPay = toPayList.reduce((s, t) => s + t.amount, 0);
    const bars = Array.from({ length: 6 }, (_, i) => {
      const ref = subMonths(month, 5 - i);
      const v = txs.filter((t) => t.type === 'income' && isSameMonth(new Date(`${t.date}T12:00:00`), ref)).reduce((s, t) => s + t.amount, 0);
      return { key: format(ref, 'yyyy-MM'), label: format(ref, 'MMM', { locale: ptBR }).replace('.', ''), value: v };
    });
    const cats = new Map<string, number>();
    inMonth.filter((t) => t.type === 'expense').forEach((t) => cats.set(t.category || 'Outros', (cats.get(t.category || 'Outros') || 0) + t.amount));
    const catList = [...cats.entries()].sort((a, b) => b[1] - a[1]);
    const totalSpentAll = catList.reduce((s, [, v]) => s + v, 0);
    return { inMonth, income, spent, balance: income - spent, toPay, toPayCount: toPayList.length, bars, catList, totalSpentAll };
  }, [txs, month]);

  const receivableTotal = receivables.reduce((s, r) => s + r.remaining, 0);
  const isCurrent = isSameMonth(month, new Date());

  const visible = useMemo(() => {
    const q = norm(query.trim());
    return m.inMonth.filter((t) => (tab === 'all' || t.type === tab)
      && (!q || norm(`${t.description} ${t.clientName || ''} ${t.category || ''} ${t.method || ''}`).includes(q)));
  }, [m.inMonth, tab, query]);
  const groups = useMemo(() => {
    const g = new Map<string, Tx[]>();
    visible.forEach((t) => g.set(t.date, [...(g.get(t.date) || []), t]));
    return [...g.entries()];
  }, [visible]);

  const removeTx = async (t: Tx) => {
    if (!confirm(`Apagar "${t.description}"? Não dá para desfazer.`)) return;
    const { error } = await (supabase as any).from(t.source === 'expense' ? 'expenses' : 'manual_entries').delete().eq('id', t.id);
    if (error) { toast.error('Não foi possível apagar. Tente de novo.'); return; }
    toast.success('Lançamento apagado');
    setDetail(null); load();
  };

  const markPaid = async (t: Tx) => {
    const today = ymd(new Date());
    const { error } = await (supabase as any).from('expenses').update({ paid: true, paid_date: today }).eq('id', t.id);
    if (error) { toast.error('Não foi possível marcar como paga.'); return; }
    toast.success('Conta marcada como paga');
    setDetail(null); load();
  };

  const aiReceipts = canAccess('ai_receipts');
  const aiStatement = canAccess('ai_bank_statement');
  const openStatement = () => {
    if (aiStatement) { setStatementOpen(true); return; }
    toast('O extrato do banco por IA está no plano Elite.', { action: { label: 'Ver planos', onClick: () => go('/settings?tab=plan') } });
  };

  return (
    <div className="space-y-4">
      {/* Topo */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Financeiro</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>O que entrou, o que saiu e o que ainda vai entrar.</p>
        </div>
        <div className="flex items-center gap-1">
          <HideValuesButton />
          <div className="flex items-center rounded-full border bg-white/70 dark:bg-white/5" style={{ borderColor: 'var(--fc-line)' }}>
            <button type="button" onClick={() => setMonth((d) => subMonths(d, 1))} aria-label="Mês anterior" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-700)' }}><ChevronLeft size={18} /></button>
            <span className="min-w-[8.5rem] text-center text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }} aria-live="polite">{monthTitle(month)}</span>
            <button type="button" onClick={() => setMonth((d) => addMonths(d, 1))} aria-label="Próximo mês" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-700)' }}><ChevronRight size={18} /></button>
          </div>
          {!isCurrent && (
            <button type="button" onClick={() => setMonth(startOfMonth(new Date()))} className="h-10 rounded-full px-3 text-[13px] font-bold" style={{ color: 'var(--fc-primary)' }}>Hoje</button>
          )}
        </div>
      </div>

      {/* Atalhos */}
      <nav className={`grid max-w-xl gap-2 sm:gap-3 ${aiReceipts ? 'grid-cols-4' : 'grid-cols-3'}`} aria-label="Lançar">
        {aiReceipts && <Shortcut i={1} label="Ler comprovante" icon={ScanLine} tone="var(--fc-contract)" onClick={() => setReceiptChooser(true)} />}
        <Shortcut i={2} label="Extrato do banco" icon={Landmark} tone="var(--fc-receivable)" onClick={openStatement} />
        <Shortcut i={3} label="Entrada" icon={ArrowDownLeft} tone="var(--fc-income)" onClick={() => setForm({ type: 'income' })} />
        <Shortcut i={4} label="Saída" icon={ArrowUpRight} tone="var(--fc-expense)" onClick={() => setForm({ type: 'expense' })} />
      </nav>

      {loadError && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: '#FEF3F2', color: '#B42318' }}>
          <AlertCircle size={16} /> Parte dos números não carregou.
          <button type="button" onClick={load} className="ml-auto font-bold underline">Tentar de novo</button>
        </div>
      )}

      {/* Saldo do mês + resumo */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Tile i={0} title={isCurrent ? 'Saldo do mês até agora' : `Saldo de ${format(month, 'MMMM', { locale: ptBR })}`} className="min-h-44">
          {loading ? <span className="mt-2 block h-10 w-44 animate-pulse rounded-xl bg-black/[0.06]" /> : <Money value={m.balance} tone="auto" className="fc-hero-number" />}
          <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
            <div>
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}><i className="h-2 w-2 rounded-full" style={{ background: 'var(--fc-income)' }} />Entrou</p>
              <Money value={m.income} className="text-[19px] font-extrabold" tone="income" />
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}><i className="h-2 w-2 rounded-full" style={{ background: 'var(--fc-expense)' }} />Saiu</p>
              <Money value={m.spent} className="text-[19px] font-extrabold" tone="expense" />
            </div>
          </div>
          {(m.income > 0 || m.spent > 0) && (
            <div className="mt-3 flex h-2 overflow-hidden rounded-full" aria-hidden style={{ background: 'rgba(16,24,40,.06)' }}>
              <i style={{ width: `${(m.income / (m.income + m.spent)) * 100}%`, background: 'var(--fc-income)' }} />
              <i style={{ width: `${(m.spent / (m.income + m.spent)) * 100}%`, background: 'var(--fc-expense)' }} />
            </div>
          )}
        </Tile>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Tile i={1} title="A receber das festas" className="min-h-[10.5rem]" onClick={receivables.length ? () => document.getElementById('fc-receivables')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : undefined} label="Ver o que falta receber">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-receivable) 15%, transparent)', color: 'var(--fc-receivable)' }}><CalendarClock size={20} /></span>
            <div className="mt-auto pt-3"><Money value={receivableTotal} className="text-[22px] font-extrabold tracking-tight" /></div>
            <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{receivables.length} {receivables.length === 1 ? 'contrato' : 'contratos'} com saldo</span>
          </Tile>
          <Tile i={2} title="Contas a pagar" className="min-h-[10.5rem]" onClick={m.toPayCount ? () => { setTab('expense'); document.getElementById('fc-tx')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } : undefined} label="Ver contas a pagar">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-pending) 15%, transparent)', color: 'var(--fc-pending)' }}><Wallet size={20} /></span>
            <div className="mt-auto pt-3"><Money value={m.toPay} className="text-[22px] font-extrabold tracking-tight" /></div>
            <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{m.toPayCount ? `${m.toPayCount} em aberto neste mês` : 'Nada em aberto'}</span>
          </Tile>
        </div>
      </div>

      {/* Entradas por mês + despesas por categoria */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Tile i={3} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Entradas por mês</span>}
              action={<span className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>toque para ver o mês</span>}>
          <div className="mt-3"><MonthBars data={m.bars} selected={format(month, 'yyyy-MM')} onSelect={(k) => setMonth(startOfMonth(new Date(`${k}-01T12:00:00`)))} /></div>
        </Tile>
        <Tile i={4} title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Para onde foi o dinheiro</span>}>
          {m.catList.length === 0 ? (
            <p className="mt-3 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma despesa lançada neste mês.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {m.catList.slice(0, 5).map(([cat, v]) => (
                <li key={cat}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-[13.5px]">
                    <span className="truncate font-semibold" style={{ color: 'var(--fc-text-700)' }}>{cat}</span>
                    <span className="shrink-0"><Money value={v} className="font-bold" /> <span className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-300)' }}>{Math.round((v / m.totalSpentAll) * 100)}%</span></span>
                  </div>
                  <div className="fc-track !h-1.5"><i style={{ width: `${(v / m.catList[0][1]) * 100}%`, background: 'var(--fc-expense)' }} /></div>
                </li>
              ))}
              {m.catList.length > 5 && <li className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>+ {m.catList.length - 5} outras categorias</li>}
            </ul>
          )}
        </Tile>
      </div>

      {/* A receber */}
      {receivables.length > 0 && (
        <Tile i={5} title={<span id="fc-receivables" className="scroll-mt-24 text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Falta receber</span>}
              action={<button type="button" onClick={() => go('/contracts')} className="text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>Ver contratos</button>}>
          <ul className="-mx-1 mt-1 divide-y" style={{ borderColor: 'var(--fc-line)' }}>
            {receivables.slice(0, 5).map((r) => {
              const late = r.eventDate && r.eventDate < ymd(new Date());
              return (
                <li key={r.id} className="flex items-center gap-3 px-1 py-2.5" style={{ borderColor: 'var(--fc-line)' }}>
                  <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center" style={{ background: 'color-mix(in oklab, var(--fc-primary) 8%, transparent)' }}>
                    <span className="text-[9.5px] font-extrabold uppercase leading-none" style={{ color: 'var(--fc-primary)' }}>{r.eventDate ? format(new Date(`${r.eventDate}T12:00:00`), 'MMM', { locale: ptBR }).replace('.', '') : '—'}</span>
                    <span className="text-[16px] font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{r.eventDate ? format(new Date(`${r.eventDate}T12:00:00`), 'dd') : ''}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{r.clientName}</span>
                    <span className="block truncate text-[12.5px]" style={{ color: late ? 'var(--fc-expense)' : 'var(--fc-text-500)' }}>
                      {late ? 'Festa já passou e não está quitada' : r.eventType || 'Festa'}
                    </span>
                  </span>
                  <Money value={r.remaining} className="shrink-0 text-[15px] font-extrabold" />
                </li>
              );
            })}
          </ul>
          {receivables.length > 5 && <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>e mais {receivables.length - 5} contratos com saldo</p>}
        </Tile>
      )}

      {/* Lançamentos */}
      <section id="fc-tx" className="scroll-mt-24 space-y-3 pt-1" aria-label="Lançamentos do mês">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <PillTabs<'all' | Kind> value={tab} onChange={setTab} options={[{ value: 'all', label: 'Tudo' }, { value: 'income', label: 'Entradas' }, { value: 'expense', label: 'Saídas' }]} />
          <label className="relative block sm:w-72">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lançamento" aria-label="Buscar lançamento"
                   className="h-11 w-full rounded-full border bg-white pl-10 pr-10 text-[15px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5"
                   style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><X size={16} /></button>
            )}
          </label>
        </div>

        {loading ? (
          <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="fc-tile h-[72px] animate-pulse" />)}</div>
        ) : groups.length === 0 ? (
          <Tile className="py-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)' }}><FileText size={22} /></span>
            <p className="mt-3 text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{query ? 'Nada encontrado com essa busca' : 'Nenhum lançamento neste mês'}</p>
            <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
              {query ? 'Tente outra palavra.' : aiReceipts ? 'Tire foto de um comprovante de Pix e a IA lança para você.' : 'Lance uma entrada ou uma saída.'}
            </p>
            {!query && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {aiReceipts && <button type="button" onClick={() => setReceiptChooser(true)} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}><ScanLine size={17} /> Ler comprovante</button>}
                <button type="button" onClick={() => setForm({ type: 'income' })} className="fc-chip-btn !min-h-11"><Plus size={16} /> Lançar à mão</button>
              </div>
            )}
          </Tile>
        ) : (
          <div className="space-y-3">
            {groups.map(([date, items]) => (
              <div key={date}>
                <p className="mb-1.5 px-1 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>{dayLabel(date)}</p>
                <ul className="fc-tile divide-y !p-0" style={{ borderColor: 'var(--fc-line)' }}>
                  {items.map((t) => (
                    <li key={`${t.source}-${t.id}`} style={{ borderColor: 'var(--fc-line)' }}>
                      <button type="button" onClick={() => setDetail(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-black/[0.02]">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                              style={t.type === 'income'
                                ? { background: 'color-mix(in oklab, var(--fc-income) 14%, transparent)', color: 'var(--fc-income)' }
                                : { background: 'color-mix(in oklab, var(--fc-expense) 12%, transparent)', color: 'var(--fc-expense)' }}>
                          {t.type === 'income' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{t.clientName || t.description}</span>
                          <span className="block truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                            {[t.clientName ? t.description : null, t.category, t.method].filter(Boolean).join(' · ') || (t.type === 'income' ? 'Entrada' : 'Saída')}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-[15px] font-extrabold" style={{ color: t.type === 'income' ? 'var(--fc-income)' : 'var(--fc-text-900)' }}>
                            {t.type === 'income' ? '+ ' : '− '}<Money value={t.amount} cents />
                          </span>
                          {!t.paid && <span className="mt-0.5 inline-block rounded-full px-2 py-[1px] text-[11px] font-bold" style={{ background: '#FFFAEB', color: '#B54708' }}>A pagar</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Detalhe do lançamento */}
      <Sheet open={!!detail} onClose={() => setDetail(null)}
             title={detail?.clientName || detail?.description || ''}
             subtitle={detail ? (detail.source === 'payment' ? 'Pagamento de contrato' : detail.type === 'income' ? 'Entrada' : detail.paid ? 'Saída paga' : 'Conta a pagar') : ''}
             icon={detail?.type === 'income' ? <ArrowDownLeft size={22} /> : <ArrowUpRight size={22} />}
             tone={detail?.type === 'income' ? 'var(--fc-income)' : 'var(--fc-expense)'}
             footer={detail && (detail.source === 'payment' ? (
               <button type="button" onClick={() => { setDetail(null); go('/contracts'); }} className="h-12 w-full rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}>Abrir contratos</button>
             ) : (
               <div className="flex gap-2">
                 <button type="button" onClick={() => removeTx(detail)} aria-label="Apagar lançamento" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-expense)' }}><Trash2 size={18} /></button>
                 <button type="button" onClick={() => { const t = detail; setDetail(null); setForm({ type: t.type, edit: t }); }} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border text-[15px] font-bold" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }}><Pencil size={16} /> Editar</button>
                 {detail.source === 'expense' && !detail.paid && (
                   <button type="button" onClick={() => markPaid(detail)} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--fc-income)' }}><Check size={17} /> Marcar paga</button>
                 )}
               </div>
             ))}>
        {detail && (
          <div className="space-y-3 pb-2">
            <p className="text-[34px] font-extrabold tracking-tight" style={{ color: detail.type === 'income' ? 'var(--fc-income)' : 'var(--fc-text-900)' }}>
              {detail.type === 'income' ? '+ ' : '− '}<Money value={detail.amount} cents />
            </p>
            <dl className="grid grid-cols-2 gap-3 text-[14px]">
              {[
                ['Data', shortDate(detail.date)],
                !detail.paid && detail.dueDate ? ['Vence em', shortDate(detail.dueDate)] : null,
                detail.clientName ? ['Descrição', detail.description] : null,
                detail.category ? ['Categoria', detail.category] : null,
                detail.method ? ['Forma de pagamento', detail.method] : null,
              ].filter(Boolean).map((row) => (
                <div key={(row as string[])[0]} className="rounded-2xl p-3" style={{ background: 'rgba(16,24,40,.035)' }}>
                  <dt className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{(row as string[])[0]}</dt>
                  <dd className="mt-0.5 font-bold" style={{ color: 'var(--fc-text-900)' }}>{(row as string[])[1]}</dd>
                </div>
              ))}
            </dl>
            {detail.notes && <p className="rounded-2xl p-3 text-[14px]" style={{ background: 'rgba(16,24,40,.035)', color: 'var(--fc-text-700)' }}>{detail.notes}</p>}
            {detail.source === 'payment' && <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Pagamentos de contrato são alterados dentro do contrato do cliente.</p>}
          </div>
        )}
      </Sheet>

      {/* Escolher tipo do comprovante */}
      <Sheet open={receiptChooser} onClose={() => setReceiptChooser(false)} title="Ler comprovante com IA" subtitle="Tire uma foto ou escolha a imagem. A IA preenche valor, data e quem pagou."
             icon={<ScanLine size={22} />} tone="var(--fc-contract)">
        <div className="grid gap-2 pb-3">
          {([
            { mode: 'financial', title: 'Dinheiro que entrou', text: 'Pix ou transferência que você recebeu', icon: ArrowDownLeft, tone: 'var(--fc-income)' },
            { mode: 'expense', title: 'Dinheiro que saiu', text: 'Conta ou fornecedor que você pagou', icon: ArrowUpRight, tone: 'var(--fc-expense)' },
          ] as const).map((o) => (
            <button key={o.mode} type="button" onClick={() => { setReceiptChooser(false); setReceiptMode(o.mode); }}
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border p-3.5 text-left transition hover:bg-black/[0.02]" style={{ borderColor: 'var(--fc-line)' }}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${o.tone} 14%, transparent)`, color: o.tone }}><o.icon size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{o.title}</span>
                <span className="block text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{o.text}</span>
              </span>
              <ChevronRight size={18} style={{ color: 'var(--fc-text-300)' }} />
            </button>
          ))}
          <p className="pt-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Pagamento de um cliente com contrato? Lance dentro do contrato: assim o saldo da festa já atualiza.</p>
        </div>
      </Sheet>

      {receiptMode && (
        <ImportReceiptModal open onOpenChange={(o) => { if (!o) setReceiptMode(null); }} mode={receiptMode} onImported={() => { setReceiptMode(null); load(); }} />
      )}

      <BankStatementSheet open={statementOpen} onClose={() => setStatementOpen(false)} onImported={load} />

      <TxForm state={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />
    </div>
  );
}

// ── Lançar / editar entrada ou saída ──
function TxForm({ state, onClose, onSaved }: { state: { type: Kind; edit?: Tx } | null; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState<Kind>('income');
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(ymd(new Date()));
  const [category, setCategory] = useState('');
  const [method, setMethod] = useState('Pix');
  const [paid, setPaid] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; description?: string; save?: string }>({});

  useEffect(() => {
    if (!state) return;
    const e = state.edit;
    setType(e?.type ?? state.type);
    setAmount(e?.amount ?? 0);
    setDescription(e?.description ?? '');
    setDate(e ? (!e.paid && e.dueDate ? e.dueDate : e.date) : ymd(new Date()));
    setCategory(e?.category ?? '');
    setMethod(e?.method ?? 'Pix');
    setPaid(e?.paid ?? true);
    setNotes(e?.notes ?? '');
    setErrors({});
  }, [state]);

  const editing = !!state?.edit;
  const isIncome = type === 'income';
  const cats = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const save = async () => {
    const errs: typeof errors = {};
    if (!(amount > 0)) errs.amount = 'Digite o valor, ex.: 350,00';
    if (description.trim().length < 2) errs.description = isIncome ? 'Diga de quem ou do que é, ex.: Aluguel de mesas' : 'Diga o que foi pago, ex.: Conta de luz';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const db = supabase as any;
    const { data: { user } } = await supabase.auth.getUser();
    let error: any = null;
    if (isIncome) {
      const row = { description: description.trim(), amount, date, category: category || null, payment_method: method || null, notes: notes.trim() || null };
      ({ error } = editing ? await db.from('manual_entries').update(row).eq('id', state!.edit!.id) : await db.from('manual_entries').insert({ ...row, user_id: user?.id }));
    } else {
      const row = { description: description.trim(), amount, date, due_date: date, category: category || 'Outros', payment_method: method || null, paid, paid_date: paid ? date : null };
      ({ error } = editing ? await db.from('expenses').update(row).eq('id', state!.edit!.id) : await db.from('expenses').insert({ ...row, user_id: user?.id }));
    }
    setSaving(false);
    if (error) { console.error('[Financeiro] salvar', error); setErrors({ save: 'Não foi possível salvar. Confira a internet e tente de novo.' }); return; }
    toast.success(editing ? 'Lançamento atualizado' : isIncome ? 'Entrada lançada' : paid ? 'Saída lançada' : 'Conta a pagar lançada');
    onSaved();
  };

  const field = 'h-12 w-full rounded-2xl border bg-white px-4 text-[16px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5';
  const label = 'mb-1.5 block text-[13px] font-semibold';

  return (
    <Sheet open={!!state} onClose={onClose} title={editing ? 'Editar lançamento' : isIncome ? 'Nova entrada' : 'Nova saída'}
           subtitle={isIncome ? 'Dinheiro que entrou no caixa' : 'Conta ou compra do espaço'}
           icon={isIncome ? <ArrowDownLeft size={22} /> : <ArrowUpRight size={22} />} tone={isIncome ? 'var(--fc-income)' : 'var(--fc-expense)'}
           footer={(
             <button type="button" onClick={save} disabled={saving} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white transition active:scale-[0.99] disabled:opacity-60"
                     style={{ background: isIncome ? 'var(--fc-income)' : 'var(--fc-text-900)' }}>
               {saving && <Loader2 size={17} className="animate-spin" />}
               {saving ? 'Salvando...' : editing ? 'Salvar alterações' : isIncome ? 'Lançar entrada' : paid ? 'Lançar saída' : 'Lançar conta a pagar'}
             </button>
           )}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="space-y-4 pb-2">
        {!editing && (
          <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={{ background: 'rgba(16,24,40,.05)' }} role="radiogroup" aria-label="Tipo de lançamento">
            {(['income', 'expense'] as Kind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={type === k} onClick={() => { setType(k); setCategory(''); }}
                      className="h-10 rounded-xl text-[14px] font-bold transition"
                      style={type === k ? { background: 'var(--fc-surface)', color: k === 'income' ? 'var(--fc-income)' : 'var(--fc-expense)', boxShadow: '0 1px 2px rgba(16,24,40,.08)' } : { color: 'var(--fc-text-500)' }}>
                {k === 'income' ? 'Entrada' : 'Saída'}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="tx-amount" className={label} style={{ color: 'var(--fc-text-700)' }}>Valor</label>
          <div id="tx-amount"><CurrencyInput value={amount} onChange={(v) => { setAmount(v); setErrors((e) => ({ ...e, amount: undefined })); }} className={`${field} !h-14 !text-[22px] font-extrabold`} /></div>
          {errors.amount && <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--fc-expense)' }}>{errors.amount}</p>}
        </div>

        <div>
          <label htmlFor="tx-desc" className={label} style={{ color: 'var(--fc-text-700)' }}>Descrição</label>
          <input id="tx-desc" value={description} onChange={(e) => { setDescription(e.target.value); setErrors((er) => ({ ...er, description: undefined })); }}
                 placeholder={isIncome ? 'Ex.: Aluguel de mesas extras' : 'Ex.: Conta de luz'} className={field}
                 style={{ borderColor: errors.description ? 'var(--fc-expense)' : 'var(--fc-line)', color: 'var(--fc-text-900)' }} aria-invalid={!!errors.description} />
          {errors.description && <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--fc-expense)' }}>{errors.description}</p>}
        </div>

        {!isIncome && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3" style={{ borderColor: 'var(--fc-line)' }}>
            <span>
              <span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Já está paga?</span>
              <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{paid ? 'Sai do saldo do mês' : 'Fica em "Contas a pagar" até você marcar'}</span>
            </span>
            <button type="button" role="switch" aria-checked={paid} aria-label="Já está paga" onClick={() => setPaid((p) => !p)}
                    className="relative h-8 w-14 shrink-0 rounded-full transition" style={{ background: paid ? 'var(--fc-income)' : 'rgba(16,24,40,.18)' }}>
              <span className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: paid ? 28 : 4 }} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="tx-date" className={label} style={{ color: 'var(--fc-text-700)' }}>{!isIncome && !paid ? 'Vence em' : 'Data'}</label>
            <input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
          </div>
          <div>
            <label htmlFor="tx-method" className={label} style={{ color: 'var(--fc-text-700)' }}>Forma</label>
            <select id="tx-method" value={method} onChange={(e) => setMethod(e.target.value)} className={field} style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }}>
              {METHODS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        </div>

        <fieldset>
          <legend className={label} style={{ color: 'var(--fc-text-700)' }}>Categoria</legend>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? '' : c)} className="fc-chip-btn !min-h-10 !text-[13.5px]">{c}</button>
            ))}
          </div>
        </fieldset>

        {isIncome && (
          <div>
            <label htmlFor="tx-notes" className={label} style={{ color: 'var(--fc-text-700)' }}>Observação <span className="font-normal" style={{ color: 'var(--fc-text-300)' }}>(opcional)</span></label>
            <textarea id="tx-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${field} !h-auto resize-none py-3`} style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
          </div>
        )}

        {errors.save && <p role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: '#FEF3F2', color: '#B42318' }}>{errors.save}</p>}
        <button type="submit" className="sr-only">Salvar</button>
      </form>
    </Sheet>
  );
}
