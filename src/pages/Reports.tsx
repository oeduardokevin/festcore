// Relatórios em PDF: Financeiro do mês e Locações futuras (Impulso e Elite) e
// Relatório para o contador (só Elite). Cada cartão mostra uma prévia dos números antes de baixar.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Landmark, Loader2, Lock, Share2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { FeatureGate } from '@/components/FeatureGate';
import { Money } from '@/components/kit/finora';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import {
  accountantPdf, deliverPdf, financePdf, futurePdf, loadAccountant, loadFinance, loadFuture, monthRange,
  type AccountantData, type FinanceData, type FutureData, type TenantForReport,
} from '@/lib/reports';

const pad = (n: number) => String(n).padStart(2, '0');
const ymOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const shiftYm = (ym: string, delta: number) => { const [y, m] = ym.split('-').map(Number); return ymOf(new Date(y, m - 1 + delta, 1)); };
const canShareFiles = () => typeof navigator !== 'undefined' && 'canShare' in navigator && /android|iphone|ipad|mobile/i.test(navigator.userAgent);

function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const current = ymOf(new Date());
  return (
    <div className="flex items-center gap-1 rounded-full border p-1" style={{ borderColor: 'var(--fc-line)', background: 'var(--fc-surface)' }}>
      <button type="button" onClick={() => onChange(shiftYm(value, -1))} aria-label="Mês anterior" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]"><ChevronLeft size={18} /></button>
      <span className="min-w-[140px] flex-1 text-center text-[14px] font-extrabold" style={{ color: 'var(--fc-text-900)' }} aria-live="polite">{monthRange(value).label}</span>
      <button type="button" onClick={() => onChange(shiftYm(value, 1))} disabled={value >= shiftYm(current, 12)} aria-label="Próximo mês" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05] disabled:opacity-30"><ChevronRight size={18} /></button>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl p-3" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)' }}>
      <p className="truncate text-[11.5px] font-bold uppercase tracking-wide" style={{ color: 'var(--fc-text-500)' }}>{label}</p>
      <div className="mt-0.5 truncate text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{children}</div>
    </div>
  );
}

