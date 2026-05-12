import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';
import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';

export function TrialBanner() {
  const { isExpiringSoon, isTrialExpired, trialDaysLeft } = usePlanFeatures();
  const { isTrialing, tenant } = useTenant();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;
  if (!isExpiringSoon && !isTrialExpired && !(isTrialing && trialDaysLeft <= 7)) return null;

  // Trial expirado — tratado pelo TrialExpiredScreen
  if (isTrialExpired) return null;

  const urgent = isExpiringSoon; // 2 dias ou menos

  return (
    <div className="w-full px-4 py-2.5 flex items-center justify-between text-sm font-medium shrink-0"
         style={{
           background: urgent
             ? 'linear-gradient(90deg, #F63D68, #E11D48)'
             : 'linear-gradient(90deg, #F79009, #DC6803)',
           color: 'white',
         }}>
      <div className="flex items-center gap-2">
        <AlertTriangle size={16} />
        {urgent
          ? `⚡ Seu trial expira em ${trialDaysLeft === 0 ? 'hoje' : `${trialDaysLeft} dia${trialDaysLeft > 1 ? 's' : ''}`}! Assine um plano para não perder o acesso.`
          : `🕐 Seu trial gratuito termina em ${trialDaysLeft} dias.`
        }
      </div>
      <div className="flex items-center gap-3">
        <a href={tenant?.slug ? `/${tenant.slug}/settings?tab=plano` : "/auth"}
           className="px-3 py-1 rounded-lg text-xs font-bold transition-all hover:opacity-90"
           style={{ background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.4)' }}>
          Ver Planos
        </a>
        {!urgent && (
          <button onClick={() => setDismissed(true)} className="opacity-70 hover:opacity-100 transition-opacity">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
