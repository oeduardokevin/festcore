// Rascunho do site de reservas, compartilhado entre as abas do editor (Visual, Blocos…) e a prévia ao vivo.
// O rascunho fica salvo neste aparelho até publicar; publicar grava em tenants.settings.site_design.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { normalizePublicSite, formatEventDays } from '@/lib/publicSite';
import { designFromTemplate, logoColors, normalizeDesign, palettesFromLogo, publishedDesign, readable, type SiteDesign, type TemplateId } from '@/lib/siteDesign';

export const parseSettings = (s: unknown) => { if (typeof s === 'string') { try { return JSON.parse(s); } catch { return {}; } } return (s as any) || {}; };
const parse = parseSettings;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Montagem sem IA (quando a chave da OpenAI ainda não está configurada): usa só os dados do espaço. */
export function composeLocally(t: any, colors: string[]): SiteDesign {
  const st = parse(t?.settings);
  const ps = normalizePublicSite(st);
  const name = t?.name || 'nosso espaço';
  const text = `${name} ${st.description || ''} ${st.slogan || ''} ${ps.amenities.join(' ')}`.toLowerCase();
  const template: TemplateId = /infantil|kids|criança|brinquedo|pula/.test(text) ? 'infantil'
    : /sítio|sitio|chácara|chacara|jardim|verde|piscina|natureza|campo/.test(text) ? 'jardim'
    : /casamento|15 anos|debutante|gala|nobre|requinte/.test(text) ? 'gala'
    : /corporativ|empresa|moderno|coworking/.test(text) ? 'minimal' : 'celebracao';
  const d = designFromTemplate(template, null, name);
  const pal = palettesFromLogo(colors)[0];
  if (pal) d.colors = template === 'gala' ? { ...d.colors, primary: pal.primary } : pal;
  const days = ps.event_days.length < 7 ? formatEventDays(ps.event_days, 'long') : null;
  d.hero.title = st.slogan ? String(st.slogan).slice(0, 60) : `Sua festa no ${name}`;
  d.hero.subtitle = [
    ps.capacity ? `Espaço para até ${ps.capacity} pessoas` : null,
    days ? `eventos às ${days}` : null,
  ].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) + (ps.capacity || days ? '. ' : '') + 'Veja as datas livres e garanta o seu dia.';
  d.about = st.description ? String(st.description).slice(0, 600) : `O ${name} está pronto para receber a sua comemoração. Veja as fotos, confira as datas livres no calendário e agende uma visita para conhecer o espaço pessoalmente.`;
  d.highlights = ps.amenities.slice(0, 6).map((a) => a.replace(/^./, (c) => c.toUpperCase()));
  if (ps.capacity && d.highlights.length < 6) d.highlights.push(`Capacidade para até ${ps.capacity} pessoas`);
  d.faq = [
    ps.capacity ? { q: 'Quantas pessoas cabem no espaço?', a: `O espaço comporta até ${ps.capacity} pessoas.` } : null,
    days ? { q: 'Em quais dias vocês fazem festas?', a: `Fazemos eventos às ${days}.` } : null,
    ps.amenities.length ? { q: 'O que está incluso?', a: `${ps.amenities.slice(0, 6).join(', ')}.` } : null,
    { q: 'Como faço para reservar?', a: 'Escolha uma data livre no calendário acima e siga os passos. Se preferir, agende uma visita para conhecer o espaço antes.' },
  ].filter(Boolean) as { q: string; a: string }[];
  d.generated_by = 'auto';
  return d;
}


export type BuildState = null | { step: number; source: 'ia' | 'auto' };

