import { useEffect, useState } from 'react';
import { publicBase } from "@/lib/hosts";
import { Globe, Plus, Save, X, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { normalizePublicSite, DAY_PRICE_LABELS, type PublicSiteSettings } from '@/lib/publicSite';

const DAYS = [
  { value: 0, label: 'Dom' }, { value: 1, label: 'Seg' }, { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' }, { value: 4, label: 'Qui' }, { value: 5, label: 'Sex' }, { value: 6, label: 'Sáb' },
];

const AMENITY_SUGGESTIONS = [
  'Piscina', 'Área verde', 'Área coberta', 'Churrasqueira', 'Cozinha equipada',
  'Geladeira e freezer', 'Estacionamento', 'Wi-Fi', 'Som ambiente', 'Banheiros', 'Mesas e cadeiras', 'Playground',
];

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
  return raw as Record<string, any>;
}

export default function PublicSiteSettingsCard({
  tenant, onSave, showToast,
}: {
  tenant: any;
  onSave: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [form, setForm] = useState<PublicSiteSettings>(normalizePublicSite(tenant?.settings));
  const [newAmenity, setNewAmenity] = useState('');
  const [newHour, setNewHour] = useState({ start: '10:00', end: '22:00' });
  const [saving, setSaving] = useState(false);

  useEffect(() => { setForm(normalizePublicSite(tenant?.settings)); }, [tenant?.id, tenant?.settings]);

  const publicUrl = tenant?.slug ? `${publicBase(tenant.slug)}/datas-eventos` : '';

  const toggleDay = (d: number) => setForm(p => {
    const days = p.event_days.includes(d) ? p.event_days.filter(x => x !== d) : [...p.event_days, d].sort();
    return { ...p, event_days: days };
  });

  const addAmenity = (label: string) => {
    const v = label.trim();
    if (!v || form.amenities.includes(v)) return;
    setForm(p => ({ ...p, amenities: [...p.amenities, v] }));
    setNewAmenity('');
  };

  const addHour = () => {
    if (!newHour.start || !newHour.end) return;
    const v = `${newHour.start} às ${newHour.end}`;
    if (form.event_hours.includes(v)) return;
    setForm(p => ({ ...p, event_hours: [...p.event_hours, v] }));
  };

  const save = async () => {
    if (!tenant) return;
    if (!form.event_days.length) { showToast('Escolha pelo menos um dia para eventos', 'error'); return; }
    setSaving(true);
    try {
      const current = parseSettings(tenant.settings);
      const { error } = await (supabase as any)
        .from('tenants')
        .update({ settings: { ...current, public_site: { ...(current.public_site || {}), ...form } } })
        .eq('id', tenant.id);
      if (error) throw error;
      onSave();
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar página pública', 'error');
    } finally {
      setSaving(false);
    }
  };

  const label = 'block text-xs font-bold uppercase tracking-wide mb-1.5';
  const input = 'w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:border-[#5B50F0]';
  const numField = (key: 'capacity' | 'price_from' | 'duration_hours', title: string, placeholder: string) => (
    <div>
      <label className={label} style={{ color: '#667085' }}>{title}</label>
      <input
        type="number" min={0} inputMode="decimal" placeholder={placeholder}
        value={form[key] ?? ''}
        onChange={e => setForm(p => ({ ...p, [key]: e.target.value === '' ? null : Number(e.target.value) }))}
        className={input} style={{ borderColor: '#EAECF0', color: '#0F1117' }}
      />
    </div>
  );

  return (
    <div className="bg-white rounded-2xl border p-5 mt-5 space-y-5" style={{ borderColor: '#EAECF0' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#5B50F014' }}>
            <Globe size={18} color="#5B50F0" />
          </div>
          <div>
            <p className="text-sm font-bold" style={{ color: '#0F1117' }}>Página pública de datas</p>
            <p className="text-xs" style={{ color: '#667085' }}>O que seus clientes veem ao consultar datas. Campos vazios não aparecem no site.</p>
          </div>
        </div>
        {publicUrl && (
          <a href={publicUrl} target="_blank" rel="noopener noreferrer"
             className="flex items-center gap-1 text-xs font-semibold shrink-0" style={{ color: '#5B50F0' }}>
            Ver página <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div>
        <label className={label} style={{ color: '#667085' }}>Dias com eventos</label>
        <div className="flex flex-wrap gap-2">
          {DAYS.map(d => {
            const on = form.event_days.includes(d.value);
            return (
              <button key={d.value} type="button" onClick={() => toggleDay(d.value)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold border transition-all"
                      style={on ? { background: '#5B50F0', color: '#fff', borderColor: '#5B50F0' } : { color: '#667085', borderColor: '#EAECF0' }}>
                {d.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {numField('price_from', 'Preço a partir de (R$)', 'Ex: 900')}
        {numField('capacity', 'Capacidade (pessoas)', 'Ex: 120')}
        {numField('duration_hours', 'Duração do evento (horas)', 'Ex: 10')}
      </div>

      <div>
        <label className={label} style={{ color: '#667085' }}>Valor da diária por tipo de dia (R$)</label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {DAY_PRICE_LABELS.map(({ key, label: l }) => (
            <div key={key}>
              <span className="block text-[12px] font-semibold mb-1" style={{ color: '#475467' }}>{l}</span>
              <input type="number" min={0} inputMode="decimal" placeholder="—"
                     value={form.day_prices[key] ?? ''}
                     onChange={e => setForm(p => ({ ...p, day_prices: { ...p.day_prices, [key]: e.target.value === '' ? null : Number(e.target.value) } }))}
                     className={input} style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
            </div>
          ))}
        </div>
        <p className="text-[12px] mt-1.5" style={{ color: '#98A2B3' }}>Deixe vazio o dia que não deve aparecer no site.</p>
      </div>

      <div>
        <label className={label} style={{ color: '#667085' }}>Horários oferecidos</label>
        <div className="flex flex-wrap gap-2 mb-2">
          {form.event_hours.length === 0 && (
            <span className="text-xs" style={{ color: '#98A2B3' }}>Sem horários próprios: o site mostra opções padrão (08h às 20h, 09h às 21h...).</span>
          )}
          {form.event_hours.map(h => (
            <span key={h} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: '#F2F4F7', color: '#344054' }}>
              {h}
              <button type="button" aria-label={`Remover ${h}`} onClick={() => setForm(p => ({ ...p, event_hours: p.event_hours.filter(x => x !== h) }))}><X size={12} /></button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input type="time" value={newHour.start} onChange={e => setNewHour(p => ({ ...p, start: e.target.value }))} className={input + ' max-w-[130px]'} style={{ borderColor: '#EAECF0' }} />
          <span className="text-xs" style={{ color: '#667085' }}>às</span>
          <input type="time" value={newHour.end} onChange={e => setNewHour(p => ({ ...p, end: e.target.value }))} className={input + ' max-w-[130px]'} style={{ borderColor: '#EAECF0' }} />
          <button type="button" onClick={addHour} className="flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-bold border" style={{ borderColor: '#EAECF0', color: '#344054' }}>
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </div>

      <div>
        <label className={label} style={{ color: '#667085' }}>O que está incluso</label>
        <div className="flex flex-wrap gap-2 mb-2">
          {form.amenities.map(a => (
            <span key={a} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: '#5B50F014', color: '#5B50F0' }}>
              {a}
              <button type="button" aria-label={`Remover ${a}`} onClick={() => setForm(p => ({ ...p, amenities: p.amenities.filter(x => x !== a) }))}><X size={12} /></button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input value={newAmenity} onChange={e => setNewAmenity(e.target.value)}
                 onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addAmenity(newAmenity); } }}
                 placeholder="Ex: Piscina aquecida" className={input} style={{ borderColor: '#EAECF0' }} />
          <button type="button" onClick={() => addAmenity(newAmenity)} className="flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-bold border shrink-0" style={{ borderColor: '#EAECF0', color: '#344054' }}>
            <Plus size={14} /> Adicionar
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {AMENITY_SUGGESTIONS.filter(a => !form.amenities.includes(a)).map(a => (
            <button key={a} type="button" onClick={() => addAmenity(a)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-dashed" style={{ borderColor: '#D0D5DD', color: '#667085' }}>
              + {a}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={save} disabled={saving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #5B50F0bb)' }}>
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar página pública'}
        </button>
      </div>
    </div>
  );
}
