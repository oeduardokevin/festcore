// Feriados da agenda: os nacionais já vêm calculados (inclusive Carnaval, Sexta-feira Santa e Corpus Christi);
// o espaço adiciona os da sua cidade/estado e escolhe se feriado abre para festa e cobra como domingo.
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Sheet } from '@/components/kit/Sheet';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { nationalHolidays, normalizeLocalHolidays, type LocalHoliday } from '@/lib/holidays';
import { Switch } from '@/components/site/BlocksEditor';

const parse = (s: unknown) => { if (typeof s === 'string') { try { return JSON.parse(s); } catch { return {}; } } return (s as any) || {}; };
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const fmt = (iso: string, withYear = false) => {
  const d = new Date(iso + 'T12:00:00');
  return withYear ? d.toLocaleDateString('pt-BR') : `${WD[d.getDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};

export function HolidaysSheet({ open, onClose, year, onSaved }: { open: boolean; onClose: () => void; year: number; onSaved: () => void }) {
  const { tenant, refreshTenant } = useTenant();
  const settings = useMemo(() => parse((tenant as any)?.settings), [tenant]);
  const ps = settings.public_site || {};
  const [local, setLocal] = useState<LocalHoliday[]>([]);
  const [opens, setOpens] = useState(true);
  const [asSunday, setAsSunday] = useState(true);
  const [draft, setDraft] = useState<LocalHoliday>({ date: '', name: '', yearly: true });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLocal(normalizeLocalHolidays(ps.holidays));
    setOpens(ps.holidays_open !== false);
    setAsSunday(ps.holiday_as_sunday !== false);
    setDraft({ date: '', name: '', yearly: true });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const nat = nationalHolidays(year);
  const add = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !draft.name.trim()) { toast.error('Escolha a data e escreva o nome do feriado.'); return; }
    setLocal((l) => [...l.filter((h) => h.date !== draft.date), { ...draft, name: draft.name.trim() }].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5))));
    setDraft({ date: '', name: '', yearly: true });
  };

  const save = async () => {
    if (!tenant?.id) return;
    setSaving(true);
    const current = parse((tenant as any).settings);
    const { error } = await (supabase as any).from('tenants').update({
      settings: { ...current, public_site: { ...(current.public_site || {}), holidays: local, holidays_open: opens, holiday_as_sunday: asSunday } },
    }).eq('id', tenant.id);
    setSaving(false);
    if (error) { toast.error('Não foi possível salvar os feriados.'); return; }
    toast.success('Feriados salvos');
    refreshTenant();
    onSaved();
    onClose();
  };

  const input = 'h-12 w-full rounded-2xl border px-3 text-[15px] font-semibold outline-none focus:ring-2';
  const inputStyle = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;

  return (
    <Sheet open={open} onClose={onClose} icon={<CalendarDays size={22} />} title="Feriados" subtitle="Aparecem na agenda e no seu site de reservas."
           footer={
             <button type="button" onClick={save} disabled={saving}
                     className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--fc-text-900)' }}>
               {saving && <Loader2 size={16} className="animate-spin" />} {saving ? 'Salvando…' : 'Salvar feriados'}
             </button>
           }>
      <div className="space-y-4">
        <div className="divide-y rounded-2xl border" style={{ borderColor: 'var(--fc-line)' }}>
          <div className="flex min-h-[64px] items-center gap-3 px-3" style={{ borderColor: 'var(--fc-line)' }}>
            <div className="min-w-0 flex-1"><p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Feriado abre para festa</p><p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Mesmo que caia num dia em que você não faz eventos.</p></div>
            <Switch on={opens} onChange={setOpens} label="Feriado abre para festa" />
          </div>
          <div className="flex min-h-[64px] items-center gap-3 px-3" style={{ borderColor: 'var(--fc-line)' }}>
            <div className="min-w-0 flex-1"><p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Cobrar como domingo</p><p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Usa o valor de "Domingo e feriados" do site.</p></div>
            <Switch on={asSunday} onChange={setAsSunday} label="Cobrar feriado como domingo" />
          </div>
        </div>

        <section>
          <p className="mb-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Feriados da sua cidade ou estado</p>
          {local.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {local.map((h) => (
                <li key={h.date} className="flex min-h-[48px] items-center gap-3 rounded-2xl border px-3" style={{ borderColor: 'var(--fc-line)' }}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{h.name}</span>
                    <span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{h.yearly ? `Todo ano em ${new Date(h.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}` : `Só em ${fmt(h.date, true)}`}</span>
                  </span>
                  <button type="button" onClick={() => setLocal((l) => l.filter((x) => x.date !== h.date))} aria-label={`Remover ${h.name}`} className="grid h-10 w-10 place-items-center rounded-xl" style={{ color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-2 rounded-2xl border border-dashed p-3" style={{ borderColor: 'var(--fc-line)' }}>
            <div className="grid grid-cols-[1fr_1.3fr] gap-2">
              <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="Data do feriado" className={input} style={inputStyle} />
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={50} placeholder="Ex.: Aniversário da cidade" aria-label="Nome do feriado" className={input} style={inputStyle} />
            </div>
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>
              <input type="checkbox" checked={draft.yearly !== false} onChange={(e) => setDraft({ ...draft, yearly: e.target.checked })} className="h-5 w-5" /> Repete todo ano
            </label>
            <button type="button" onClick={add} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-[14px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)' }}><Plus size={16} /> Adicionar feriado</button>
          </div>
        </section>

        <section>
          <p className="mb-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Feriados nacionais de {year} (automáticos)</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {nat.map((h) => (
              <li key={h.date} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px]" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 3%, transparent)' }}>
                <span className="w-[78px] shrink-0 font-bold tabular-nums" style={{ color: 'var(--fc-text-700)' }}>{fmt(h.date)}</span>
                <span className="truncate" style={{ color: 'var(--fc-text-900)' }}>{h.name}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
