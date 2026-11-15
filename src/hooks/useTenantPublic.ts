import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { extractPublicBranding, type PublicBranding } from '@/hooks/useCompanyBranding';

export interface TenantPublicData {
  id: string;
  name: string;
  slug: string;
  logo_url?: string;
  phone?: string;
  email?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  cep?: string;
  primary_color?: string;
  settings?: Record<string, any>;
}

export function useTenantPublic(slug: string | undefined) {
  const [tenant, setTenant] = useState<TenantPublicData | null>(null);
  const [branding, setBranding] = useState<PublicBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) { setLoading(false); return; }
    setLoading(true);
    setNotFound(false);
    const timeout = setTimeout(() => {
      setLoading(false);
      setNotFound(true);
    }, 8000);

    (supabase as any)
      .rpc('get_public_tenant_by_slug', { p_slug: slug })
      .then(async ({ data, error }: { data: TenantPublicData[] | null; error: any }) => {
        clearTimeout(timeout);
        const publicTenant = data?.[0] ?? null;
        if (!publicTenant || error) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        // A função pública já traz as configurações públicas (contato, cores, página pública)
        let settings: Record<string, any> = {};
        const rawSettings = (publicTenant as any).settings;
        if (rawSettings) {
          settings = typeof rawSettings === 'string' ? JSON.parse(rawSettings) : rawSettings;
        }

        const full = { ...publicTenant, settings };
        setTenant(full);
        setBranding(extractPublicBranding(
          full.name,
          full.logo_url,
          full.phone,
          full.email,
          full.city,
          full.state,
          settings,
        ));
        setLoading(false);
      }).catch(() => {
        clearTimeout(timeout);
        setNotFound(true);
        setLoading(false);
      });
  }, [slug]);

  return { tenant, branding, loading, notFound };
}
