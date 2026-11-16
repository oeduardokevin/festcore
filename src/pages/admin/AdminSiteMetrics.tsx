// Painel do administrador — Métricas da apresentação do FestCore (festcore.com.br):
// visitantes, cliques em "Testar grátis", cadastros e pagantes; por dia, canal, aparelho, botão e campanha.
import { useEffect, useState } from 'react';
import { ArrowDown, Loader2, MousePointerClick, Smartphone, Target, UserPlus, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Metrics {
  kpis: { visitantes: number; visitas: number; cliques_teste: number; cadastros: number; pagantes: number };
  dias: { dia: string; visitantes: number; cadastros: number }[];
  canais: { canal: string; visitantes: number }[];
  aparelhos: { aparelho: string; visitas: number }[];
  cta_locais: { local: string; cliques: number }[];
  campanhas: { campanha: string; fonte: string | null; visitantes: number }[];
}
const PERIODS = [{ d: 7, l: '7 dias' }, { d: 30, l: '30 dias' }, { d: 90, l: '90 dias' }];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '—');
const DEVICE: Record<string, string> = { celular: 'Celular', computador: 'Computador', tablet: 'Tablet', outro: 'Outro' };
const CTA: Record<string, string> = {
  topo: 'Menu do topo', hero: 'Capa da página', app: 'Seção do app', 'barra-celular': 'Barra fixa no celular', final: 'Final da página',
  passos: 'Como funciona', 'site-ia': 'Seção do site com IA', 'plano-essencial': 'Plano Essencial', 'plano-impulso': 'Plano Impulso', 'plano-elite': 'Plano Elite', 'sem local': 'Sem local',
};

