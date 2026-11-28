// Marketing → Regras e alertas (Etapa 3D): limites de proteção, alertas de anomalia e a trava de execução.
// Nada aqui gasta, publica ou altera anúncio. A execução automática está travada em "desligada" no banco.
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button, Empty, Field, Input, SectionHead, TONES } from '@/components/hq/ui';
import type { MktAlert, MktRules } from '@/lib/hqMarketing';

const db = supabase as any;
const toStr = (v: number | null | undefined) => (v == null ? '' : String(v));
const toNum = (s: string) => { const t = s.trim().replace(',', '.'); return t === '' ? null : Number(t); };

export function AlertsList({ alerts, compact }: { alerts: MktAlert[]; compact?: boolean }) {
  if (!alerts.length) return <p className="flex items-center gap-2 text-[13.5px] font-medium" style={{ color: TONES.good.fg }}><CheckCircle2 size={16} /> Nenhum alerta agora: sincronização em dia e gasto dentro dos limites.</p>;
  return (
    <ul className="grid gap-2">
      {alerts.slice(0, compact ? 3 : 20).map((a) => (
        <li key={a.code} className="rounded-2xl px-3.5 py-2.5" style={{ background: TONES[a.tone].bg, color: TONES[a.tone].fg }}>
          <p className="text-[13.5px] font-bold">{a.title}</p>
          <p className="text-[13px]">{a.text}</p>
        </li>
      ))}
    </ul>
  );
}

