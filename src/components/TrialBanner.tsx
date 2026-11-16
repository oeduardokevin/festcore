import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';
import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';

export function TrialBanner() {
  const { isExpiringSoon, isTrialExpired, trialDaysLeft } = usePlanFeatures();
  const { isTrialing, tenant } = useTenant();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  // Plano pago com Pix: avisa 5 dias antes de vencer
  const tt: any = tenant;
  if (tt?.billing_method === 'pix' && tt?.plan_status === 'active' && tt?.plan_expires_at) {
    const left = Math.ceil((new Date(tt.plan_expires_at).getTime() - Date.now()) / 86400000);
    if (left > 5 || left < 0) return null;
    const red = left <= 2;
    return (
      <div className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-sm font-medium shrink-0"
           style={{ background: red ? 'linear-gradient(90deg, #F63D68, #E11D48)' : 'linear-gradient(90deg, #F79009, #DC6803)', color: 'white' }} role="status">
        <div className="flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0" />
          {left === 0 ? 'Seu plano vence hoje.' : `Seu plano vence em ${left} dia${left > 1 ? 's' : ''}.`} Pague com Pix para continuar usando.
        </div>
        <div className="flex items-center gap-3">
          <a href={tenant?.slug ? `/${tenant.slug}/settings?tab=plan` : '/auth'}
             className="whitespace-nowrap px-3 py-1 rounded-lg text-xs font-bold hover:opacity-90"
             style={{ background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.4)' }}>
            Pagar com Pix
          </a>
          {!red && <button onClick={() => setDismissed(true)} aria-label="Fechar aviso" className="opacity-70 hover:opacity-100"><X size={16} /></button>}
        </div>
      </div>
    );
  }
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
