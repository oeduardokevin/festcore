// Marketing (Etapa 3C): visão geral (investimento, aquisição, CAC, funil com diagnóstico) e painel de atribuição por campanha.
// Gasto = o que a Meta informou. Cadastros e pagantes = dados do próprio FestCore. Nada é estimado: sem dado, aparece "—" e o motivo.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, Info, Link2, Loader2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useValuesHidden } from '@/components/kit/finora';
import { Button, DeltaBadge, Empty, PeriodPicker, Pill, SectionHead, Select, TONES } from '@/components/hq/ui';
import { brlFmt, fmtDay, intFmt, pct, periodRange, previousRange, type PeriodKey } from '@/lib/hq';
import { diagnose, div, type Mkt, type MktAlert } from '@/lib/hqMarketing';
import { AlertsList } from './MarketingRules';

const db = supabase as any;

const EFFECTIVE: Record<string, string> = { ACTIVE: 'Ativa', PAUSED: 'Pausada', CAMPAIGN_PAUSED: 'Pausada', ADSET_PAUSED: 'Conjunto pausado', ARCHIVED: 'Arquivada', DELETED: 'Excluída', WITH_ISSUES: 'Com problemas' };
export default function MarketingOverview({ mode }: { mode: 'overview' | 'attribution' }) {
  const hidden = useValuesHidden();
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [custom, setCustom] = useState(() => periodRange('30d'));
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const [m, setM] = useState<Mkt | null>(null);
  const [prev, setPrev] = useState<Mkt | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    setErr(null);
    const pr = previousRange(range, period);
    Promise.all([db.rpc('hq_marketing', { p_from: range.from, p_to: range.to }), db.rpc('hq_marketing', { p_from: pr.from, p_to: pr.to })]).then(([a, b]: any[]) => {
      if (!live) return;
      if (a.error) { setErr(a.error.message?.includes('hq_marketing') ? 'O painel de marketing ainda não foi instalado no banco (migration da Etapa 3C).' : a.error.message); return; }
      setM(a.data as Mkt); setPrev(b.error ? null : (b.data as Mkt));
    });
    return () => { live = false; };
  }, [range, period, tick]);

  const money = (v: number | null, cents = true) => (v == null ? '—' : hidden ? 'R$ •••' : brlFmt(v, cents));
  if (err) return <section className="fc-tile"><Empty icon={<AlertTriangle size={22} />} title="Marketing indisponível" text={err} action={<Button variant="dark" onClick={reload}>Tentar de novo</Button>} /></section>;
  if (!m) return <div className="grid h-52 place-items-center"><Loader2 className="animate-spin" style={{ color: 'var(--fc-text-300)' }} /></div>;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <PeriodPicker value={period} onChange={setPeriod} custom={custom} onCustom={setCustom} />
      {mode === 'overview' ? <Overview m={m} prev={prev} money={money} /> : <Attribution m={m} money={money} reload={reload} />}
    </div>
  );
}

