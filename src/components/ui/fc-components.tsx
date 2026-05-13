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
          <span className="font-bold text-[15px] truncate" style={{ color: '#0F1117', letterSpacing: '-0.2px' }}>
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
    <div className="bg-white rounded-2xl border border-[#EAECF0] p-5 flex items-center gap-4"
         style={{ boxShadow: 'var(--fc-shadow-sm)' }}>
      <div className="flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center"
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
const badgeMap: Record<string, { bg: string; text: string; border: string; label: string }> = {
  ativo:      { bg: '#ECFDF3', text: '#027A48', border: '#ABEFC6', label: 'Ativo' },
  active:     { bg: '#ECFDF3', text: '#027A48', border: '#ABEFC6', label: 'Ativo' },
  pendente:   { bg: '#FFFAEB', text: '#B54708', border: '#FEDF89', label: 'Pendente' },
  pending:    { bg: '#FFFAEB', text: '#B54708', border: '#FEDF89', label: 'Pendente' },
  assinado:   { bg: '#F4F3FF', text: '#5925DC', border: '#D9D6FE', label: 'Assinado' },
  signed:     { bg: '#F4F3FF', text: '#5925DC', border: '#D9D6FE', label: 'Assinado' },
  cancelado:  { bg: '#FFF1F3', text: '#C01048', border: '#FECDD6', label: 'Cancelado' },
  cancelled:  { bg: '#FFF1F3', text: '#C01048', border: '#FECDD6', label: 'Cancelado' },
  agendado:   { bg: '#EFF8FF', text: '#1849A9', border: '#B2DDFF', label: 'Agendado' },
  realizado:  { bg: '#ECFDF3', text: '#027A48', border: '#ABEFC6', label: 'Realizado' },
  em_aberto:  { bg: '#FFFAEB', text: '#B54708', border: '#FEDF89', label: 'Em aberto' },
  confirmed:  { bg: '#ECFDF3', text: '#027A48', border: '#ABEFC6', label: 'Confirmado' },
  awaiting_signature: { bg: '#FFFAEB', text: '#B54708', border: '#FEDF89', label: 'Ag. assinatura' },
  awaiting_documents: { bg: '#EFF8FF', text: '#1849A9', border: '#B2DDFF', label: 'Ag. documentos' },
  paid_full:  { bg: '#ECFDF3', text: '#027A48', border: '#ABEFC6', label: 'Pago' },
  deposit_paid: { bg: '#F4F3FF', text: '#5925DC', border: '#D9D6FE', label: 'Sinal pago' },
};

export function StatusBadge({ status }: { status: string }) {
  const key = status?.toLowerCase().replace(/\s+/g, '_');
  const style = badgeMap[key] ?? { bg: '#F7F8FA', text: '#667085', border: '#EAECF0', label: status };
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border"
          style={{ background: style.bg, color: style.text, borderColor: style.border }}>
      {style.label}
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
  const base = 'inline-flex items-center gap-2 font-semibold transition-all rounded-xl disabled:opacity-50';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm', lg: 'px-5 py-3 text-base' };
  const variants = {
    primary: 'bg-[#5B50F0] text-white hover:bg-[#4F46E5] shadow-sm',
    secondary: 'bg-[#F7F8FA] text-[#344054] border border-[#EAECF0] hover:bg-[#EAECF0]',
    ghost: 'text-[#667085] hover:bg-[#F7F8FA]',
    danger: 'bg-[#FFF1F3] text-[#C01048] border border-[#FECDD6] hover:bg-[#FFE2E8]',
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
        {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98A2B3]">{prefix}</span>}
        <input
          className={cn(
            'w-full bg-white border border-[#EAECF0] rounded-xl text-sm font-medium transition-all outline-none',
            'placeholder:text-[#98A2B3] text-[#0F1117]',
            'focus:border-[#5B50F0] focus:ring-2 focus:ring-[#EEF0FD]',
            prefix ? 'pl-9 pr-4 py-2.5' : 'px-4 py-2.5',
            error && 'border-[#F63D68] focus:ring-[#FFF1F3]',
            className
          )}
          {...props}
        />
      </div>
      {error && <p className="text-xs text-[#C01048]">{error}</p>}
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
        className={cn(
          'w-full bg-white border border-[#EAECF0] rounded-xl text-sm font-medium px-4 py-2.5',
          'text-[#0F1117] outline-none transition-all appearance-none',
          'focus:border-[#5B50F0] focus:ring-2 focus:ring-[#EEF0FD]',
          className
        )}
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
        className={cn(
          'w-full bg-white border border-[#EAECF0] rounded-xl text-sm font-medium px-4 py-3',
          'text-[#0F1117] placeholder:text-[#98A2B3] outline-none transition-all resize-none',
          'focus:border-[#5B50F0] focus:ring-2 focus:ring-[#EEF0FD]',
          className
        )}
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
         style={{ background: 'rgba(15,17,23,0.5)', backdropFilter: 'blur(6px)' }}>
      <div className={cn('w-full bg-[#F7F8FA] rounded-2xl shadow-2xl flex flex-col max-h-[90vh]', sizes[size])}
           style={{ boxShadow: 'var(--fc-shadow-xl)' }}>
        <div className="flex items-start justify-between p-6 pb-4">
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
            {subtitle && <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>{subtitle}</p>}
          </div>
          <button onClick={onClose}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#EAECF0] text-[#667085] transition-colors">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 pb-2">{children}</div>
        {footer && <div className="p-6 pt-4 border-t border-[#EAECF0]">{footer}</div>}
      </div>
    </div>
  );
}

// ─── Modal Section ───────────────────────────────────────────
interface FcModalSectionProps { title: string; children: ReactNode; }
export function FcModalSection({ title, children }: FcModalSectionProps) {
  return (
    <div className="bg-white border border-[#EAECF0] rounded-xl p-4 mb-4">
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
    <div className="bg-white border border-[#EAECF0] rounded-2xl overflow-hidden"
         style={{ boxShadow: 'var(--fc-shadow-sm)' }}>
      <table className={cn("w-full", className)} {...props}>{children}</table>
    </div>
  );
}
export function FcThead({ children, className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead className={cn("bg-[#F7F8FA] border-b border-[#EAECF0]", className)} {...props}>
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
        className={cn('border-b border-[#F7F8FA] transition-colors', onClick && 'cursor-pointer hover:bg-[#F7F8FA]', className)}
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