export default function MarketingRules() {
  const [alerts, setAlerts] = useState<MktAlert[] | null>(null);
  const [rules, setRules] = useState<MktRules | null>(null);
  const [camps, setCamps] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState<Record<string, string>>({});
  const [allowed, setAllowed] = useState<string[]>([]);
  const [restrict, setRestrict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, r, c] = await Promise.all([db.rpc('hq_marketing_alerts'), db.from('hq_marketing_rules').select('*').eq('id', 1).maybeSingle(), db.from('hq_ad_campaigns').select('id, name').order('created_time', { ascending: false })]);
    if (a.error || r.error) { setErr((a.error ?? r.error).message); return; }
    const x = r.data as MktRules;
    setAlerts(a.data as MktAlert[]); setRules(x); setCamps(c.data ?? []);
    setAllowed(x.allowed_campaign_ids ?? []); setRestrict(!!x.restrict_campaigns);
    setF({ daily: toStr(x.daily_budget_max), monthly: toStr(x.monthly_budget_max), perCamp: toStr(x.per_campaign_daily_max), cac: toStr(x.cac_max), cpl: toStr(x.cpl_max), inc: toStr(x.max_increase_pct), from: toStr(x.change_from_hour), to: toStr(x.change_to_hour) });
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    const nums = ['daily', 'monthly', 'perCamp', 'cac', 'cpl', 'inc'].map((k) => toNum(f[k] ?? ''));
    if (nums.some((n) => n != null && (!isFinite(n) || n < 0))) return toast.error('Use só números positivos nos limites.');
    if ((nums[5] ?? 20) > 100) return toast.error('O aumento máximo por mudança vai de 0 a 100%.');
    const from = toNum(f.from ?? ''), to = toNum(f.to ?? '');
    if ((from == null) !== (to == null) || (from != null && to != null && (from < 0 || from > 23 || to < 1 || to > 24 || to <= from))) return toast.error('Horário: informe início (0–23) e fim (1–24), com o fim depois do início, ou deixe os dois vazios.');
    if (restrict && !allowed.length && !window.confirm('Nenhuma campanha está autorizada: todo pedido de verba será marcado como violação. Salvar assim?')) return;
    setSaving(true);
    const { error } = await db.rpc('hq_set_marketing_rules', { p: { daily_budget_max: nums[0], monthly_budget_max: nums[1], per_campaign_daily_max: nums[2], cac_max: nums[3], cpl_max: nums[4], max_increase_pct: nums[5] ?? 20, restrict_campaigns: restrict, allowed_campaign_ids: allowed, change_from_hour: from, change_to_hour: to } });
    setSaving(false);
    if (error) toast.error(error.message); else { toast.success('Regras salvas'); load(); }
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF((cur) => ({ ...cur, [k]: e.target.value }));

  if (err) return <section className="fc-tile"><Empty icon={<AlertTriangle size={22} />} title="Regras indisponíveis" text={err.includes('hq_marketing') ? 'As regras de proteção ainda não foram instaladas no banco (migration da Etapa 3D).' : err} /></section>;
  if (!alerts || !rules) return <div className="grid h-52 place-items-center"><Loader2 className="animate-spin" style={{ color: 'var(--fc-text-300)' }} /></div>;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4">
      <section className="fc-tile grid gap-3">
        <SectionHead title="Alertas agora" hint="Calculados na hora, sem IA e sem custo" />
        <AlertsList alerts={alerts} />
      </section>

      <section className="fc-tile grid gap-3">
        <div className="flex items-start gap-3 rounded-2xl px-4 py-3" style={{ background: TONES.info.bg, color: TONES.info.fg }}>
          <Lock size={18} className="mt-0.5 shrink-0" />
          <p className="text-[13.5px] font-medium"><b>Execução automática: desligada e travada.</b> A integração com a Meta é somente leitura. Os agentes só preparam pedidos na fila de aprovação; as regras abaixo marcam o que passa dos limites, e quem decide é você.</p>
        </div>
        <SectionHead title="Regras de proteção" hint="Deixe em branco o que não quiser limitar" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Field label="Orçamento diário máximo (R$)"><Input inputMode="decimal" value={f.daily ?? ''} onChange={set('daily')} /></Field>
          <Field label="Orçamento mensal máximo (R$)"><Input inputMode="decimal" value={f.monthly ?? ''} onChange={set('monthly')} /></Field>
          <Field label="Máximo por campanha/dia (R$)"><Input inputMode="decimal" value={f.perCamp ?? ''} onChange={set('perCamp')} /></Field>
          <Field label="CAC máximo (R$)"><Input inputMode="decimal" value={f.cac ?? ''} onChange={set('cac')} /></Field>
          <Field label="CPL máximo (R$) · referência"><Input inputMode="decimal" value={f.cpl ?? ''} onChange={set('cpl')} /></Field>
          <Field label="Aumento máximo por mudança (%)"><Input inputMode="decimal" value={f.inc ?? ''} onChange={set('inc')} /></Field>
          <Field label="Alterações a partir das (h)"><Input inputMode="numeric" value={f.from ?? ''} onChange={set('from')} /></Field>
          <Field label="…até as (h)"><Input inputMode="numeric" value={f.to ?? ''} onChange={set('to')} /></Field>
        </div>
        <label className="flex items-center gap-2 text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>
          <input type="checkbox" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} className="h-4 w-4" /> Só campanhas autorizadas
        </label>
        {restrict && (
          <div className="grid gap-1.5 rounded-2xl p-3" style={{ background: 'var(--fc-bg)' }}>
            {!camps.length ? <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Nenhuma campanha sincronizada ainda.</p> : camps.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-[13.5px]" style={{ color: 'var(--fc-text-700)' }}>
                <input type="checkbox" className="h-4 w-4" checked={allowed.includes(c.id)} onChange={(e) => setAllowed((cur) => e.target.checked ? [...cur, c.id] : cur.filter((x) => x !== c.id))} /> {c.name}
              </label>
            ))}
          </div>
        )}
        <div><Button variant="dark" onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar regras'}</Button></div>
        <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Sem decisão automática com dados incompletos: se a última sincronização com a Meta falhar ou passar de 6 horas, todo pedido de verba é marcado.</p>
      </section>
    </div>
  );
}
