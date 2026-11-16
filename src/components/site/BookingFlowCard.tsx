// "Valores e reserva" → como o cliente reserva pelo site: tipos de evento, adicionais com preço,
// sinal (%) e até quando a agenda fica aberta. Mostra um exemplo do cálculo para quem é leigo.
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CalendarRange, Clock, Gift, Loader2, PartyPopper, Percent, Plus, Save, ShieldCheck, ShoppingBag, Star, Trash2, X } from 'lucide-react';
import { Switch } from './BlocksEditor';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_EVENT_TYPES, formatBRL, normalizePublicSite, type SiteAddon, type SitePackage, type SpecialDate } from '@/lib/publicSite';
import { parseSettings } from './useSiteDraft';

const inputCls = 'w-full rounded-2xl border px-3 text-[14.5px] outline-none focus:ring-2';
const inputSt = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;
const uid = () => Math.random().toString(36).slice(2, 9);

function Head({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}>{icon}</span>
      <div className="min-w-0"><h3 className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{title}</h3><p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{text}</p></div>
    </div>
  );
}

export default function BookingFlowCard({ tenant, onSaved, showToast }: { tenant: any; onSaved: () => void; showToast: (m: string, t?: 'success' | 'error') => void }) {
  const raw = useMemo(() => parseSettings(tenant?.settings), [tenant?.settings]);
  const base = useMemo(() => normalizePublicSite(raw), [raw]);
  const baseHours = Number(raw.reservation_hours) > 0 ? Number(raw.reservation_hours) : 24;
  const [online, setOnline] = useState(base.online_booking);
  const [hours, setHours] = useState(baseHours);
  const [maxDays, setMaxDays] = useState(base.max_days);
  const [specials, setSpecials] = useState<SpecialDate[]>(base.special_dates);
  const [packages, setPackages] = useState<SitePackage[]>(base.packages);
  const [types, setTypes] = useState<string[]>(base.event_types);
  const [addons, setAddons] = useState<SiteAddon[]>(base.addons);
  const [deposit, setDeposit] = useState<string>(base.deposit_percent ? String(base.deposit_percent) : '');
  const [months, setMonths] = useState<number>(base.booking_months);
  const [newType, setNewType] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setTypes(base.event_types); setAddons(base.addons); setDeposit(base.deposit_percent ? String(base.deposit_percent) : ''); setMonths(base.booking_months);
    setOnline(base.online_booking); setHours(baseHours); setMaxDays(base.max_days); setSpecials(base.special_dates); setPackages(base.packages);
  }, [base, baseHours]);

  const cleanSpecials = specials.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number(x.price) > 0).map((x) => ({ date: x.date, price: Number(x.price), ...(x.label?.trim() ? { label: x.label.trim() } : {}) })).sort((a, b) => a.date.localeCompare(b.date));
  const dirty = JSON.stringify([types, addons, deposit ? Number(deposit) : null, months, online, hours, maxDays, specials, packages]) !== JSON.stringify([base.event_types, base.addons, base.deposit_percent, base.booking_months, base.online_booking, baseHours, base.max_days, base.special_dates, base.packages]);
  const addType = () => { const v = newType.trim(); if (v && !types.includes(v) && types.length < 16) setTypes([...types, v]); setNewType(''); };
  const example = base.price_from || Object.values(base.day_prices).find(Boolean) || 1000;
  const dep = Number(deposit) > 0 ? Math.min(100, Number(deposit)) : 0;

  const save = async () => {
    if (!tenant?.id) return;
    const cleanAddons = addons.map((a) => ({ ...a, name: a.name.trim(), price: Number(a.price) || 0, desc: a.desc?.trim() || undefined })).filter((a) => a.name);
    setSaving(true);
    const current = parseSettings(tenant.settings);
    const { error } = await (supabase as any).from('tenants').update({
      settings: { ...current, reservation_hours: hours, public_site: { ...(current.public_site || {}), event_types: types.length ? types : DEFAULT_EVENT_TYPES, addons: cleanAddons, deposit_percent: dep || null, booking_months: months, online_booking: online, max_days: maxDays, special_dates: cleanSpecials,
        packages: packages.filter((p) => p.name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(p.date)).map((p) => ({ ...p, name: p.name.trim(), price: Number(p.price) || 0 })) } },
    }).eq('id', tenant.id);
    setSaving(false);
    if (error) { showToast('Não foi possível salvar agora.', 'error'); return; }
    onSaved();
  };

  return (
    <section className="fc-tile fc-rise space-y-5" aria-label="Como o cliente reserva">
      <div>
        <h2 className="text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Como o cliente reserva</h2>
        <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>O cliente escolhe a data, o tipo de festa e os adicionais e vê o total com o sinal na hora.</p>
      </div>

      <div className="rounded-[20px] border p-3.5" style={{ borderColor: online ? 'color-mix(in oklab, var(--fc-primary) 35%, var(--fc-line))' : 'var(--fc-line)', background: online ? 'color-mix(in oklab, var(--fc-primary) 5%, transparent)' : 'transparent' }}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><ShieldCheck size={18} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Reserva automática pelo site</h3>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
              {online
                ? 'Ligada: o cliente preenche nome, WhatsApp e CPF, a data fica guardada, o contrato é criado sozinho e ele assina e paga o sinal (Pix, ou cartão se estiver ligado em Recebimentos). Você recebe um aviso.'
                : 'Desligada: o cliente só manda o pedido pelo seu WhatsApp e você faz o contrato depois.'}
            </p>
          </div>
          <Switch on={online} onChange={setOnline} label="Reserva automática pelo site" />
        </div>
        {online && (
          <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--fc-line)' }}>
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}><Clock size={14} />Por quanto tempo a data fica guardada esperando assinatura e sinal?</p>
            <div className="flex flex-wrap gap-2">
              {[2, 6, 12, 24, 48].map((h) => (
                <button key={h} type="button" onClick={() => setHours(h)} aria-pressed={hours === h}
                        className="min-h-[44px] rounded-2xl border px-3.5 text-[13.5px] font-bold"
                        style={{ borderColor: hours === h ? 'var(--fc-primary)' : 'var(--fc-line)', background: hours === h ? 'color-mix(in oklab, var(--fc-primary) 9%, transparent)' : 'var(--fc-surface)', color: 'var(--fc-text-900)' }}>
                  {h} horas
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Sem assinatura e sinal nesse prazo, a data volta a ficar livre sozinha. Sem valor configurado para o dia, o site cai no pedido pelo WhatsApp.</p>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <Head icon={<PartyPopper size={18} />} title="Tipos de evento" text="Aparecem como botões para o cliente tocar." />
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <span key={t} className="inline-flex min-h-[40px] items-center gap-1 rounded-full border pl-3.5 pr-1 text-[13.5px] font-semibold" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }}>
              {t}
              <button type="button" onClick={() => setTypes(types.filter((x) => x !== t))} aria-label={`Remover ${t}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-black/5" style={{ color: 'var(--fc-text-500)' }}><X size={14} /></button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={newType} onChange={(e) => setNewType(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addType(); } }} maxLength={40} placeholder="Ex.: Formatura" className={`${inputCls} h-11`} style={inputSt} />
          <button type="button" onClick={addType} disabled={!newType.trim()} className="fc-chip-btn !min-h-11 shrink-0 disabled:opacity-40"><Plus size={15} /> Adicionar</button>
        </div>
      </div>

      <div className="space-y-2.5">
        <Head icon={<ShoppingBag size={18} />} title="Adicionais" text="Extras que o cliente pode marcar e que somam no total (ex.: decoração, limpeza, hora extra)." />
        {addons.map((a, i) => (
          <div key={a.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl border p-2.5 sm:grid-cols-[1fr_130px_auto]" style={{ borderColor: 'var(--fc-line)' }}>
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <input value={a.name} maxLength={50} placeholder="Nome do adicional" onChange={(e) => setAddons(addons.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className={`${inputCls} h-11 font-semibold`} style={inputSt} />
              <input value={a.desc || ''} maxLength={80} placeholder="Detalhe (opcional)" onChange={(e) => setAddons(addons.map((x, j) => (j === i ? { ...x, desc: e.target.value } : x)))} className={`${inputCls} h-10 text-[13px]`} style={inputSt} />
            </div>
            <label className="relative block h-11">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-bold" style={{ color: 'var(--fc-text-500)' }}>R$</span>
              <input inputMode="decimal" value={a.price || ''} placeholder="0" aria-label={`Preço de ${a.name || 'adicional'}`} onChange={(e) => setAddons(addons.map((x, j) => (j === i ? { ...x, price: Number(e.target.value.replace(',', '.')) || 0 } : x)))} className={`${inputCls} h-11 pl-9 font-bold`} style={inputSt} />
            </label>
            <button type="button" onClick={() => setAddons(addons.filter((_, j) => j !== i))} aria-label="Remover adicional" className="grid h-11 w-11 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
          </div>
        ))}
        {addons.length < 20 && <button type="button" onClick={() => setAddons([...addons, { id: uid(), name: '', price: 0 }])} className="flex h-11 items-center gap-1.5 rounded-2xl px-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Adicionar extra</button>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2.5">
          <Head icon={<Percent size={18} />} title="Sinal para garantir a data" text={online ? "Com a reserva automática, \"Sem sinal\" vira 30%." : "Deixe \"Sem sinal\" para não mostrar sinal."} />
          <div className="flex flex-wrap gap-2">
            {['', '20', '30', '50'].map((v) => (
              <button key={v || 'none'} type="button" onClick={() => setDeposit(v)} aria-pressed={deposit === v}
                      className="min-h-[44px] rounded-2xl border px-3.5 text-[13.5px] font-bold"
                      style={{ borderColor: deposit === v ? 'var(--fc-primary)' : 'var(--fc-line)', background: deposit === v ? 'color-mix(in oklab, var(--fc-primary) 9%, transparent)' : 'transparent', color: 'var(--fc-text-900)' }}>
                {v ? `${v}%` : 'Sem sinal'}
              </button>
            ))}
            <label className="relative w-24"><input inputMode="numeric" value={['', '20', '30', '50'].includes(deposit) ? '' : deposit} onChange={(e) => setDeposit(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Outro" aria-label="Outra porcentagem" className={`${inputCls} h-11 pr-7`} style={inputSt} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>%</span></label>
          </div>
          {dep > 0 && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Exemplo: festa de {formatBRL(example)} → sinal de <b style={{ color: 'var(--fc-text-900)' }}>{formatBRL(Math.round(example * dep) / 100)}</b> e restante de {formatBRL(example - Math.round(example * dep) / 100)}.</p>}
        </div>
        <div className="space-y-2.5">
          <Head icon={<CalendarRange size={18} />} title="Agenda aberta no site" text="Até quantos meses à frente o cliente pode reservar." />
          <div className="flex flex-wrap gap-2">
            {[6, 12, 18, 24].map((m) => (
              <button key={m} type="button" onClick={() => setMonths(m)} aria-pressed={months === m}
                      className="min-h-[44px] rounded-2xl border px-3.5 text-[13.5px] font-bold"
                      style={{ borderColor: months === m ? 'var(--fc-primary)' : 'var(--fc-line)', background: months === m ? 'color-mix(in oklab, var(--fc-primary) 9%, transparent)' : 'transparent', color: 'var(--fc-text-900)' }}>
                {m} meses
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2.5">
          <Head icon={<CalendarDays size={18} />} title="Várias diárias" text="Deixa o cliente reservar dias seguidos (ex.: montagem no dia anterior). Cada dia soma o seu valor." />
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" onClick={() => setMaxDays(n)} aria-pressed={maxDays === n}
                      className="min-h-[44px] rounded-2xl border px-3.5 text-[13.5px] font-bold"
                      style={{ borderColor: maxDays === n ? 'var(--fc-primary)' : 'var(--fc-line)', background: maxDays === n ? 'color-mix(in oklab, var(--fc-primary) 9%, transparent)' : 'transparent', color: 'var(--fc-text-900)' }}>
                {n === 1 ? 'Só 1 dia' : `Até ${n} dias`}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2.5">
          <Head icon={<Star size={18} />} title="Datas especiais" text="Um valor diferente para um dia específico (Réveillon, Natal, Dia das Mães…). Aparece com estrela na agenda." />
          {specials.map((x, i) => (
            <div key={i} className="grid grid-cols-[1fr_110px_auto] gap-2">
              <input type="date" value={x.date} aria-label="Data" onChange={(e) => setSpecials(specials.map((y, j) => (j === i ? { ...y, date: e.target.value } : y)))} className={`${inputCls} h-11`} style={inputSt} />
              <label className="relative block h-11"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-bold" style={{ color: 'var(--fc-text-500)' }}>R$</span>
                <input inputMode="decimal" value={x.price || ''} placeholder="0" aria-label="Valor" onChange={(e) => setSpecials(specials.map((y, j) => (j === i ? { ...y, price: Number(e.target.value.replace(',', '.')) || 0 } : y)))} className={`${inputCls} h-11 pl-9 font-bold`} style={inputSt} /></label>
              <button type="button" onClick={() => setSpecials(specials.filter((_, j) => j !== i))} aria-label="Remover data especial" className="grid h-11 w-11 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
              <input value={x.label || ''} maxLength={40} placeholder="Nome (opcional), ex.: Réveillon" onChange={(e) => setSpecials(specials.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} className={`${inputCls} col-span-3 h-10 text-[13px]`} style={inputSt} />
            </div>
          ))}
          {specials.length < 60 && <button type="button" onClick={() => setSpecials([...specials, { date: '', price: 0 }])} className="flex h-11 items-center gap-1.5 rounded-2xl px-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Adicionar data especial</button>}
        </div>
      </div>

      <div className="space-y-2.5">
        <Head icon={<Gift size={18} />} title="Pacotes de datas" text="Dias que só se alugam juntos, por um valor único. Ex.: Réveillon (31/12 + 01/01) e Natal (24/12 + 25/12). No site, tocar em qualquer dia do pacote escolhe os dois." />
        {packages.map((p, i) => {
          const upd = (patch: Partial<SitePackage>) => setPackages(packages.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <div key={p.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: 'var(--fc-line)' }}>
              <div className="flex gap-2">
                <input value={p.name} maxLength={40} placeholder="Nome do pacote" aria-label="Nome do pacote" onChange={(e) => upd({ name: e.target.value })} className={`${inputCls} h-11 font-semibold`} style={inputSt} />
                <button type="button" onClick={() => setPackages(packages.filter((_, j) => j !== i))} aria-label="Remover pacote" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
              </div>
              <div className="grid grid-cols-[1.2fr_0.8fr_1fr] gap-2">
                <label className="block"><span className="mb-1 block text-[11.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Primeiro dia</span>
                  <input type="date" value={p.date} onChange={(e) => upd({ date: e.target.value })} className={`${inputCls} h-11`} style={inputSt} /></label>
                <label className="block"><span className="mb-1 block text-[11.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Dias</span>
                  <select value={p.days} onChange={(e) => upd({ days: Number(e.target.value) })} className={`${inputCls} h-11`} style={inputSt}>{[2, 3, 4].map((n) => <option key={n} value={n}>{n} dias</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[11.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Valor do pacote</span>
                  <span className="relative block h-11"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-bold" style={{ color: 'var(--fc-text-500)' }}>R$</span>
                  <input inputMode="decimal" value={p.price || ''} placeholder="0" onChange={(e) => upd({ price: Number(e.target.value.replace(',', '.')) || 0 })} className={`${inputCls} h-11 pl-9 font-bold`} style={inputSt} /></span></label>
              </div>
              <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>
                <input type="checkbox" checked={p.yearly} onChange={(e) => upd({ yearly: e.target.checked })} className="h-5 w-5" /> Repete todo ano
              </label>
              {p.price <= 0 && <p className="text-[12px]" style={{ color: 'var(--fc-receivable)' }}>Sem valor, o site mostra o pacote mas o cliente combina o preço pelo WhatsApp.</p>}
            </div>
          );
        })}
        <div className="flex flex-wrap gap-2">
          {(() => {
            const y = new Date().getFullYear();
            const presets = [
              { name: 'Réveillon', date: `${y}-12-31` },
              { name: 'Natal', date: `${y}-12-24` },
            ].filter((pr) => !packages.some((p) => p.date.slice(5) === pr.date.slice(5)));
            return presets.map((pr) => (
              <button key={pr.name} type="button" onClick={() => setPackages([...packages, { id: uid(), name: pr.name, date: pr.date, days: 2, price: 0, yearly: true }])}
                      className="fc-chip-btn !min-h-11"><Plus size={15} /> {pr.name} ({pr.date.slice(8, 10)}/12 + {pr.name === 'Natal' ? '25/12' : '01/01'})</button>
            ));
          })()}
          {packages.length < 20 && <button type="button" onClick={() => setPackages([...packages, { id: uid(), name: '', date: '', days: 2, price: 0, yearly: true }])} className="flex h-11 items-center gap-1.5 rounded-2xl px-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Outro pacote</button>}
        </div>
      </div>

      <button type="button" onClick={save} disabled={!dirty || saving}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white transition disabled:opacity-45" style={{ background: 'var(--fc-primary)' }}>
        {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={16} />} {saving ? 'Salvando…' : dirty ? 'Salvar como o cliente reserva' : 'Tudo salvo'}
      </button>
    </section>
  );
}
