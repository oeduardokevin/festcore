// Peças visuais da Central do CEO, no padrão Finora do FestCore (tokens --fc-*, claro e escuro).
import { useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import { Sheet } from '@/components/kit/Sheet';
import { useValuesHidden } from '@/components/kit/finora';
import { KPI, PERIODS, delta, formatKpi, type KpiDef, type PeriodKey } from '@/lib/hq';

export const TONES = {
  good: { fg: 'var(--fc-green-dk)', bg: 'var(--fc-green-bg)', dot: 'var(--fc-green)' },
  warn: { fg: 'var(--fc-yellow-dk)', bg: 'var(--fc-yellow-bg)', dot: 'var(--fc-yellow)' },
  bad: { fg: 'var(--fc-pink-dk)', bg: 'var(--fc-pink-bg)', dot: 'var(--fc-pink)' },
  info: { fg: 'var(--fc-primary)', bg: 'var(--fc-primary-lt)', dot: 'var(--fc-primary)' },
} as const;

/** Explicação acessível de um indicador: o que é, fórmula, por que importa e (se houver) por que não dá para calcular. */
export function KpiExplain({ def, open, onClose, missing, extra }: { def: KpiDef; open: boolean; onClose: () => void; missing?: string; extra?: ReactNode }) {
  return (
    <Sheet open={open} onClose={onClose} title={def.label} subtitle="Como este indicador funciona" icon={<Info size={20} />}>
      <div className="grid gap-4 pb-4 text-[14.5px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>
        <div><p className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>O que é</p><p>{def.what}</p></div>
        <div className="rounded-2xl p-3.5" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)' }}>
          <p className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>Como é calculado</p>
          <p className="font-medium" style={{ color: 'var(--fc-text-900)' }}>{def.formula}</p>
        </div>
        <div><p className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--fc-text-300)' }}>Por que importa</p><p>{def.why}</p></div>
        {missing && <p className="rounded-xl px-3 py-2.5 text-[13.5px] font-medium" style={{ background: TONES.warn.bg, color: TONES.warn.fg }}>Ainda não calculável: {missing}</p>}
        {extra}
      </div>
    </Sheet>
  );
}

export function DeltaBadge({ curr, prev, better = 'up', compact }: { curr: number | null | undefined; prev: number | null | undefined; better?: 'up' | 'down' | 'none'; compact?: boolean }) {
  const d = delta(curr, prev);
  if (d == null) return <span className="text-[12px] font-medium" style={{ color: 'var(--fc-text-300)' }}>{compact ? '' : 'sem base de comparação'}</span>;
  const up = d > 0;
  const good = better === 'none' || d === 0 ? null : (better === 'up') === up;
  const tone = good == null ? { fg: 'var(--fc-text-500)', bg: 'var(--fc-bg)' } : good ? TONES.good : TONES.bad;
  const Icon = d === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11.5px] font-bold fc-num" style={{ background: tone.bg, color: tone.fg }}>
      <Icon size={12} strokeWidth={2.6} />{d > 0 ? '+' : ''}{d.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
    </span>
  );
}

/** Cartão de indicador. Mostra "—" + motivo quando não dá para calcular. Toque no ⓘ explica o indicador. */
export function KpiCard({ id, value, prev, missing, sub, size = 'md', label, i = 0, money }: {
  id: keyof typeof KPI | string; value: number | null | undefined; prev?: number | null; missing?: string; sub?: ReactNode; size?: 'md' | 'lg'; label?: string; i?: number; money?: boolean;
}) {
  const def = KPI[id] ?? { id, label: label ?? id, what: '', formula: '', why: '', format: money ? 'money' : 'int', better: 'none' } as KpiDef;
  const [open, setOpen] = useState(false);
  const hidden = useValuesHidden();
  const isMoney = def.format === 'money';
  const shown = value == null ? '—' : hidden && isMoney ? 'R$ •••' : formatKpi(value, def.format);
  return (
    <section className="fc-tile fc-rise flex min-w-0 flex-col justify-between gap-2" style={{ ['--i' as string]: i }}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--fc-text-500)' }}>{label ?? def.label}</h3>
        {def.what && (
          <button type="button" onClick={() => setOpen(true)} aria-label={`O que é ${def.label}`} className="-mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-300)' }}>
            <Info size={15} />
          </button>
        )}
      </div>
      <div>
        <p className={`fc-num font-extrabold tracking-[-0.03em] ${size === 'lg' ? 'text-[clamp(1.7rem,4vw,2.25rem)]' : 'text-[1.45rem]'}`} style={{ color: value == null ? 'var(--fc-text-300)' : 'var(--fc-text-900)' }}>{shown}</p>
        <div className="mt-1 flex min-h-[20px] flex-wrap items-center gap-1.5">
          {value == null && missing ? <span className="line-clamp-2 text-[12px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{missing}</span>
            : prev !== undefined ? <><DeltaBadge curr={value} prev={prev} better={def.better} /><span className="text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}>vs. período anterior</span></> : null}
          {sub && <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{sub}</span>}
        </div>
      </div>
      {def.what && <KpiExplain def={def} open={open} onClose={() => setOpen(false)} missing={value == null ? missing : undefined} />}
    </section>
  );
}

