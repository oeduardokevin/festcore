// Site de reservas: tela própria (não faz parte das Configurações).
// Aparência (IA, modelos, edição com prévia ao vivo), conteúdo (fotos, vídeos, valores, links) e visitas.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ExternalLink } from 'lucide-react';
import { publicBase } from '@/lib/hosts';
import { useTenant } from '@/contexts/TenantContext';
import { PillTabs } from '@/components/kit/finora';
import SiteLinksCard from '@/components/settings/SiteLinksCard';
import GalleryManager from '@/components/site/GalleryManager';
import SiteDesigner from '@/components/site/SiteDesigner';
import PublicSiteSettingsCard from '@/components/PublicSiteSettingsCard';
import { BookingTab } from '@/pages/Settings';

type Tab = 'aparencia' | 'conteudo' | 'visitas';

export default function SiteBuilder() {
  const { tenant, refreshTenant } = useTenant();
  const [params, setParams] = useSearchParams();
  const initial = (params.get('tab') as Tab) || 'aparencia';
  const [tab, setTabState] = useState<Tab>(['aparencia', 'conteudo', 'visitas'].includes(initial) ? initial : 'aparencia');
  const setTab = (t: Tab) => { setTabState(t); const n = new URLSearchParams(params); n.set('tab', t); setParams(n, { replace: true }); };
  const showToast = (m: string, t?: 'success' | 'error') => (t === 'error' ? toast.error(m) : toast.success(m));
  const siteUrl = tenant?.slug ? publicBase(tenant.slug) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Site de reservas</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Monte o seu site com a IA ou com um modelo pronto e veja como fica ao vivo.</p>
        </div>
        {siteUrl && (
          <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)', boxShadow: '0 10px 24px -12px var(--fc-primary)' }}>
            <ExternalLink size={16} /> Ver meu site
          </a>
        )}
      </div>

      <PillTabs<Tab> value={tab} onChange={setTab} options={[
        { value: 'aparencia', label: 'Aparência' },
        { value: 'conteudo', label: 'Fotos, valores e links' },
        { value: 'visitas', label: 'Visitas' },
      ]} />

      {tab === 'aparencia' && <SiteDesigner />}

      {tab === 'conteudo' && (
        <div className="space-y-4">
          <GalleryManager showToast={showToast} />
          <section aria-label="Valores e o que está incluso" className="space-y-2">
            <h2 className="px-1 pt-2 text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Valores, dias de festa e o que está incluso</h2>
            <PublicSiteSettingsCard tenant={tenant} onSave={() => { refreshTenant(); showToast('Site atualizado!'); }} showToast={showToast} />
          </section>
          <SiteLinksCard tenant={tenant} />
        </div>
      )}

      {tab === 'visitas' && (
        <section aria-label="Agendamento de visitas" className="space-y-2">
          <BookingTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Agendamento atualizado!'); }} showToast={showToast} />
        </section>
      )}
    </div>
  );
}