function ReportCard({ icon, tone, title, description, stats, loading, error, onDownload, busy, locked, picker, children, i }: {
  icon: ReactNode; tone: string; title: string; description: string; stats?: ReactNode; loading?: boolean; error?: string | null;
  onDownload: (share: boolean) => void; busy: boolean; locked?: ReactNode; picker?: ReactNode; children?: ReactNode; i: number;
}) {
  return (
    <section className="fc-tile fc-rise flex flex-col gap-4" style={{ ['--i' as string]: i }} aria-label={title}>
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${tone} 13%, transparent)`, color: tone }}>{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{description}</p>
        </div>
      </div>
      {picker}
      {locked ?? (
        <>
          {loading ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[0, 1, 2].map((k) => <div key={k} className="h-[68px] animate-pulse rounded-2xl bg-black/[0.05]" />)}</div>
          ) : error ? (
            <p className="rounded-2xl p-3 text-[13px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-expense) 9%, transparent)', color: 'var(--fc-expense)' }}>{error}</p>
          ) : stats}
          {children}
          <div className="mt-auto flex gap-2">
            <button type="button" onClick={() => onDownload(false)} disabled={busy || loading || !!error}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white disabled:opacity-50"
                    style={{ background: 'var(--fc-text-900)' }}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />} {busy ? 'Gerando PDF…' : 'Baixar PDF'}
            </button>
            {canShareFiles() && (
              <button type="button" onClick={() => onDownload(true)} disabled={busy || loading || !!error} aria-label={`Compartilhar ${title}`}
                      className="grid h-12 w-12 place-items-center rounded-2xl border disabled:opacity-50" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}>
                <Share2 size={18} />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function useReport<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    run().then((d) => { if (alive) setData(d); }).catch((e) => { if (alive) setError(e?.message || 'Não foi possível carregar.'); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [run]);
  return { data, loading, error };
}

export default function Reports() {
  const { tenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const navigate = useNavigate();
  const [finYm, setFinYm] = useState(ymOf(new Date()));
  const [accYm, setAccYm] = useState(ymOf(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)));
  const [busy, setBusy] = useState<string | null>(null);
  const hasAccountant = canAccess('report_accountant');
  const tid = tenant?.id;

  const rt = useMemo<TenantForReport | null>(() => tenant ? ({ id: tenant.id, name: tenant.name, cnpj: (tenant as any).cnpj, logo_url: tenant.logo_url, settings: (tenant as any).settings }) : null, [tenant]);

  const fin = useReport<FinanceData | null>(() => (tid ? loadFinance(tid, finYm) : Promise.resolve(null)), [tid, finYm]);
  const fut = useReport<FutureData | null>(() => (tid ? loadFuture(tid) : Promise.resolve(null)), [tid]);
  const acc = useReport<AccountantData | null>(() => (tid && hasAccountant ? loadAccountant(tid, accYm) : Promise.resolve(null)), [tid, accYm, hasAccountant]);

  const run = async (key: string, make: () => Promise<{ blob: Blob; fileName: string }>, share: boolean) => {
    setBusy(key);
    try {
      const file = await make();
      const how = await deliverPdf(file, share);
      if (how === 'downloaded') toast.success('PDF baixado');
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível gerar o PDF agora.');
    } finally { setBusy(null); }
  };

  return (
    <FeatureGate feature="tab_reports">
      <div className="min-w-0 space-y-4">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Relatórios</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Confira os números e baixe o PDF pronto para guardar, imprimir ou mandar pelo WhatsApp.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <ReportCard i={0} icon={<Wallet size={22} />} tone="var(--fc-income)" title="Financeiro do mês"
                      description="Entradas, despesas por categoria e saldo do mês escolhido."
                      picker={<MonthPicker value={finYm} onChange={setFinYm} />}
                      loading={fin.loading} error={fin.error} busy={busy === 'fin'}
                      onDownload={(s) => rt && run('fin', () => financePdf(rt, finYm, fin.data || undefined), s)}
                      stats={fin.data && (
                        <div className="grid grid-cols-2 gap-2">
                          <Stat label="Entradas"><Money value={fin.data.totalEntradas} tone="income" /></Stat>
                          <Stat label="Despesas pagas"><Money value={fin.data.totalPagas} tone="expense" /></Stat>
                          <div className="col-span-2"><Stat label="Saldo do mês"><Money value={fin.data.saldo} tone="auto" /></Stat></div>
                        </div>
                      )}>
            {fin.data && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{fin.data.entradas.length} {fin.data.entradas.length === 1 ? 'entrada' : 'entradas'} e {fin.data.despesas.length} {fin.data.despesas.length === 1 ? 'despesa' : 'despesas'} no mês.</p>}
          </ReportCard>

          <ReportCard i={1} icon={<CalendarRange size={22} />} tone="var(--fc-contract)" title="Locações futuras"
                      description="Todas as datas já reservadas a partir de hoje, com o que já foi pago e o que falta."
                      loading={fut.loading} error={fut.error} busy={busy === 'fut'}
                      onDownload={(s) => rt && run('fut', () => futurePdf(rt, fut.data || undefined), s)}
                      stats={fut.data && (
                        <div className="grid grid-cols-2 gap-2">
                          <Stat label="Reservas">{fut.data.rows.length}</Stat>
                          <Stat label="Valor total"><Money value={fut.data.total} /></Stat>
                          <Stat label="Já recebido"><Money value={fut.data.paid} tone="income" /></Stat>
                          <Stat label="Falta receber"><Money value={fut.data.due} tone="expense" /></Stat>
                        </div>
                      )}>
            {fut.data && fut.data.rows[0] && (
              <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                Próxima: {new Date(fut.data.rows[0].date + 'T12:00:00').toLocaleDateString('pt-BR')} · {fut.data.rows[0].client}
              </p>
            )}
          </ReportCard>

          <ReportCard i={2} icon={<Landmark size={22} />} tone="var(--fc-receivable)" title="Relatório para o contador"
                      description="Recebido no mês (caixa), festas do mês (competência), clientes com CPF e despesas — o que a contabilidade pede."
                      picker={hasAccountant ? <MonthPicker value={accYm} onChange={setAccYm} /> : undefined}
                      loading={acc.loading} error={acc.error} busy={busy === 'acc'}
                      onDownload={(s) => rt && run('acc', () => accountantPdf(rt, accYm, acc.data || undefined), s)}
                      locked={hasAccountant ? undefined : (
                        <div className="mt-auto rounded-2xl p-4 text-center" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)' }}>
                          <Lock size={20} className="mx-auto mb-2" style={{ color: 'var(--fc-text-500)' }} />
                          <p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Disponível no plano Elite</p>
                          <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>O relatório mensal pronto para mandar ao contador, com os dois regimes de receita.</p>
                          <button type="button" onClick={() => navigate(`/${tenant?.slug}/settings?tab=plan`)}
                                  className="mt-3 h-11 rounded-full px-5 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}>Conhecer o Elite</button>
                        </div>
                      )}
                      stats={acc.data && (
                        <div className="grid grid-cols-2 gap-2">
                          <Stat label="Recebido (caixa)"><Money value={acc.data.caixa} tone="income" /></Stat>
                          <Stat label="Festas (competência)"><Money value={acc.data.competencia} /></Stat>
                          <Stat label="Outras entradas"><Money value={acc.data.outrasTotal} /></Stat>
                          <Stat label="Despesas pagas"><Money value={acc.data.despesasTotal} tone="expense" /></Stat>
                        </div>
                      )}>
            {acc.data && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{acc.data.festas.length} {acc.data.festas.length === 1 ? 'festa' : 'festas'} e {acc.data.recebimentos.length} {acc.data.recebimentos.length === 1 ? 'recebimento' : 'recebimentos'} no mês.</p>}
          </ReportCard>
        </div>

        <p className="flex items-center gap-2 px-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
          <FileSpreadsheet size={14} /> Os PDFs saem com a logo e a cor do seu espaço. O CNPJ entra no rodapé quando está preenchido em Configurações → Seu espaço.
        </p>
      </div>
    </FeatureGate>
  );
}