function Bars({ rows, label, value }: { rows: { k: string; v: number }[]; label: string; value: string }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <section className="fc-tile fc-rise">
      <p className="mb-3 text-[15px] font-semibold text-[#101828]">{label}</p>
      {rows.length === 0 ? <p className="py-6 text-center text-[13px] text-[#667085]">Sem dados no período.</p> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.k}>
              <div className="mb-1 flex justify-between text-[13px]"><span className="truncate font-medium text-[#344054]">{r.k}</span><span className="tabular-nums text-[#667085]">{r.v} {value}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#F2F4F7]"><div className="h-full rounded-full bg-[#7A5AF8]" style={{ width: `${(r.v / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AdminSiteMetrics() {
  const [days, setDays] = useState(30);
  const [m, setM] = useState<Metrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setM(null); setErr(null);
    const to = new Date(); const from = new Date(Date.now() - (days - 1) * 86400000);
    (supabase as any).rpc('landing_metrics', { p_from: iso(from), p_to: iso(to) }).then(({ data, error }: any) => {
      if (error) setErr('Não foi possível carregar as métricas.'); else setM(data as Metrics);
    });
  }, [days]);

  const k = m?.kpis;
  const funnel = k ? [
    { label: 'Visitaram o site', v: k.visitantes, icon: Users },
    { label: 'Clicaram em “Testar grátis”', v: k.cliques_teste, icon: MousePointerClick },
    { label: 'Criaram a conta', v: k.cadastros, icon: UserPlus },
    { label: 'Assinaram um plano', v: k.pagantes, icon: Target },
  ] : [];
  const maxDay = Math.max(1, ...(m?.dias || []).map((d) => d.visitantes));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#667085]">festcore.com.br</p>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-extrabold leading-tight tracking-[-.035em] text-[#101828]">Métricas do site</h1>
        </div>
        <div role="tablist" className="inline-flex rounded-xl border border-[#EAECF0] bg-white p-1">
          {PERIODS.map((p) => (
            <button key={p.d} type="button" role="tab" aria-selected={days === p.d} onClick={() => setDays(p.d)}
                    className="h-9 rounded-lg px-3.5 text-[13.5px] font-semibold transition"
                    style={days === p.d ? { background: '#101828', color: '#fff' } : { color: '#667085' }}>{p.l}</button>
          ))}
        </div>
      </header>

      {err ? <p className="fc-tile fc-rise p-6 text-center text-[14px] text-[#B42318]">{err}</p> : !m ? (
        <div className="grid h-64 place-items-center"><Loader2 className="animate-spin text-[#98A2B3]" /></div>
      ) : (
        <>
          <section className="fc-tile fc-rise">
            <p className="mb-4 text-[15px] font-semibold text-[#101828]">Do visitante ao cliente</p>
            <div className="grid gap-3 sm:grid-cols-4">
              {funnel.map((f, i) => (
                <div key={f.label} className="relative rounded-2xl border border-[#F2F4F7] bg-[#FCFCFD] p-4">
                  <f.icon size={18} className="text-[#7A5AF8]" />
                  <p className="mt-2 text-[28px] font-semibold tabular-nums text-[#101828]">{f.v}</p>
                  <p className="text-[13px] text-[#667085]">{f.label}</p>
                  {i > 0 && <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#F4F3FF] px-2 py-0.5 text-[12px] font-semibold text-[#5925DC]"><ArrowDown size={11} /> {pct(f.v, funnel[i - 1].v)} da etapa anterior</p>}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12.5px] text-[#667085]">{k!.visitas} visitas no período · conversão visitante → conta: <b className="text-[#101828]">{pct(k!.cadastros, k!.visitantes)}</b></p>
          </section>

          <section className="fc-tile fc-rise">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[15px] font-semibold text-[#101828]">Visitantes e cadastros por dia</p>
              <span className="flex gap-3 text-[12px] text-[#667085]"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#D9D6FE]" />Visitantes</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#039855]" />Cadastros</span></span>
            </div>
            <div className="flex h-44 items-end gap-[3px]">
              {m.dias.map((d) => (
                <div key={d.dia} className="group relative flex h-full flex-1 items-end">
                  <div className="relative w-full rounded-t-[4px] bg-[#D9D6FE]" style={{ height: `${Math.max(3, (d.visitantes / maxDay) * 100)}%` }}>
                    {d.cadastros > 0 && <span className="absolute inset-x-0 bottom-0 rounded-t-[3px] bg-[#039855]" style={{ height: `${Math.min(100, Math.max(12, (d.cadastros / Math.max(1, d.visitantes)) * 100))}%` }} />}
                  </div>
                  <span className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[#101828] px-2 py-1 text-[11px] text-white group-hover:block">
                    {d.dia.slice(8, 10)}/{d.dia.slice(5, 7)} · {d.visitantes} vis. · {d.cadastros} cad.
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Bars label="De onde vieram" value="visitantes" rows={m.canais.map((c) => ({ k: c.canal, v: c.visitantes }))} />
            <Bars label="Onde clicaram em “Testar grátis”" value="cliques" rows={m.cta_locais.map((c) => ({ k: CTA[c.local] || c.local, v: c.cliques }))} />
            <Bars label="Campanhas (UTM)" value="visitantes" rows={m.campanhas.map((c) => ({ k: `${c.campanha}${c.fonte ? ` · ${c.fonte}` : ''}`, v: c.visitantes }))} />
            <section className="fc-tile fc-rise">
              <p className="mb-3 text-[15px] font-semibold text-[#101828]">Aparelhos</p>
              {m.aparelhos.length === 0 ? <p className="py-6 text-center text-[13px] text-[#667085]">Sem dados no período.</p> : (
                <div className="flex flex-wrap gap-3">
                  {m.aparelhos.map((a) => {
                    const total = m.aparelhos.reduce((s, x) => s + x.visitas, 0);
                    return (
                      <div key={a.aparelho} className="min-w-[120px] flex-1 rounded-2xl border border-[#F2F4F7] p-4">
                        <Smartphone size={17} className="text-[#7A5AF8]" />
                        <p className="mt-2 text-[22px] font-semibold tabular-nums text-[#101828]">{pct(a.visitas, total)}</p>
                        <p className="text-[13px] text-[#667085]">{DEVICE[a.aparelho] || a.aparelho} · {a.visitas}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
          <p className="text-[12px] text-[#98A2B3]">Visitas de quem está logado e do próprio app não contam. Os dados ficam guardados por até 13 meses.</p>
        </>
      )}
    </div>
  );
}
