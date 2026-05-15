import { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp, TrendingDown, DollarSign, Plus,
  X, Save, Calendar, Filter, ChevronDown,
  ArrowUpRight, ArrowDownRight, Receipt,
  Wallet, AlertCircle, CheckCircle2
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useSearchParams } from 'react-router-dom';
import { useIsMobile } from '@/hooks/use-mobile';

type TransactionType = 'income' | 'expense';
type FinancialTab = 'all' | 'income' | 'expense';

interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  category?: string;
  status: string;
  contract_id?: string;
  client_name?: string;
  payment_method?: string;
  notes?: string;
  created_at: string;
}

interface NewTransaction {
  type: TransactionType;
  description: string;
  amount: string;
  date: string;
  category: string;
  payment_method: string;
  notes: string;
  status: string;
}

const INCOME_CATEGORIES = [
  'Locação de espaço', 'Sinal / Entrada', 'Parcela de contrato',
  'Serviço adicional', 'Decoração', 'Buffet', 'Outros'
];

const EXPENSE_CATEGORIES = [
  'Aluguel', 'Energia elétrica', 'Água', 'Internet',
  'Manutenção', 'Limpeza', 'Marketing', 'Salário',
  'Fornecedor', 'Equipamentos', 'Impostos', 'Outros'
];

const PAYMENT_METHODS = [
  'Dinheiro', 'PIX', 'Cartão de débito', 'Cartão de crédito',
  'Transferência', 'Boleto', 'Cheque'
];

