// Marketing (Etapa 3B): contas de anúncios da Meta, campanhas, conjuntos e anúncios com dados sincronizados.
// Somente leitura. Sempre mostra quando foi a última sincronização; nada é inventado nem simulado.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Link2, Loader2, Megaphone, PlugZap, RefreshCw, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { PillTabs, useValuesHidden } from '@/components/kit/finora';
import { Button, Empty, PeriodPicker, Pill, SectionHead, TONES } from '@/components/hq/ui';
import { brlFmt, fmtDayFull, intFmt, periodRange, pct, type PeriodKey } from '@/lib/hq';
import MarketingOverview from './MarketingOverview';
import MarketingBudget from './MarketingBudget';
import MarketingRules from './MarketingRules';
import MarketingReports from './MarketingReports';

const db = supabase as any;
type Acc = { id: string; name: string | null; currency: string | null; timezone: string | null; account_status: number | null; amount_spent: number | null; spend_cap: number | null; business_name: string | null; is_active: boolean; sync_status: string; last_sync_at: string | null; last_success_at: string | null; last_error: string | null };
type Status = { configured: { app: boolean; system_token: boolean; login_config: boolean }; connection: { state: string; auth_kind?: string; expires_at?: string | null; fb_user_name?: string | null; scopes?: string[] | null }; accounts: Acc[]; runs: any[]; version: string };
type Ins = { level: string; object_id: string; date: string; campaign_id: string | null; adset_id: string | null; spend: number; impressions: number; reach: number | null; clicks: number; link_clicks: number; landing_page_views: number; leads: number; registrations: number; trials: number; purchases: number };
type Agg = { spend: number; impressions: number; reach: number; clicks: number; link_clicks: number; lpv: number; leads: number; registrations: number; trials: number; purchases: number; days: number };

const STATE_LABEL: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'info' | 'muted' }> = {
  not_connected: { label: 'Não conectado', tone: 'muted' }, connected: { label: 'Conectado', tone: 'good' }, token_expired: { label: 'Token expirado', tone: 'bad' },
  idle: { label: 'Aguardando 1ª sincronização', tone: 'muted' }, syncing: { label: 'Sincronizando', tone: 'info' }, ok: { label: 'Sincronizado', tone: 'good' },
  error: { label: 'Erro de conexão', tone: 'bad' }, permission: { label: 'Permissão insuficiente', tone: 'bad' },
};
const ACCOUNT_STATUS: Record<number, string> = { 1: 'Ativa', 2: 'Desativada', 3: 'Pagamento pendente', 7: 'Em análise de risco', 8: 'Pendente de acerto', 9: 'Em período de carência', 100: 'Fechamento pendente', 101: 'Fechada' };
const EFFECTIVE: Record<string, string> = { ACTIVE: 'Ativa', PAUSED: 'Pausada', CAMPAIGN_PAUSED: 'Campanha pausada', ADSET_PAUSED: 'Conjunto pausado', DELETED: 'Excluída', ARCHIVED: 'Arquivada', IN_PROCESS: 'Em processamento', WITH_ISSUES: 'Com problemas', PENDING_REVIEW: 'Em análise', DISAPPROVED: 'Reprovada', PREAPPROVED: 'Pré-aprovada' };
const ago = (iso: string | null) => {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'agora'; if (min < 60) return `há ${min} min`; const h = Math.round(min / 60); if (h < 48) return `há ${h} h`;
  return fmtDayFull(iso.slice(0, 10));
};
const at = (iso: string | null) => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

async function call(action: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('hq-meta', { body: { action, ...extra } });
  if (error) {
    let msg = error.message;
    try { const j = await (error as any).context?.json?.(); msg = j?.message || j?.error || msg; } catch { /* mantém */ }
    throw new Error(msg.includes('Failed to send') || msg.includes('404') ? 'A função hq-meta ainda não foi publicada.' : msg);
  }
  return data;
}

