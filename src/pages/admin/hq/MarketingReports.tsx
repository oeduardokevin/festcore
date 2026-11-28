// Marketing → Relatórios (Etapa 3D, parte 2): rotinas diária, semanal e mensal.
// Os números são calculados no servidor sem IA; a IA só escreve a análise e o custo de cada relatório aparece aqui.
// Nada aqui altera anúncio na Meta: sugestões de verba continuam passando pela fila de aprovação.
import { useCallback, useEffect, useState } from 'react';
import { FileText, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button, Empty, Pill, SectionHead } from '@/components/hq/ui';

const db = supabase as any;
type Kind = 'daily' | 'weekly' | 'monthly';
type Report = { id: string; kind: Kind; period_from: string; period_to: string; title: string; body: string; status: 'ok' | 'skipped' | 'error'; reason: string | null; source: 'cron' | 'manual'; model: string | null; cost_usd: number; created_at: string };
const KIND: Record<Kind, { label: string; when: string }> = {
  daily: { label: 'Diária', when: 'todo dia, 07:30' },
  weekly: { label: 'Semanal', when: 'segundas, 07:45' },
  monthly: { label: 'Mensal (reunião)', when: 'dia 1, 08:00' },
};
const dt = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Markdown mínimo e seguro (títulos, listas, aviso); sem HTML vindo do texto. */
export function ReportBody({ text }: { text: string }) {
  return (
    <div className="grid gap-1.5 text-[13.5px] leading-relaxed">
      {text.split('\n').map((l, i) => {
        if (!l.trim()) return <div key={i} className="h-1" />;
        if (l.startsWith('### ')) return <h5 key={i} className="mt-2 text-[12.5px] font-bold uppercase tracking-wide opacity-70">{l.slice(4)}</h5>;
        if (l.startsWith('## ')) return <h4 key={i} className="mt-3 text-[14.5px] font-extrabold">{l.slice(3)}</h4>;
        if (l.startsWith('> ')) return <p key={i} className="rounded-xl px-3 py-2 font-semibold" style={{ background: 'rgba(245,158,11,.14)' }}>{l.slice(2)}</p>;
        if (l.startsWith('- ')) return <p key={i} className="pl-4 -indent-3">• {l.slice(2).replace(/\*\*/g, '')}</p>;
        return <p key={i}>{l.replace(/\*\*/g, '').replace(/^_|_$/g, '')}</p>;
      })}
    </div>
  );
}

