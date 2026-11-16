// Site de reservas: tela própria, com abas claras e a prévia ao vivo sempre ao lado (no celular, um botão "Prévia").
// Visual (IA, modelo, cores) · Blocos (ligar, desligar, arrastar) · Fotos · Valores e reserva · Visitas · Link (endereço curto e QR).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import {
  CalendarClock, ExternalLink, Eye, Images, LayoutList, Link2, Loader2, MapPin, Palette, RotateCcw, Send, Tag, Undo2, X,
} from 'lucide-react';
import { publicBase } from '@/lib/hosts';
import { useTenant } from '@/contexts/TenantContext';
import SiteLinksCard from '@/components/settings/SiteLinksCard';
import GalleryManager from '@/components/site/GalleryManager';
import SiteDesigner from '@/components/site/SiteDesigner';
import BlocksEditor from '@/components/site/BlocksEditor';
import BookingFlowCard from '@/components/site/BookingFlowCard';
import SiteQrCard from '@/components/site/SiteQrCard';
import SitePreview, { PreviewLabel } from '@/components/site/SitePreview';
import { parseSettings, useSiteDraft } from '@/components/site/useSiteDraft';
import PublicSiteSettingsCard from '@/components/PublicSiteSettingsCard';
import { BookingTab } from '@/pages/Settings';

type Tab = 'visual' | 'blocos' | 'fotos' | 'reserva' | 'visitas' | 'link';
const TABS: { id: Tab; label: string; hint: string; icon: typeof Palette }[] = [
  { id: 'visual', label: 'Visual', hint: 'IA, modelo e cores', icon: Palette },
  { id: 'blocos', label: 'Blocos', hint: 'O que aparece e em que ordem', icon: LayoutList },
  { id: 'fotos', label: 'Fotos', hint: 'Fotos e vídeos do espaço', icon: Images },
  { id: 'reserva', label: 'Valores e reserva', hint: 'Preços, sinal e adicionais', icon: Tag },
  { id: 'visitas', label: 'Visitas', hint: 'Dias e horários para conhecer', icon: CalendarClock },
  { id: 'link', label: 'Link', hint: 'Endereço curto e QR code', icon: Link2 },
];
const ALIASES: Record<string, Tab> = { aparencia: 'visual', conteudo: 'fotos', valores: 'reserva', qr: 'link' };

