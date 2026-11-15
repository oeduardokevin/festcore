// Site de reservas: tela própria (não faz parte das Configurações).
// Links públicos, fotos e vídeos, valores e o que está incluso, dias e horários de visita.
import { toast } from 'sonner';
import { publicBase } from "@/lib/hosts";
import { ExternalLink } from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';
import SiteLinksCard from '@/components/settings/SiteLinksCard';
import GalleryManager from '@/components/site/GalleryManager';
import PublicSiteSettingsCard from '@/components/PublicSiteSettingsCard';
import { BookingTab } from '@/pages/Settings';

export default function SiteBuilder() {
  const { tenant, refreshTenant } = useTenant();
  const showToast = (m: string, t?: 'success' | 'error') => (t === 'error' ? toast.error(m) : toast.success(m));
  const siteUrl = tenant?.slug ? publicBase(tenant.slug) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Site de reservas</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>O que o cliente vê no seu link: fotos, datas livres, valores e agendamento de visita.</p>
        </div>
        {siteUrl && (
          <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)', boxShadow: '0 10px 24px -12px var(--fc-primary)' }}>
            <ExternalLink size={16} /> Ver meu site
          </a>
        )}
      </div>

      <SiteLinksCard tenant={tenant} />
      <GalleryManager showToast={showToast} />

      <section aria-label="Valores e o que está incluso" className="space-y-2">
        <h2 className="px-1 pt-2 text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Valores, dias de festa e o que está incluso</h2>
        <PublicSiteSettingsCard tenant={tenant} onSave={() => { refreshTenant(); showToast('Site atualizado!'); }} showToast={showToast} />
      </section>

      <section aria-label="Agendamento de visitas" className="space-y-2">
        <h2 className="px-1 pt-2 text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Agendamento de visitas</h2>
        <BookingTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Agendamento atualizado!'); }} showToast={showToast} />
      </section>
    </div>
  );
}