export function PeriodPicker({ value, onChange, custom, onCustom }: { value: PeriodKey; onChange: (k: PeriodKey) => void; custom: { from: string; to: string }; onCustom: (r: { from: string; to: string }) => void }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="no-scrollbar -mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-0.5" role="radiogroup" aria-label="Período">
        {PERIODS.map((p) => {
          const on = p.key === value;
          return (
            <button key={p.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(p.key)}
                    className="h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition"
                    style={on ? { background: 'var(--fc-text-900)', color: 'var(--fc-surface)' } : { background: 'var(--fc-surface)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}>
              {p.short}
            </button>
          );
        })}
      </div>
      {value === 'custom' && (
        <div className="flex items-center gap-2">
          <input type="date" aria-label="De" value={custom.from} max={custom.to} onChange={(e) => onCustom({ ...custom, from: e.target.value })} className="hq-input h-9 w-[150px]" />
          <span className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>até</span>
          <input type="date" aria-label="Até" value={custom.to} min={custom.from} onChange={(e) => onCustom({ ...custom, to: e.target.value })} className="hq-input h-9 w-[150px]" />
        </div>
      )}
    </div>
  );
}

export function SectionHead({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[17px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
        {hint && <p className="mt-0.5 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>{label}</span>
      {children}
      {hint && <span className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`hq-input h-11 w-full ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`hq-input h-11 w-full ${p.className ?? ''}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`hq-input min-h-[88px] w-full py-2.5 ${p.className ?? ''}`} />;

export function Button({ children, variant = 'primary', className = '', ...p }: { variant?: 'primary' | 'ghost' | 'dark' | 'danger' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const style = variant === 'primary' ? { background: 'var(--fc-primary)', color: '#fff' }
    : variant === 'dark' ? { background: 'var(--fc-text-900)', color: 'var(--fc-surface)' }
    : variant === 'danger' ? { background: 'var(--fc-pink-bg)', color: 'var(--fc-pink-dk)' }
    : { background: 'var(--fc-surface)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' };
  return (
    <button type="button" {...p} className={`inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-[14px] font-semibold transition active:scale-[.98] disabled:opacity-50 ${className}`} style={style}>
      {children}
    </button>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 px-4 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl" style={{ background: 'var(--fc-primary-lt)', color: 'var(--fc-primary)' }}>{icon}</span>
      <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{title}</p>
      <p className="max-w-sm text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{text}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'info' }: { children: ReactNode; tone?: keyof typeof TONES | 'muted' }) {
  const t = tone === 'muted' ? { fg: 'var(--fc-text-500)', bg: 'var(--fc-bg)' } : TONES[tone];
  return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold" style={{ background: t.bg, color: t.fg }}>{children}</span>;
}

/** Linha simples com área (série mensal). Um eixo só; rótulo do último ponto; dica ao passar o mouse. */
export function LineArea({ data, height = 160, format, label }: { data: { x: string; y: number }[]; height?: number; format: (v: number) => string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const w = 600, pad = 8;
  const max = Math.max(1, ...data.map((d) => d.y));
  const pts = data.map((d, k) => [pad + (k / Math.max(1, data.length - 1)) * (w - pad * 2), height - 22 - (d.y / max) * (height - 40)] as const);
  const line = pts.map((p) => p.join(',')).join(' ');
  const h = hover ?? data.length - 1;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} role="img" aria-label={label}
           onMouseLeave={() => setHover(null)}
           onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * w; setHover(Math.max(0, Math.min(data.length - 1, Math.round(((x - pad) / (w - pad * 2)) * (data.length - 1))))); }}>
        <defs><linearGradient id="hq-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--fc-primary)" stopOpacity=".22" /><stop offset="100%" stopColor="var(--fc-primary)" stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={pad} x2={w - pad} y1={18 + g * (height - 40)} y2={18 + g * (height - 40)} stroke="var(--fc-border)" strokeDasharray="2 4" />)}
        {pts.length > 1 && <polygon points={`${pts[0][0]},${height - 22} ${line} ${pts[pts.length - 1][0]},${height - 22}`} fill="url(#hq-area)" />}
        <polyline points={line} fill="none" stroke="var(--fc-primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {pts[h] && <>
          <line x1={pts[h][0]} x2={pts[h][0]} y1={10} y2={height - 22} stroke="var(--fc-text-300)" strokeWidth="1" />
          <circle cx={pts[h][0]} cy={pts[h][1]} r="5" fill="var(--fc-primary)" stroke="var(--fc-surface)" strokeWidth="2" />
        </>}
        {data.map((d, k) => (k % Math.ceil(data.length / 6) === 0 || k === data.length - 1) && (
          <text key={d.x} x={pts[k][0]} y={height - 4} textAnchor={k === 0 ? 'start' : k === data.length - 1 ? 'end' : 'middle'} fontSize="11" fontWeight="700" fill="var(--fc-text-300)">{d.x}</text>
        ))}
      </svg>
      {data[h] && (
        <div className="pointer-events-none absolute top-0 rounded-lg px-2 py-1 text-[12px] font-bold shadow-sm fc-num"
             style={{ left: `clamp(0px, calc(${(pts[h][0] / w) * 100}% - 50px), calc(100% - 110px))`, background: 'var(--fc-text-900)', color: 'var(--fc-surface)' }}>
          {data[h].x}: {format(data[h].y)}
        </div>
      )}
    </div>
  );
}

/** Barras horizontais para "quanto de cada categoria". */
export function HBars({ rows, format }: { rows: { label: string; value: number; color?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="truncate font-semibold" style={{ color: 'var(--fc-text-700)' }}>{r.label}</span>
            <span className="fc-num font-bold" style={{ color: 'var(--fc-text-900)' }}>{format(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full" style={{ background: 'var(--fc-bg)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color ?? 'var(--fc-primary)' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