function aggregate(rows: Ins[]): Agg {
  const a: Agg = { spend: 0, impressions: 0, reach: 0, clicks: 0, link_clicks: 0, lpv: 0, leads: 0, registrations: 0, trials: 0, purchases: 0, days: 0 };
  const days = new Set<string>();
  for (const r of rows) {
    a.spend += Number(r.spend); a.impressions += Number(r.impressions); a.reach += Number(r.reach ?? 0); a.clicks += Number(r.clicks); a.link_clicks += Number(r.link_clicks);
    a.lpv += Number(r.landing_page_views); a.leads += r.leads; a.registrations += r.registrations; a.trials += r.trials; a.purchases += r.purchases; days.add(r.date);
  }
  a.days = days.size;
  return a;
}
const ctr = (a: Agg) => (a.impressions ? (a.link_clicks / a.impressions) * 100 : null);
const cpc = (a: Agg) => (a.link_clicks ? a.spend / a.link_clicks : null);
const cpm = (a: Agg) => (a.impressions ? (a.spend / a.impressions) * 1000 : null);
const per = (spend: number, n: number) => (n ? spend / n : null);

export default function Marketing() {
  const [tab, setTab] = useState<'overview' | 'attribution' | 'budget' | 'rules' | 'reports' | 'accounts' | 'campaigns' | 'ads'>('overview');
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [choices, setChoices] = useState<any[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try { setSt(await call('status')); setErr(null); } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => {
    load();
    const q = new URLSearchParams(location.search).get('meta');
    if (q === 'connected') toast.success('Meta conectada. Agora escolha a conta de anúncios.');
    else if (q === 'denied') toast.error('A autorização foi cancelada na Meta.');
    else if (q === 'expired' || q === 'error') toast.error('Não deu para concluir a conexão com a Meta. Tente de novo.');
  }, [load]);

  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); try { await fn(); } catch (e: any) { toast.error(e.message); } setBusy(null); };
  const connectOauth = () => run('oauth', async () => { const r = await call('oauth_start'); window.location.href = r.url; });
  const useSystem = () => run('system', async () => { await call('use_system_token'); toast.success('Conectado com o token do usuário do sistema.'); await load(); });
  const listAccounts = () => run('list', async () => { const r = await call('list_accounts'); setChoices(r.accounts); setPicked(new Set((st?.accounts ?? []).filter((a) => a.is_active).map((a) => a.id))); });
  const saveAccounts = () => run('select', async () => {
    await call('select_accounts', { accounts: (choices ?? []).filter((a) => picked.has(a.id)) });
    setChoices(null); toast.success('Conta escolhida. Sincronizando os últimos 90 dias…'); await load();
    await call('sync'); await load(); toast.success('Sincronização concluída.');
  });
  const sync = () => run('sync', async () => { const r = await call('sync'); await load(); const bad = Object.values(r.results ?? {}).find((x: any) => !x.ok) as any; if (bad) toast.error(bad.error || 'A sincronização falhou.'); else toast.success('Sincronizado.'); });
  const disconnect = () => { if (window.confirm('Desconectar a Meta? Os dados já sincronizados continuam, mas param de atualizar.')) run('disc', async () => { await call('disconnect'); await load(); }); };

  const active = (st?.accounts ?? []).filter((a) => a.is_active);
  const conn = st?.connection.state ?? 'not_connected';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>CMO · Gestor de tráfego</p>
          <h1 className="mt-1 text-[clamp(1.6rem,5vw,2.2rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: 'var(--fc-text-900)' }}>Marketing</h1>
        </div>
        {active.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Última sincronização: <b style={{ color: 'var(--fc-text-900)' }}>{at(active[0].last_success_at)}</b> ({ago(active[0].last_success_at)})</span>
            <Button variant="ghost" onClick={sync} disabled={!!busy}>{busy === 'sync' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Sincronizar agora</Button>
          </div>
        )}
      </section>
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <PillTabs<'overview' | 'attribution' | 'budget' | 'rules' | 'reports' | 'accounts' | 'campaigns' | 'ads'> value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Visão geral' }, { value: 'attribution', label: 'Atribuição' }, { value: 'budget', label: 'Quanto investir' }, { value: 'rules', label: 'Regras e alertas' }, { value: 'reports', label: 'Relatórios' }, { value: 'accounts', label: 'Contas de anúncios' }, { value: 'campaigns', label: 'Campanhas' }, { value: 'ads', label: 'Conjuntos e anúncios' }]} />
      </div>
      {err && <section className="fc-tile"><Empty icon={<AlertTriangle size={22} />} title="Marketing indisponível" text={err} action={<Button variant="dark" onClick={load}>Tentar de novo</Button>} /></section>}

      {(tab === 'overview' || tab === 'attribution') && <MarketingOverview key={tab} mode={tab} />}
      {tab === 'budget' && <MarketingBudget />}
      {tab === 'rules' && <MarketingRules />}
      {tab === 'reports' && <MarketingReports />}

      {tab === 'accounts' && st && (
        <>
          <section className="fc-tile">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl text-white" style={{ background: '#0866FF' }}><Megaphone size={20} /></span>
                <div>
                  <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Meta Ads (Facebook e Instagram)</p>
                  <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                    {conn === 'not_connected' ? 'Somente leitura: campanhas, gastos e resultados. Nada é publicado ou alterado na Meta.'
                      : <>{st.connection.auth_kind === 'system_token' ? 'Token do usuário do sistema' : `Login de ${st.connection.fb_user_name ?? 'usuário Meta'}`}{st.connection.expires_at ? ` · vale até ${fmtDayFull(st.connection.expires_at.slice(0, 10))}` : ' · não expira'}{st.connection.scopes?.length ? ` · permissões: ${st.connection.scopes.join(', ')}` : ''}</>}
                  </p>
                </div>
              </div>
              <Pill tone={STATE_LABEL[conn]?.tone ?? 'muted'}>{STATE_LABEL[conn]?.label ?? conn}</Pill>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(conn === 'not_connected' || conn === 'token_expired') && (
                <>
                  <Button onClick={connectOauth} disabled={!!busy || !st.configured.app}>{busy === 'oauth' ? <Loader2 size={16} className="animate-spin" /> : <PlugZap size={16} />} {conn === 'token_expired' ? 'Renovar autorização' : 'Conectar conta Meta'}</Button>
                  {st.configured.system_token && <Button variant="ghost" onClick={useSystem} disabled={!!busy}><Link2 size={16} /> Usar token do usuário do sistema</Button>}
                </>
              )}
              {conn === 'connected' && <Button variant="dark" onClick={listAccounts} disabled={!!busy}>{busy === 'list' ? <Loader2 size={16} className="animate-spin" /> : null} {active.length ? 'Trocar ou adicionar conta' : 'Escolher conta de anúncios'}</Button>}
              {conn !== 'not_connected' && <Button variant="ghost" onClick={disconnect} disabled={!!busy}><Unplug size={16} /> Desconectar</Button>}
            </div>
            {!st.configured.app && !st.configured.system_token && (
              <div className="mt-4 rounded-2xl p-3.5 text-[13.5px]" style={{ background: TONES.warn.bg, color: TONES.warn.fg }}>
                <p className="font-bold">Falta configurar o acesso à Meta (uma vez só)</p>
                <p className="mt-1">Escolha um dos caminhos e cadastre os segredos em Supabase → Edge Functions → Secrets (nunca aqui na tela):</p>
                <ul className="mt-1.5 list-disc pl-5">
                  <li><b>Login oficial:</b> app da Meta do tipo Empresa com o produto Marketing API → <code>META_APP_ID</code> e <code>META_APP_SECRET</code>. URL de retorno do login: <code>…supabase.co/functions/v1/hq-meta</code>.</li>
                  <li><b>Usuário do sistema</b> (não expira): Business Manager → Usuários do sistema → gerar token com <code>ads_read</code> para a conta "FestCore - Anúncios" → <code>META_SYSTEM_TOKEN</code>.</li>
                </ul>
              </div>
            )}
          </section>

          {choices && (
            <section className="fc-tile">
              <SectionHead title="Escolha as contas para acompanhar" hint="Agrupadas por portfólio (Business Manager). Dá para escolher mais de uma." />
              <ul className="mt-3 grid gap-2">
                {!choices.length && <li className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma conta de anúncios encontrada para esse acesso.</li>}
                {Object.entries(choices.reduce((m: Record<string, any[]>, a) => { (m[a.business_name] ||= []).push(a); return m; }, {})).map(([biz, list]) => (
                  <li key={biz}>
                    <p className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>{biz}</p>
                    {(list as any[]).map((a) => (
                      <label key={a.id} className="mb-1.5 flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl px-3" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                        <input type="checkbox" className="h-5 w-5 accent-[var(--fc-primary)]" checked={picked.has(a.id)} onChange={(e) => { const s = new Set(picked); if (e.target.checked) s.add(a.id); else s.delete(a.id); setPicked(s); }} />
                        <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{a.name}</span><span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{a.id} · {a.currency} · {a.timezone} · {ACCOUNT_STATUS[a.account_status] ?? a.account_status}</span></span>
                      </label>
                    ))}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2"><Button variant="ghost" onClick={() => setChoices(null)}>Cancelar</Button><Button onClick={saveAccounts} disabled={!picked.size || !!busy}>{busy === 'select' ? <Loader2 size={16} className="animate-spin" /> : null} Acompanhar {picked.size} conta(s)</Button></div>
            </section>
          )}

          {!!active.length && (
            <section className="fc-tile">
              <SectionHead title="Contas conectadas" />
              <ul className="mt-3 grid gap-2">
                {active.map((a) => (
                  <li key={a.id} className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{a.name ?? a.id}</p>
                        <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{a.business_name ?? 'Sem portfólio'} · {a.id} · {a.currency} · {a.timezone} · {ACCOUNT_STATUS[a.account_status ?? 0] ?? '—'}</p>
                        <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Investimento total da conta: <b className="fc-num" style={{ color: 'var(--fc-text-900)' }}>{a.amount_spent != null ? brlFmt(a.amount_spent, true) : '—'}</b>{a.spend_cap ? ` · limite de gastos ${brlFmt(a.spend_cap)}` : ' · sem limite de gastos definido'}</p>
                      </div>
                      <Pill tone={STATE_LABEL[a.sync_status]?.tone ?? 'muted'}>{a.sync_status === 'syncing' ? <Loader2 size={11} className="animate-spin" /> : a.sync_status === 'ok' ? <CheckCircle2 size={11} /> : null}{STATE_LABEL[a.sync_status]?.label ?? a.sync_status}</Pill>
                    </div>
                    <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Última sincronização bem-sucedida: <b>{at(a.last_success_at)}</b> · tentativa: {at(a.last_sync_at)} · automática a cada 2 horas</p>
                    {a.last_error && a.sync_status !== 'ok' && <p className="mt-2 rounded-xl px-3 py-2 text-[12.5px]" style={{ background: TONES.bad.bg, color: TONES.bad.fg }}>{a.last_error}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!!st.runs.length && (
            <section className="fc-tile">
              <SectionHead title="Registro das sincronizações" hint="Cada execução, com o que foi trazido e eventuais erros." />
              <ul className="mt-2 grid gap-1">
                {st.runs.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-[12.5px]" style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-700)' }}>
                    <span>{at(r.started_at)} · {r.trigger === 'cron' ? 'automática' : 'manual'} · {r.since ? `${fmtDayFull(r.since)} a ${fmtDayFull(r.until)}` : ''}</span>
                    <span className="flex items-center gap-2">{r.status === 'ok' ? <span className="fc-num">{r.counts?.campaigns ?? 0} campanhas · {r.counts?.ads ?? 0} anúncios · {r.counts?.insights_ad ?? 0} linhas de métricas · {r.counts?.expenses_changed ?? 0} despesas atualizadas</span> : <span style={{ color: 'var(--fc-pink)' }}>{r.error ?? r.status}</span>}<Pill tone={r.status === 'ok' ? 'good' : r.status === 'running' ? 'info' : 'bad'}>{r.status === 'ok' ? 'ok' : r.status === 'running' ? 'rodando' : 'erro'}</Pill></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {(tab === 'campaigns' || tab === 'ads') && (active.length ? <Performance level={tab} accounts={active} /> : (
        <section className="fc-tile"><Empty icon={<Megaphone size={22} />} title="Nenhuma conta sincronizada" text="Conecte a Meta e escolha a conta de anúncios em Contas de anúncios." action={<Button onClick={() => setTab('accounts')}>Ir para Contas de anúncios</Button>} /></section>
      ))}
    </div>
  );
}

// ───────────── Campanhas / conjuntos / anúncios com métricas do período ─────────────
function Performance({ level, accounts }: { level: 'campaigns' | 'ads'; accounts: Acc[] }) {
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [custom, setCustom] = useState(() => periodRange('30d'));
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const [sub, setSub] = useState<'adset' | 'ad'>('ad');
  const [objs, setObjs] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [ins, setIns] = useState<Ins[] | null>(null);
  const [campaignFilter, setCampaignFilter] = useState('');
  const [compare, setCompare] = useState<Set<string>>(new Set());
  const hidden = useValuesHidden();
  const lvl = level === 'campaigns' ? 'campaign' : sub;

  useEffect(() => {
    setIns(null); setCompare(new Set());
    const table = lvl === 'campaign' ? 'hq_ad_campaigns' : lvl === 'adset' ? 'hq_ad_sets' : 'hq_ads';
    Promise.all([
      db.from(table).select('*').in('account_id', accounts.map((a) => a.id)).limit(2000),
      db.from('hq_ad_campaigns').select('id, name').in('account_id', accounts.map((a) => a.id)),
      db.from('hq_ad_insights_daily').select('level, object_id, date, campaign_id, adset_id, spend, impressions, reach, clicks, link_clicks, landing_page_views, leads, registrations, trials, purchases').eq('level', lvl).gte('date', range.from).lte('date', range.to).limit(20000),
    ]).then(([o, c, i]: any[]) => { setObjs(o.data ?? []); setNames(Object.fromEntries((c.data ?? []).map((x: any) => [x.id, x.name]))); setIns(i.data ?? []); });
  }, [lvl, range, accounts]);

  const rows = useMemo(() => {
    const by = new Map<string, Ins[]>();
    for (const r of ins ?? []) { const l = by.get(r.object_id) ?? []; l.push(r); by.set(r.object_id, l); }
    return objs.filter((o) => !campaignFilter || o.campaign_id === campaignFilter || o.id === campaignFilter)
      .map((o) => ({ o, a: aggregate(by.get(o.id) ?? []) }))
      .sort((x, y) => y.a.spend - x.a.spend || (y.o.effective_status === 'ACTIVE' ? 1 : 0) - (x.o.effective_status === 'ACTIVE' ? 1 : 0));
  }, [objs, ins, campaignFilter]);
  const total = useMemo(() => aggregate(ins ?? []), [ins]);
  const money = (v: number | null) => (v == null ? '—' : hidden ? 'R$ •••' : brlFmt(v, true));
  const cmp = rows.filter((r) => compare.has(r.o.id));

  const Cols = ({ a }: { a: Agg }) => (<>
    <td className="text-right fc-num font-bold">{money(a.spend)}</td><td className="text-right fc-num">{intFmt(a.impressions)}</td><td className="text-right fc-num">{lvl === 'ad' ? '—' : intFmt(a.reach || null)}</td>
    <td className="text-right fc-num">{a.reach ? (a.impressions / a.reach).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—'}</td>
    <td className="text-right fc-num">{intFmt(a.link_clicks)}</td><td className="text-right fc-num">{pct(ctr(a), 2)}</td><td className="text-right fc-num">{money(cpc(a))}</td><td className="text-right fc-num">{money(cpm(a))}</td>
    <td className="text-right fc-num">{intFmt(a.leads)} · {intFmt(a.trials)}</td><td className="text-right fc-num">{money(per(a.spend, a.trials || a.leads))}</td>
  </>);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodPicker value={period} onChange={setPeriod} custom={custom} onCustom={setCustom} />
        {level === 'ads' && <PillTabs<'adset' | 'ad'> value={sub} onChange={setSub} options={[{ value: 'adset', label: 'Conjuntos' }, { value: 'ad', label: 'Anúncios' }]} />}
      </div>
      <section className="rounded-2xl px-4 py-2.5 text-[12.5px]" style={{ background: TONES.info.bg, color: TONES.info.fg }}>
        Fonte: Meta Ads, como a Meta informa (janela de atribuição da própria Meta). Leads e testes daqui <b>não</b> são os cadastros do FestCore — a comparação com cadastros e assinaturas reais entra no painel de atribuição (3C).
        Última sincronização: {at(accounts[0].last_success_at)}.
      </section>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {[['Investimento', money(total.spend)], ['Impressões', intFmt(total.impressions)], ['Cliques no link', intFmt(total.link_clicks)], ['CTR', pct(ctr(total), 2)], ['CPC', money(cpc(total))], ['CPM', money(cpm(total))]].map(([k, v]) => (
          <div key={k} className="fc-tile !p-3.5"><p className="text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{k}</p><p className="fc-num mt-1 text-[1.2rem] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{v}</p></div>
        ))}
      </div>
      <section className="fc-tile overflow-x-auto">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionHead title={lvl === 'campaign' ? 'Campanhas' : lvl === 'adset' ? 'Conjuntos de anúncios' : 'Anúncios'} hint="Marque 2 ou mais para comparar lado a lado." />
          {lvl !== 'campaign' && <select value={campaignFilter} onChange={(e) => setCampaignFilter(e.target.value)} className="hq-input h-10 w-auto min-w-[200px]" aria-label="Campanha"><option value="">Todas as campanhas</option>{Object.entries(names).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>}
        </div>
        {ins == null ? <div className="h-40 animate-pulse rounded-2xl bg-black/[0.04]" /> : !rows.length ? <p className="py-6 text-center text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Nada encontrado nesta conta.</p> : (
          <table className="w-full min-w-[1180px] text-[13px] [&_td]:whitespace-nowrap [&_td]:px-2.5 [&_td]:py-3 [&_td]:align-middle [&_th]:whitespace-nowrap [&_th]:px-2.5 [&_th]:py-2 [&_th]:align-bottom [&_td:first-child]:pl-1 [&_th:first-child]:pl-1">
            <thead><tr className="text-left text-[11px] uppercase tracking-[0.06em]" style={{ color: 'var(--fc-text-300)' }}>
              <th className="w-8 py-2" /><th>Nome</th><th>Status</th><th>{lvl === 'campaign' ? 'Objetivo · orçamento' : lvl === 'adset' ? 'Público · posicionamentos · lance' : 'Criativo'}</th>
              <th className="text-right">Investimento</th><th className="text-right">Impressões</th><th className="text-right">Alcance</th><th className="text-right">Freq.</th><th className="text-right">Cliques</th><th className="text-right">CTR</th><th className="text-right">CPC</th><th className="text-right">CPM</th><th className="text-right">Leads · testes (Meta)</th><th className="text-right">Custo/resultado</th>
            </tr></thead>
            <tbody>{rows.map(({ o, a }) => (
              <tr key={o.id} className="border-t" style={{ borderColor: 'var(--fc-border)' }}>
                <td><input type="checkbox" aria-label="Comparar" className="h-4 w-4 accent-[var(--fc-primary)]" checked={compare.has(o.id)} onChange={(e) => { const s = new Set(compare); if (e.target.checked) s.add(o.id); else s.delete(o.id); setCompare(s); }} /></td>
                <td className="!whitespace-normal min-w-[200px] max-w-[240px]"><p className="font-bold" style={{ color: 'var(--fc-text-900)' }}>{o.name}</p>{lvl !== 'campaign' && <p className="truncate text-[11.5px]" style={{ color: 'var(--fc-text-500)' }}>{names[o.campaign_id] ?? ''}</p>}</td>
                <td><Pill tone={o.effective_status === 'ACTIVE' ? 'good' : ['DISAPPROVED', 'WITH_ISSUES'].includes(o.effective_status) ? 'bad' : 'muted'}>{EFFECTIVE[o.effective_status] ?? o.effective_status ?? '—'}</Pill></td>
                <td className="!whitespace-normal min-w-[220px] max-w-[280px] text-[12px]" style={{ color: 'var(--fc-text-700)' }}>
                  {lvl === 'campaign' && <>{o.objective ?? '—'} · {o.daily_budget ? `${money(o.daily_budget)}/dia` : o.lifetime_budget ? `${money(o.lifetime_budget)} total` : 'orçamento no conjunto'}</>}
                  {lvl === 'adset' && <>{o.audience_summary || '—'}<br /><span style={{ color: 'var(--fc-text-500)' }}>{o.placements || '—'} · {o.optimization_goal ?? ''} · {o.bid_strategy ?? 'lance automático'}{o.daily_budget ? ` · ${money(o.daily_budget)}/dia` : ''}</span></>}
                  {lvl === 'ad' && <div className="flex gap-2">{o.thumbnail_url && <img src={o.thumbnail_url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />}<div className="min-w-0"><p className="truncate font-semibold">{o.title ?? '—'}</p><p className="line-clamp-2" style={{ color: 'var(--fc-text-500)' }}>{o.body ?? ''}</p><p style={{ color: 'var(--fc-text-500)' }}>{o.format ?? ''}{o.cta ? ` · ${o.cta}` : ''}</p></div></div>}
                </td>
                <Cols a={a} />
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      {cmp.length >= 2 && (
        <section className="fc-tile">
          <SectionHead title={`Comparando ${cmp.length}`} hint="Mesmo período e mesma fonte (Meta)." />
          <div className="mt-3 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${Math.min(cmp.length, 4)}, minmax(0,1fr))` }}>
            {cmp.slice(0, 4).map(({ o, a }) => (
              <div key={o.id} className="rounded-2xl p-3.5 text-[13px]" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
                <p className="line-clamp-2 font-bold" style={{ color: 'var(--fc-text-900)' }}>{o.name}</p>
                {[['Investimento', money(a.spend)], ['Cliques', intFmt(a.link_clicks)], ['CTR', pct(ctr(a), 2)], ['CPC', money(cpc(a))], ['CPM', money(cpm(a))], ['Leads (Meta)', intFmt(a.leads)], ['Testes (Meta)', intFmt(a.trials)], ['Custo por teste', money(per(a.spend, a.trials))]].map(([k, v]) => (
                  <div key={k} className="mt-1 flex justify-between gap-2"><span style={{ color: 'var(--fc-text-500)' }}>{k}</span><b className="fc-num">{v}</b></div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
      <p className="text-center text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}><ExternalLink size={11} className="mr-1 inline" />Dados de leitura. Para criar, pausar ou mudar orçamento, use o Gerenciador de Anúncios (a execução pelo FestCore, com aprovação, fica para a 3F).</p>
    </>
  );
}
