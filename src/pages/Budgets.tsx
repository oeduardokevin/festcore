// Orçamentos (Etapa H3): quanto está em proposta, quanto foi aprovado, taxa de aprovação,
// filtros por situação e cartões com envio do link pelo WhatsApp.
import { useEffect, useMemo, useState } from 'react';
import { publicBase } from "@/lib/hosts";
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Copy, Edit2, FileDown, MessageCircle, MoreHorizontal, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getBudgets, deleteBudget, duplicateBudget, getBudgetItems,
  type Budget, type BudgetStatus, BUDGET_STATUS_LABELS,
} from '@/data/budgetStore';
import BudgetFormModal from '@/components/BudgetFormModal';
import BudgetDetailModal from '@/components/BudgetDetailModal';
import { generateBudgetPdf } from '@/lib/budgetPdf';
import { FeatureGate } from '@/components/FeatureGate';
import { useTenant } from '@/contexts/TenantContext';
import { Donut, Money, Tile } from '@/components/kit/finora';
import { Sheet } from '@/components/kit/Sheet';

const TONE: Record<BudgetStatus, { bg: string; fg: string }> = {
  draft: { bg: 'rgba(16,24,40,.06)', fg: 'var(--fc-text-700)' },
  sent: { bg: '#EFF8FF', fg: '#175CD3' },
  approved: { bg: '#ECFDF3', fg: '#067647' },
  rejected: { bg: '#FEF3F2', fg: '#B42318' },
  converted: { bg: '#F4F3FF', fg: '#5925DC' },
};
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Budgets() {
  const { tenant } = useTenant();
  const [searchParams, setSearchParams] = useSearchParams();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | BudgetStatus>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [menu, setMenu] = useState<Budget | null>(null);

  const load = async () => {
    setLoading(true);
    try { setBudgets(await getBudgets()); } catch (e: any) { console.error('[Orçamentos]', e); toast.error('Não foi possível carregar os orçamentos.'); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditId(null); setFormOpen(true);
      const next = new URLSearchParams(searchParams); next.delete('new'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const stats = useMemo(() => {
    const open = budgets.filter((b) => b.status === 'draft' || b.status === 'sent');
    const won = budgets.filter((b) => b.status === 'approved' || b.status === 'converted');
    const decided = budgets.filter((b) => b.status !== 'draft' && b.status !== 'sent').length;
    return {
      openCount: open.length, openValue: open.reduce((s, b) => s + b.finalTotal, 0),
      wonCount: won.length, wonValue: won.reduce((s, b) => s + b.finalTotal, 0),
      sentCount: budgets.filter((b) => b.status === 'sent').length,
      rate: decided ? Math.round((won.length / decided) * 100) : 0, decided,
    };
  }, [budgets]);

  const filtered = useMemo(() => {
    let list = budgets;
    if (statusFilter === 'open') list = list.filter((b) => b.status === 'draft' || b.status === 'sent');
    else if (statusFilter !== 'all') list = list.filter((b) => b.status === statusFilter);
    if (search.trim()) {
      const q = norm(search.trim());
      list = list.filter((b) => norm(`${b.clientName} ${b.eventType || ''}`).includes(q));
    }
    return list;
  }, [budgets, statusFilter, search]);

  const publicUrl = (b: Budget) => `${publicBase(tenant?.slug)}/orcamento/${b.publicToken}`;
  const sendWhatsApp = (b: Budget) => {
    const digits = (b.clientPhone || '').replace(/\D/g, '');
    const first = (b.clientName || '').split(' ')[0];
    const text = `Oi${first ? `, ${first}` : ''}! Segue o orçamento${b.eventType ? ` da sua festa (${b.eventType})` : ''} no ${tenant?.name || 'nosso espaço'}: ${publicUrl(b)}`;
    const to = digits.length >= 10 ? (digits.length <= 11 ? `55${digits}` : digits) : '';
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  const copyLink = async (b: Budget) => {
    try { await navigator.clipboard.writeText(publicUrl(b)); toast.success('Link do orçamento copiado'); } catch { toast.error('Não foi possível copiar'); }
  };
  const handleDelete = async (b: Budget) => {
    if (!confirm(`Apagar o orçamento de ${b.clientName}? Não dá para desfazer.`)) return;
    try { await deleteBudget(b.id); toast.success('Orçamento apagado'); setMenu(null); load(); } catch (e) { console.error(e); toast.error('Não foi possível apagar.'); }
  };
  const handleDuplicate = async (b: Budget) => {
    try { await duplicateBudget(b.id); toast.success('Cópia criada como rascunho'); setMenu(null); load(); } catch (e) { console.error(e); toast.error('Não foi possível duplicar.'); }
  };
  const handlePdf = async (b: Budget) => {
    try { generateBudgetPdf(b, await getBudgetItems(b.id), tenant?.name); toast.success('PDF gerado'); setMenu(null); } catch (e) { console.error(e); toast.error('Não foi possível gerar o PDF.'); }
  };
  const openNew = () => { setEditId(null); setFormOpen(true); };

  const chips: { value: typeof statusFilter; label: string; count?: number }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'open', label: 'Em aberto', count: stats.openCount },
    { value: 'sent', label: 'Enviados' },
    { value: 'approved', label: 'Aprovados' },
    { value: 'converted', label: 'Viraram contrato' },
    { value: 'rejected', label: 'Recusados' },
    { value: 'draft', label: 'Rascunhos' },
  ];

  return (
    <FeatureGate feature="tab_budgets">
      <div className="space-y-4">
        {/* Topo */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Orçamentos</h1>
            <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Propostas com link para o cliente ver e aprovar.</p>
          </div>
          <button onClick={openNew} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white transition active:scale-[0.97]"
                  style={{ background: 'var(--fc-primary)', boxShadow: '0 10px 24px -12px var(--fc-primary)' }}>
            <Plus size={17} /> <span className="hidden sm:inline">Novo orçamento</span><span className="sm:hidden">Novo</span>
          </button>
        </div>

        {/* Resumo */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Tile i={0} title="Em aberto" onClick={() => setStatusFilter('open')} label="Ver orçamentos em aberto">
            <Money value={stats.openValue} className="text-[22px] font-extrabold sm:text-[26px]" />
            <span className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{stats.openCount} {stats.openCount === 1 ? 'proposta' : 'propostas'}</span>
          </Tile>
          <Tile i={1} title="Aguardando resposta" onClick={() => setStatusFilter('sent')} label="Ver orçamentos enviados">
            <span className="text-[26px] font-extrabold leading-tight fc-num" style={{ color: stats.sentCount ? 'var(--fc-pending)' : 'var(--fc-text-900)' }}>{stats.sentCount}</span>
            <span className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>enviados ao cliente</span>
          </Tile>
          <Tile i={2} title="Fechados" onClick={() => setStatusFilter('approved')} label="Ver orçamentos aprovados">
            <Money value={stats.wonValue} className="text-[22px] font-extrabold sm:text-[26px]" tone="income" />
            <span className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{stats.wonCount} aprovados ou em contrato</span>
          </Tile>
          <Tile i={3} title="Taxa de aprovação">
            <div className="flex items-center gap-3">
              <Donut value={stats.rate} size={58} stroke={8} tone="var(--fc-income)" label={`Aprovação ${stats.rate}%`}>
                <span className="text-[12.5px] font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{stats.rate}%</span>
              </Donut>
              <span className="text-[12.5px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{stats.decided ? `de ${stats.decided} respondidos` : 'nenhum respondido ainda'}</span>
            </div>
          </Tile>
        </div>

        {/* Filtros */}
        <div className="space-y-2.5">
          <label className="relative block sm:max-w-md">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por cliente ou tipo de festa" aria-label="Buscar orçamentos"
                   className="h-11 w-full rounded-full border bg-white pl-10 pr-10 text-[15px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5"
                   style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }} />
            {search && (
              <button type="button" onClick={() => setSearch('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-500)' }}><X size={16} /></button>
            )}
          </label>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {chips.map((o) => (
              <button key={o.value} type="button" aria-pressed={statusFilter === o.value} onClick={() => setStatusFilter(o.value)} className="fc-chip-btn">
                {o.label}{!!o.count && <span className="fc-num rounded-full px-1.5 text-[12px]" style={{ background: statusFilter === o.value ? 'rgba(255,255,255,.18)' : 'rgba(16,24,40,.06)' }}>{o.count}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Lista */}
        {loading ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="fc-tile h-40 animate-pulse" />)}</div>
        ) : filtered.length === 0 ? (
          <Tile className="py-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-pending) 14%, transparent)', color: 'var(--fc-pending)' }}><Receipt size={22} /></span>
            <p className="mt-3 text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{budgets.length ? 'Nenhum orçamento aqui' : 'Faça o seu primeiro orçamento'}</p>
            <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{budgets.length ? 'Troque o filtro ou a busca.' : 'Monte os itens, mande o link pelo WhatsApp e o cliente aprova pelo celular.'}</p>
            {!budgets.length && <button type="button" onClick={openNew} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}><Plus size={16} /> Criar orçamento</button>}
          </Tile>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
            {filtered.map((b, i) => (
              <li key={b.id} className="fc-tile fc-rise flex flex-col !p-0" style={{ ['--i' as string]: Math.min(i, 8) }}>
                <button type="button" onClick={() => setDetailId(b.id)} className="flex flex-1 flex-col px-4 pb-3 pt-4 text-left">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{b.clientName}</span>
                      <span className="block truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                        {[b.eventType, b.eventDate ? format(new Date(`${b.eventDate}T12:00:00`), "d 'de' MMM", { locale: ptBR }).replace('.', '') : null, b.guestCount ? `${b.guestCount} pessoas` : null].filter(Boolean).join(' · ') || 'Sem data definida'}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full px-2 py-[2px] text-[11.5px] font-bold" style={{ background: TONE[b.status].bg, color: TONE[b.status].fg }}>{BUDGET_STATUS_LABELS[b.status]}</span>
                  </span>
                  <Money value={b.finalTotal} cents className="mt-3 text-[22px] font-extrabold tracking-tight" />
                  {b.depositValue > 0 && <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Sinal de <Money value={b.depositValue} cents className="font-semibold" /></span>}
                </button>
                <div className="flex items-center gap-1 border-t px-2 py-1.5" style={{ borderColor: 'var(--fc-line)' }}>
                  <button type="button" onClick={() => sendWhatsApp(b)} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold transition hover:bg-[rgba(18,183,106,0.08)]" style={{ color: '#12B76A' }}>
                    <MessageCircle size={16} /> Enviar
                  </button>
                  <button type="button" onClick={() => { setEditId(b.id); setFormOpen(true); }} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold transition hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-700)' }}>
                    <Edit2 size={15} /> Editar
                  </button>
                  <button type="button" onClick={() => setMenu(b)} aria-label={`Mais opções do orçamento de ${b.clientName}`} className="grid h-10 w-10 place-items-center rounded-xl transition hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Mais opções */}
        <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.clientName || ''} subtitle="Orçamento" icon={<Receipt size={22} />} tone="var(--fc-pending)">
          {menu && (
            <div className="grid gap-1 pb-3">
              {[
                { label: 'Copiar link do orçamento', icon: Copy, run: () => { copyLink(menu); setMenu(null); } },
                { label: 'Baixar PDF', icon: FileDown, run: () => handlePdf(menu) },
                { label: 'Duplicar como rascunho', icon: Plus, run: () => handleDuplicate(menu) },
              ].map((o) => (
                <button key={o.label} type="button" onClick={o.run} className="flex h-12 items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-semibold transition hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-900)' }}>
                  <o.icon size={18} style={{ color: 'var(--fc-text-500)' }} /> {o.label}
                </button>
              ))}
              <button type="button" onClick={() => handleDelete(menu)} className="mt-1 flex h-12 items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-semibold transition hover:bg-[rgba(240,68,56,0.06)]" style={{ color: 'var(--fc-expense)' }}>
                <Trash2 size={18} /> Apagar orçamento
              </button>
            </div>
          )}
        </Sheet>

        {formOpen && (
          <BudgetFormModal budgetId={editId} open={formOpen}
                           onClose={() => { setFormOpen(false); setEditId(null); }}
                           onSaved={() => { setFormOpen(false); setEditId(null); load(); }} />
        )}
        {detailId && <BudgetDetailModal budgetId={detailId} open={!!detailId} onClose={() => setDetailId(null)} onUpdated={load} />}
      </div>
    </FeatureGate>
  );
}