export function useSiteDraft(tenant: any, refreshTenant: () => void) {
  const reduce = useReducedMotion();
  const settings = useMemo(() => parse(tenant?.settings), [tenant]);
  const name = tenant?.name || 'nosso espaço';
  const draftKey = tenant?.id ? `fc-site-draft-${tenant.id}` : '';
  const published = useMemo(() => publishedDesign(settings, name), [settings, name]);
  const [draft, setDraftRaw] = useState<SiteDesign | null>(null);
  const history = useRef<SiteDesign[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoPal, setLogoPal] = useState<string[]>([]);
  const [building, setBuilding] = useState<BuildState>(null);

  useEffect(() => {
    if (!tenant?.id || draft) return;
    let saved: SiteDesign | null = null;
    try { const raw = localStorage.getItem(draftKey); if (raw) saved = normalizeDesign(JSON.parse(raw), name); } catch { /* sem rascunho */ }
    setDraftRaw(saved || published || designFromTemplate('celebracao', null, name));
  }, [tenant?.id, draftKey, published, name, draft]);
  useEffect(() => { logoColors(tenant?.logo_url).then(setLogoPal); }, [tenant?.logo_url]);

  const setDraft = useCallback((next: SiteDesign | ((d: SiteDesign) => SiteDesign), record = true) => {
    setDraftRaw((cur) => {
      if (!cur) return cur;
      const value = typeof next === 'function' ? (next as (d: SiteDesign) => SiteDesign)(cur) : next;
      if (record) { history.current.push(cur); if (history.current.length > 40) history.current.shift(); setCanUndo(true); }
      try { localStorage.setItem(draftKey, JSON.stringify(value)); } catch { /* sem espaço */ }
      return value;
    });
  }, [draftKey]);
  const patch = useCallback((p: Partial<SiteDesign>) => setDraft((d) => ({ ...d, ...p, generated_by: d.generated_by === 'ia' || d.generated_by === 'auto' ? d.generated_by : 'manual' })), [setDraft]);
  const undo = () => {
    const prev = history.current.pop();
    if (prev) { setDraftRaw(prev); try { localStorage.setItem(draftKey, JSON.stringify(prev)); } catch { /* */ } }
    setCanUndo(history.current.length > 0);
  };
  const discard = () => {
    if (!published) return;
    history.current.push(draft as SiteDesign); setCanUndo(true);
    setDraftRaw(published); try { localStorage.removeItem(draftKey); } catch { /* */ }
  };

  const strip = (d: SiteDesign | null) => (d ? JSON.stringify({ ...d, updated_at: undefined, generated_by: undefined }) : null);
  const dirty = !!draft && strip(draft) !== strip(published);

  const publish = async () => {
    if (!tenant?.id || !draft) return;
    setSaving(true);
    const value = { ...draft, updated_at: new Date().toISOString() };
    const current = parse(tenant.settings);
    const { error } = await (supabase as any).from('tenants').update({ settings: { ...current, site_design: value, primary_color: readable(value.colors.primary) } }).eq('id', tenant.id);
    setSaving(false);
    if (error) { toast.error('Não foi possível publicar agora. Tente de novo.'); return; }
    try { localStorage.removeItem(draftKey); } catch { /* */ }
    toast.success('Site publicado! Seus clientes já veem a nova versão.');
    refreshTenant();
  };

  const applyProgressively = async (target: SiteDesign) => {
    const step = (ms: number) => wait(reduce ? 0 : ms);
    setDraft((d) => ({ ...d, template: target.template, colors: target.colors, font: target.font, radius: target.radius, hero: { ...d.hero, style: target.hero.style } }));
    setBuilding((b) => b && { ...b, step: 3 });
    await step(450);
    const title = target.headline;
    for (let i = 4; i <= title.length + 4; i += 4) { setDraft((d) => ({ ...d, headline: title.slice(0, i) }), false); await step(40); }
    setDraft((d) => ({ ...d, hero: { ...d.hero, title: target.hero.title, subtitle: target.hero.subtitle, cta: target.hero.cta } }), false);
    await step(300);
    setBuilding((b) => b && { ...b, step: 4 });
    for (let i = 1; i <= target.highlights.length; i++) { setDraft((d) => ({ ...d, highlights: target.highlights.slice(0, i) }), false); await step(240); }
    setDraft((d) => ({ ...d, about: target.about }), false);
    await step(300);
    for (let i = 1; i <= target.faq.length; i++) { setDraft((d) => ({ ...d, faq: target.faq.slice(0, i) }), false); await step(200); }
    setDraft((d) => ({ ...d, generated_by: target.generated_by }), false);
  };

  const build = async (wish: string) => {
    if (!tenant?.id || !draft) return;
    setBuilding({ step: 0, source: 'ia' });
    history.current.push(draft); setCanUndo(true);
    try {
      await wait(reduce ? 0 : 500);
      setBuilding({ step: 1, source: 'ia' });
      const { data, error } = await supabase.functions.invoke('site-ai', { body: { tenant_id: tenant.id, wish, logo_colors: logoPal } });
      let target: SiteDesign;
      let code: string | undefined;
      if (error) {
        try { const ctx = (error as any).context; const parsed = ctx?.json ? await ctx.json() : null; code = parsed?.code; if (parsed?.error && code !== 'not_configured') throw new Error(parsed.error); } catch (e: any) { if (e?.message) throw e; }
      }
      if (!error && data?.design) {
        setBuilding({ step: 2, source: 'ia' });
        await wait(reduce ? 0 : 400);
        target = normalizeDesign({ ...data.design, blocks: draft.blocks, whatsapp_button: draft.whatsapp_button, sections: draft.sections, hero: { ...data.design.hero, cover: draft.hero.cover }, radius: designFromTemplate((data.design.template || 'celebracao') as TemplateId).radius, generated_by: 'ia' }, name);
      } else if (code === 'not_configured') {
        setBuilding({ step: 2, source: 'auto' });
        await wait(reduce ? 0 : 500);
        target = { ...composeLocally(tenant, logoPal), blocks: draft.blocks, whatsapp_button: draft.whatsapp_button };
      } else {
        throw new Error('A IA não respondeu agora. Tente de novo em instantes.');
      }
      await applyProgressively(target);
      setBuilding({ step: 5, source: target.generated_by === 'ia' ? 'ia' : 'auto' });
      toast.success(target.generated_by === 'ia' ? 'Pronto! Confira na prévia e publique quando gostar.' : 'Site montado com os dados do seu espaço. Confira e publique.');
      await wait(reduce ? 0 : 1800);
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível montar agora.');
    } finally {
      setBuilding(null);
    }
  };

  return { settings, name, published, draft, setDraft, patch, undo, canUndo, discard, dirty, publish, saving, logoPal, building, build };
}
export type SiteDraftApi = ReturnType<typeof useSiteDraft>;
