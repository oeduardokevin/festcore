import { MapPin, Instagram, Globe, MessageCircle, Facebook, Youtube } from 'lucide-react';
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
  const facebook = branding?.facebook;
  const tiktok = branding?.tiktok;
  const youtube = branding?.youtube;
  const whatsapp = branding?.whatsapp || tenant.phone;
  const website = branding?.website;
  const city = branding?.city || tenant.city;
  const state = branding?.state || tenant.state;
  const contactItems = [
    whatsapp && {
      label: 'WhatsApp',
      href: `https://wa.me/${whatsapp.replace(/\D/g, '')}`,
      icon: MessageCircle,
      color: '#25D366',
    },
    instagram && {
      label: `@${instagram}`,
      href: `https://www.instagram.com/${instagram}`,
      icon: Instagram,
      color: '#E1306C',
    },
    facebook && {
      label: 'Facebook',
      href: facebook.startsWith('http') ? facebook : `https://facebook.com/${facebook}`,
      icon: Facebook,
      color: '#1877F2',
    },
    tiktok && {
      label: `@${tiktok}`,
      href: `https://www.tiktok.com/@${tiktok.replace(/^@/, '')}`,
      icon: MessageCircle,
      color: '#0F1117',
    },
    youtube && {
      label: 'YouTube',
      href: youtube.startsWith('http') ? youtube : `https://youtube.com/${youtube}`,
      icon: Youtube,
      color: '#FF0000',
    },
    website && {
      label: website.replace(/^https?:\/\//, ''),
      href: website.startsWith('http') ? website : `https://${website}`,
      icon: Globe,
      color: primaryColor,
    },
  ].filter(Boolean) as Array<{ label: string; href: string; icon: any; color: string }>;

  return (
    <div className="w-full" style={{ background: 'white', borderBottom: '1px solid #EAECF0' }}>
      <div className="max-w-3xl mx-auto px-6 py-5">
        <div className="flex items-center gap-4">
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
          {contactItems.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {contactItems.slice(0, 5).map((item) => {
                const Icon = item.icon;
                return (
                  <a key={`${item.label}-${item.href}`} href={item.href} target="_blank" rel="noopener noreferrer"
                     className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-75"
                     style={{ background: `${item.color}12`, color: item.color }}>
                    <Icon size={12} /> {item.label}
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
