// Componentes-base do FestCore 2.0. Toda tela nova usa estes blocos,
// para o sistema inteiro ter a mesma cara e o mesmo jeito de usar.
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Título da tela + frase que explica para que ela serve + ação principal. */
export function PageHeader({
  title, description, icon: Icon, actions, className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6', className)}>
      <div className="flex items-start gap-3.5 min-w-0">
        {Icon && (
          <span className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                style={{ background: 'linear-gradient(135deg, rgb(91 80 240 / 0.14), rgb(122 90 248 / 0.08))', color: 'var(--fc-primary)' }}>
            <Icon size={20} strokeWidth={2} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>{title}</h1>
          {description && (
            <p className="mt-1 text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--fc-text-500)' }}>{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/** Cartão de número: valor grande, rótulo e variação. */
export function StatCard({
  label, value, hint, icon: Icon, tone = 'primary', delta, className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'primary' | 'green' | 'blue' | 'orange' | 'pink';
  delta?: number | null;
  className?: string;
}) {
  const tones: Record<string, { bg: string; fg: string }> = {
    primary: { bg: 'var(--fc-primary-lt)', fg: 'var(--fc-primary)' },
    green: { bg: 'var(--fc-green-bg)', fg: 'var(--fc-green)' },
    blue: { bg: 'var(--fc-blue-bg)', fg: 'var(--fc-blue)' },
    orange: { bg: 'var(--fc-orange-bg)', fg: 'var(--fc-orange)' },
    pink: { bg: 'var(--fc-pink-bg)', fg: 'var(--fc-pink)' },
  };
  const t = tones[tone];
  return (
    <div className={cn('glass rounded-2xl p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{label}</p>
        {Icon && (
          <span className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0" style={{ background: t.bg, color: t.fg }}>
            <Icon size={17} />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight fc-num" style={{ color: 'var(--fc-text-900)' }}>{value}</p>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {typeof delta === 'number' && (
          <span className="inline-flex items-center gap-0.5 font-bold" style={{ color: delta >= 0 ? 'var(--fc-green)' : 'var(--fc-pink)' }}>
            {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {Math.abs(delta).toFixed(0)}%
          </span>
        )}
        {hint && <span style={{ color: 'var(--fc-text-300)' }}>{hint}</span>}
      </div>
    </div>
  );
}

/** Estado vazio: explica o que aparece ali e qual o próximo passo. */
export function EmptyState({
  icon: Icon, title, description, action, className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass rounded-3xl px-6 py-12 text-center flex flex-col items-center', className)}>
      {Icon && (
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl mb-4"
              style={{ background: 'linear-gradient(135deg, rgb(91 80 240 / 0.14), rgb(122 90 248 / 0.06))', color: 'var(--fc-primary)' }}>
          <Icon size={26} />
        </span>
      )}
      <p className="text-base font-bold" style={{ color: 'var(--fc-text-900)' }}>{title}</p>
      {description && <p className="mt-1.5 text-sm max-w-sm leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Esqueleto da tela enquanto os dados carregam (no lugar da "rodinha"). */
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando">
      <div className="space-y-2">
        <div className="fc-skeleton h-7 w-48" />
        <div className="fc-skeleton h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="fc-skeleton h-[104px] rounded-2xl" />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="fc-skeleton h-64 rounded-2xl lg:col-span-2" />
        <div className="fc-skeleton h-64 rounded-2xl" />
      </div>
    </div>
  );
}
