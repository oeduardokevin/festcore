import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { Lock } from 'lucide-react';
import { ReactNode } from 'react';

interface FeatureGateProps {
  feature: string;
  children: ReactNode;
  /** Se true, esconde completamente em vez de mostrar overlay */
  hide?: boolean;
  /** Sobrescrever nome do plano necessário */
  planName?: string;
}

export function FeatureGate({ feature, children, hide = false, planName }: FeatureGateProps) {
  const { canAccess, requiredPlan } = usePlanFeatures();

  if (canAccess(feature)) return <>{children}</>;

  const needed = planName ?? requiredPlan(feature);

  if (hide) return null;

  return (
    <div className="relative rounded-2xl overflow-hidden">
      {/* Conteúdo borrado atrás */}
      <div className="pointer-events-none select-none" style={{ filter: 'blur(4px)', opacity: 0.4 }}>
        {children}
      </div>

      {/* Overlay de upgrade */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl"
           style={{ background: 'rgba(247,248,250,0.85)', backdropFilter: 'blur(2px)' }}>
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
             style={{ background: '#EEF0FD' }}>
          <Lock size={22} color="#5B50F0" />
        </div>
        <div className="text-center px-6">
          <p className="font-bold text-sm" style={{ color: '#0F1117' }}>
            Disponível no plano {needed}
          </p>
          <p className="text-xs mt-1" style={{ color: '#667085' }}>
            Faça upgrade para desbloquear esta funcionalidade
          </p>
        </div>
        <a href={`/${localStorage.getItem("tenant_slug") || ""}/settings?tab=plan`}
           className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
           style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          Ver Planos →
        </a>
      </div>
    </div>
  );
}

export default FeatureGate;
