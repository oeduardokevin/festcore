// Peças dos formulários em folha (Novo cliente, Novo contrato): campo com rótulo, bloco com título e escolha em botões.
import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

export const INPUT = 'h-12 w-full rounded-2xl border bg-white px-3.5 text-[15px] outline-none transition-all placeholder:text-[#98A2B3] focus:border-[#5B50F0] focus:ring-4 focus:ring-[rgb(91_80_240/0.12)]';
export const inputStyle = { borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-900)' } as const;

export function Field({ label, required, error, hint, children }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label className="block text-[13px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>
        {label}{required && <span className="ml-0.5 text-[#D92D20]" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#D92D20]"><AlertCircle size={13} className="shrink-0" /> {error}</p>
      ) : hint ? <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</p> : null}
    </div>
  );
}

export function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3.5 border-t pt-4 first:border-t-0 first:pt-0" style={{ borderColor: 'var(--fc-line)' }}>
      <div>
        <h3 className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--fc-text-500)' }}>{title}</h3>
        {hint && <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? ('' as T) : o.value)}
                  className="h-11 rounded-full border px-4 text-[14px] font-semibold transition"
                  style={on ? { background: 'var(--fc-primary)', borderColor: 'var(--fc-primary)', color: '#fff' } : { background: '#fff', borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-700)' }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function FooterButtons({ onCancel, onSave, saving, saveLabel }: { onCancel: () => void; onSave: () => void; saving?: boolean; saveLabel: string }) {
  return (
    <div className="flex gap-2.5">
      <button type="button" onClick={onCancel} className="h-12 rounded-2xl border px-5 text-[15px] font-semibold" style={{ borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-700)' }}>Cancelar</button>
      <button type="button" onClick={onSave} disabled={saving} className="h-12 flex-1 rounded-2xl text-[15px] font-bold text-white transition hover:opacity-95 disabled:opacity-60" style={{ background: 'var(--fc-primary)' }}>
        {saving ? 'Salvando…' : saveLabel}
      </button>
    </div>
  );
}
