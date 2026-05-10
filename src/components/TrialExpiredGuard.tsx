import { ReactNode } from 'react';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';
import { TrialExpiredScreen } from '@/pages/TrialExpiredScreen';

interface TrialExpiredGuardProps {
  children: ReactNode;
}

export function TrialExpiredGuard({ children }: TrialExpiredGuardProps) {
  const { isTrialExpired } = usePlanFeatures();
  const { loading, isPlatformAdmin } = useTenant();

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
  if (isPlatformAdmin) return <>{children}</>;
  if (isTrialExpired) return <TrialExpiredScreen />;

  return <>{children}</>;
}
