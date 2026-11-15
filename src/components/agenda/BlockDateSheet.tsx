// Bloquear datas na agenda: manutenção, reserva para o próprio espaço ou outro motivo.
// A data aparece como ocupada no site público; se marcado, também não aceita visitas.
import { useEffect, useState } from 'react';
import { Ban, Home, Lock, Trash2, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { Sheet } from '@/components/kit/Sheet';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

export type BlockKind = 'manutencao' | 'reserva_propria' | 'outro';
export interface DateBlock {
  id: string;
  start_date: string;
  end_date: string;
  kind: BlockKind;
  note: string | null;
  block_visits: boolean;
}

export const BLOCK_KINDS: { value: BlockKind; label: string; hint: string; icon: typeof Wrench }[] = [
  { value: 'manutencao', label: 'Manutenção', hint: 'Pintura, reforma, limpeza pesada', icon: Wrench },
  { value: 'reserva_propria', label: 'Uso do espaço', hint: 'Reserva para você ou sua família', icon: Home },
  { value: 'outro', label: 'Outro motivo', hint: 'Qualquer outro bloqueio', icon: Lock },
];

export const blockLabel = (k: BlockKind) => BLOCK_KINDS.find((b) => b.value === k)?.label ?? 'Bloqueado';

const fmt = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function BlockDateSheet({ open, onClose, initialDate, editing, onSaved }: {
  open: boolean;
  onClose: () => void;
  initialDate?: string | null;
  editing?: DateBlock | null;
  onSaved: () => void;
}) {
  const { tenant } = useTenant();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [kind, setKind] = useState<BlockKind>('manutencao');
  const [note, setNote] = useState('');
  const [blockVisits, setBlockVisits] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflicts, setConflicts] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const d = editing?.start_date || initialDate || new Date().toISOString().slice(0, 10);
    setStart(d);
    setEnd(editing?.end_date || d);
    setKind(editing?.kind || 'manutencao');
    setNote(editing?.note || '');
    setBlockVisits(editing?.block_visits ?? true);
  }, [open, editing, initialDate]);

  // Avisa se já existe festa contratada no período
  useEffect(() => {
    if (!open || !tenant?.id || !start) { setConflicts([]); return; }
    const to = end && end >= start ? end : start;
    let alive = true;
    supabase.from('contracts').select('event_date, clients(name), status')
      .eq('tenant_id', tenant.id).gte('event_date', start).lte('event_date', to)
      .then(({ data }) => {
        if (!alive) return;
        const list = (data || []).filter((c: any) => !['cancelled', 'cancelado', 'cancelada'].includes(String(c.status || '').toLowerCase()));
        setConflicts(list.map((c: any) => `${fmt(c.event_date)} · ${c.clients?.name || 'festa'}`));
      });
    return () => { alive = false; };
  }, [open, tenant?.id, start, end]);

  const save = async () => {
    if (!tenant?.id || !start) return;
    const to = end && end >= start ? end : start;
    setSaving(true);
    const row = { start_date: start, end_date: to, kind, note: note.trim() || null, block_visits: blockVisits };
    const { error } = editing
      ? await (supabase as any).from('date_blocks').update(row).eq('id', editing.id)
      : await (supabase as any).from('date_blocks').insert({ ...row, tenant_id: tenant.id });
    setSaving(false);
    if (error) { toast.error('Não foi possível salvar o bloqueio. Tente de novo.'); return; }
    toast.success(start === to ? `Dia ${fmt(start)} bloqueado` : `Bloqueado de ${fmt(start)} a ${fmt(to)}`);
    onSaved();
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    setSaving(true);
    const { error } = await (supabase as any).from('date_blocks').delete().eq('id', editing.id);
    setSaving(false);
    if (error) { toast.error('Não foi possível desbloquear agora.'); return; }
    toast.success('Data liberada novamente');
    onSaved();
    onClose();
  };

  const input = 'h-12 w-full rounded-2xl border px-3 text-[15px] font-semibold outline-none focus:ring-2';
  const inputStyle = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;

  return (
    <Sheet open={open} onClose={onClose} icon={<Ban size={22} />} tone="var(--fc-text-700)"
           title={editing ? 'Data bloqueada' : 'Bloquear data'}
           subtitle="A data aparece como ocupada no seu site de reservas."
           footer={
             <div className="flex gap-2">
               {editing && (
                 <button type="button" onClick={remove} disabled={saving}
                         className="flex h-12 items-center justify-center gap-2 rounded-2xl border px-4 text-[14px] font-bold disabled:opacity-50"
                         style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-expense)' }}>
                   <Trash2 size={16} /> Desbloquear
                 </button>
               )}
               <button type="button" onClick={save} disabled={saving || !start}
                       className="flex h-12 flex-1 items-center justify-center rounded-2xl text-[15px] font-bold text-white disabled:opacity-50"
                       style={{ background: 'var(--fc-text-900)' }}>
                 {saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Bloquear'}
               </button>
             </div>
           }>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>De</span>
            <input type="date" value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }}
                   className={input} style={inputStyle} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Até</span>
            <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={input} style={inputStyle} />
          </label>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Motivo</legend>
          <div className="grid gap-2">
            {BLOCK_KINDS.map(({ value, label, hint, icon: Icon }) => {
              const on = kind === value;
              return (
                <button key={value} type="button" onClick={() => setKind(value)} aria-pressed={on}
                        className="flex min-h-[52px] items-center gap-3 rounded-2xl border px-3 text-left transition"
                        style={{ borderColor: on ? 'var(--fc-text-900)' : 'var(--fc-line)', background: on ? 'color-mix(in oklab, var(--fc-text-900) 5%, transparent)' : 'transparent' }}>
                  <Icon size={18} style={{ color: on ? 'var(--fc-text-900)' : 'var(--fc-text-500)' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{label}</span>
                    <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Observação (só a equipe vê)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Ex.: troca do piso do salão"
                 className={input} style={inputStyle} />
        </label>

        <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border px-3" style={{ borderColor: 'var(--fc-line)' }}>
          <input type="checkbox" checked={blockVisits} onChange={(e) => setBlockVisits(e.target.checked)} className="h-5 w-5 accent-current" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Não aceitar visitas nesses dias</span>
            <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Os horários de visita somem do site.</span>
          </span>
        </label>

        {conflicts.length > 0 && (
          <p role="alert" className="rounded-2xl p-3 text-[13px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-expense) 9%, transparent)', color: 'var(--fc-expense)' }}>
            Atenção: já tem festa contratada nesse período ({conflicts.slice(0, 3).join('; ')}{conflicts.length > 3 ? '…' : ''}). O bloqueio não cancela a festa.
          </p>
        )}
      </div>
    </Sheet>
  );
}
