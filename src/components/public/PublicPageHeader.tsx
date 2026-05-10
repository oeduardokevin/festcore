import { MapPin, Phone, Mail, Instagram, Globe, MessageCircle } from 'lucide-react';
import type { TenantPublicData } from '@/hooks/useTenantPublic';
import type { PublicBranding } from '@/hooks/useCompanyBranding';

interface PublicPageHeaderProps {
  tenant: TenantPublicData;
  branding?: PublicBranding | null;
  title: string;
  subtitle?: string;
  badge?: string;
}

export function PublicPageHeader({ tenant, branding, title, subtitle, badge }: PublicPageHeaderProps) {
  const primaryColor = branding?.primaryColor || '#5B50F0';
  const logoUrl = branding?.logoUrl || tenant.logo_url;
  const name = branding?.name || tenant.name;
  const slogan = branding?.slogan;
  const instagram = branding?.instagram;
  const whatsapp = branding?.whatsapp || tenant.phone;
  const website = branding?.website;
  const city = branding?.city || tenant.city;
  const state = branding?.state || tenant.state;
  const phone = branding?.phone || tenant.phone;
  const email = branding?.email || tenant.email;

  return (
    <div className="w-full" style={{ background: 'white', borderBottom: '1px solid #EAECF0' }}>
      <div className="max-w-3xl mx-auto px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          {/* Logo + Name */}
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={name}
                className="h-12 w-auto object-contain rounded-xl flex-shrink-0"
                style={{ maxWidth: 160 }}
              />
            ) : (
              <div
                className="h-12 w-12 rounded-xl flex items-center justify-center text-white font-bold text-lg flex-shrink-0"
                style={{ background: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}cc)` }}
              >
                {name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-extrabold text-base leading-tight truncate" style={{ color: '#0F1117' }}>
                {name}
              </p>
              {slogan ? (
                <p className="text-xs mt-0.5 truncate" style={{ color: '#667085' }}>{slogan}</p>
              ) : (city || state) ? (
                <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: '#98A2B3' }}>
                  <MapPin size={11} />
                  {[city, state].filter(Boolean).join(', ')}
                </p>
              ) : null}
            </div>
          </div>

          {/* Contacts (desktop) */}
          <div className="hidden sm:flex flex-col items-end gap-1.5 flex-shrink-0">
            {instagram && (
              <a
                href={`https://www.instagram.com/${instagram}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs flex items-center gap-1.5 transition-opacity hover:opacity-70"
                style={{ color: '#E1306C' }}
              >
                <Instagram size={12} /> @{instagram}
              </a>
            )}
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs flex items-center gap-1.5 transition-opacity hover:opacity-70"
                style={{ color: '#25D366' }}
              >
                <MessageCircle size={12} /> WhatsApp
              </a>
            )}
            {!instagram && !whatsapp && phone && (
              <a
                href={`tel:${phone}`}
                className="text-xs flex items-center gap-1.5 transition-opacity hover:opacity-70"
                style={{ color: '#667085' }}
              >
                <Phone size={12} /> {phone}
              </a>
            )}
            {email && (
              <a
                href={`mailto:${email}`}
                className="text-xs flex items-center gap-1.5 transition-opacity hover:opacity-70"
                style={{ color: '#667085' }}
              >
                <Mail size={12} /> {email}
              </a>
            )}
            {website && (
              <a
                href={website.startsWith('http') ? website : `https://${website}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs flex items-center gap-1.5 transition-opacity hover:opacity-70"
                style={{ color: '#667085' }}
              >
                <Globe size={12} /> {website.replace(/^https?:\/\//, '')}
              </a>
            )}
          </div>
        </div>

        <div className="mt-5 pb-1">
          {badge && (
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold mb-2"
              style={{ background: `${primaryColor}18`, color: primaryColor }}
            >
              {badge}
            </span>
          )}
          <h1 className="text-xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.3px' }}>
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm mt-0.5" style={{ color: '#667085' }}>{subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );
}
