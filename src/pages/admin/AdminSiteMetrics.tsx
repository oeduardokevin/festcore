// Painel do administrador — Métricas da apresentação do FestCore (festcore.com.br):
// visitantes, cliques em "Testar grátis", tela de cadastro, cadastros e pagantes; por dia, canal, aparelho, botão e campanha.
import { useEffect, useState } from 'react';
import { ArrowDown, Check, ClipboardList, Loader2, MessageCircle, MousePointerClick, Smartphone, Target, UserPlus, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Metrics {
  kpis: {
    visitantes: number; visitas: number; cliques_teste: number; cadastros: number; pagantes: number;
    abriram_cadastro?: number; cadastro_etapa2?: number; cadastro_etapa3?: number; cadastro_enviado?: number; cadastro_direto?: number; cadastro_do_site?: number;
  };
  dias: { dia: string; visitantes: number; cadastros: number; abriram_cadastro?: number }[];
  cadastro_origens?: { origem: string; pessoas: number }[];
  canais: { canal: string; visitantes: number }[];
  aparelhos: { aparelho: string; visitas: number }[];
  cta_locais: { local: string; cliques: number }[];
  campanhas: { campanha: string; fonte: string | null; visitantes: number }[];
  leads_resumo?: { etapa2: number; etapa3: number; enviado: number; conta: number };
  leads?: Lead[];
}
interface Lead {
  id: string; nome: string; whatsapp: string; email: string | null; espaco: string | null; cidade: string | null; uf: string | null;
  status: 'etapa-2' | 'etapa-3' | 'enviado' | 'sem-confirmar' | 'conta'; aparelho: string | null; origem: string | null;
  quando: string; atualizado: string; contatado: string | null;
}
const STATUS: Record<Lead['status'], { t: string; bg: string; fg: string }> = {
  'etapa-2': { t: 'Parou no passo 2 (espaço)', bg: '#FEF3F2', fg: '#B42318' },
  'etapa-3': { t: 'Parou no passo 3 (e-mail e senha)', bg: '#FFFAEB', fg: '#B54708' },
  enviado: { t: 'Enviou, conta não concluída', bg: '#FFFAEB', fg: '#B54708' },
  'sem-confirmar': { t: 'Não confirmou o e-mail', bg: '#F4F3FF', fg: '#5925DC' },
  conta: { t: 'Conta criada', bg: '#ECFDF3', fg: '#067647' },
};
/** Abre o WhatsApp com uma mensagem pronta (quem envia é você). */
function waLink(l: Lead) {
  const n = l.whatsapp.replace(/\D/g, '');
  const num = n.startsWith('55') ? n : `55${n}`;
  const first = (l.nome || '').split(' ')[0];
  const msg = l.status === 'sem-confirmar'
    ? `Oi, ${first}! Aqui é do FestCore. Vi que você criou a conta do teste grátis, mas falta confirmar o e-mail. Quer que eu te ajude a ativar agora?`
    : `Oi, ${first}! Aqui é do FestCore. Vi que você começou o cadastro do teste grátis de 14 dias${l.espaco ? ` para o ${l.espaco}` : ''} e não terminou. Posso te ajudar a criar a conta? Leva 2 minutos.`;
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}
const fmtPhone = (p: string) => { const d = p.replace(/\D/g, '').replace(/^55/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : p; };
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const PERIODS = [{ d: 1, l: 'Hoje' }, { d: 7, l: '7 dias' }, { d: 30, l: '30 dias' }, { d: 90, l: '90 dias' }];
/** Data no fuso de Brasília (o "hoje" do negócio, mesmo depois das 21h). */
const iso = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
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
    { label: 'Visitaram o site ou o cadastro', v: k.visitantes, icon: Users },
    { label: 'Abriram a tela de cadastro', v: k.abriram_cadastro ?? 0, icon: ClipboardList },
    { label: 'Criaram a conta', v: k.cadastros, icon: UserPlus },
    { label: 'Assinaram um plano', v: k.pagantes, icon: Target },
  ] : [];
  const steps = k ? [
    { label: 'Abriram a tela', v: k.abriram_cadastro ?? 0 },
    { label: 'Passo 1 ok (nome e WhatsApp)', v: k.cadastro_etapa2 ?? 0 },
    { label: 'Passo 2 ok (espaço)', v: k.cadastro_etapa3 ?? 0 },
    { label: 'Enviaram o cadastro', v: k.cadastro_enviado ?? 0 },
    { label: 'Conta criada', v: k.cadastros },
  ] : [];
  const [hideDone, setHideDone] = useState(true);
  const markContacted = async (l: Lead, v: boolean) => {
    setM((cur) => cur && ({ ...cur, leads: cur.leads?.map((x) => (x.id === l.id ? { ...x, contatado: v ? new Date().toISOString() : null } : x)) }));
    await (supabase as any).rpc('mark_signup_lead', { p_id: l.id, p_contacted: v });
  };
  const leads = (m?.leads || []).filter((l) => !hideDone || l.status !== 'conta');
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
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[15px] font-semibold text-[#101828]">Tela de cadastro</p>
              <p className="text-[12.5px] text-[#667085]">app.festcore.com.br/cadastro</p>
            </div>
            <p className="mb-4 text-[13px] text-[#667085]">
              <b className="text-[#101828]">{k!.cadastro_direto ?? 0}</b> chegaram direto (anúncio ou link) · <b className="text-[#101828]">{k!.cadastro_do_site ?? 0}</b> vieram do site · <b className="text-[#101828]">{k!.cliques_teste}</b> clicaram em “Testar grátis” no site
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {steps.map((f, i) => (
                <div key={f.label} className="rounded-2xl border border-[#F2F4F7] bg-[#FCFCFD] p-4">
                  <p className="text-[24px] font-semibold tabular-nums text-[#101828]">{f.v}</p>
                  <p className="text-[13px] text-[#667085]">{f.label}</p>
                  {i > 0 && <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#F4F3FF] px-2 py-0.5 text-[12px] font-semibold text-[#5925DC]"><ArrowDown size={11} /> {pct(f.v, steps[i - 1].v)}</p>}
                </div>
              ))}
            </div>
            {(m.cadastro_origens?.length ?? 0) > 0 && (
              <ul className="mt-4 space-y-2">
                {m.cadastro_origens!.map((o) => {
                  const max = Math.max(1, ...m.cadastro_origens!.map((x) => x.pessoas));
                  return (
                    <li key={o.origem}>
                      <div className="mb-1 flex justify-between text-[13px]"><span className="truncate font-medium text-[#344054]">{o.origem}</span><span className="tabular-nums text-[#667085]">{o.pessoas} pessoas</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#F2F4F7]"><div className="h-full rounded-full bg-[#7A5AF8]" style={{ width: `${(o.pessoas / max) * 100}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-[12px] text-[#98A2B3]">“Conta criada” conta as empresas criadas no período (depois de confirmar o e-mail). O cadastro em 3 passos começou em 23/11/2026; antes disso eram 2 passos.</p>
          </section>

          <section className="fc-tile fc-rise">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-[#101828]">Quem parou no cadastro</p>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#475467]">
                <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[#7A5AF8]" /> Esconder quem já criou a conta
              </label>
            </div>
            <p className="mb-4 text-[13px] text-[#667085]">
              Pessoas que deixaram nome e WhatsApp no 1º passo. Toque em WhatsApp para abrir a conversa com uma mensagem pronta; quem envia é você.
              {m.leads_resumo && <> · <b className="text-[#101828]">{m.leads_resumo.etapa2}</b> no passo 2 · <b className="text-[#101828]">{m.leads_resumo.etapa3}</b> no passo 3 · <b className="text-[#101828]">{m.leads_resumo.enviado}</b> enviaram sem concluir · <b className="text-[#101828]">{m.leads_resumo.conta}</b> criaram a conta</>}
            </p>
            {!m.leads ? <p className="py-6 text-center text-[13px] text-[#667085]">A lista começa a aparecer depois que a atualização do banco (cadastro_leads) for aplicada.</p> : leads.length === 0 ? <p className="py-6 text-center text-[13px] text-[#667085]">Ninguém parou no meio do cadastro neste período.</p> : (
              <ul className="divide-y divide-[#F2F4F7]">
                {leads.map((l) => {
                  const st = STATUS[l.status] || STATUS['etapa-2'];
                  return (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-[#101828]">{l.nome}{l.espaco && <span className="font-normal text-[#667085]"> · {l.espaco}</span>}</p>
                        <p className="truncate text-[12.5px] text-[#667085]">
                          {fmtPhone(l.whatsapp)}{l.email ? ` · ${l.email}` : ''}{l.cidade ? ` · ${l.cidade}${l.uf ? `/${l.uf}` : ''}` : ''} · {when(l.quando)}{l.aparelho ? ` · ${l.aparelho}` : ''}{l.origem ? ` · ${l.origem}` : ''}
                        </p>
                      </div>
                      <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: st.bg, color: st.fg }}>{st.t}</span>
                      {l.status !== 'conta' && (
                        <>
                          <a href={waLink(l)} target="_blank" rel="noopener noreferrer" onClick={() => !l.contatado && markContacted(l, true)}
                             className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#12B76A] px-3 text-[13px] font-semibold text-white hover:brightness-105">
                            <MessageCircle size={15} /> WhatsApp
                          </a>
                          <button type="button" onClick={() => markContacted(l, !l.contatado)}
                                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 text-[13px] font-semibold"
                                  style={{ color: l.contatado ? '#067647' : '#475467' }}>
                            <Check size={15} /> {l.contatado ? 'Já falei' : 'Marcar como falado'}
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {days > 1 && <section className="fc-tile fc-rise">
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
                    {d.dia.slice(8, 10)}/{d.dia.slice(5, 7)} · {d.visitantes} vis. · {d.abriram_cadastro ?? 0} abriram cad. · {d.cadastros} contas
                  </span>
                </div>
              ))}
            </div>
          </section>}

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
          <p className="text-[12px] text-[#98A2B3]">Visitas de quem está logado e do próprio app não contam (a tela de cadastro conta). Os dados ficam guardados por até 13 meses.</p>
        </>
      )}
    </div>
  );
}
