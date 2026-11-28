import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";

interface Props {
  feature: string;
  children: ReactNode;
}

export default function FeatureGuard({
  feature,
  children,
}: Props) {

  const {
    hasFeature,
    isPlatformAdmin,
    tenant,
  } = useTenant();

  if (
    isPlatformAdmin ||
    hasFeature(feature)
  ) {
    return <>{children}</>;
  }

  return (
    <Navigate
      to={tenant?.slug ? `/${tenant.slug}/dashboard` : "/auth"}
      replace
    />
  );
}
