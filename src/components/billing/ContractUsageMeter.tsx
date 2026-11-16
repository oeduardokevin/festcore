import { Link } from 'react-router-dom';
import { FileText, ArrowUpRight } from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';
import type { PlanUsage } from '@/hooks/usePlanUsage';

/**
 * "X de 30 contratos este mês" (Etapa S). Some quando o plano não tem limite.
 * Avisa perto do limite (80%) e no limite, com botão para subir de plano.
 */
export function ContractUsageMeter({ usage, compact = false }: { usage: PlanUsage | null; compact?: boolean }) {
  const { tenant } = useTenant();
  if (!usage || usage.contracts_limit == null) return null;
  const used = usage.contracts_month;
  const limit = usage.contracts_limit;
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
  const full = used >= limit;
  const near = !full && pct >= 80;
  const color = full ? '#D92D20' : near ? '#DC6803' : '#5B50F0';
  const left = Math.max(0, limit - used);
  const next = usage.plan === 'gratis' ? 'Essencial' : usage.plan === 'essencial' ? 'Impulso' : 'Elite';
  const href = `/${tenant?.slug ?? ''}/settings?tab=plan`;

  return (
    <div className={`rounded-2xl border ${compact ? 'p-3' : 'p-4'}`}
         style={{ background: full ? '#FEF3F2' : near ? '#FFFAEB' : 'var(--fc-surface, #fff)', borderColor: full ? '#FECDCA' : near ? '#FEDF89' : 'var(--fc-border, #E4E7EC)' }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}14`, color }}>
            <FileText size={17} />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
              <span className="tabular-nums">{used} de {limit}</span> contratos este mês
            </p>
            <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
              {full ? `Limite do plano ${usage.plan_name} atingido. Novos contratos voltam no mês que vem ou ao subir de plano.`
                : near ? `Faltam ${left}. Suba para o ${next} para não travar.`
                : `Plano ${usage.plan_name} · contratos importados não contam`}
            </p>
          </div>
        </div>
        {(full || near) && (
          <Link to={href} className="inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[12.5px] font-bold text-white hover:opacity-90" style={{ background: color }}>
            Subir de plano <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: 'rgba(16,24,40,0.07)' }}>
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}
