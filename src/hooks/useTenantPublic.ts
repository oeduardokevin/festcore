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

        // Fetch settings separately (RPC may not include it)
        let settings: Record<string, any> = {};
        try {
          const { data: rows } = await (supabase as any)
            .from('tenants')
            .select('settings, phone, email, logo_url, street, number, complement, neighborhood, city, state, cep')
            .eq('id', publicTenant.id)
            .maybeSingle();
          if (rows?.settings) {
            settings = typeof rows.settings === 'string'
              ? JSON.parse(rows.settings)
              : rows.settings;
          }
          Object.assign(publicTenant, {
            phone: rows?.phone ?? publicTenant.phone,
            email: rows?.email ?? publicTenant.email,
            logo_url: rows?.logo_url ?? publicTenant.logo_url,
            street: rows?.street ?? '',
            number: rows?.number ?? '',
            complement: rows?.complement ?? '',
            neighborhood: rows?.neighborhood ?? '',
            city: rows?.city ?? publicTenant.city,
            state: rows?.state ?? publicTenant.state,
            cep: rows?.cep ?? '',
          });
        } catch {}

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
