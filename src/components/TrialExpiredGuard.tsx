import { ReactNode, useState } from 'react';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';
import { TrialExpiredScreen } from '@/pages/TrialExpiredScreen';

interface TrialExpiredGuardProps {
  children: ReactNode;
}

export function TrialExpiredGuard({ children }: TrialExpiredGuardProps) {
  const { isTrialExpired } = usePlanFeatures();
  const { loading, isPlatformAdmin, tenant } = useTenant();
  // Etapa S: sem pagar, a empresa cai no plano Grátis. A tela de planos aparece uma vez por sessão;
  // depois de "Continuar no Grátis" ela usa o app com as funções básicas.
  const key = `fc_free_ok_${tenant?.id ?? ''}`;
  const [freeOk, setFreeOk] = useState(() => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } });
  const continueFree = () => { try { sessionStorage.setItem(key, '1'); } catch { /* sem storage */ } setFreeOk(true); };

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
  if (isPlatformAdmin) return <>{children}</>;
  if (isTrialExpired && !freeOk && !tenant?.access_blocked) return <TrialExpiredScreen onContinueFree={continueFree} />;
  if (isTrialExpired && tenant?.access_blocked) return <TrialExpiredScreen />;

  return <>{children}</>;
}