export default function SiteBuilder() {
  const { tenant, refreshTenant } = useTenant();
  const reduce = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab') || 'visual';
  const tab: Tab = (TABS.some((t) => t.id === raw) ? raw : ALIASES[raw] || 'visual') as Tab;
  const [dir, setDir] = useState(1);
  const setTab = (t: string) => {
    const next = (TABS.some((x) => x.id === t) ? t : 'visual') as Tab;
    setDir(TABS.findIndex((x) => x.id === next) >= TABS.findIndex((x) => x.id === tab) ? 1 : -1);
    const n = new URLSearchParams(params); n.set('tab', next); setParams(n, { replace: true });
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };
  const api = useSiteDraft(tenant, refreshTenant);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [manualReload, setManualReload] = useState(0);
  const showToast = (m: string, t?: 'success' | 'error') => (t === 'error' ? toast.error(m) : toast.success(m));
  const saved = (m: string) => { refreshTenant(); showToast(m); };
  const siteUrl = tenant?.slug ? publicBase(tenant.slug) : null;
  const settings = parseSettings((tenant as any)?.settings);

  // A prévia recarrega quando o conteúdo salvo muda (fotos, valores, incluso…); o visual vai por mensagem
  const reloadKey = useMemo(() => {
    const { site_design: _d, ...rest } = settings || {};
    return `${manualReload}-${JSON.stringify(rest).length}-${JSON.stringify(rest.public_site || {})}-${(rest.gallery || []).length}`;
  }, [settings, manualReload]);

  const tn: any = tenant || {};
  const address = [tn.street && `${tn.street}${tn.number ? `, ${tn.number}` : ''}`, tn.neighborhood, tn.city && `${tn.city}${tn.state ? ` - ${tn.state}` : ''}`].filter(Boolean).join(' · ');
  const settingsPath = (t: string) => `/${tenant?.slug || ''}/settings?tab=${t}`;
  const current = TABS.find((t) => t.id === tab)!;
  const editingDesign = tab === 'visual' || tab === 'blocos';

  const previewNode = (cls: string) => (
    <SitePreview slug={tenant?.slug} page={tab === 'visitas' ? 'visita' : 'agenda'} design={api.draft} name={api.name} logo={tenant?.logo_url} reloadKey={reloadKey} building={api.building} className={cls} />
  );

  return (
    <div className="space-y-4 pb-24 lg:pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Site de reservas</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Tudo o que você muda aparece na prévia ao vivo. O cliente só vê depois de publicar.</p>
        </div>
        {siteUrl && (
          <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white" style={{ background: 'var(--fc-primary)', boxShadow: '0 10px 24px -12px var(--fc-primary)' }}>
            <ExternalLink size={16} /> Ver meu site
          </a>
        )}
      </div>

      {/* Abas */}
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        <div role="tablist" aria-label="Partes do site" className="relative flex w-max gap-1 rounded-[20px] border p-1 lg:w-full" style={{ borderColor: 'var(--fc-line)', background: 'var(--fc-surface)' }}>
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.id)}
                      className="relative flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-3.5 text-[13.5px] font-bold transition-colors"
                      style={{ color: on ? 'var(--fc-surface)' : 'var(--fc-text-500)' }}>
                {on && <motion.span layoutId="site-tab-pill" className="absolute inset-0 rounded-2xl" style={{ background: 'var(--fc-text-900)', boxShadow: '0 4px 12px -4px rgba(16,24,40,.35)' }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative z-[1] flex items-center gap-2"><t.icon size={16} />{t.label}</span>
                {(t.id === 'visual' || t.id === 'blocos') && api.dirty && <span className="relative z-[1] h-1.5 w-1.5 rounded-full" style={{ background: 'var(--fc-receivable)' }} aria-label="com alterações" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <p className="mb-3 px-1 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>{current.hint}</p>
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.div key={tab} custom={dir}
                        initial={reduce ? { opacity: 0 } : { opacity: 0, x: 18 * dir }} animate={{ opacity: 1, x: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12 * dir }}
                        transition={{ duration: 0.18, ease: 'easeOut' }} className="space-y-4">
              {tab === 'visual' && <SiteDesigner api={api} tenant={tenant} goTo={setTab} onBuildStart={() => { if (window.matchMedia('(max-width: 1023px)').matches) setPreviewOpen(true); }} />}
              {tab === 'blocos' && <BlocksEditor api={api} goTo={setTab} />}
              {tab === 'fotos' && <GalleryManager showToast={showToast} />}
              {tab === 'reserva' && (
                <>
                  <section aria-label="Valores, dias e o que está incluso" className="space-y-2">
                    <h2 className="px-1 text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Valores, dias de festa e o que está incluso</h2>
                    <PublicSiteSettingsCard tenant={tenant} onSave={() => saved('Valores salvos!')} showToast={showToast} />
                  </section>
                  <BookingFlowCard tenant={tenant} onSaved={() => saved('Reserva atualizada!')} showToast={showToast} />
                </>
              )}
              {tab === 'visitas' && <BookingTab tenant={tenant} onSave={() => saved('Agendamento atualizado!')} showToast={showToast} />}
              {tab === 'link' && (
                <>
                  <SiteQrCard tenant={tenant} />
                  <SiteLinksCard tenant={tenant} />
                  <section className="fc-tile fc-rise space-y-2" aria-label="Endereço e Instagram">
                    <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Endereço e Instagram no site</h2>
                    <div className="flex min-h-[52px] items-center gap-3 rounded-2xl border px-3" style={{ borderColor: 'var(--fc-line)' }}>
                      <MapPin size={18} style={{ color: 'var(--fc-primary)' }} className="shrink-0" />
                      <span className="min-w-0 flex-1 text-[13.5px]" style={{ color: address ? 'var(--fc-text-900)' : 'var(--fc-text-500)' }}>{address || 'Endereço ainda não preenchido — o bloco "Como chegar" fica escondido.'}</span>
                      <Link to={settingsPath('empresa')} className="shrink-0 text-[13px] font-bold" style={{ color: 'var(--fc-primary)' }}>Editar</Link>
                    </div>
                    <div className="flex min-h-[52px] items-center gap-3 rounded-2xl border px-3" style={{ borderColor: 'var(--fc-line)' }}>
                      <span className="grid h-[18px] w-[18px] shrink-0 place-items-center text-[13px] font-extrabold" style={{ color: 'var(--fc-primary)' }}>@</span>
                      <span className="min-w-0 flex-1 text-[13.5px]" style={{ color: settings.instagram ? 'var(--fc-text-900)' : 'var(--fc-text-500)' }}>{settings.instagram ? `@${settings.instagram}` : 'Instagram não preenchido — o cartão fica escondido.'}</span>
                      <Link to={settingsPath('branding')} className="shrink-0 text-[13px] font-bold" style={{ color: 'var(--fc-primary)' }}>Editar</Link>
                    </div>
                  </section>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <PreviewLabel onReload={() => setManualReload((n) => n + 1)} />
            {previewNode('h-[680px] w-[340px]')}
          </div>
        </aside>
      </div>

      {/* Barra de publicar: aparece em Visual e Blocos, e em qualquer aba quando há algo para publicar */}
      <AnimatePresence>
        {(editingDesign || api.dirty) && api.draft && (
          <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
                      className="sticky bottom-[calc(env(safe-area-inset-bottom)+88px)] z-20 flex items-center gap-2 rounded-[22px] border p-2 backdrop-blur-xl lg:bottom-4 lg:mr-[380px]"
                      style={{ borderColor: 'var(--fc-line)', background: 'color-mix(in oklab, var(--fc-surface) 90%, transparent)', boxShadow: '0 12px 30px -16px rgba(0,0,0,0.25)' }}>
            <button type="button" onClick={api.undo} disabled={!api.canUndo || !!api.building} title="Desfazer" className="flex h-12 items-center gap-1.5 rounded-2xl px-3 text-[13.5px] font-bold disabled:opacity-35" style={{ color: 'var(--fc-text-700)' }}><Undo2 size={16} /><span className="hidden sm:inline">Desfazer</span></button>
            {api.dirty && api.published && (
              <button type="button" onClick={api.discard} disabled={!!api.building} title="Voltar ao que está publicado" className="hidden h-12 items-center gap-1.5 rounded-2xl px-3 text-[13.5px] font-bold sm:flex" style={{ color: 'var(--fc-text-500)' }}><RotateCcw size={15} />Descartar</button>
            )}
            <button type="button" onClick={() => setPreviewOpen(true)} className="flex h-12 items-center gap-1.5 rounded-2xl border px-3 text-[13.5px] font-bold lg:hidden" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}><Eye size={16} />Prévia</button>
            <span className="hidden min-w-0 flex-1 truncate px-1 text-[12.5px] font-semibold md:block" style={{ color: api.dirty ? 'var(--fc-receivable)' : 'var(--fc-income)' }}>
              {api.dirty ? '● Alterações ainda não publicadas' : api.published ? `✓ Publicado${api.published.updated_at ? ` em ${new Date(api.published.updated_at).toLocaleDateString('pt-BR')}` : ''}` : ''}
            </span>
            <button type="button" onClick={api.publish} disabled={api.saving || !!api.building || !api.dirty}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-bold text-white disabled:opacity-50 md:flex-none" style={{ background: 'var(--fc-text-900)' }}>
              {api.saving ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />} {api.saving ? 'Publicando…' : api.dirty ? 'Publicar site' : 'Site publicado'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Prévia no celular: botão flutuante nas abas sem barra de publicar */}
      {!(editingDesign || api.dirty) && (
        <button type="button" onClick={() => setPreviewOpen(true)}
                className="fixed bottom-[calc(env(safe-area-inset-bottom)+96px)] right-4 z-30 flex h-12 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white shadow-xl lg:hidden" style={{ background: 'var(--fc-text-900)' }}>
          <Eye size={17} /> Prévia
        </button>
      )}
      {createPortal(
        <AnimatePresence>
          {previewOpen && (
            <motion.div className="fixed inset-0 z-[90] flex flex-col bg-black/85 p-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur lg:hidden"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Prévia ao vivo">
              <div className="mb-2 flex items-center justify-between text-white">
                <span className="text-[14px] font-bold">Prévia ao vivo</span>
                <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Fechar prévia" className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><X size={18} /></button>
              </div>
              <motion.div initial={reduce ? false : { y: 30, scale: 0.97 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }} className="flex flex-1 flex-col">
                {previewNode('h-full w-full max-w-[420px] flex-1')}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