function Stat({ label, value, sub, prev, curr, better = 'none', small }: { label: string; value: string; sub?: string; prev?: number | null; curr?: number | null; better?: 'up' | 'down' | 'none'; small?: boolean }) {
  return (
    <div className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)' }}>
      <p className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{label}</p>
      <p className={`fc-num mt-1 font-extrabold leading-tight ${small ? 'text-[16px]' : 'text-[22px] leading-none'}`} style={{ color: 'var(--fc-text-900)' }}>{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
        {prev !== undefined && curr !== undefined && <DeltaBadge curr={curr} prev={prev} better={better} compact />}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

function Overview({ m, prev, money }: { m: Mkt; prev: Mkt | null; money: (v: number | null, cents?: boolean) => string }) {
  const x = m.metricas, p = prev?.metricas;
  const gasto = m.gasto.periodo;
  const cpCad = div(gasto, x.cadastros_com_origem);
  const cac = div(gasto, x.pagantes);
  const cpv = div(gasto, x.visitantes_site);
  const diag = useMemo(() => diagnose(x, gasto), [x, gasto]);
  const maxG = Math.max(1, ...m.dias.map((d) => d.gasto));
  const noSpend = m.gasto.acumulado === 0;
  const [alerts, setAlerts] = useState<MktAlert[]>([]);
  useEffect(() => { db.rpc('hq_marketing_alerts').then((r: any) => { if (!r.error && Array.isArray(r.data)) setAlerts(r.data); }); }, []);

  return (
    <>
      {alerts.length > 0 && <section className="fc-tile grid gap-2"><SectionHead title="Alertas" hint="Veja todos e as regras em Regras e alertas" /><AlertsList alerts={alerts} compact /></section>}
      <section className="fc-tile">
        <SectionHead title="Investimento" hint={noSpend ? 'A Meta ainda não informou gasto.' : `Valores informados pela Meta · dados de ${m.gasto.primeiro_dia ? fmtDay(m.gasto.primeiro_dia) : '—'} a ${m.gasto.ultimo_dia ? fmtDay(m.gasto.ultimo_dia) : '—'}`} />
        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat label="Hoje" value={money(m.gasto.hoje)} />
          <Stat label="Últimos 7 dias" value={money(m.gasto.ult7)} />
          <Stat label="Mês atual" value={money(m.gasto.mes)} />
          <Stat label="Acumulado" value={money(m.gasto.acumulado)} />
        </div>
        {m.dias.length > 1 && (
          <div className="mt-4">
            <p className="mb-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Gasto por dia no período · {money(gasto)}</p>
            <div className="flex h-24 items-end gap-[3px]" role="img" aria-label="Gasto por dia">
              {m.dias.map((d) => (
                <div key={d.dia} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${fmtDay(d.dia)} · ${money(d.gasto)} · ${d.cadastros} contas`}>
                  <div className="w-full rounded-t-[4px]" style={{ height: `${Math.max(d.gasto > 0 ? 4 : 2, (d.gasto / maxG) * 100)}%`, background: d.gasto > 0 ? 'var(--fc-primary)' : 'var(--fc-border)' }} />
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="fc-tile">
        <SectionHead title="Aquisição e custo" hint="Comparado ao período anterior de mesmo tamanho. Cadastros = empresas criadas (depois de confirmar o e-mail); pagantes = primeiro pagamento no período." />
        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat label="Visitantes do site" value={intFmt(x.visitantes_site)} curr={x.visitantes_site} prev={p?.visitantes_site} better="up" />
          <Stat label="Abriram o cadastro" value={intFmt(x.abriram_cadastro)} curr={x.abriram_cadastro} prev={p?.abriram_cadastro} better="up" />
          <Stat label="Contas criadas" value={intFmt(x.cadastros)} curr={x.cadastros} prev={p?.cadastros} better="up" sub={x.cadastros_sem_origem ? `${x.cadastros_sem_origem} sem origem` : undefined} />
          <Stat label="Clientes pagantes" value={intFmt(x.pagantes)} curr={x.pagantes} prev={p?.pagantes} better="up" />
          <Stat label="Custo por visitante" value={money(cpv)} curr={cpv} prev={prev ? div(prev.gasto.periodo, prev.metricas.visitantes_site) : undefined} better="down" sub={cpv == null ? 'sem visitas medidas' : undefined} />
          <Stat label="Custo por conta (anúncios)" value={money(cpCad)} curr={cpCad} prev={prev ? div(prev.gasto.periodo, prev.metricas.cadastros_com_origem) : undefined} better="down" sub={cpCad == null ? 'nenhuma conta veio de anúncio' : undefined} />
          <Stat label="CAC (gasto ÷ pagantes)" value={money(cac)} curr={cac} prev={prev ? div(prev.gasto.periodo, prev.metricas.pagantes) : undefined} better="down" sub={cac == null ? 'ainda sem pagantes' : undefined} />
          <Stat label="MRR novo" value={money(x.mrr_novo, false)} curr={x.mrr_novo} prev={p?.mrr_novo} better="up" sub="dos pagantes do período" />
        </div>
        <p className="mt-3 flex gap-1.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}><Info size={14} className="mt-[1px] shrink-0" />O CAC só aparece quando houver pagante. “Custo por conta (anúncios)” conta só contas cuja origem é um anúncio ligado a uma campanha da Meta.</p>
      </section>

      <section className="fc-tile">
        <SectionHead title="Funil e diagnóstico" hint="Cada passo mostra quantas pessoas chegaram e que fração da etapa anterior avançou." />
        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
          {[
            { l: 'Cliques no link (Meta)', v: x.cliques },
            { l: 'Visitantes do site', v: x.visitantes_site },
            { l: 'Abriram o cadastro', v: x.abriram_cadastro },
            { l: 'Enviaram o cadastro', v: x.enviaram_cadastro },
            { l: 'Pagantes', v: x.pagantes },
          ].map((f, i, a) => (
            <div key={f.l} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)' }}>
              <p className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{f.l}</p>
              <p className="fc-num mt-1 text-[22px] font-extrabold leading-none" style={{ color: 'var(--fc-text-900)' }}>{intFmt(f.v)}</p>
              {i > 0 && <p className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: 'var(--fc-primary)' }}><ArrowDown size={11} />{a[i - 1].v ? pct((f.v / a[i - 1].v) * 100) : '—'}</p>}
            </div>
          ))}
        </div>
        <ul className="mt-4 grid gap-2">
          {diag.map((d) => (
            <li key={d.title} className="rounded-2xl p-3.5 text-[13.5px]" style={{ background: TONES[d.tone].bg, color: TONES[d.tone].fg }}>
              <p className="font-bold">{d.title}</p><p className="mt-0.5">{d.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Clientes que cancelam depois de assinar contam como pagantes aqui; a qualidade de quem assina entra no acompanhamento de cancelamentos da Central.</p>
      </section>
    </>
  );
}

function Attribution({ m, money, reload }: { m: Mkt; money: (v: number | null, cents?: boolean) => string; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const rows = m.campanhas;
  const x = m.metricas;
  const link = async (utm: string, meta: string | null) => {
    setBusy(utm);
    const { error } = await db.rpc('hq_set_utm_map', { p_utm: utm, p_meta: meta });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(meta ? 'Campanha ligada.' : 'Ligação removida.'); reload();
  };

  return (
    <>
      <section className="fc-tile">
        <SectionHead title="Atribuição por campanha" hint="De qual campanha veio cada conta criada e cada cliente pagante." />
        <div className="mt-3 grid gap-2 text-[13.5px] sm:grid-cols-2" style={{ color: 'var(--fc-text-700, var(--fc-text-500))' }}>
          <p className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)' }}><b>Primeiro toque:</b> a primeira origem conhecida do visitante (por exemplo, o anúncio que ele viu primeiro).</p>
          <p className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)' }}><b>Último toque não direto:</b> a última origem que não foi “direto” nem o próprio site, antes de criar a conta.</p>
        </div>
        <p className="mt-3 flex gap-1.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}><Info size={14} className="mt-[1px] shrink-0" /><span>Os números do FestCore (visitas, contas, pagantes) e os que a Meta informa (resultados com a janela de atribuição dela) ficam separados de propósito: costumam diferir. A atribuição ainda precisa ser validada com mais volume.{x.cadastros_sem_origem > 0 && <b> {x.cadastros_sem_origem} conta(s) do período não têm origem registrada.</b>}</span></p>
      </section>

      {rows.length === 0 ? (
        <section className="fc-tile"><Empty icon={<Info size={22} />} title="Nenhuma campanha com dados neste período" text="Quando houver gasto da Meta, visitas com utm_campaign ou contas vindas de anúncio, as campanhas aparecem aqui." /></section>
      ) : rows.map((r) => {
        const cacF = div(r.gasto, r.pag_primeiro), cacL = div(r.gasto, r.pag_ultimo);
        return (
          <section key={r.k} className="fc-tile">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{r.nome}</p>
                <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{r.na_meta ? (r.links ? `Link: utm_campaign=${r.links}` : 'Campanha da Meta sem link de rastreio ligado') : 'Nome do link (utm_campaign) ainda não ligado a uma campanha da Meta'}</p>
              </div>
              {r.na_meta && r.status && <Pill tone={r.status === 'ACTIVE' ? 'good' : 'muted'}>{EFFECTIVE[r.status] ?? r.status}</Pill>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <Stat label="Gasto (Meta)" value={r.na_meta ? money(r.gasto) : '—'} sub={r.na_meta ? undefined : 'sem campanha ligada'} />
              <Stat label="Visitantes" value={intFmt(r.visitantes)} sub={`${intFmt(r.abriram_cadastro)} abriram o cadastro`} />
              <Stat label="Contas criadas" value={`${intFmt(r.cad_primeiro)} · ${intFmt(r.cad_ultimo)}`} sub="1º toque · último toque" />
              <Stat label="Pagantes" value={`${intFmt(r.pag_primeiro)} · ${intFmt(r.pag_ultimo)}`} sub="1º toque · último toque" />
              <Stat small label="CAC" value={!r.na_meta ? '—' : cacF == null && cacL == null ? '—' : `${money(cacF)} · ${money(cacL)}`} sub={!r.na_meta ? 'sem gasto ligado' : cacF == null && cacL == null ? 'ainda sem pagantes' : '1º toque · último toque'} />
              <Stat small label="Custo por conta" value={!r.na_meta ? '—' : `${money(div(r.gasto, r.cad_primeiro))} · ${money(div(r.gasto, r.cad_ultimo))}`} sub={!r.na_meta ? 'sem gasto ligado' : '1º toque · último toque'} />
              <Stat small label="MRR dos pagantes" value={`${money(r.mrr_primeiro, false)} · ${money(r.mrr_ultimo, false)}`} sub="1º toque · último toque" />
              <Stat label="Cliques no link (Meta)" value={intFmt(r.cliques)} sub={`${intFmt(r.impressoes)} impressões`} />
            </div>
            {r.na_meta && (
              <p className="mt-3 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                <b>Resultados informados pela Meta</b> (janela de atribuição da Meta; podem diferir dos números acima): {intFmt(r.meta_leads)} leads · {intFmt(r.meta_cadastros)} cadastros · {intFmt(r.meta_testes)} testes · {intFmt(r.meta_compras)} compras.
              </p>
            )}
            {!r.na_meta && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1">
                  <p className="mb-1 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Ligar a uma campanha da Meta</p>
                  <Select defaultValue="" disabled={busy === r.nome} onChange={(e) => { if (e.target.value) void link(r.nome, e.target.value); }}>
                    <option value="">Escolha a campanha…</option>
                    {m.campanhas_meta.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </div>
              </div>
            )}
            {r.na_meta && r.links && (
              <div className="mt-3">
                {r.links.split(', ').map((u) => (
                  <Button key={u} variant="ghost" disabled={busy === u} onClick={() => void link(u, null)}><Unlink size={15} /> Desligar “{u}”</Button>
                ))}
              </div>
            )}
          </section>
        );
      })}

      <section className="fc-tile">
        <p className="flex gap-1.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}><Link2 size={14} className="mt-[1px] shrink-0" /><span className="min-w-0 break-words">Para o anúncio ser reconhecido sozinho, o link do anúncio pode levar <code>campaign_id={'{{campaign.id}}'}&amp;adset_id={'{{adset.id}}'}&amp;ad_id={'{{ad.id}}'}</code> nos parâmetros de URL da Meta. Sem eles, a ligação é feita pelo nome em <code>utm_campaign</code> (acima).</span></p>
      </section>
    </>
  );
}
