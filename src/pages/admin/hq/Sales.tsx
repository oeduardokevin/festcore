// Comercial e prospecção: espaços de eventos pesquisados, funil de 12 etapas, pontuação, abordagens (com aprovação)
// e pesquisas de mercado com fonte e data.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, Instagram, LayoutGrid, List, Plus, Search, Sparkles, Store, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Sheet } from '@/components/kit/Sheet';
import { PillTabs } from '@/components/kit/finora';
import PlacesSearch from './PlacesSearch';
import { Button, Empty, Field, HBars, Input, KpiCard, Pill, SectionHead, Select, Textarea, TONES } from '@/components/hq/ui';
import { CLASSIFICATIONS, SPACE_TYPES, STAGES, fetchMetrics, fmtDay, fmtDayFull, suggestScore, todayBR, type HqMetrics, type Prospect } from '@/lib/hq';

const db = supabase as any;
type Research = { id: string; topic: string; title: string; summary: string; sources: { url: string; title: string }[]; researched_at: string; agent_key: string | null };
type Event = { id: number; at: string; kind: string; from_stage: string | null; to_stage: string | null; content: string | null; actor: string };
const stageLabel = (id: string) => STAGES.find((s) => s.id === id)?.short ?? id;
const scoreTone = (s: number | null) => (s == null ? 'muted' : s >= 70 ? 'good' : s >= 40 ? 'info' : 'warn') as 'muted' | 'good' | 'info' | 'warn';
const empty = (): Partial<Prospect> => ({ name: '', city: 'Belo Horizonte', state: 'MG', space_type: 'salao', classification: 'nao_verificado', stage: 'identified', digital_presence: 'nao_verificado', online_booking: null, researched_at: todayBR() });