export default function MarketingReports({ usdBrl = 5.5 }: { usdBrl?: number }) {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [on, setOn] = useState<Record<Kind, boolean>>({ daily: true, weekly: true, monthly: true });
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([
      db.from('hq_reports').select('*').order('created_at', { ascending: false }).limit(40),
      db.from('hq_settings').select('value').eq('key', 'marketing_routines').maybeSingle(),
    ]);
    if (r.error) { setErr(r.error.message); return; }
    setRows(r.data ?? []);
    if (s.data?.value) setOn((o) => ({ ...o, ...s.data.value }));
    if (r.data?.length && !open) setOpen(r.data.find((x: Report) => x.status === 'ok')?.id ?? null);
  }, [open]);
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (k: Kind) => {
    const next = { ...on, [k]: !on[k] };
    setOn(next);
    const { error } = await db.from('hq_settings').update({ value: next }).eq('key', 'marketing_routines');
    if (error) { setOn(on); toast.error('Não consegui salvar: ' + error.message); } else toast.success(`Rotina ${KIND[k].label.toLowerCase()} ${next[k] ? 'ligada' : 'desligada'}.`);
  };

  const run = async (k: Kind) => {
    setBusy(k);
    const { data, error } = await supabase.functions.invoke('hq-routine', { body: { kind: k } });
    setBusy(null);
    const msg = (data as any)?.error ?? (data as any)?.skipped ?? error?.message;
    if (error || (data as any)?.error) toast.error(msg || 'Não consegui gerar agora.');
    else if ((data as any)?.skipped) toast.info(msg);
    else toast.success('Relatório gerado.');
    await load();
  };

  const monthCost = (rows ?? []).filter((r) => r.created_at.slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((s, r) => s + Number(r.cost_usd || 0), 0);

  return (
    <div className="grid gap-5">
      <section className="fc-tile p-5">
        <SectionHead title="Rotinas automáticas" hint="Os números vêm do banco, sem IA. A IA só escreve a leitura e até 3 sugestões. Ela não mexe em nada na Meta: qualquer mudança de verba vira um pedido para você aprovar." />
        <div className="mt-3 grid gap-2.5 md:grid-cols-3">
          {(Object.keys(KIND) as Kind[]).map((k) => (
            <div key={k} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-surface-2, rgba(0,0,0,.04))' }}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] font-bold">{KIND[k].label}</p>
                <button type="button" role="switch" aria-checked={on[k]} onClick={() => toggle(k)} className="relative h-6 w-11 rounded-full transition" style={{ background: on[k] ? '#16a34a' : 'rgba(120,120,120,.4)' }}>
                  <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all" style={{ left: on[k] ? 22 : 2 }} />
                  <span className="sr-only">{on[k] ? 'Ligada' : 'Desligada'}</span>
                </button>
              </div>
              <p className="mt-0.5 text-[12.5px] opacity-70">{on[k] ? `Roda ${KIND[k].when} (Brasília)` : 'Desligada'}</p>
              <Button variant="ghost" className="mt-2.5 w-full" disabled={busy !== null} onClick={() => run(k)}>
                {busy === k ? <><Loader2 size={15} className="animate-spin" /> Gerando…</> : <><Sparkles size={15} /> Gerar agora</>}
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12.5px] opacity-70">Cada relatório com análise custa centavos e entra no limite diário de IA (Agentes → Custos). Neste mês, relatórios usaram US$ {monthCost.toFixed(4)} (≈ R$ {(monthCost * usdBrl).toFixed(2)}). Sem gasto e sem visitas no período, a IA nem é chamada.</p>
      </section>

      <section className="fc-tile p-5">
        <SectionHead title="Relatórios salvos" />
        {err && <p className="mt-2 text-[13px]" style={{ color: '#dc2626' }}>Não consegui carregar: {err}</p>}
        {!rows && !err && <p className="mt-3 flex items-center gap-2 text-[13px]"><Loader2 size={15} className="animate-spin" /> Carregando…</p>}
        {rows && !rows.length && <Empty icon={<FileText size={22} />} title="Nenhum relatório ainda" text="O primeiro sai na próxima rotina ligada, ou use “Gerar agora”." />}
        <ul className="mt-3 grid gap-2">
          {(rows ?? []).map((r) => (
            <li key={r.id} className="rounded-2xl" style={{ background: 'var(--fc-surface-2, rgba(0,0,0,.04))' }}>
              <button type="button" className="flex w-full flex-wrap items-center gap-2 px-3.5 py-3 text-left" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                <span className="min-w-0 flex-1 text-[14px] font-bold">{r.title}</span>
                <Pill tone={r.status === 'ok' ? 'good' : r.status === 'error' ? 'bad' : 'muted'}>{r.status === 'ok' ? KIND[r.kind].label : r.status === 'skipped' ? 'Sem dados' : 'Erro'}</Pill>
                <span className="text-[12px] opacity-70">{dt(r.created_at)} · {r.source === 'cron' ? 'automático' : 'manual'}{Number(r.cost_usd) > 0 ? ` · US$ ${Number(r.cost_usd).toFixed(4)}` : ''}</span>
              </button>
              {open === r.id && (
                <div className="px-3.5 pb-3.5">
                  {r.reason && <p className="mb-2 rounded-xl px-3 py-2 text-[13px]" style={{ background: 'rgba(245,158,11,.14)' }}>{r.reason}</p>}
                  {r.body ? <ReportBody text={r.body} /> : null}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
