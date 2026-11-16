// Configurações → Backup dos dados: cópia automática todo dia (guardada por 30 dias), cópia na hora
// e download em planilha (Excel) ou arquivo completo (JSON). Só o dono e administradores veem.
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CloudDownload, DatabaseBackup, FileJson, FileSpreadsheet, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

interface BackupRow { id: string; kind: 'auto' | 'manual'; created_at: string; counts: Record<string, number>; size_bytes: number }

const fmtDate = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const slugDate = (iso: string) => iso.slice(0, 16).replace('T', '_').replace(':', 'h');

// Abas da planilha: nome amigável → chave do backup
const SHEETS: [string, string][] = [
  ['Clientes', 'clientes'], ['Contratos', 'contratos'], ['Pagamentos', 'pagamentos'], ['Entradas avulsas', 'entradas_avulsas'],
  ['Despesas', 'despesas'], ['Visitas', 'visitas'], ['Orçamentos', 'orcamentos'], ['Bloqueios', 'bloqueios'], ['Funcionários', 'funcionarios'],
];

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
}

export default function BackupTab() {
  const { tenant } = useTenant();
  const [rows, setRows] = useState<BackupRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  const load = useCallback(async () => {
    if (!tenant?.id) return;
    const { data, error } = await (supabase as any).rpc('backups_list', { p_tenant: tenant.id });
    if (error) { setRows([]); return; }
    setRows((data as BackupRow[]) || []);
  }, [tenant?.id]);
  useEffect(() => { load(); }, [load]);

  const fetchData = async (id: string) => {
    const { data, error } = await (supabase as any).rpc('backup_download', { p_id: id });
    if (error || !data) throw new Error('Não foi possível abrir essa cópia.');
    return data as Record<string, any>;
  };

  const asJson = async (r: BackupRow) => {
    setBusy(`${r.id}-json`);
    try {
      const data = await fetchData(r.id);
      download(`backup-${tenant?.slug || 'festcore'}-${slugDate(r.created_at)}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    } catch (e: any) { toast.error(e.message); }
    setBusy(null);
  };

  const asExcel = async (r: BackupRow) => {
    setBusy(`${r.id}-xlsx`);
    try {
      const [data, XLSX] = await Promise.all([fetchData(r.id), import('xlsx')]);
      const wb = XLSX.utils.book_new();
      for (const [label, key] of SHEETS) {
        const list = Array.isArray(data[key]) ? data[key] : [];
        const rowsFlat = list.map((o: Record<string, unknown>) =>
          Object.fromEntries(Object.entries(o).filter(([k]) => !['tenant_id', 'user_id'].includes(k)).map(([k, v]) => [k, v !== null && typeof v === 'object' ? JSON.stringify(v) : v])));
        XLSX.utils.book_append_sheet(wb, rowsFlat.length ? XLSX.utils.json_to_sheet(rowsFlat) : XLSX.utils.aoa_to_sheet([['Sem registros']]), label.slice(0, 31));
      }
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      download(`backup-${tenant?.slug || 'festcore'}-${slugDate(r.created_at)}.xlsx`, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } catch (e: any) { toast.error(e.message || 'Não foi possível gerar a planilha.'); }
    setBusy(null);
  };

  const backupNow = async () => {
    if (!tenant?.id) return;
    setBusy('now');
    const { error } = await (supabase as any).rpc('backup_now', { p_tenant: tenant.id });
    setBusy(null);
    if (error) {
      if (/dono|administrador/i.test(error.message)) setDenied(true);
      toast.error(error.message.replace(/^.*?:\s/, '') || 'Não foi possível fazer a cópia agora.');
      return;
    }
    toast.success('Cópia feita! Já dá para baixar.');
    load();
  };

  const last = rows?.[0];
  return (
    <div className="space-y-4">
      <section className="fc-tile fc-rise">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-income) 12%, transparent)', color: 'var(--fc-income)' }}><ShieldCheck size={22} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Seus dados estão guardados</h2>
            <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
              Todo dia de madrugada o FestCore faz uma cópia de tudo: clientes, contratos, pagamentos, despesas, visitas e orçamentos. As cópias ficam guardadas por 30 dias. Você pode baixar quando quiser, em planilha ou arquivo completo.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
          <p className="flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[13.5px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)', color: 'var(--fc-text-700)' }}>
            {last ? <><CheckCircle2 size={16} style={{ color: 'var(--fc-income)' }} /> Última cópia: {fmtDate(last.created_at)}</> : rows ? 'A primeira cópia automática sai nesta madrugada.' : 'Carregando…'}
          </p>
          <button type="button" onClick={backupNow} disabled={busy === 'now' || denied}
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[14.5px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--fc-text-900)' }}>
            {busy === 'now' ? <Loader2 size={16} className="animate-spin" /> : <DatabaseBackup size={16} />} Fazer uma cópia agora
          </button>
        </div>
        {denied && <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Só o dono do espaço ou um administrador pode fazer e baixar cópias.</p>}
      </section>

      <section className="fc-tile fc-rise" style={{ ['--i' as string]: 1 }}>
        <h3 className="mb-2 text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Cópias guardadas</h3>
        {!rows ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-black/[0.05]" />)}</div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma cópia ainda. Toque em "Fazer uma cópia agora" para ter a primeira.</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'var(--fc-line)' }}>
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3" style={{ borderColor: 'var(--fc-line)' }}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)' }}><CloudDownload size={18} /></span>
                <span className="min-w-0 flex-1 basis-[calc(100%-56px)] sm:basis-auto">
                  <span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{fmtDate(r.created_at)} <span className="ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 6%, transparent)', color: 'var(--fc-text-500)' }}>{r.kind === 'auto' ? 'Automática' : 'Feita por você'}</span></span>
                  <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                    {r.counts?.clientes ?? 0} clientes · {r.counts?.contratos ?? 0} contratos · {r.counts?.pagamentos ?? 0} pagamentos · {fmtSize(r.size_bytes)}
                  </span>
                </span>
                <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                  <button type="button" onClick={() => asExcel(r)} disabled={!!busy} className="fc-chip-btn !min-h-11 justify-center disabled:opacity-50" aria-label={`Baixar planilha da cópia de ${fmtDate(r.created_at)}`}>
                    {busy === `${r.id}-xlsx` ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} style={{ color: '#12B76A' }} />} Planilha
                  </button>
                  <button type="button" onClick={() => asJson(r)} disabled={!!busy} className="fc-chip-btn !min-h-11 justify-center disabled:opacity-50" aria-label={`Baixar arquivo completo da cópia de ${fmtDate(r.created_at)}`}>
                    {busy === `${r.id}-json` ? <Loader2 size={15} className="animate-spin" /> : <FileJson size={15} />} Completo
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>A planilha abre no Excel ou no Google Planilhas. O arquivo completo guarda tudo, inclusive assinaturas e documentos (os PDFs continuam guardados no sistema).</p>
      </section>
    </div>
  );
}