export default function Financial() {
  const { tenant } = useTenant();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<FinancialTab>('all');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [defaultType, setDefaultType] = useState<TransactionType>('income');
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const loadTransactions = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);

    const startDate = `${filterMonth}-01`;
    const endDate = new Date(
      parseInt(filterMonth.split('-')[0]),
      parseInt(filterMonth.split('-')[1]),
      0
    ).toISOString().split('T')[0];

    const [{ data: entries }, { data: expenses }, { data: payments }] = await Promise.all([
      (supabase as any).from('manual_entries')
        .select('*')
        .eq('tenant_id', tenant.id)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false }),

      (supabase as any).from('expenses')
        .select('*')
        .eq('tenant_id', tenant.id)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false }),

      (supabase as any).from('payments')
        .select('*, contracts(client_id, clients(name))')
        .eq('tenant_id', tenant.id)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false }),
    ]);

    const allTransactions: Transaction[] = [
      ...(entries ?? []).map((e: any) => ({
        id: e.id,
        type: 'income' as TransactionType,
        description: e.description || 'Entrada',
        amount: parseFloat(e.amount) || 0,
        date: e.date,
        category: e.category,
        status: e.status || 'paid',
        payment_method: e.payment_method,
        notes: e.notes,
        created_at: e.created_at,
      })),
      ...(expenses ?? []).map((e: any) => ({
        id: e.id,
        type: 'expense' as TransactionType,
        description: e.description || 'Despesa',
        amount: parseFloat(e.amount) || 0,
        date: e.date,
        category: e.category,
        status: e.status || 'paid',
        payment_method: e.payment_method,
        notes: e.notes,
        created_at: e.created_at,
      })),
      ...(payments ?? []).map((p: any) => ({
        id: p.id,
        type: 'income' as TransactionType,
        description: `Pagamento de contrato${p.contracts?.clients?.name ? ` — ${p.contracts.clients.name}` : ''}`,
        amount: parseFloat(p.amount) || 0,
        date: p.date,
        category: 'Parcela de contrato',
        status: 'paid',
        client_name: p.contracts?.clients?.name,
        payment_method: p.payment_method,
        notes: p.notes,
        created_at: p.created_at,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    setTransactions(allTransactions);
    setLoading(false);
  }, [tenant?.id, filterMonth]);

  useEffect(() => { loadTransactions(); }, [loadTransactions]);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      openModal('income');
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const income  = transactions.filter(t => t.type === 'income'  && t.status !== 'cancelled').reduce((s, t) => s + t.amount, 0);
  const expense = transactions.filter(t => t.type === 'expense' && t.status !== 'cancelled').reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;
  const pending = transactions.filter(t => t.status === 'pending').reduce((s, t) => s + t.amount, 0);

  const filtered = transactions.filter(t =>
    tab === 'all' ? true : t.type === tab
  );

  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const openModal = (type: TransactionType) => {
    setDefaultType(type);
    setShowModal(true);
  };

  return (
    <div className="min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-start justify-between mb-6 fc-reveal">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: 'var(--fc-text-900)', letterSpacing: '-0.4px' }}>
            Financeiro
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>
            Controle suas entradas e saídas
          </p>
        </div>
        {!isMobile && (
        <div className="flex gap-2">
          <button onClick={() => openModal('expense')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all hover:bg-red-50"
                  style={{ borderColor: '#FECDD6', color: '#E11D48', background: '#FFF1F3' }}>
            <ArrowDownRight size={16} /> Nova Saída
          </button>
          <button onClick={() => openModal('income')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
            <ArrowUpRight size={16} /> Nova Entrada
          </button>
        </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 mb-6 md:grid-cols-4 md:gap-4 fc-stagger">
        {[
          {
            label: 'Receita do mês',
            value: fmt(income),
            icon: TrendingUp,
            iconBg: '#ECFDF3',
            iconColor: '#16A34A',
            sub: 'Entradas confirmadas',
          },
          {
            label: 'Despesas do mês',
            value: fmt(expense),
            icon: TrendingDown,
            iconBg: '#FFF1F3',
            iconColor: '#E11D48',
            sub: 'Saídas registradas',
          },
          {
            label: 'Saldo líquido',
            value: fmt(balance),
            icon: Wallet,
            iconBg: balance >= 0 ? '#EEF0FD' : '#FFF1F3',
            iconColor: balance >= 0 ? '#5B50F0' : '#E11D48',
            sub: balance >= 0 ? 'Saldo positivo' : 'Saldo negativo',
          },
          {
            label: 'A receber',
            value: fmt(pending),
            icon: Receipt,
            iconBg: '#FFFAEB',
            iconColor: '#F79009',
            sub: 'Pendente de pagamento',
          },
        ].map(card => (
          <div key={card.label}
               className="rounded-2xl border p-3 md:p-5 flex items-center gap-3 md:gap-4 min-w-0"
               style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <div className="w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center flex-shrink-0"
                 style={{ background: card.iconBg }}>
              <card.icon size={22} color={card.iconColor} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium truncate" style={{ color: 'var(--fc-text-500)' }}>{card.label}</p>
              <p className="text-base md:text-xl font-extrabold leading-tight truncate"
                 style={{ color: 'var(--fc-text-900)', letterSpacing: '-0.3px' }}>
                {card.value}
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--fc-text-300)' }}>{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filtro de mês + abas */}
      <div className="rounded-2xl border overflow-hidden"
           style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>

        <div className="flex flex-col gap-3 px-4 py-4 border-b md:flex-row md:items-center md:justify-between md:px-5"
             style={{ borderColor: '#F3F4F6' }}>
          {/* Abas */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl md:flex" style={{ background: '#F7F8FA' }}>
            {([
              { id: 'all',     label: 'Todos' },
              { id: 'income',  label: 'Entradas' },
              { id: 'expense', label: 'Saídas' },
            ] as { id: FinancialTab; label: string }[]).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                      className="px-2 md:px-4 py-1.5 rounded-lg text-sm font-semibold transition-all"
                      style={{
                        background: tab === t.id ? 'white' : 'transparent',
                        color: tab === t.id ? '#5B50F0' : '#667085',
                        boxShadow: tab === t.id ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                      }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Filtro de mês */}
          <div className="flex items-center gap-2">
            <Filter size={14} color="#98A2B3" />
            <input type="month" value={filterMonth}
                   onChange={e => setFilterMonth(e.target.value)}
                   className="w-full border rounded-xl px-3 py-1.5 text-sm outline-none"
                   style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-700)' }} />
          </div>
        </div>

        {/* Tabela */}
        {loading ? (
          <div className="py-16 flex items-center justify-center">
            <div className="w-7 h-7 border-2 border-t-transparent rounded-full animate-spin"
                 style={{ borderColor: '#5B50F0', borderTopColor: 'transparent' }} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <DollarSign size={32} color="#E5E7EB" className="mx-auto mb-3" />
            <p className="font-semibold text-sm" style={{ color: 'var(--fc-text-700)' }}>
              Nenhuma transação encontrada
            </p>
            <p className="text-xs mt-1" style={{ color: 'var(--fc-text-300)' }}>
              Registre entradas e saídas usando os botões acima
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr style={{ background: '#F7F8FA', borderBottom: '1px solid #F3F4F6' }}>
                {['Data', 'Descrição', 'Categoria', 'Forma de pag.', 'Status', 'Valor'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wide"
                      style={{ color: 'var(--fc-text-500)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(t => (
                <tr key={t.id} className="border-b hover:bg-gray-50 transition-colors"
                    style={{ borderColor: '#F3F4F6' }}>
                  <td className="px-5 py-3.5 text-sm" style={{ color: 'var(--fc-text-500)' }}>
                    {new Date(t.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
                           style={{
                             background: t.type === 'income' ? '#ECFDF3' : '#FFF1F3',
                           }}>
                        {t.type === 'income'
                          ? <ArrowUpRight size={14} color="#16A34A" />
                          : <ArrowDownRight size={14} color="#E11D48" />
                        }
                      </div>
                      <div>
                        <p className="text-sm font-semibold" style={{ color: 'var(--fc-text-900)' }}>
                          {t.description}
                        </p>
                        {t.client_name && (
                          <p className="text-xs" style={{ color: 'var(--fc-text-300)' }}>{t.client_name}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-sm" style={{ color: 'var(--fc-text-500)' }}>
                    {t.category || '—'}
                  </td>
                  <td className="px-5 py-3.5 text-sm" style={{ color: 'var(--fc-text-500)' }}>
                    {t.payment_method || '—'}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold"
                          style={{
                            background: t.status === 'paid' ? '#ECFDF3'
                                      : t.status === 'pending' ? '#FFFAEB' : '#FFF1F3',
                            color: t.status === 'paid' ? '#16A34A'
                                 : t.status === 'pending' ? '#B54708' : '#E11D48',
                          }}>
                      {t.status === 'paid' ? '✓ Pago'
                       : t.status === 'pending' ? '⏳ Pendente' : '✕ Cancelado'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <span className="text-sm font-bold"
                          style={{ color: t.type === 'income' ? '#16A34A' : '#E11D48' }}>
                      {t.type === 'income' ? '+' : '-'}{fmt(t.amount)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {/* Modal de lançamento */}
      {showModal && (
        <TransactionModal
          defaultType={defaultType}
          tenantId={tenant?.id ?? ''}
          onClose={() => setShowModal(false)}
          onSave={() => { setShowModal(false); loadTransactions(); }}
        />
      )}
    </div>
  );
}

function TransactionModal({
  defaultType, tenantId, onClose, onSave,
}: {
  defaultType: TransactionType;
  tenantId: string;
  onClose: () => void;
  onSave: () => void;
}) {
  const [form, setForm] = useState<NewTransaction>({
    type: defaultType,
    description: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    category: '',
    payment_method: 'PIX',
    notes: '',
    status: 'paid',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isIncome = form.type === 'income';
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSave = async () => {
    if (!form.description || !form.amount || !form.date) {
      setError('Preencha descrição, valor e data.');
      return;
    }
    if (isNaN(parseFloat(form.amount)) || parseFloat(form.amount) <= 0) {
      setError('Valor inválido.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sessão expirada. Faça login novamente.');

      const table = isIncome ? 'manual_entries' : 'expenses';
      const { error: dbError } = await (supabase as any).from(table).insert({
        user_id: user.id,
        tenant_id: tenantId,
        description: form.description,
        amount: parseFloat(form.amount),
        date: form.date,
        category: form.category || null,
        payment_method: form.payment_method || null,
        notes: form.notes || null,
      });

      if (dbError) throw dbError;
      onSave();
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all";
  const inputStyle = { borderColor: 'var(--fc-border)', color: 'var(--fc-text-900)' };
  const labelCls = "block text-xs font-bold uppercase tracking-wide mb-1.5";
  const labelStyle = { color: 'var(--fc-text-500)' };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center px-0 pb-[calc(var(--safe-bottom)+var(--mobile-bottom-h)+8px)] sm:items-center sm:p-4"
         style={{ background: 'rgba(15,17,23,0.55)', backdropFilter: 'blur(6px)' }}>
      <div
        className="flex max-h-[calc(100dvh-var(--safe-top)-var(--mobile-bottom-h)-var(--safe-bottom)-12px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[#F7F8FA] sm:max-h-[90vh] sm:rounded-3xl"
           style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--fc-text-900)' }}>
              {isIncome ? '+ Nova Entrada' : '- Nova Saída'}
            </h2>
            <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>
              {isIncome ? 'Registrar recebimento' : 'Registrar despesa'}
            </p>
          </div>
          <button onClick={onClose}
                  className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-gray-200 transition-colors">
            <X size={18} color="#98A2B3" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-[calc(var(--safe-bottom)+var(--mobile-bottom-h)+20px)] sm:px-6 sm:pb-6">
          {/* Toggle Entrada/Saída */}
          <div className="flex gap-2 p-1 rounded-xl" style={{ background: '#EAECF0' }}>
            {(['income', 'expense'] as TransactionType[]).map(t => (
              <button key={t} onClick={() => setForm(p => ({ ...p, type: t, category: '' }))}
                      className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all"
                      style={{
                        background: form.type === t ? 'white' : 'transparent',
                        color: form.type === t
                          ? (t === 'income' ? '#16A34A' : '#E11D48')
                          : '#98A2B3',
                        boxShadow: form.type === t ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      }}>
                {t === 'income' ? '↑ Entrada' : '↓ Saída'}
              </button>
            ))}
          </div>

          {/* Seção principal */}
          <div className="rounded-2xl border p-4 space-y-3"
               style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
            <div>
              <label className={labelCls} style={labelStyle}>Descrição *</label>
              <input value={form.description}
                     onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                     placeholder={isIncome ? 'Ex: Pagamento João Silva' : 'Ex: Conta de energia'}
                     className={inputCls} style={inputStyle} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls} style={labelStyle}>Valor (R$) *</label>
                <input type="number" min="0" step="0.01"
                       value={form.amount}
                       onChange={e => setForm(p => ({ ...p, amount: e.target.value }))}
                       placeholder="0,00"
                       className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className={labelCls} style={labelStyle}>Data *</label>
                <input type="date" value={form.date}
                       onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                       className={inputCls} style={inputStyle} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls} style={labelStyle}>Categoria</label>
                <select value={form.category}
                        onChange={e => setForm(p => ({ ...p, category: e.target.value }))}
                        className={inputCls} style={inputStyle}>
                  <option value="">Selecione</option>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} style={labelStyle}>Forma de pag.</label>
                <select value={form.payment_method}
                        onChange={e => setForm(p => ({ ...p, payment_method: e.target.value }))}
                        className={inputCls} style={inputStyle}>
                  {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className={labelCls} style={labelStyle}>Status</label>
              <select value={form.status}
                      onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                      className={inputCls} style={inputStyle}>
                <option value="paid">✓ Pago / Confirmado</option>
                <option value="pending">⏳ Pendente</option>
              </select>
            </div>

            <div>
              <label className={labelCls} style={labelStyle}>Observações</label>
              <textarea value={form.notes}
                        onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                        placeholder="Informações adicionais (opcional)"
                        rows={2}
                        className={`${inputCls} resize-none`} style={inputStyle} />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl text-sm"
                 style={{ background: '#FFF1F3', color: '#C01048' }}>
              <AlertCircle size={15} /> {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button onClick={onClose}
                    className="py-3 rounded-xl text-sm font-semibold border"
                    style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-500)' }}>
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving}
                    className="py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all hover:opacity-90 disabled:opacity-50"
                    style={{
                      background: isIncome
                        ? 'linear-gradient(135deg, #16A34A, #15803D)'
                        : 'linear-gradient(135deg, #E11D48, #BE123C)',
                    }}>
              <Save size={16} />
              {saving ? 'Salvando...' : isIncome ? 'Registrar entrada' : 'Registrar saída'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
