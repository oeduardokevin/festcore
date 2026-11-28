import { Instagram, Globe, MessageCircle } from 'lucide-react';
import { publicPath } from "@/lib/hosts";
import type { TenantPublicData } from '@/hooks/useTenantPublic';
import type { PublicBranding } from '@/hooks/useCompanyBranding';

interface PublicPageFooterProps {
  tenant: TenantPublicData;
  branding?: PublicBranding | null;
  showPoweredBy?: boolean;
}

export function PublicPageFooter({ tenant, branding, showPoweredBy = true }: PublicPageFooterProps) {
  const name = branding?.name || tenant.name;
  const instagram = branding?.instagram;
  const whatsapp = branding?.whatsapp || tenant.phone;
  const website = branding?.website;

  return (
    <footer className="w-full py-6 mt-8" style={{ borderTop: '1px solid #EAECF0', background: '#F7F8FA' }}>
      <div className="max-w-3xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs" style={{ color: '#98A2B3' }}>
            © {new Date().getFullYear()} {name}.{' '}
            <a href={`${publicPath(tenant.slug)}/privacidade`} className="underline-offset-2 hover:underline">Privacidade</a>
          </p>

          {/* Social links */}
          {(instagram || whatsapp || website) && (
            <div className="flex items-center gap-3">
              {instagram && (
                <a
                  href={`https://www.instagram.com/${instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs transition-opacity hover:opacity-70"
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
                  className="flex items-center gap-1 text-xs transition-opacity hover:opacity-70"
                  style={{ color: '#25D366' }}
                >
                  <MessageCircle size={12} /> WhatsApp
                </a>
              )}
              {website && (
                <a
                  href={website.startsWith('http') ? website : `https://${website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs transition-opacity hover:opacity-70"
                  style={{ color: '#667085' }}
                >
                  <Globe size={12} /> Site
                </a>
              )}
            </div>
          )}

          {showPoweredBy && !instagram && !whatsapp && !website && (
            <p className="text-xs" style={{ color: '#D0D5DD' }}>
              Powered by FestCore
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
