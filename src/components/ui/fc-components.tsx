import { ReactNode, memo } from 'react';
import { cn } from '@/lib/utils';
import { useTenant } from '@/contexts/TenantContext';
import { formatCompactNumber } from '@/lib/formatCompactNumber';

// ─── Logo ───────────────────────────────────────────────────
export function FestCoreLogo({ collapsed = false }: { collapsed?: boolean }) {
  const { tenant } = useTenant();
  const logoUrl = tenant?.logo_url;
  const name = tenant?.name || 'FestCore';

  if (logoUrl) {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={logoUrl}
          alt={name}
          className="h-9 w-9 rounded-xl object-contain flex-shrink-0"
          style={{ maxWidth: 36 }}
        />
        {!collapsed && (
          <span className="font-bold text-[15px] truncate" style={{ color: '#0F1117', letterSpacing: '-0.2px', color: 'var(--fc-text-900)' }}>
            {name}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex-shrink-0">
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
          <rect width="34" height="34" rx="10" fill="url(#lg1)"/>
          <defs>
            <linearGradient id="lg1" x1="0" y1="0" x2="34" y2="34" gradientUnits="userSpaceOnUse">
              <stop stopColor="#7B6EF6"/>
              <stop offset="1" stopColor="#4F46E5"/>
            </linearGradient>
          </defs>
          <path d="M17 7l2.5 7.5H27l-6 4.5 2.5 7.5L17 22l-6.5 4.5 2.5-7.5-6-4.5h7.5L17 7z"
                fill="white" fillOpacity="0.95"/>
        </svg>
      </div>
      {!collapsed && (
        <span className="font-bold text-[15px] truncate" style={{ color: '#0F1117', letterSpacing: '-0.2px' }}>
          {name}
        </span>
      )}
    </div>
  );
}

// ─── KPI Card ───────────────────────────────────────────────
interface KpiCardProps {
  label: string;
  value: string;
  change?: string;
  changeUp?: boolean;
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
}

function KpiCardComponent({ label, value, change, changeUp, icon, iconBg, iconColor }: KpiCardProps) {
  const displayValue = /^-?\d+(\.\d+)?$/.test(String(value)) ? formatCompactNumber(value) : value;

  return (
    <div className="fc-card-hover rounded-2xl border p-5 flex items-center gap-4"
         style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
      <div className="fc-icon-motion flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center"
           style={{ background: iconBg }}>
        <span style={{ color: iconColor, display: 'flex' }}>{icon}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--fc-text-500)' }}>{label}</p>
        <p className="text-2xl font-bold leading-tight" style={{ color: 'var(--fc-text-900)', letterSpacing: '-0.5px' }}>
          {displayValue}
        </p>
        {change && (
          <p className="text-xs font-medium mt-0.5 flex items-center gap-1"
             style={{ color: changeUp ? 'var(--fc-green-dk)' : 'var(--fc-pink-dk)' }}>
            {changeUp ? '↑' : '↓'} {change}
          </p>
        )}
      </div>
    </div>
  );
}
export const KpiCard = memo(KpiCardComponent);

// ─── Page Header ────────────────────────────────────────────
interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}
export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>{subtitle}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

// ─── Status Badge ────────────────────────────────────────────
type BadgeVariant = 'green' | 'amber' | 'purple' | 'red' | 'blue' | 'default';
const badgeMap: Record<string, { variant: BadgeVariant; label: string }> = {
  ativo:               { variant: 'green',   label: 'Ativo' },
  active:              { variant: 'green',   label: 'Ativo' },
  pendente:            { variant: 'amber',   label: 'Pendente' },
  pending:             { variant: 'amber',   label: 'Pendente' },
  assinado:            { variant: 'purple',  label: 'Assinado' },
  signed:              { variant: 'purple',  label: 'Assinado' },
  cancelado:           { variant: 'red',     label: 'Cancelado' },
  cancelled:           { variant: 'red',     label: 'Cancelado' },
  expired:             { variant: 'red',     label: 'Expirado' },
  agendado:            { variant: 'blue',    label: 'Agendado' },
  realizado:           { variant: 'green',   label: 'Realizado' },
  em_aberto:           { variant: 'amber',   label: 'Em aberto' },
  confirmed:           { variant: 'green',   label: 'Confirmado' },
  awaiting_signature:  { variant: 'amber',   label: 'Ag. assinatura' },
  awaiting_documents:  { variant: 'blue',    label: 'Ag. documentos' },
  paid_full:           { variant: 'green',   label: 'Pago' },
  deposit_paid:        { variant: 'purple',  label: 'Sinal pago' },
};

