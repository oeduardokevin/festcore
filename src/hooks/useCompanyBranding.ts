import { useTenant } from '@/contexts/TenantContext';

export interface CompanyBranding {
  name: string;
  logoUrl: string | null;
  slogan: string | null;
  description: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  youtube: string | null;
  website: string | null;
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  cnpj: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  primaryColor: string;
  accentColor: string;
  contractFooter: string | null;
  highlights: string[];
}

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
  if (typeof raw === 'object') return raw as Record<string, any>;
  return {};
}

function buildAddress(t: Record<string, any>): string | null {
  const parts = [
    t.street && t.number ? `${t.street}, ${t.number}` : t.street,
    t.complement,
    t.neighborhood,
    t.city && t.state ? `${t.city} – ${t.state}` : t.city,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

export function useCompanyBranding(): CompanyBranding {
  const { tenant } = useTenant();
  const s = parseSettings(tenant?.settings);
  const t = (tenant as any) ?? {};

  const addressFromFields = buildAddress(t);

  return {
    name:          tenant?.name || '',
    logoUrl:       tenant?.logo_url || null,
    slogan:        s.slogan        || null,
    description:   s.description   || null,
    instagram:     s.instagram     || null,
    facebook:      s.facebook      || null,
    tiktok:        s.tiktok        || null,
    youtube:       s.youtube       || null,
    website:       s.website       || null,
    whatsapp:      s.whatsapp      || t.phone  || null,
    phone:         s.phone         || t.phone  || null,
    email:         s.email         || t.email  || null,
    cnpj:          s.cnpj          || t.cnpj   || null,
    address:       s.address       || addressFromFields,
    city:          tenant?.city    || s.city   || null,
    state:         tenant?.state   || s.state  || null,
    primaryColor:  s.primary_color || '#5B50F0',
    accentColor:   s.accent_color  || '#7A5AF8',
    contractFooter: s.contract_footer || null,
    highlights:    Array.isArray(s.highlights) ? s.highlights : [],
  };
}

/** Branding data extracted from public tenant (no auth required) */
export interface PublicBranding {
  name: string;
  logoUrl: string | null;
  slogan: string | null;
  description: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  youtube: string | null;
  website: string | null;
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  primaryColor: string;
  accentColor: string;
  city: string | null;
  state: string | null;
  highlights: string[];
}

export function extractPublicBranding(
  name: string,
  logoUrl: string | null | undefined,
  phone: string | null | undefined,
  email: string | null | undefined,
  city: string | null | undefined,
  state: string | null | undefined,
  settings: unknown,
): PublicBranding {
  const s = parseSettings(settings);
  return {
    name,
    logoUrl:      logoUrl      || null,
    slogan:       s.slogan     || null,
    description:  s.description || null,
    instagram:    s.instagram  || null,
    facebook:     s.facebook   || null,
    tiktok:       s.tiktok     || null,
    youtube:      s.youtube    || null,
    website:      s.website    || null,
    whatsapp:     s.whatsapp   || phone || null,
    phone:        s.phone      || phone || null,
    email:        s.email      || email || null,
    primaryColor: s.primary_color || '#5B50F0',
    accentColor:  s.accent_color  || '#7A5AF8',
    city:         city  || null,
    state:        state || null,
    highlights:   Array.isArray(s.highlights) ? s.highlights : [],
  };
}