export default function Sales({ onAsk }: { onAsk: (q: string, agent?: string) => void }) {
  const [tab, setTab] = useState<'funnel' | 'google' | 'research'>('funnel');
  const [view, setView] = useState<'board' | 'list'>('board');
  const [rows, setRows] = useState<Prospect[] | null>(null);
  const [m, setM] = useState<HqMetrics | null>(null);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState('');
  const [edit, setEdit] = useState<Partial<Prospect> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await db.from('hq_prospects').select('*').order('score', { ascending: false, nullsFirst: false }).limit(1000);
    if (error) { toast.error(error.message.includes('hq_prospects') ? 'O módulo comercial ainda não foi instalado no banco.' : error.message); setRows([]); return; }
    setRows(data ?? []);
    const t = todayBR();
    fetchMetrics(`${t.slice(0, 7)}-01`, t).then(setM).catch(() => undefined);
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => (rows ?? []).filter((p) =>
    (!q || `${p.name} ${p.neighborhood ?? ''} ${p.instagram ?? ''}`.toLowerCase().includes(q.toLowerCase())) && (!city || p.city === city) && (!type || p.space_type === type)), [rows, q, city, type]);
  const cities = useMemo(() => [...new Set((rows ?? []).map((p) => p.city).filter(Boolean))].sort() as string[], [rows]);
  const s = (m as any)?.sales;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Diretor comercial · Analista de mercado</p>
          <h1 className="mt-1 text-[clamp(1.6rem,5vw,2.2rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>Comercial e prospecção</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => onAsk('Quais espaços do funil devo priorizar esta semana e por quê? Monte a lista de abordagens.', 'sales')}><Wand2 size={16} /> Priorizar com IA</Button>
          <Button onClick={() => setEdit(empty())}><Plus size={16} /> Novo espaço</Button>
        </div>
      </section>
      <PillTabs<'funnel' | 'google' | 'research'> value={tab} onChange={setTab} options={[{ value: 'funnel', label: 'Funil de prospecção' }, { value: 'google', label: 'Buscar no Google' }, { value: 'research', label: 'Pesquisas de mercado' }]} />

      {tab === 'funnel' && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <KpiCard id="total" label="Empresas pesquisadas" value={rows?.length ?? null} />
            <KpiCard id="hp" label="Alto potencial (70+)" value={s?.high_potential ?? null} />
            <KpiCard id="tr" label="Ainda a pesquisar" value={s?.to_research ?? null} />
            <KpiCard id="fu" label="Follow-ups vencidos" value={s?.followups_due ?? null} />
            <KpiCard id="ct" label="Contatadas (no mês)" value={s?.contacted ?? null} />
            <KpiCard id="ds" label="Demos agendadas (no mês)" value={s?.demos_scheduled ?? null} sub={s?.contact_to_demo != null ? `${s.contact_to_demo}% dos contatos` : undefined} />
            <KpiCard id="dd" label="Demos realizadas (no mês)" value={s?.demos_done ?? null} />
            <KpiCard id="won" label="Contrataram (no mês)" value={s?.won ?? null} sub={s?.demo_to_won != null ? `${s.demo_to_won}% das demos` : undefined} />
          </div>

          <section className="fc-tile">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, bairro ou Instagram" style={{ paddingLeft: 36 }} aria-label="Buscar" />
              </div>
              <Select value={city} onChange={(e) => setCity(e.target.value)} className="!w-auto min-w-[150px]" aria-label="Cidade"><option value="">Todas as cidades</option>{cities.map((c) => <option key={c}>{c}</option>)}</Select>
              <Select value={type} onChange={(e) => setType(e.target.value)} className="!w-auto min-w-[150px]" aria-label="Tipo"><option value="">Todos os tipos</option>{Object.entries(SPACE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              <div className="flex rounded-xl p-0.5" style={{ background: 'var(--fc-bg)' }}>
                {([['board', LayoutGrid, 'Funil'], ['list', List, 'Lista']] as const).map(([k, Icon, label]) => (
                  <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k} className="flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold" style={view === k ? { background: 'var(--fc-surface)', color: 'var(--fc-text-900)', boxShadow: '0 1px 2px rgba(0,0,0,.06)' } : { color: 'var(--fc-text-500)' }}><Icon size={15} />{label}</button>
                ))}
              </div>
            </div>
          </section>

          {rows == null ? <div className="fc-tile h-72 animate-pulse" /> : !rows.length ? (
            <section className="fc-tile">
              <Empty icon={<Store size={22} />} title="Nenhum espaço no funil ainda" text="Cadastre manualmente ou peça ao Diretor comercial para pesquisar espaços de uma cidade (cada pesquisa na internet tem custo de IA)."
                     action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => setEdit(empty())}><Plus size={16} /> Cadastrar espaço</Button><Button variant="ghost" onClick={() => onAsk('Pesquise 5 salões de festas ou chácaras de eventos em Contagem (MG) com informações públicas, classifique, dê a pontuação e cadastre no funil com as fontes.', 'sales')}><Sparkles size={16} /> Pesquisar 5 com IA</Button></div>} />
            </section>
          ) : view === 'board' ? (
            <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {STAGES.map((st) => {
                const items = list.filter((p) => p.stage === st.id);
                return (
                  <section key={st.id} className="flex w-[260px] shrink-0 flex-col rounded-2xl p-2.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                    <div className="mb-2 flex items-center justify-between px-1">
                      <p className="text-[12.5px] font-extrabold" style={{ color: 'var(--fc-text-700)' }}>{st.short}</p>
                      <span className="fc-num text-[12px] font-bold" style={{ color: 'var(--fc-text-300)' }}>{items.length}</span>
                    </div>
                    <ul className="grid max-h-[520px] gap-2 overflow-y-auto">
                      {items.map((p) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => setEdit(p)} className="w-full rounded-xl p-2.5 text-left transition hover:brightness-[.98]" style={{ background: 'var(--fc-surface)', border: '1px solid var(--fc-border)' }}>
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{p.name}</p>
                              {p.score != null && <Pill tone={scoreTone(p.score)}>{p.score}</Pill>}
                            </div>
                            <p className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{[p.city, SPACE_TYPES[p.space_type ?? ''] ?? null].filter(Boolean).join(' · ')}</p>
                            {p.next_action_at && <p className="mt-1 text-[11.5px] font-semibold" style={{ color: p.next_action_at <= todayBR() ? 'var(--fc-pink)' : 'var(--fc-text-500)' }}>Próxima ação {fmtDay(p.next_action_at)}</p>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            <section className="fc-tile overflow-x-auto">
              <table className="w-full min-w-[720px] text-[13.5px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-[0.08em]" style={{ color: 'var(--fc-text-300)' }}><th className="py-2">Espaço</th><th>Cidade</th><th>Tipo</th><th>Classificação</th><th className="text-right">Pontos</th><th>Etapa</th></tr></thead>
                <tbody>{list.map((p) => (
                  <tr key={p.id} onClick={() => setEdit(p)} className="cursor-pointer border-t hover:bg-black/[0.02]" style={{ borderColor: 'var(--fc-border)' }}>
                    <td className="py-2.5 font-bold" style={{ color: 'var(--fc-text-900)' }}>{p.name}</td><td>{p.city}{p.neighborhood ? ` · ${p.neighborhood}` : ''}</td><td>{SPACE_TYPES[p.space_type ?? ''] ?? '—'}</td>
                    <td className="text-[12.5px]">{CLASSIFICATIONS[p.classification]}</td><td className="text-right">{p.score != null ? <Pill tone={scoreTone(p.score)}>{p.score}</Pill> : '—'}</td><td>{stageLabel(p.stage)}</td>
                  </tr>))}</tbody>
              </table>
            </section>
          )}

          {!!rows?.length && (
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
              <section className="fc-tile"><SectionHead title="Empresas por cidade" /><div className="mt-3"><HBars rows={Object.entries(s?.by_city ?? {}).map(([k, v]) => ({ label: k, value: Number(v) })).sort((a, b) => b.value - a.value).slice(0, 10)} format={(v) => String(v)} /></div></section>
              <section className="fc-tile"><SectionHead title="Empresas por tipo" /><div className="mt-3"><HBars rows={Object.entries(s?.by_type ?? {}).map(([k, v]) => ({ label: SPACE_TYPES[k] ?? k, value: Number(v) })).sort((a, b) => b.value - a.value)} format={(v) => String(v)} /></div></section>
            </div>
          )}
        </>
      )}

      {tab === 'google' && <PlacesSearch onAdded={load} />}

      {tab === 'research' && <ResearchList onAsk={onAsk} />}

      <ProspectSheet p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} onAsk={onAsk} />
    </div>
  );
}

function ProspectSheet({ p, onClose, onSaved, onAsk }: { p: Partial<Prospect> | null; onClose: () => void; onSaved: () => void; onAsk: (q: string, agent?: string) => void }) {
  const [f, setF] = useState<Partial<Prospect>>({});
  const [events, setEvents] = useState<Event[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => {
    setF(p ?? {}); setNote('');
    if (p?.id) db.from('hq_prospect_events').select('*').eq('prospect_id', p.id).order('at', { ascending: false }).limit(50).then(({ data }: any) => setEvents(data ?? []));
    else setEvents([]);
  }, [p]);
  const set = (k: keyof Prospect, v: any) => setF((cur) => ({ ...cur, [k]: v === '' ? null : v }));
  const sug = suggestScore(f);
  const save = async () => {
    if (!f.name?.trim()) { toast.error('Informe o nome do espaço.'); return; }
    const { id, updated_at: _u, created_by: _c, ...rest } = f as any;
    const payload = { ...rest, name: f.name.trim() };
    const { error } = id ? await db.from('hq_prospects').update(payload).eq('id', id) : await db.from('hq_prospects').insert(payload);
    if (error) { toast.error(error.code === '23505' ? 'Já existe um espaço com esse nome nessa cidade.' : error.message); return; }
    if (id && note.trim()) await db.from('hq_prospect_events').insert({ prospect_id: id, kind: 'note', content: note.trim() });
    toast.success('Espaço salvo'); onSaved();
  };
  const remove = async () => {
    if (!f.id || !window.confirm(`Apagar "${f.name}" da prospecção?`)) return;
    const { error } = await db.from('hq_prospects').delete().eq('id', f.id);
    if (error) toast.error(error.message); else onSaved();
  };
  const linkOf = (v?: string | null, kind?: 'ig' | 'web') => !v ? null : kind === 'ig' ? `https://instagram.com/${v.replace(/^@|https?:\/\/(www\.)?instagram\.com\//g, '').replace(/\/$/, '')}` : v.startsWith('http') ? v : `https://${v}`;
  return (
    <Sheet open={!!p} onClose={onClose} title={f.id ? f.name || 'Espaço' : 'Novo espaço'} subtitle="Somente informações públicas, sempre com a fonte" icon={<Store size={20} />} wide
           footer={<div className="flex gap-2">{f.id && <Button variant="danger" onClick={remove}>Apagar</Button>}<Button variant="ghost" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" onClick={save}>Salvar</Button></div>}>
      {p && (
        <div className="grid gap-3 pb-2">
          {f.id && (
            <div className="flex flex-wrap gap-2">
              <Button variant="dark" onClick={() => { onClose(); onAsk(`Escreva uma primeira abordagem de WhatsApp para o espaço "${f.name}" (id ${f.id}), personalizada com as informações públicas dele, e coloque na minha fila de aprovação.`, 'sales'); }}><Wand2 size={15} /> Escrever abordagem com IA</Button>
              {f.instagram && <a href={linkOf(f.instagram, 'ig')!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold" style={{ border: '1px solid var(--fc-border)', color: 'var(--fc-text-700)' }}><Instagram size={15} /> Instagram</a>}
              {f.website && <a href={linkOf(f.website, 'web')!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold" style={{ border: '1px solid var(--fc-border)', color: 'var(--fc-text-700)' }}><Globe size={15} /> Site</a>}
            </div>
          )}
          <Field label="Nome"><Input value={f.name ?? ''} onChange={(e) => set('name', e.target.value)} autoFocus={!f.id} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cidade"><Input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="Bairro"><Input value={f.neighborhood ?? ''} onChange={(e) => set('neighborhood', e.target.value)} /></Field>
            <Field label="Tipo de espaço"><Select value={f.space_type ?? 'outro'} onChange={(e) => set('space_type', e.target.value)}>{Object.entries(SPACE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Etapa do funil"><Select value={f.stage ?? 'identified'} onChange={(e) => set('stage', e.target.value)}>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
            <Field label="Instagram"><Input value={f.instagram ?? ''} onChange={(e) => set('instagram', e.target.value)} placeholder="@perfil" /></Field>
            <Field label="Site"><Input value={f.website ?? ''} onChange={(e) => set('website', e.target.value)} /></Field>
            <Field label="Telefone/WhatsApp comercial público"><Input value={f.phone ?? ''} onChange={(e) => set('phone', e.target.value)} inputMode="tel" /></Field>
            <Field label="E-mail público"><Input value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} inputMode="email" /></Field>
            <Field label="Presença digital"><Select value={f.digital_presence ?? 'nao_verificado'} onChange={(e) => set('digital_presence', e.target.value)}>
              {[['forte', 'Forte'], ['media', 'Média'], ['limitada', 'Limitada'], ['nenhuma', 'Nenhuma'], ['nao_verificado', 'Não verificada']].map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Reserva online"><Select value={f.online_booking == null ? '' : f.online_booking ? 'sim' : 'nao'} onChange={(e) => set('online_booking', e.target.value === '' ? null : e.target.value === 'sim')}>
              <option value="">Não verificado</option><option value="sim">Tem</option><option value="nao">Não tem</option></Select></Field>
          </div>
          <Field label="Classificação" hint="Nunca afirme que o espaço não tem sistema só porque não há evidência pública."><Select value={f.classification ?? 'nao_verificado'} onChange={(e) => set('classification', e.target.value)}>{Object.entries(CLASSIFICATIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sistema identificado"><Input value={f.system_found ?? ''} onChange={(e) => set('system_found', e.target.value)} placeholder="nome, se houver" /></Field>
            <Field label="Próxima ação"><Input type="date" value={f.next_action_at ?? ''} onChange={(e) => set('next_action_at', e.target.value)} /></Field>
          </div>
          <Field label="Sinais de processo manual"><Input value={f.manual_signals ?? ''} onChange={(e) => set('manual_signals', e.target.value)} placeholder='ex.: "datas pelo direct", "orçamento por PDF"' /></Field>
          <div className="rounded-2xl p-3" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
            <div className="flex items-end gap-3">
              <Field label="Potencial comercial (0–100)"><Input inputMode="numeric" value={f.score ?? ''} onChange={(e) => set('score', e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value) || 0)))} /></Field>
              <Button variant="ghost" onClick={() => set('score', sug.score)}>Usar sugestão: {sug.score}</Button>
            </div>
            {!!sug.reasons.length && <p className="mt-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{sug.reasons.join(' · ')}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fonte da informação"><Input value={f.source ?? ''} onChange={(e) => set('source', e.target.value)} placeholder="link de onde veio" /></Field>
            <Field label="Data da pesquisa"><Input type="date" value={f.researched_at ?? ''} onChange={(e) => set('researched_at', e.target.value)} /></Field>
          </div>
          {f.stage === 'lost' && <Field label="Motivo da perda"><Input value={f.lost_reason ?? ''} onChange={(e) => set('lost_reason', e.target.value)} /></Field>}
          <Field label="Observações"><Textarea value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
          {f.id && <Field label="Nova anotação no histórico"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: liguei, pediu para retornar sexta" /></Field>}
          {!!events.length && (
            <div>
              <p className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>Histórico</p>
              <ul className="grid gap-1.5">{events.map((e) => (
                <li key={e.id} className="rounded-xl px-3 py-2 text-[13px]" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)' }}>
                  <span className="text-[11.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{fmtDayFull(e.at.slice(0, 10))} · {e.actor.startsWith('agent:') ? 'agente' : 'você'} · </span>
                  {e.kind === 'stage' ? <>etapa: {e.from_stage ? `${stageLabel(e.from_stage)} → ` : ''}<b>{stageLabel(e.to_stage ?? '')}</b></> : e.kind === 'message_draft' ? <>rascunho de mensagem (na fila de aprovação): <span className="whitespace-pre-line">{e.content}</span></> : e.content}
                </li>))}</ul>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

function ResearchList({ onAsk }: { onAsk: (q: string, agent?: string) => void }) {
  const [rows, setRows] = useState<Research[] | null>(null);
  const [ask, setAsk] = useState('');
  useEffect(() => { db.from('hq_research').select('*').eq('is_active', true).order('researched_at', { ascending: false }).limit(100).then(({ data }: any) => setRows(data ?? [])); }, []);
  return (
    <>
      <section className="fc-tile">
        <SectionHead title="Pedir uma pesquisa ao Analista de mercado" hint="Ele pesquisa na internet e salva o resumo com os links e a data. Cada pesquisa custa centavos de dólar de IA." />
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) onAsk(`Pesquise na internet: ${ask.trim()}. Traga as fontes e a data, e salve a pesquisa.`, 'market'); }}>
          <Input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="ex.: preços atuais do Festero e da LocaFesta" aria-label="Pesquisa" />
          <Button type="submit" disabled={!ask.trim()}><Search size={16} /> Pesquisar</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {['Preços e planos atuais dos concorrentes diretos', 'Novas funcionalidades lançadas por concorrentes nos últimos 3 meses', 'Quais cidades de MG têm mais espaços de eventos', 'O que donos de salões de festas reclamam na gestão'].map((x) => (
            <button key={x} type="button" onClick={() => onAsk(`Pesquise na internet: ${x}. Traga as fontes e a data, e salve a pesquisa.`, 'market')} className="min-h-[36px] rounded-full px-3 text-[12.5px] font-semibold" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}>{x}</button>
          ))}
        </div>
      </section>
      <section className="fc-tile">
        <SectionHead title="Pesquisas salvas" />
        <div className="mt-3">
          {rows == null ? <div className="h-32 animate-pulse rounded-2xl bg-black/[0.04]" /> : !rows.length ? <Empty icon={<Search size={22} />} title="Nenhuma pesquisa ainda" text="As pesquisas feitas pelos agentes aparecem aqui, com fonte e data." /> : (
            <ul className="grid gap-2.5">{rows.map((r) => (
              <li key={r.id} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                <div className="flex flex-wrap items-center gap-2"><Pill tone="info">{r.topic}</Pill><span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Pesquisado em {fmtDayFull(r.researched_at.slice(0, 10))}</span></div>
                <p className="mt-1.5 text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{r.title}</p>
                <p className="mt-1 line-clamp-6 whitespace-pre-line text-[13.5px]" style={{ color: 'var(--fc-text-700)' }}>{r.summary}</p>
                {!!r.sources?.length && <ul className="mt-2 grid gap-1">{r.sources.map((s) => (
                  <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-semibold" style={{ color: 'var(--fc-primary)' }}><ExternalLink size={12} />{s.title}</a></li>))}</ul>}
                {!r.sources?.length && <p className="mt-2 text-[12px]" style={{ color: TONES.warn.fg }}>Sem fontes: trate como não verificado.</p>}
              </li>))}</ul>
          )}
        </div>
      </section>
    </>
  );
}