const variantStyles: Record<BadgeVariant, React.CSSProperties> = {
  green:   { background: 'var(--status-green-bg)',   color: 'var(--status-green-text)',   borderColor: 'var(--status-green-border)' },
  amber:   { background: 'var(--status-amber-bg)',   color: 'var(--status-amber-text)',   borderColor: 'var(--status-amber-border)' },
  purple:  { background: 'var(--status-purple-bg)',  color: 'var(--status-purple-text)',  borderColor: 'var(--status-purple-border)' },
  red:     { background: 'var(--status-red-bg)',     color: 'var(--status-red-text)',     borderColor: 'var(--status-red-border)' },
  blue:    { background: 'var(--status-blue-bg)',    color: 'var(--status-blue-text)',    borderColor: 'var(--status-blue-border)' },
  default: { background: 'var(--status-default-bg)', color: 'var(--status-default-text)', borderColor: 'var(--status-default-border)' },
};

export function StatusBadge({ status }: { status: string }) {
  const key = status?.toLowerCase().replace(/\s+/g, '_');
  const { variant, label } = badgeMap[key] ?? { variant: 'default' as BadgeVariant, label: status };
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border transition-colors"
          style={variantStyles[variant]}>
      {label}
    </span>
  );
}

// ─── Button ──────────────────────────────────────────────────
interface FcButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  children: ReactNode;
}
export function FcButton({ variant = 'primary', size = 'md', loading, children, className, ...props }: FcButtonProps) {
  const base = 'inline-flex items-center gap-2 font-semibold transition-all rounded-xl disabled:opacity-50 active:scale-[0.97]';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm', lg: 'px-5 py-3 text-base' };
  const variants = {
    primary: 'bg-[var(--fc-primary)] text-white hover:opacity-90 shadow-sm',
    secondary: 'bg-[var(--fc-bg)] text-[var(--fc-text-700)] border border-[var(--fc-border)] hover:bg-[var(--fc-border)]',
    ghost: 'text-[var(--fc-text-500)] hover:bg-[var(--fc-bg)]',
    danger: 'bg-[var(--status-red-bg)] text-[var(--status-red-text)] border border-[var(--status-red-border)] hover:opacity-90',
  };
  return (
    <button className={cn(base, sizes[size], variants[variant], className)} {...props}>
      {loading && <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"/>}
      {children}
    </button>
  );
}

// ─── Input ───────────────────────────────────────────────────
interface FcInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string;
  error?: string;
  prefix?: ReactNode;
}
export function FcInput({ label, error, prefix, className, ...props }: FcInputProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold tracking-wide uppercase" style={{ color: 'var(--fc-text-500)' }}>{label}</label>}
      <div className="relative">
        {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }}>{prefix}</span>}
        <input
          className={cn(
            'w-full rounded-xl text-sm font-medium transition-all outline-none',
            'focus:ring-2',
            prefix ? 'pl-9 pr-4 py-2.5' : 'px-4 py-2.5',
            error ? 'border-[var(--status-red-text)] focus:ring-[var(--status-red-bg)]' : 'focus:border-[var(--fc-primary)] focus:ring-[var(--fc-primary-lt)]',
            className
          )}
          style={{
            background: 'var(--fc-surface)',
            border: `1px solid var(${error ? '--status-red-border' : '--fc-border'})`,
            color: 'var(--fc-text-900)',
          }}
          {...props}
        />
      </div>
      {error && <p className="text-xs" style={{ color: 'var(--status-red-text)' }}>{error}</p>}
    </div>
  );
}

