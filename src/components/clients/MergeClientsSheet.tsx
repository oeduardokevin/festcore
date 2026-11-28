// Clientes repetidos: lista os cadastros com o mesmo nome e junta em um só (contratos, visitas e
// orçamentos passam para o cadastro que fica; dados vazios são completados com os do outro).
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, GitMerge, Loader2, Repeat } from 'lucide-react';
import { toast } from 'sonner';
import { Sheet } from '@/components/kit/Sheet';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

interface Pair { keep_id: string; keep_name: string; drop_id: string; drop_name: string; reason: string }
interface Info { id: string; name: string; cpf: string; phone: string; created_at: string; n: number }

export default function MergeClientsSheet({ open, onClose, onMerged }: { open: boolean; onClose: () => void; onMerged: () => void }) {
  const { tenant } = useTenant();
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [swap, setSwap] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tenant?.id) return;
    const { data } = await (supabase as any).rpc('client_duplicates', { p_tenant: tenant.id });
    const list = (data as Pair[]) || [];
    setPairs(list);
    const ids = [...new Set(list.flatMap((p) => [p.keep_id, p.drop_id]))];
    if (!ids.length) { setInfo({}); return; }
    const [{ data: cl }, { data: ct }] = await Promise.all([
      supabase.from('clients').select('id, name, cpf, phone, created_at').in('id', ids),
      supabase.from('contracts').select('client_id').in('client_id', ids),
    ]);
    const counts: Record<string, number> = {};
    (ct || []).forEach((r: any) => { counts[r.client_id] = (counts[r.client_id] || 0) + 1; });
    setInfo(Object.fromEntries((cl || []).map((c: any) => [c.id, { ...c, n: counts[c.id] || 0 }])));
  }, [tenant?.id]);
  useEffect(() => { if (open) load(); }, [open, load]);

  const merge = async (p: Pair) => {
    const s = swap[p.drop_id + p.keep_id];
    const keep = s ? p.drop_id : p.keep_id, drop = s ? p.keep_id : p.drop_id;
    setBusy(p.drop_id + p.keep_id);
    const { data, error } = await (supabase as any).rpc('merge_clients', { p_keep: keep, p_drop: drop });
    setBusy(null);
    if (error) { toast.error(error.message || 'Não foi possível juntar agora.'); return; }
    const r = data as { contracts: number; visits: number; budgets: number };
    toast.success(`Cadastros juntados${r?.contracts ? ` · ${r.contracts} contrato(s) movido(s)` : ''}`);
    onMerged();
    load();
  };

  const card = (c: Info | undefined, label: string, tone: string) => (
    <div className="min-w-0 flex-1 rounded-2xl border p-3" style={{ borderColor: 'var(--fc-line)' }}>
      <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: tone }}>{label}</p>
      <p className="truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{c?.name || '—'}</p>
      <p className="truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{[c?.phone, c?.cpf].filter(Boolean).join(' · ') || 'Sem telefone e CPF'}</p>
      <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{c ? `${c.n} contrato(s) · desde ${new Date(c.created_at).toLocaleDateString('pt-BR')}` : ''}</p>
    </div>
  );

  return (
    <Sheet open={open} onClose={onClose} icon={<GitMerge size={22} />} tone="var(--fc-receivable)" title="Clientes repetidos" subtitle="Junte os cadastros da mesma pessoa. Nada se perde: contratos, visitas e orçamentos vão para o cadastro que fica.">
      {!pairs ? (
        <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-black/[0.05]" />)}</div>
      ) : pairs.length === 0 ? (
        <p className="py-8 text-center text-[14px] font-semibold" style={{ color: 'var(--fc-income)' }}>Nenhum cadastro repetido. Tudo certo! ✨</p>
      ) : (
        <ul className="space-y-3">
          {pairs.map((p) => {
            const key = p.drop_id + p.keep_id;
            const s = swap[key];
            const keepI = info[s ? p.drop_id : p.keep_id], dropI = info[s ? p.keep_id : p.drop_id];
            return (
              <li key={key} className="rounded-[20px] border p-3" style={{ borderColor: 'var(--fc-line)' }}>
                <div className="flex items-stretch gap-2">
                  {card(dropI, 'Sai', 'var(--fc-expense)')}
                  <span className="grid shrink-0 place-items-center" style={{ color: 'var(--fc-text-300)' }}><ArrowRight size={18} /></span>
                  {card(keepI, 'Fica', 'var(--fc-income)')}
                </div>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => setSwap((x) => ({ ...x, [key]: !x[key] }))} className="fc-chip-btn !min-h-11"><Repeat size={15} /> Inverter</button>
                  <button type="button" onClick={() => merge(p)} disabled={!!busy}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--fc-text-900)' }}>
                    {busy === key ? <Loader2 size={15} className="animate-spin" /> : <GitMerge size={15} />} Juntar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
