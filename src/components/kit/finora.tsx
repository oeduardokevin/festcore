// Componentes no padrão visual do Finora, com as cores do FestCore (Etapa H).
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ChevronRight, Eye, EyeOff } from 'lucide-react';

// ── Esconder valores (privacidade, como no Finora) ──
const PRIV_KEY = 'fc-hide-values';
const listeners = new Set<() => void>();
const readHidden = () => { try { return localStorage.getItem(PRIV_KEY) === '1'; } catch { return false; } };
export function setValuesHidden(v: boolean) {
  try { localStorage.setItem(PRIV_KEY, v ? '1' : '0'); } catch { /* sem armazenamento */ }
  listeners.forEach((l) => l());
}
// Pessoa da equipe sem a permissão "Financeiro": valores sempre escondidos (Etapa P)
let moneyLocked = false;
export function setMoneyLocked(v: boolean) {
  if (moneyLocked === v) return;
  moneyLocked = v;
  listeners.forEach((l) => l());
}
const readHiddenOrLocked = () => moneyLocked || readHidden();
export function useMoneyLocked() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => moneyLocked, () => false);
}
export function useValuesHidden() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, readHiddenOrLocked, () => false);
}

export const brl = (v: number, cents = false) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/** Valor em reais que respeita o "esconder valores". */
export function Money({ value, cents = false, className = '', tone }: { value: number; cents?: boolean; className?: string; tone?: 'income' | 'expense' | 'auto' }) {
  const hidden = useValuesHidden();
  const color = tone === 'income' ? 'var(--fc-income)' : tone === 'expense' ? 'var(--fc-expense)' : tone === 'auto' ? (value < 0 ? 'var(--fc-expense)' : undefined) : undefined;
  return <span className={`fc-num ${className}`} style={color ? { color } : undefined}>{hidden ? 'R$ •••••' : brl(value, cents)}</span>;
}

export function HideValuesButton({ className = '' }: { className?: string }) {
  const hidden = useValuesHidden();
  const locked = useMoneyLocked();
  if (locked) return null;
  return (
    <button type="button" onClick={() => setValuesHidden(!hidden)} aria-pressed={hidden} aria-label={hidden ? 'Mostrar valores' : 'Esconder valores'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-black/[0.05] ${className}`} style={{ color: 'var(--fc-text-500)' }}>
      {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );
}

/** Bloco (tile). Com onClick vira botão com seta. */
export function Tile({ children, onClick, className = '', i = 0, title, action, arrow = !!onClick, label }: {
  children: ReactNode; onClick?: () => void; className?: string; i?: number; title?: ReactNode; action?: ReactNode; arrow?: boolean; label?: string;
}) {
  const head = (title || action || arrow) && (
    <div className="mb-1 flex items-center justify-between gap-2">
      {title && <div className="text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{title}</div>}
      {action ?? (arrow ? <ChevronRight size={17} style={{ color: 'var(--fc-text-300)' }} /> : null)}
    </div>
  );
  const style = { ['--i' as string]: i };
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={`fc-tile fc-tile-link fc-rise flex flex-col ${className}`} style={style}>{head}{children}</button>
  ) : (
    <section className={`fc-tile fc-rise ${className}`} style={style} aria-label={label}>{head}{children}</section>
  );
}

/** Anel de porcentagem. */
export function Donut({ value, size = 88, stroke = 12, tone = 'var(--fc-primary)', children, label }: { value: number; size?: number; stroke?: number; tone?: string; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [v, setV] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setV(Math.max(0, Math.min(100, value)))); return () => cancelAnimationFrame(id); }, [value]);
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fc-line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} style={{ transition: 'stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Barras por mês num tom só: mês atual em destaque, meses futuros tracejados (previsão). */
export function MonthBars({ data, height = 150, onSelect, selected }: {
  data: { key: string; label: string; value: number; forecast?: boolean }[]; height?: number; onSelect?: (key: string) => void; selected?: string;
}) {
  const hidden = useValuesHidden();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => {
        const h = Math.max(4, (d.value / max) * (height - 34));
        const active = selected ? selected === d.key : i === data.findIndex((x) => x.forecast) - 1 || (!data.some((x) => x.forecast) && i === data.length - 1);
        return (
          <button key={d.key} type="button" onClick={() => onSelect?.(d.key)} disabled={!onSelect}
                  className="group flex min-w-0 flex-1 flex-col items-center gap-1.5" aria-label={`${d.label}: ${hidden ? 'oculto' : brl(d.value)}${d.forecast ? ' (previsto)' : ''}`}>
            <span className="text-[10.5px] font-bold opacity-0 transition group-hover:opacity-100 fc-num" style={{ color: 'var(--fc-text-500)' }}>{hidden ? '•••' : d.value >= 1000 ? `${Math.round(d.value / 100) / 10}k` : Math.round(d.value)}</span>
            <span className={`fc-grow-y w-full max-w-[38px] rounded-xl ${d.forecast ? 'fc-bar-forecast' : active ? 'fc-bar-active' : 'fc-bar-idle'}`} style={{ height: h, ['--i' as string]: i }} />
            <span className="text-[10.5px] font-bold uppercase" style={{ color: active ? 'var(--fc-text-900)' : 'var(--fc-text-300)' }}>{d.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Curva acumulada do mês atual comparada ao mês anterior (linha tracejada). */
export function CumulativeChart({ current, previous, height = 90 }: { current: number[]; previous: number[]; height?: number }) {
  const n = Math.max(current.length, previous.length, 2);
  const max = Math.max(1, ...current, ...previous);
  const w = 300;
  const pt = (arr: number[]) => arr.map((v, i) => `${(i / (n - 1)) * w},${height - (v / max) * (height - 6) - 3}`).join(' ');
  const cur = pt(current);
  const lastX = ((current.length - 1) / (n - 1)) * w;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" preserveAspectRatio="none" style={{ height }} aria-hidden>
      <defs>
        <linearGradient id="fc-cum" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--fc-primary)" stopOpacity=".28" />
          <stop offset="100%" stopColor="var(--fc-primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {previous.length > 1 && <polyline points={pt(previous)} fill="none" stroke="var(--fc-text-300)" strokeWidth="1.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
      {current.length > 1 && (
        <>
          <polygon points={`0,${height} ${cur} ${lastX},${height}`} fill="url(#fc-cum)" />
          <polyline points={cur} fill="none" stroke="var(--fc-primary)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
    </svg>
  );
}

/** Atalho redondo do topo do Início. */
export function Shortcut({ label, icon: Icon, tone, onClick, i = 0 }: { label: string; icon: any; tone: string; onClick: () => void; i?: number }) {
  return (
    <button type="button" onClick={onClick} className="fc-shortcut fc-rise" style={{ ['--i' as string]: i }}>
      <span className="fc-shortcut-icon" style={{ background: `color-mix(in oklab, ${tone} 16%, transparent)`, color: tone }}><Icon size={20} strokeWidth={2.1} /></span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

/** Abas em pílula (role tablist). */
export function PillTabs<T extends string>({ value, onChange, options, className = '' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={`fc-pill-tabs ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