// ─── Select ──────────────────────────────────────────────────
interface FcSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  children: ReactNode;
}
export function FcSelect({ label, children, className, ...props }: FcSelectProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold tracking-wide uppercase" style={{ color: 'var(--fc-text-500)' }}>{label}</label>}
      <select
        className={cn('w-full rounded-xl text-sm font-medium px-4 py-2.5 outline-none transition-all appearance-none focus:ring-2 focus:border-[var(--fc-primary)] focus:ring-[var(--fc-primary-lt)]', className)}
        style={{ background: 'var(--fc-surface)', border: '1px solid var(--fc-border)', color: 'var(--fc-text-900)' }}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

// ─── Textarea ────────────────────────────────────────────────
interface FcTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}
export function FcTextarea({ label, className, ...props }: FcTextareaProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold tracking-wide uppercase" style={{ color: 'var(--fc-text-500)' }}>{label}</label>}
      <textarea
        className={cn('w-full rounded-xl text-sm font-medium px-4 py-3 outline-none transition-all resize-none focus:ring-2 focus:border-[var(--fc-primary)] focus:ring-[var(--fc-primary-lt)]', className)}
        style={{ background: 'var(--fc-surface)', border: '1px solid var(--fc-border)', color: 'var(--fc-text-900)' }}
        {...props}
      />
    </div>
  );
}

// ─── Modal ───────────────────────────────────────────────────
interface FcModalProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}
export function FcModal({ title, subtitle, children, footer, onClose, size = 'md' }: FcModalProps) {
  const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
         style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}>
      <div className={cn('fc-panel-enter w-full rounded-2xl shadow-2xl flex flex-col max-h-[90vh]', sizes[size])}
           style={{ background: 'var(--fc-bg)', boxShadow: 'var(--fc-shadow-xl)' }}>
        <div className="flex items-start justify-between p-6 pb-4">
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
            {subtitle && <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>{subtitle}</p>}
          </div>
          <button onClick={onClose}
                  className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                  style={{ color: 'var(--fc-text-500)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--fc-border)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
            ✕
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 pb-2">{children}</div>
        {footer && <div className="p-6 pt-4" style={{ borderTop: '1px solid var(--fc-border)' }}>{footer}</div>}
      </div>
    </div>
  );
}

// ─── Modal Section ───────────────────────────────────────────
interface FcModalSectionProps { title: string; children: ReactNode; }
export function FcModalSection({ title, children }: FcModalSectionProps) {
  return (
    <div className="rounded-xl p-4 mb-4" style={{ background: 'var(--fc-surface)', border: '1px solid var(--fc-border)' }}>
      <p className="text-xs font-bold tracking-widest uppercase mb-3" style={{ color: 'var(--fc-text-500)' }}>
        {title}
      </p>
      {children}
    </div>
  );
}

// ─── Table ───────────────────────────────────────────────────
export function FcTable({ children, className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="rounded-2xl overflow-hidden"
         style={{ background: 'var(--fc-surface)', border: '1px solid var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
      <table className={cn("w-full", className)} {...props}>{children}</table>
    </div>
  );
}
export function FcThead({ children, className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead className={cn(className)} style={{ background: 'var(--fc-bg)', borderBottom: '1px solid var(--fc-border)' }} {...props}>
      <tr>{children}</tr>
    </thead>
  );
}
export function FcTh({ children, className, style, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th className={cn('px-4 py-3 text-left text-xs font-bold uppercase tracking-wider', className)}
        style={{ color: 'var(--fc-text-500)', ...style }}
        {...props}>
      {children}
    </th>
  );
}
export function FcTr({ children, onClick, className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr onClick={onClick}
        className={cn('fc-table-row-hover transition-colors', onClick && 'fc-card-clickable', className)}
        style={{ borderBottom: '1px solid var(--fc-bg)' }}
        {...props}>
      {children}
    </tr>
  );
}
export function FcTd({ children, className, style, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cn('px-4 py-3.5 text-sm', className)} style={{ color: 'var(--fc-text-700)', ...style }} {...props}>
      {children}
    </td>
  );
}
