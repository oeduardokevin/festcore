// Métricas do site de reservas (Elite): visitas, funil até a visita agendada, origem, aparelhos
// e links prontos para divulgar com a origem marcada. Medição própria e anônima (src/lib/track.ts).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Activity, CalendarCheck, CalendarHeart, Check, Copy, Eye, Link2, Loader2, MessageCircle, Radio, Smartphone, TrendingUp, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { FeatureGate } from '@/components/FeatureGate';
import { PillTabs } from '@/components/kit/finora';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { publicBase } from '@/lib/hosts';

type Period = 'hoje' | '7d' | '30d' | '90d';
type Metrics = {
  kpis: {
    visitantes: number; visitas: number; viram_datas: number; escolheram_data: number; viram_fotos: number; abriram_visita: number;
    agendaram_visita: number; cliques_whatsapp: number; pessoas_whatsapp: number; clicaram_reservar: number; orcamentos_abertos: number; contratos_assinados: number;
  };
  canais: { canal: string; visitas: number; visitantes: number; contatos: number; campanhas: { nome: string; visitas: number }[] }[];
  dias: { dia: string; visitantes: number; contatos: number }[];
  aparelhos: { aparelho: string; visitas: number }[];
  no_app: { app: string; visitas: number }[];
  paginas: { pagina: string; visitantes: number }[];
  datas_procuradas: { mes: string; vezes: number }[];
};

const n = (v?: number) => (v ?? 0).toLocaleString('pt-BR');
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const PAGE_LABEL: Record<string, string> = { datas: 'Datas livres', 'agendar-visita': 'Agendar visita', orcamento: 'Orçamento', contrato: 'Contrato', privacidade: 'Privacidade' };

function rangeOf(p: Period) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (p !== 'hoje') start.setDate(start.getDate() - (p === '7d' ? 6 : p === '30d' ? 29 : 89));
  return { from: start, to: new Date(now.getTime() + 60_000), days: p === 'hoje' ? 1 : p === '7d' ? 7 : p === '30d' ? 30 : 90 };
}

