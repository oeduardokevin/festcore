// Extrato do banco por IA (plano Elite). O dono do espaço manda o extrato (PDF, foto, OFX ou CSV),
// a IA lista as entradas e saídas com categoria, e ele confere antes de lançar. O que já está
// lançado (mesmo valor e data) e linhas que não são receita/despesa (saldo, aplicação) vêm desmarcadas.
import { useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, FileUp, Landmark, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { Sheet } from '@/components/kit/Sheet';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/financeCategories';

type Kind = 'income' | 'expense';
export interface StatementTx { date: string; description: string; amount: number; kind: Kind; category: string; skip: boolean; skip_reason: string | null }
interface Row extends StatementTx { id: number; on: boolean; dup: boolean }

const ACCEPT = '.pdf,.ofx,.csv,.txt,image/*';
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dmy = (s: string) => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y.slice(2)}`; };
/** Forma de pagamento pela descrição do extrato (a coluna não aceita vazio). */
const guessMethod = (d: string) => {
  const t = d.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/\bPIX\b/.test(t)) return 'Pix';
  if (/BOLETO/.test(t)) return 'Boleto';
  if (/CREDITO|CARTAO/.test(t) && /COMPRA/.test(t)) return 'Cartão de crédito';
  if (/DEBITO|COMPRA/.test(t)) return 'Cartão de débito';
  if (/\bTED\b|\bDOC\b|TRANSF/.test(t)) return 'Transferência';
  if (/SAQUE|DEPOSITO|DINHEIRO/.test(t)) return 'Dinheiro';
  return 'Transferência';
};
const addDays = (s: string, n: number) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/** Lê o arquivo: PDF e foto vão em base64 (foto reduzida); OFX/CSV/TXT vão como texto. */
async function readStatement(file: File): Promise<{ file_base64?: string; mime_type?: string; text?: string }> {
  const name = file.name.toLowerCase();
  if (/\.(ofx|csv|txt)$/.test(name) || file.type === 'text/csv' || file.type === 'text/plain') {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); // OFX de banco costuma vir em latin1
    return { text };
  }
  if (file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      return { file_base64: c.toDataURL('image/jpeg', 0.88).split(',')[1], mime_type: 'image/jpeg' };
    } finally { URL.revokeObjectURL(url); }
  }
  const b64 = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(file); });
  return { file_base64: b64, mime_type: file.type || 'application/pdf' };
}

export default function BankStatementSheet({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: () => void }) {
  const { tenant } = useTenant();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'pick' | 'reading' | 'review'>('pick');
  const [fileName, setFileName] = useState('');
  const [meta, setMeta] = useState<{ period: string | null; bank: string | null }>({ period: null, bank: null });
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [saving, setSaving] = useState(false);

  const reset = () => { setStep('pick'); setRows([]); setFileName(''); setFilter('all'); if (input.current) input.current.value = ''; };
  const close = () => { if (saving) return; reset(); onClose(); };

  /** Marca o que já foi lançado: mesmo tipo, mesmo valor e data até 1 dia de diferença. */
  const markDuplicates = async (txs: StatementTx[]): Promise<Set<number>> => {
    if (!tenant?.id || !txs.length) return new Set();
    const dates = txs.map((t) => t.date).sort();
    const from = addDays(dates[0], -1), to = addDays(dates[dates.length - 1], 1);
    const db = supabase as any;
    const [man, pay, exp] = await Promise.all([
      db.from('manual_entries').select('amount, date').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
      db.from('payments').select('amount, date').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
      db.from('expenses').select('amount, date').eq('tenant_id', tenant.id).gte('date', from).lte('date', to),
    ]);
    const pool: Record<Kind, { amount: number; date: string; used?: boolean }[]> = {
      income: [...(man.data || []), ...(pay.data || [])].map((r: any) => ({ amount: Number(r.amount), date: r.date })),
      expense: (exp.data || []).map((r: any) => ({ amount: Number(r.amount), date: r.date })),
    };
    const dup = new Set<number>();
    txs.forEach((t, i) => {
      const hit = pool[t.kind].find((p) => !p.used && Math.abs(p.amount - t.amount) < 0.01 && [addDays(t.date, -1), t.date, addDays(t.date, 1)].includes(p.date));
      if (hit) { hit.used = true; dup.add(i); }
    });
    return dup;
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error('Arquivo grande demais. Envie até 10 MB, ou um mês por vez.'); return; }
    setFileName(file.name); setStep('reading');
    try {
      const payload = await readStatement(file);
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/parse-bank-statement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ ...payload, file_name: file.name, tenant_id: tenant?.id, income_categories: INCOME_CATEGORIES, expense_categories: EXPENSE_CATEGORIES }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Não foi possível ler o extrato.');
      const txs: StatementTx[] = out.transactions || [];
      const dup = await markDuplicates(txs);
      setMeta({ period: out.period ?? null, bank: out.bank ?? null });
      setRows(txs.map((t, i) => ({ ...t, id: i, dup: dup.has(i), on: !t.skip && !dup.has(i) })));
      setStep('review');
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível ler o extrato.');
      reset();
    }
  };

  const chosen = rows.filter((r) => r.on);
  const totals = useMemo(() => ({
    inc: chosen.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amount, 0),
    exp: chosen.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amount, 0),
  }), [chosen]);
  const shown = rows.filter((r) => filter === 'all' || r.kind === filter);
  const upd = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!chosen.length || !tenant?.id) return;
    setSaving(true);
    const db = supabase as any;
    const { data: { user } } = await supabase.auth.getUser();
    const note = `Importado do extrato${meta.bank ? ` (${meta.bank})` : ''}`;
    const inc = chosen.filter((r) => r.kind === 'income').map((r) => ({
      tenant_id: tenant.id, user_id: user?.id, description: r.description, amount: r.amount, date: r.date, category: r.category, payment_method: guessMethod(r.description), notes: note,
    }));
    const exp = chosen.filter((r) => r.kind === 'expense').map((r) => ({
      tenant_id: tenant.id, user_id: user?.id, description: r.description, amount: r.amount, date: r.date, due_date: r.date, category: r.category, payment_method: guessMethod(r.description), paid: true, paid_date: r.date,
    }));
    const [a, b] = await Promise.all([
      inc.length ? db.from('manual_entries').insert(inc) : { error: null },
      exp.length ? db.from('expenses').insert(exp) : { error: null },
    ]);
    setSaving(false);
    if (a.error || b.error) { toast.error('Parte dos lançamentos não foi salva. Confira o financeiro e tente de novo.'); onImported(); return; }
    toast.success(`${chosen.length} ${chosen.length === 1 ? 'lançamento feito' : 'lançamentos feitos'} a partir do extrato`);
    reset(); onImported(); onClose();
  };

  const subtitle = step === 'review'
    ? [meta.bank, meta.period].filter(Boolean).join(' · ') || fileName
    : 'Mande o extrato e a IA separa entradas e saídas, já com categoria. Você confere antes de lançar.';

  return (
    <Sheet open={open} onClose={close} wide title="Extrato do banco por IA" subtitle={subtitle} icon={<Landmark size={22} />} tone="var(--fc-receivable)"
           footer={step === 'review' ? (
             <div className="flex items-center gap-2">
               <button type="button" onClick={reset} disabled={saving} className="flex h-12 items-center gap-1.5 rounded-2xl px-4 text-[14px] font-bold" style={{ color: 'var(--fc-text-700)' }}>
                 <RotateCcw size={16} /> Outro arquivo
               </button>
               <button type="button" onClick={save} disabled={saving || !chosen.length}
                       className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--fc-primary)' }}>
                 {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                 {chosen.length ? `Lançar ${chosen.length} ${chosen.length === 1 ? 'movimentação' : 'movimentações'}` : 'Marque o que lançar'}
               </button>
             </div>
           ) : undefined}>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      {step === 'pick' && (
        <div className="space-y-3 pb-3">
          <button type="button" onClick={() => input.current?.click()}
                  className="flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed px-4 py-8 text-center transition hover:bg-black/[0.02]" style={{ borderColor: 'var(--fc-line)' }}>
            <span className="grid h-14 w-14 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-receivable) 14%, transparent)', color: 'var(--fc-receivable)' }}><FileUp size={26} /></span>
            <span className="text-[16px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Escolher o extrato</span>
            <span className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>PDF do app do banco, foto da tela, OFX ou CSV · até 10 MB</span>
          </button>
          <ul className="space-y-1.5 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>
            <li>• Entradas viram lançamentos de entrada; saídas viram despesas já pagas.</li>
            <li>• O que já está no FestCore (mesmo valor e data) vem desmarcado, para não lançar duas vezes.</li>
            <li>• Saldo, aplicação automática e transferência entre suas contas também vêm desmarcados.</li>
          </ul>
        </div>
      )}

      {step === 'reading' && (
        <div className="flex flex-col items-center gap-3 py-12 text-center" role="status" aria-live="polite">
          <Loader2 size={32} className="animate-spin" style={{ color: 'var(--fc-primary)' }} />
          <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Lendo o extrato…</p>
          <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{fileName} · pode levar até 1 minuto</p>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-3 pb-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl p-3" style={{ background: 'color-mix(in oklab, var(--fc-income) 9%, transparent)' }}>
              <p className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Entradas marcadas</p>
              <p className="fc-num text-[18px] font-extrabold" style={{ color: 'var(--fc-income)' }}>{brl(totals.inc)}</p>
            </div>
            <div className="rounded-2xl p-3" style={{ background: 'color-mix(in oklab, var(--fc-expense) 9%, transparent)' }}>
              <p className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Saídas marcadas</p>
              <p className="fc-num text-[18px] font-extrabold" style={{ color: 'var(--fc-expense)' }}>{brl(totals.exp)}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5" role="tablist" aria-label="Filtrar movimentações">
            {([['all', `Todas (${rows.length})`], ['income', 'Entradas'], ['expense', 'Saídas']] as const).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                      className="h-9 rounded-full px-3.5 text-[13px] font-bold transition-colors"
                      style={filter === k ? { background: 'var(--fc-text-900)', color: 'var(--fc-surface)' } : { color: 'var(--fc-text-700)', border: '1px solid var(--fc-line)' }}>{l}</button>
            ))}
            <button type="button" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, on: !r.dup && !r.skip })))}
                    className="ml-auto text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>Restaurar</button>
          </div>

          <ul className="divide-y rounded-2xl border" style={{ borderColor: 'var(--fc-line)' }}>
            {shown.map((r) => {
              const tone = r.kind === 'income' ? 'var(--fc-income)' : 'var(--fc-expense)';
              const cats = r.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
              const why = r.dup ? 'Já lançado' : r.skip ? (r.skip_reason || 'Não é receita nem despesa') : null;
              return (
                <li key={r.id} className="flex items-start gap-3 px-3 py-3" style={{ borderColor: 'var(--fc-line)', opacity: r.on ? 1 : 0.62 }}>
                  <button type="button" role="checkbox" aria-checked={r.on} aria-label={`Lançar ${r.description}`} onClick={() => upd(r.id, { on: !r.on })}
                          className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 transition-colors"
                          style={r.on ? { background: 'var(--fc-primary)', borderColor: 'var(--fc-primary)', color: '#fff' } : { borderColor: 'var(--fc-line)' }}>
                    {r.on && <Check size={15} strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }} title={r.description}>{r.description}</p>
                      <span className="fc-num shrink-0 text-[14px] font-extrabold" style={{ color: tone }}>{r.kind === 'income' ? '+' : '−'} {brl(r.amount)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
                      <button type="button" onClick={() => upd(r.id, { kind: r.kind === 'income' ? 'expense' : 'income', category: 'Outros' })}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold" style={{ background: `color-mix(in oklab, ${tone} 12%, transparent)`, color: tone }}
                              title="Trocar entre entrada e saída">
                        {r.kind === 'income' ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}{r.kind === 'income' ? 'Entrada' : 'Saída'}
                      </button>
                      <span>{dmy(r.date)}</span>
                      <select value={r.category} onChange={(e) => upd(r.id, { category: e.target.value })} aria-label="Categoria"
                              className="h-7 max-w-[11rem] rounded-full border bg-transparent px-2 text-[12px] font-semibold" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}>
                        {cats.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      {why && <span className="rounded-full px-2 py-0.5 font-bold" style={{ background: '#FFFAEB', color: '#B54708' }}>{why}</span>}
                    </div>
                  </div>
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-6 text-center text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Nada aqui.</li>}
          </ul>
          <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Confira os valores com o extrato. Pagamentos de clientes com contrato ficam melhor lançados dentro do contrato.</p>
        </div>
      )}
    </Sheet>
  );
}