function Card({ icon, title, subtitle, children, className = '', i = 0 }: { icon: ReactNode; title: string; subtitle?: string; children: ReactNode; className?: string; i?: number }) {
  return (
    <section className={`fc-tile fc-rise min-w-0 ${className}`} style={{ ['--i' as string]: i }} aria-label={title}>
      <div className="mb-3 flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}>{icon}</span>
        <div className="min-w-0">
          <h2 className="text-[15.5px] font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
          {subtitle && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Kpi({ icon, label, value, hint, tone, i }: { icon: ReactNode; label: string; value: string; hint?: string; tone?: string; i: number }) {
  return (
    <div className="fc-tile fc-rise min-w-0" style={{ ['--i' as string]: i }}>
      <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{icon}<span className="truncate">{label}</span></div>
      <div className="text-[26px] font-extrabold fc-num" style={{ color: tone || 'var(--fc-text-900)' }}>{value}</div>
      {hint && <div className="truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</div>}
    </div>
  );
}

function Bar({ value, max, color = 'var(--fc-primary)' }: { value: number; max: number; color?: string }) {
  const w = max > 0 ? Math.max(value > 0 ? 3 : 0, (value / max) * 100) : 0;
  return <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 7%, transparent)' }}><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${w}%`, background: color }} /></div>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{children}</p>;
}

function DaysChart({ dias, from, days }: { dias: Metrics['dias']; from: Date; days: number }) {
  const series = useMemo(() => {
    const map = new Map(dias.map((d) => [d.dia, d]));
    return Array.from({ length: days }, (_, k) => {
      const d = new Date(from); d.setDate(d.getDate() + k);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { key, label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), v: map.get(key)?.visitantes ?? 0, c: map.get(key)?.contatos ?? 0 };
    });
  }, [dias, from, days]);
  const max = Math.max(1, ...series.map((s) => s.v));
  return (
    <div>
      <div className="flex h-40 items-end gap-[2px]" role="img" aria-label="Visitantes por dia">
        {series.map((s) => (
          <div key={s.key} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${s.label}: ${s.v} visitante(s)${s.c ? `, ${s.c} contato(s)` : ''}`}>
            <div className="w-full rounded-t-[4px] transition-[height] duration-500" style={{ height: `${(s.v / max) * 100}%`, minHeight: s.v ? 3 : 0, background: s.c ? 'var(--fc-income)' : 'color-mix(in oklab, var(--fc-primary) 70%, transparent)' }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px]" style={{ color: 'var(--fc-text-300)' }}>
        <span>{series[0]?.label}</span>{series.length > 2 && <span>{series[Math.floor(series.length / 2)]?.label}</span>}<span>{series[series.length - 1]?.label}</span>
      </div>
      <p className="mt-2 flex items-center gap-3 text-[11.5px]" style={{ color: 'var(--fc-text-500)' }}>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: 'color-mix(in oklab, var(--fc-primary) 70%, transparent)' }} />Visitantes</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--fc-income)' }} />Dia com contato (visita ou WhatsApp)</span>
      </p>
    </div>
  );
}

function CopyLink({ label, url, hint }: { label: string; url: string; hint: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setOk(true); toast.success('Link copiado'); setTimeout(() => setOk(false), 1800); } catch { toast.error('Não deu para copiar'); }
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl p-2.5" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 3.5%, transparent)' }}>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{label}</p>
        <p className="truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Copiar link: ${label}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border" style={{ borderColor: 'var(--fc-line)', color: ok ? 'var(--fc-income)' : 'var(--fc-text-700)' }}>
        {ok ? <Check size={17} /> : <Copy size={17} />}
      </button>
    </div>
  );
}

export default function SiteMetrics() {
  const { tenant } = useTenant();
  const [period, setPeriod] = useState<Period>('30d');
  const [data, setData] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const r = useMemo(() => rangeOf(period), [period]);

  useEffect(() => {
    if (!tenant?.id) return;
    let alive = true;
    setLoading(true); setError(false);
    (supabase as any).rpc('site_metrics', { p_tenant: tenant.id, p_from: r.from.toISOString(), p_to: r.to.toISOString() })
      .then(({ data: d, error: e }: { data: Metrics | null; error: unknown }) => { if (!alive) return; if (e) setError(true); else setData(d); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tenant?.id, r]);

  const k = data?.kpis;
  const base = tenant?.slug ? publicBase(tenant.slug) : '';
  const funnel = k ? [
    { label: 'Entraram no site', v: k.visitantes },
    { label: 'Viram as datas livres', v: k.viram_datas },
    { label: 'Escolheram uma data', v: k.escolheram_data },
    { label: 'Abriram o agendamento de visita', v: k.abriram_visita },
    { label: 'Agendaram a visita', v: k.agendaram_visita },
  ] : [];
  const maxCanal = Math.max(1, ...(data?.canais || []).map((c) => c.visitas));
  const totalAparelhos = (data?.aparelhos || []).reduce((s, a) => s + a.visitas, 0);
  const maxMes = Math.max(1, ...(data?.datas_procuradas || []).map((m) => m.vezes));

  return (
    <FeatureGate feature="site_metrics">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>
              Métricas do site {loading && data && <Loader2 size={18} className="animate-spin" style={{ color: 'var(--fc-text-300)' }} />}
            </h1>
            <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Quantas pessoas entram no seu site, de onde vêm e até onde chegam. Visitas suas (logado) não contam.</p>
          </div>
          <PillTabs<Period> value={period} onChange={setPeriod} options={[{ value: 'hoje', label: 'Hoje' }, { value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' }, { value: '90d', label: '90 dias' }]} />
        </div>

        {error ? (
          <div className="fc-tile"><Empty>Não foi possível carregar as métricas agora. Tente de novo em instantes.</Empty></div>
        ) : loading && !data ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[104px] animate-pulse rounded-[22px] bg-black/[0.05]" />)}</div>
        ) : k && (
          <>
            {k.visitantes === 0 && (
              <div className="fc-tile flex items-start gap-3" style={{ background: 'color-mix(in oklab, var(--fc-primary) 7%, var(--fc-surface))' }}>
                <Activity size={20} style={{ color: 'var(--fc-primary)' }} />
                <p className="text-[13.5px]" style={{ color: 'var(--fc-text-700)' }}>Ainda não há visitas neste período. Divulgue os links abaixo (bio do Instagram, status do WhatsApp) para começar a ver de onde vêm os seus clientes.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi i={0} icon={<Users size={14} />} label="Visitantes" value={n(k.visitantes)} hint={`${n(k.visitas)} ${k.visitas === 1 ? 'visita' : 'visitas'}`} />
              <Kpi i={1} icon={<Eye size={14} />} label="Viram as datas" value={n(k.viram_datas)} hint={`${pct(k.viram_datas, k.visitantes)}% dos visitantes`} />
              <Kpi i={2} icon={<CalendarHeart size={14} />} label="Escolheram uma data" value={n(k.escolheram_data)} hint={`${pct(k.escolheram_data, k.visitantes)}% dos visitantes`} />
              <Kpi i={3} icon={<CalendarCheck size={14} />} label="Visitas agendadas" value={n(k.agendaram_visita)} tone="var(--fc-income)" hint={`${pct(k.agendaram_visita, k.visitantes)}% dos visitantes`} />
              <Kpi i={4} icon={<MessageCircle size={14} />} label="Cliques no WhatsApp" value={n(k.cliques_whatsapp)} hint={`${n(k.pessoas_whatsapp)} ${k.pessoas_whatsapp === 1 ? 'pessoa' : 'pessoas'}`} />
              <Kpi i={5} icon={<TrendingUp size={14} />} label="Orçamentos abertos" value={n(k.orcamentos_abertos)} hint="clientes que abriram o link" />
              <Kpi i={6} icon={<Check size={14} />} label="Contratos assinados" value={n(k.contratos_assinados)} hint="pelo link do contrato" />
              <Kpi i={7} icon={<Smartphone size={14} />} label="Pelo celular" value={`${pct((data?.aparelhos || []).find((a) => a.aparelho === 'celular')?.visitas || 0, totalAparelhos)}%`} hint="das visitas" />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card i={1} icon={<TrendingUp size={17} />} title="Funil do site" subtitle="Pessoas em cada passo — quem voltou várias vezes conta uma.">
                <div className="space-y-3">
                  {funnel.map((f, idx) => (
                    <div key={f.label}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-semibold" style={{ color: 'var(--fc-text-700)' }}>{f.label}</span>
                        <span className="font-extrabold fc-num" style={{ color: 'var(--fc-text-900)' }}>{n(f.v)} {idx > 0 && <span className="text-[11.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>· {pct(f.v, funnel[0].v)}%</span>}</span>
                      </div>
                      <Bar value={f.v} max={funnel[0].v} color={idx === funnel.length - 1 ? 'var(--fc-income)' : 'var(--fc-primary)'} />
                    </div>
                  ))}
                </div>
              </Card>

              <Card i={2} icon={<Users size={17} />} title="Visitantes por dia" subtitle="Pessoas diferentes que entraram no site em cada dia.">
                <DaysChart dias={data!.dias} from={r.from} days={r.days} />
              </Card>

              <Card i={3} icon={<Radio size={17} />} title="De onde vêm os visitantes" subtitle="Origem de cada visita e quantos chamaram (visita ou WhatsApp).">
                {data!.canais.length ? (
                  <div className="space-y-3">
                    {data!.canais.map((c) => (
                      <div key={c.canal}>
                        <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                          <span className="font-bold" style={{ color: 'var(--fc-text-900)' }}>{c.canal}</span>
                          <span className="fc-num" style={{ color: 'var(--fc-text-500)' }}><b style={{ color: 'var(--fc-text-900)' }}>{n(c.visitas)}</b> visitas · {n(c.contatos)} contatos</span>
                        </div>
                        <Bar value={c.visitas} max={maxCanal} />
                        {c.campanhas.length > 0 && <p className="mt-1 truncate text-[11.5px]" style={{ color: 'var(--fc-text-500)' }}>{c.campanhas.slice(0, 4).map((x) => `${x.nome} (${x.visitas})`).join(' · ')}</p>}
                      </div>
                    ))}
                  </div>
                ) : <Empty>Sem visitas no período.</Empty>}
              </Card>

              <Card i={4} icon={<Smartphone size={17} />} title="Aparelhos e páginas" subtitle="Por onde as pessoas abrem o site e o que mais veem.">
                {totalAparelhos ? (
                  <div className="space-y-4">
                    <div className="flex h-3 w-full overflow-hidden rounded-full">
                      {data!.aparelhos.map((a, idx) => <div key={a.aparelho} style={{ width: `${pct(a.visitas, totalAparelhos)}%`, background: ['var(--fc-primary)', 'var(--fc-receivable)', 'var(--fc-contract)', 'var(--fc-text-300)'][idx % 4] }} title={`${a.aparelho}: ${a.visitas}`} />)}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]" style={{ color: 'var(--fc-text-700)' }}>
                      {data!.aparelhos.map((a, idx) => <span key={a.aparelho} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: ['var(--fc-primary)', 'var(--fc-receivable)', 'var(--fc-contract)', 'var(--fc-text-300)'][idx % 4] }} />{a.aparelho} · {pct(a.visitas, totalAparelhos)}%</span>)}
                    </div>
                    {data!.no_app.length > 0 && <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Abertas dentro de apps: {data!.no_app.map((a) => `${a.app} (${a.visitas})`).join(' · ')}</p>}
                    {data!.paginas.length > 0 && (
                      <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--fc-line)' }}>
                        {data!.paginas.map((p) => (
                          <div key={p.pagina} className="flex justify-between text-[13px]"><span style={{ color: 'var(--fc-text-700)' }}>{PAGE_LABEL[p.pagina] || p.pagina}</span><b className="fc-num" style={{ color: 'var(--fc-text-900)' }}>{n(p.visitantes)}</b></div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : <Empty>Sem visitas no período.</Empty>}
              </Card>

              <Card i={5} icon={<CalendarHeart size={17} />} title="Meses mais procurados" subtitle="Para quais meses as pessoas tocaram em datas no calendário.">
                {data!.datas_procuradas.length ? (
                  <div className="space-y-2.5">
                    {data!.datas_procuradas.map((m) => {
                      const [y, mo] = m.mes.split('-').map(Number);
                      return (
                        <div key={m.mes}>
                          <div className="mb-1 flex justify-between text-[13px]"><span className="font-semibold" style={{ color: 'var(--fc-text-700)' }}>{new Date(y, mo - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())}</span><b className="fc-num">{n(m.vezes)}</b></div>
                          <Bar value={m.vezes} max={maxMes} color="var(--fc-contract)" />
                        </div>
                      );
                    })}
                  </div>
                ) : <Empty>Ninguém escolheu data no período.</Empty>}
              </Card>

              <Card i={6} icon={<Link2 size={17} />} title="Links para divulgar" subtitle="Use estes links para saber de onde veio cada pessoa.">
                {base ? (
                  <div className="space-y-2">
                    <CopyLink label="Bio do Instagram" url={`${base}?utm_source=instagram&utm_medium=bio`} hint="Aparece como Instagram › bio" />
                    <CopyLink label="Stories do Instagram" url={`${base}?utm_source=instagram&utm_medium=stories`} hint="Para o adesivo de link nos stories" />
                    <CopyLink label="Status do WhatsApp" url={`${base}?utm_source=whatsapp&utm_medium=status`} hint="Para o status ou grupos" />
                    <CopyLink label="Facebook" url={`${base}?utm_source=facebook&utm_medium=post`} hint="Para posts e página do Facebook" />
                    <CopyLink label="Google (perfil da empresa)" url={`${base}?utm_source=google&utm_medium=perfil`} hint="No site do seu perfil no Google" />
                  </div>
                ) : <Empty>Seu site ainda não tem endereço.</Empty>}
              </Card>
            </div>
          </>
        )}
      </div>
    </FeatureGate>
  );
}
