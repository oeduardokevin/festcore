// Editor do site de reservas: montar com IA, escolher um modelo pronto ou ajustar à mão,
// com prévia ao vivo do site de verdade (a página pública recebe o rascunho por mensagem).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check, Eye, ImageIcon, LayoutTemplate, ListChecks, Loader2, Palette, Plus, RotateCcw, Send, Sparkles, Trash2, Type, Wand2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { createPortal } from 'react-dom';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { PillTabs } from '@/components/kit/finora';
import { publicBase } from '@/lib/hosts';
import { normalizeGallery, normalizePublicSite, formatEventDays } from '@/lib/publicSite';
import {
  FONTS, TEMPLATES, designFromTemplate, ensureFont, logoColors, normalizeDesign, palettesFromLogo, publishedDesign, readable, onColor,
  type FontId, type HeroStyle, type Radius, type SiteColors, type SiteDesign, type TemplateId,
} from '@/lib/siteDesign';

type Tab = 'ia' | 'modelos' | 'editar';
const parse = (s: unknown) => { if (typeof s === 'string') { try { return JSON.parse(s); } catch { return {}; } } return (s as any) || {}; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Montagem sem IA (quando a chave da OpenAI ainda não está configurada): usa só os dados do espaço. */
function composeLocally(t: any, colors: string[]): SiteDesign {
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

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px]" style={{ color: 'var(--fc-text-300)' }}>{hint}</span>}
    </label>
  );
}
const inputCls = 'w-full rounded-2xl border px-3 text-[14.5px] outline-none focus:ring-2';
const inputSt = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={value === o.value}
                className="min-h-[44px] rounded-2xl border px-3.5 text-[13.5px] font-bold transition"
                style={{ borderColor: value === o.value ? 'var(--fc-primary)' : 'var(--fc-line)', background: value === o.value ? 'color-mix(in oklab, var(--fc-primary) 9%, transparent)' : 'transparent', color: 'var(--fc-text-900)' }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TemplateThumb({ colors, font, hero }: { colors: SiteColors; font: FontId; hero: HeroStyle }) {
  const p = readable(colors.primary);
  return (
    <div className="relative h-28 overflow-hidden rounded-2xl p-2" style={{ background: colors.bg }} aria-hidden>
      <div className="mb-1.5 flex items-center gap-1"><i className="h-3 w-3 rounded-md" style={{ background: p }} /><i className="h-1.5 w-10 rounded-full" style={{ background: p, opacity: 0.7 }} /></div>
      {hero === 'cover' ? (
        <div className="flex h-14 flex-col justify-end rounded-xl p-1.5" style={{ background: `linear-gradient(180deg, ${colors.accent}55, #000a), linear-gradient(135deg, ${p}, ${colors.accent})` }}>
          <i className="mb-1 h-2 w-16 rounded-full bg-white" /><i className="h-2 w-8 rounded-full" style={{ background: p }} />
        </div>
      ) : hero === 'split' ? (
        <div className="overflow-hidden rounded-xl bg-white"><div className="h-7" style={{ background: `linear-gradient(135deg, ${colors.accent}, ${p})` }} /><div className="p-1.5"><i className="mb-1 block h-2 w-16 rounded-full" style={{ background: '#222' }} /><i className="block h-2 w-8 rounded-full" style={{ background: p }} /></div></div>
      ) : (
        <div className="flex h-14 flex-col justify-end rounded-xl p-1.5" style={{ background: `linear-gradient(135deg, ${p}, ${colors.accent})` }}>
          <i className="mb-1 h-2 w-16 rounded-full" style={{ background: onColor(p) }} /><i className="h-2 w-8 rounded-full bg-white" />
        </div>
      )}
      <div className="mt-1.5 grid grid-cols-3 gap-1">{[0, 1, 2].map((k) => <i key={k} className="h-3 rounded-md bg-white" />)}</div>
      <span className="absolute bottom-1.5 right-2 text-[15px] font-bold" style={{ fontFamily: FONTS[font].css, color: p }}>Aa</span>
    </div>
  );
}

export default function SiteDesigner() {
  const { tenant, refreshTenant } = useTenant();
  const reduce = useReducedMotion();
  const settings = useMemo(() => parse((tenant as any)?.settings), [tenant]);
  const name = tenant?.name || 'nosso espaço';
  const draftKey = tenant?.id ? `fc-site-draft-${tenant.id}` : '';
  const published = useMemo(() => publishedDesign(settings, name), [settings, name]);
  const gallery = useMemo(() => normalizeGallery(settings), [settings]);
  const ps = useMemo(() => normalizePublicSite(settings), [settings]);
  const photos = gallery.filter((g) => g.type === 'image');

  const [tab, setTab] = useState<Tab>(published ? 'editar' : 'ia');
  const [draft, setDraftRaw] = useState<SiteDesign | null>(null);
  const history = useRef<SiteDesign[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoPal, setLogoPal] = useState<string[]>([]);
  const [building, setBuilding] = useState<null | { step: number; source: 'ia' | 'auto' }>(null);
  const [wish, setWish] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const frames = useRef<Set<HTMLIFrameElement>>(new Set());

  // Rascunho: o que estava sendo editado neste aparelho, senão o publicado, senão um modelo
  useEffect(() => {
    if (!tenant?.id || draft) return;
    let saved: SiteDesign | null = null;
    try { const raw = localStorage.getItem(draftKey); if (raw) saved = normalizeDesign(JSON.parse(raw), name); } catch { /* sem rascunho */ }
    setDraftRaw(saved || published || designFromTemplate('celebracao', null, name));
  }, [tenant?.id, draftKey, published, name, draft]);

  useEffect(() => { logoColors(tenant?.logo_url).then(setLogoPal); }, [tenant?.logo_url]);
  useEffect(() => { if (draft) ensureFont(draft.font); }, [draft?.font]);

  const setDraft = useCallback((next: SiteDesign | ((d: SiteDesign) => SiteDesign), record = true) => {
    setDraftRaw((cur) => {
      if (!cur) return cur;
      const value = typeof next === 'function' ? (next as (d: SiteDesign) => SiteDesign)(cur) : next;
      if (record) { history.current.push(cur); if (history.current.length > 40) history.current.shift(); setCanUndo(true); }
      try { localStorage.setItem(draftKey, JSON.stringify(value)); } catch { /* sem espaço */ }
      return value;
    });
  }, [draftKey]);
  const patch = (p: Partial<SiteDesign>) => setDraft((d) => ({ ...d, ...p, generated_by: d.generated_by === 'ia' || d.generated_by === 'auto' ? d.generated_by : 'manual' }));
  const undo = () => {
    const prev = history.current.pop();
    if (prev) { setDraftRaw(prev); try { localStorage.setItem(draftKey, JSON.stringify(prev)); } catch { /* */ } }
    setCanUndo(history.current.length > 0);
  };

  // Prévia ao vivo: manda o rascunho para cada prévia aberta
  const post = useCallback((frame: HTMLIFrameElement | null) => {
    if (!frame?.contentWindow || !draft) return;
    frame.contentWindow.postMessage({ type: 'fc-site-design', design: draft, name, logo_url: tenant?.logo_url || null }, '*');
  }, [draft, name, tenant?.logo_url]);
  useEffect(() => { frames.current.forEach((f) => post(f)); }, [post]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== 'fc-preview-ready') return;
      frames.current.forEach((f) => { if (f.contentWindow === e.source) post(f); });
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [post]);

  const previewUrl = tenant?.slug ? `${publicBase(tenant.slug)}?preview=1` : '';
  const dirty = !!draft && JSON.stringify({ ...draft, updated_at: undefined }) !== JSON.stringify(published ? { ...published, updated_at: undefined } : null);

  const publish = async () => {
    if (!tenant?.id || !draft) return;
    setSaving(true);
    const value = { ...draft, updated_at: new Date().toISOString() };
    const current = parse((tenant as any).settings);
    const { error } = await (supabase as any).from('tenants').update({ settings: { ...current, site_design: value, primary_color: readable(value.colors.primary) } }).eq('id', tenant.id);
    setSaving(false);
    if (error) { toast.error('Não foi possível publicar agora. Tente de novo.'); return; }
    try { localStorage.removeItem(draftKey); } catch { /* */ }
    toast.success('Site publicado! Seus clientes já veem a nova versão.');
    refreshTenant();
  };

  // ── Montagem com IA (com a montagem automática como reserva) ──
  const applyProgressively = async (target: SiteDesign) => {
    const step = (ms: number) => wait(reduce ? 0 : ms);
    setDraft((d) => ({ ...d, template: target.template, colors: target.colors, font: target.font, radius: target.radius, hero: { ...d.hero, style: target.hero.style, cover: target.hero.cover } }));
    setBuilding((b) => b && { ...b, step: 3 });
    await step(450);
    // título "digitando"
    const title = target.hero.title;
    for (let i = 6; i <= title.length + 6; i += 6) { setDraft((d) => ({ ...d, hero: { ...d.hero, title: title.slice(0, i) } }), false); await step(40); }
    setDraft((d) => ({ ...d, hero: { ...d.hero, subtitle: target.hero.subtitle, cta: target.hero.cta } }), false);
    await step(400);
    setBuilding((b) => b && { ...b, step: 4 });
    for (let i = 1; i <= target.highlights.length; i++) { setDraft((d) => ({ ...d, highlights: target.highlights.slice(0, i) }), false); await step(260); }
    setDraft((d) => ({ ...d, about: target.about }), false);
    await step(350);
    for (let i = 1; i <= target.faq.length; i++) { setDraft((d) => ({ ...d, faq: target.faq.slice(0, i) }), false); await step(220); }
    setDraft((d) => ({ ...d, sections: target.sections, generated_by: target.generated_by }), false);
  };

  const build = async () => {
    if (!tenant?.id || !draft) return;
    if (window.matchMedia('(max-width: 1023px)').matches) setPreviewOpen(true);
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
        target = normalizeDesign({ ...data.design, sections: draft.sections, hero: { ...data.design.hero, cover: draft.hero.cover }, radius: designFromTemplate((data.design.template || 'celebracao') as TemplateId).radius, generated_by: 'ia' }, name);
      } else if (code === 'not_configured') {
        setBuilding({ step: 2, source: 'auto' });
        await wait(reduce ? 0 : 500);
        target = composeLocally(tenant, logoPal);
        target.hero.cover = draft.hero.cover;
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

  if (!draft) return <div className="h-64 animate-pulse rounded-[22px] bg-black/[0.05]" />;

  const STEPS = building?.source === 'auto'
    ? ['Juntando os dados do espaço', 'Lendo a logo e as cores', 'Escolhendo o modelo', 'Escrevendo a capa', 'Montando os blocos e as dúvidas']
    : ['Juntando os dados do espaço', 'Lendo a logo e olhando as fotos', 'Escolhendo modelo e cores', 'Escrevendo a capa', 'Montando os blocos e as dúvidas'];

  const preview = (cls: string) => (
    <div className={`relative mx-auto flex flex-col overflow-hidden rounded-[38px] border-[10px] bg-white shadow-2xl ${cls}`} style={{ borderColor: '#111' }}>
      <div className="relative h-7 shrink-0 bg-white" aria-hidden><span className="absolute left-1/2 top-1.5 h-5 w-24 -translate-x-1/2 rounded-full bg-black" /></div>
      {previewUrl ? (
        <iframe title="Prévia do seu site" src={previewUrl} className="w-full flex-1"
                ref={(el) => { if (el) { frames.current.add(el); } }}
                onLoad={(e) => post(e.currentTarget)} />
      ) : <div className="grid h-full place-items-center p-6 text-center text-[13px] text-stone-500">O endereço do seu site ainda não foi criado.</div>}
      <AnimatePresence>
        {building && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/80 p-3 text-white backdrop-blur">
            <p className="flex items-center gap-2 text-[12.5px] font-bold">{building.step >= 5 ? <Check size={15} /> : <Loader2 size={15} className="animate-spin" />}{building.step >= 5 ? 'Site montado' : STEPS[Math.min(building.step, 4)]}…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillTabs<Tab> value={tab} onChange={setTab} options={[
            { value: 'ia', label: <span className="inline-flex items-center gap-1.5"><Sparkles size={14} />Montar com IA</span> },
            { value: 'modelos', label: <span className="inline-flex items-center gap-1.5"><LayoutTemplate size={14} />Modelos</span> },
            { value: 'editar', label: <span className="inline-flex items-center gap-1.5"><Type size={14} />Editar</span> },
          ]} />
          <span className="text-[12.5px] font-semibold" style={{ color: dirty ? 'var(--fc-receivable)' : 'var(--fc-income)' }}>
            {dirty ? '● Alterações ainda não publicadas' : published ? `✓ Publicado${published.updated_at ? ` em ${new Date(published.updated_at).toLocaleDateString('pt-BR')}` : ''}` : ''}
          </span>
        </div>

        {tab === 'ia' && (
          <section className="fc-tile fc-rise space-y-4" aria-label="Montar com IA">
            <div className="flex items-start gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: 'linear-gradient(135deg, var(--fc-primary), #C026D3)' }}><Wand2 size={22} /></span>
              <div>
                <h2 className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>A IA monta o seu site</h2>
                <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Ela lê a sua logo, olha as fotos e usa o que está incluso, os valores e a capacidade para escrever os textos e escolher modelo e cores. Você acompanha na prévia ao vivo e publica só se gostar.</p>
              </div>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                { ok: !!tenant?.logo_url, label: tenant?.logo_url ? `Logo${logoPal.length ? ` (${logoPal.length} ${logoPal.length === 1 ? 'cor' : 'cores'})` : ''}` : 'Logo não enviada', icon: Palette },
                { ok: photos.length > 0, label: photos.length ? `${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'} do espaço` : 'Nenhuma foto ainda', icon: ImageIcon },
                { ok: ps.amenities.length > 0, label: ps.amenities.length ? `${ps.amenities.length} itens inclusos` : 'O que está incluso não preenchido', icon: ListChecks },
                { ok: !!(ps.capacity || ps.price_from), label: ps.capacity || ps.price_from ? 'Capacidade e valores' : 'Capacidade e valores não preenchidos', icon: Check },
              ].map(({ ok, label, icon: Icon }) => (
                <li key={label} className="flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 text-[13px] font-semibold" style={{ background: ok ? 'color-mix(in oklab, var(--fc-income) 8%, transparent)' : 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)', color: ok ? 'var(--fc-text-900)' : 'var(--fc-text-500)' }}>
                  <Icon size={16} style={{ color: ok ? 'var(--fc-income)' : 'var(--fc-text-300)' }} />{label}
                </li>
              ))}
            </ul>
            {(!photos.length || !ps.amenities.length) && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Dica: quanto mais você preencher em <b>Conteúdo</b> (fotos, o que está incluso, valores), melhor fica o site.</p>}
            <Field label="Quer pedir algo para a IA? (opcional)">
              <textarea value={wish} onChange={(e) => setWish(e.target.value)} rows={2} maxLength={400} placeholder="Ex.: mais elegante, foco em casamentos, destacar a piscina"
                        className={`${inputCls} py-2.5`} style={inputSt} />
            </Field>
            {building ? (
              <ol className="space-y-2" aria-live="polite">
                {STEPS.map((s, i) => (
                  <li key={s} className="flex items-center gap-2.5 text-[13.5px] font-semibold" style={{ color: i <= building.step ? 'var(--fc-text-900)' : 'var(--fc-text-300)' }}>
                    {i < building.step || building.step >= 5 ? <Check size={16} style={{ color: 'var(--fc-income)' }} /> : i === building.step ? <Loader2 size={16} className="animate-spin" style={{ color: 'var(--fc-primary)' }} /> : <span className="h-4 w-4 rounded-full border-2" style={{ borderColor: 'var(--fc-line)' }} />}
                    {s}
                  </li>
                ))}
              </ol>
            ) : (
              <button type="button" onClick={build}
                      className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-lg transition active:scale-[0.99]"
                      style={{ background: 'linear-gradient(135deg, var(--fc-primary), #C026D3)' }}>
                <Sparkles size={18} /> {published ? 'Montar de novo com IA' : 'Montar meu site com IA'}
              </button>
            )}
            {draft.generated_by === 'auto' && !building && (
              <p className="rounded-2xl p-3 text-[12.5px]" style={{ background: 'color-mix(in oklab, var(--fc-receivable) 9%, transparent)', color: 'var(--fc-text-700)' }}>
                A versão atual foi montada automaticamente com os dados do espaço. A escrita pela IA (lendo as fotos) é liberada assim que o FestCore ativar a IA.
              </p>
            )}
          </section>
        )}

        {tab === 'modelos' && (
          <section className="space-y-4" aria-label="Modelos">
            {logoPal.length > 0 && (
              <div className="fc-tile fc-rise">
                <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Cores tiradas da sua logo</h2>
                <p className="mb-3 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Toque em uma combinação para aplicar no modelo atual.</p>
                <div className="grid grid-cols-3 gap-2">
                  {palettesFromLogo(logoPal).map((p, i) => (
                    <button key={i} type="button" onClick={() => patch({ colors: p })} aria-label={`Aplicar combinação ${i + 1}`}
                            className="overflow-hidden rounded-2xl border transition hover:scale-[1.02]" style={{ borderColor: 'var(--fc-line)' }}>
                      <div className="flex h-12">{[p.primary, p.accent, p.bg].map((c) => <i key={c} className="flex-1" style={{ background: c }} />)}</div>
                      <span className="block py-1.5 text-[12px] font-bold" style={{ color: 'var(--fc-text-700)' }}>Opção {i + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {TEMPLATES.map((t, i) => {
                const on = draft.template === t.id;
                return (
                  <button key={t.id} type="button" onClick={() => { setDraft((d) => designFromTemplate(t.id, { ...d, hero: { ...d.hero } }, name)); toast.success(`Modelo ${t.name} aplicado — veja na prévia`); }}
                          className="fc-tile fc-rise text-left transition hover:-translate-y-0.5" style={{ ['--i' as string]: i, outline: on ? '2px solid var(--fc-primary)' : 'none', outlineOffset: 2 }}
                          aria-pressed={on}>
                    <TemplateThumb colors={t.colors} font={t.font} hero={t.heroStyle} />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{t.name}</span>
                      {on && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}>Em uso</span>}
                    </div>
                    <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{t.forWho}</p>
                  </button>
                );
              })}
            </div>
            <p className="px-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Trocar de modelo muda cores, fonte e capa, e mantém os seus textos. Depois personalize em <b>Editar</b> — o resultado fica só para o seu espaço.</p>
          </section>
        )}

        {tab === 'editar' && (
          <div className="space-y-4">
            <section className="fc-tile fc-rise space-y-3" aria-label="Capa">
              <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Capa</h2>
              <Field label="Título"><input value={draft.hero.title} maxLength={90} onChange={(e) => patch({ hero: { ...draft.hero, title: e.target.value } })} className={`${inputCls} h-12`} style={inputSt} /></Field>
              <Field label="Frase de apoio"><textarea value={draft.hero.subtitle} maxLength={220} rows={2} onChange={(e) => patch({ hero: { ...draft.hero, subtitle: e.target.value } })} className={`${inputCls} py-2.5`} style={inputSt} /></Field>
              <Field label="Texto do botão"><input value={draft.hero.cta} maxLength={32} onChange={(e) => patch({ hero: { ...draft.hero, cta: e.target.value } })} className={`${inputCls} h-12`} style={inputSt} /></Field>
              <Field label="Estilo da capa">
                <Choice<HeroStyle> value={draft.hero.style} onChange={(v) => patch({ hero: { ...draft.hero, style: v } })}
                                   options={[{ value: 'cover', label: 'Foto inteira' }, { value: 'split', label: 'Foto e texto' }, { value: 'card', label: 'Cor da marca' }]} />
              </Field>
              {photos.length > 0 && (
                <Field label="Foto da capa" hint="Sem escolha, usa a primeira foto da galeria.">
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {photos.slice(0, 12).map((p) => {
                      const on = (draft.hero.cover || photos[0]?.url) === p.url;
                      return (
                        <button key={p.id} type="button" onClick={() => patch({ hero: { ...draft.hero, cover: p.url } })} aria-pressed={on} aria-label="Usar esta foto na capa"
                                className="h-16 w-20 shrink-0 overflow-hidden rounded-xl" style={{ outline: on ? '3px solid var(--fc-primary)' : 'none', outlineOffset: 1 }}>
                          <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                        </button>
                      );
                    })}
                  </div>
                </Field>
              )}
            </section>

            <section className="fc-tile fc-rise space-y-3" aria-label="Visual" style={{ ['--i' as string]: 1 }}>
              <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Visual</h2>
              <Field label="Cores">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {([['primary', 'Principal'], ['accent', 'Apoio'], ['bg', 'Fundo'], ['text', 'Texto']] as const).map(([k, l]) => (
                    <label key={k} className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl border px-2.5" style={{ borderColor: 'var(--fc-line)' }}>
                      <input type="color" value={draft.colors[k]} onChange={(e) => patch({ colors: { ...draft.colors, [k]: e.target.value } })} className="h-8 w-8 cursor-pointer rounded-lg border-0 bg-transparent p-0" aria-label={`Cor ${l}`} />
                      <span className="text-[13px] font-bold" style={{ color: 'var(--fc-text-700)' }}>{l}</span>
                    </label>
                  ))}
                </div>
              </Field>
              <Field label="Fonte dos títulos">
                <Choice<FontId> value={draft.font} onChange={(v) => patch({ font: v })}
                                options={(Object.keys(FONTS) as FontId[]).map((f) => ({ value: f, label: <span style={{ fontFamily: FONTS[f].css }}>{FONTS[f].label}</span> }))} />
              </Field>
              <Field label="Cantos">
                <Choice<Radius> value={draft.radius} onChange={(v) => patch({ radius: v })} options={[{ value: 'square', label: 'Retos' }, { value: 'soft', label: 'Suaves' }, { value: 'round', label: 'Redondos' }]} />
              </Field>
            </section>

            <section className="fc-tile fc-rise space-y-3" aria-label="Textos" style={{ ['--i' as string]: 2 }}>
              <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Textos</h2>
              <Field label="Sobre o espaço"><textarea value={draft.about} maxLength={900} rows={4} onChange={(e) => patch({ about: e.target.value })} className={`${inputCls} py-2.5`} style={inputSt} placeholder="Conte em poucas frases como é o espaço." /></Field>
              <Field label="Por que fazer a festa aqui" hint="Até 8 itens curtos.">
                <div className="space-y-2">
                  {draft.highlights.map((h, i) => (
                    <div key={i} className="flex gap-2">
                      <input value={h} maxLength={70} onChange={(e) => patch({ highlights: draft.highlights.map((x, j) => (j === i ? e.target.value : x)) })} className={`${inputCls} h-11`} style={inputSt} />
                      <button type="button" onClick={() => patch({ highlights: draft.highlights.filter((_, j) => j !== i) })} aria-label="Remover item" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
                    </div>
                  ))}
                  {draft.highlights.length < 8 && (
                    <button type="button" onClick={() => patch({ highlights: [...draft.highlights, ''] })} className="flex h-11 items-center gap-1.5 rounded-2xl px-3 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Adicionar item</button>
                  )}
                </div>
              </Field>
              <Field label="Dúvidas frequentes">
                <div className="space-y-2">
                  {draft.faq.map((f, i) => (
                    <div key={i} className="space-y-1.5 rounded-2xl border p-2.5" style={{ borderColor: 'var(--fc-line)' }}>
                      <div className="flex gap-2">
                        <input value={f.q} maxLength={120} placeholder="Pergunta" onChange={(e) => patch({ faq: draft.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} className={`${inputCls} h-11 font-semibold`} style={inputSt} />
                        <button type="button" onClick={() => patch({ faq: draft.faq.filter((_, j) => j !== i) })} aria-label="Remover dúvida" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
                      </div>
                      <textarea value={f.a} maxLength={400} rows={2} placeholder="Resposta" onChange={(e) => patch({ faq: draft.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} className={`${inputCls} py-2`} style={inputSt} />
                    </div>
                  ))}
                  {draft.faq.length < 8 && (
                    <button type="button" onClick={() => patch({ faq: [...draft.faq, { q: '', a: '' }] })} className="flex h-11 items-center gap-1.5 rounded-2xl px-3 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Adicionar dúvida</button>
                  )}
                </div>
              </Field>
            </section>

            <section className="fc-tile fc-rise space-y-2" aria-label="Blocos visíveis" style={{ ['--i' as string]: 3 }}>
              <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>O que aparece no site</h2>
              {([['highlights', 'Por que fazer a festa aqui'], ['about', 'Sobre o espaço'], ['faq', 'Dúvidas frequentes'], ['instagram', 'Cartão do Instagram'], ['scarcity', 'Aviso "datas esgotam rápido"']] as const).map(([k, l]) => (
                <label key={k} className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl px-1">
                  <span className="text-[14px] font-semibold" style={{ color: 'var(--fc-text-900)' }}>{l}</span>
                  <input type="checkbox" checked={draft.sections[k]} onChange={(e) => patch({ sections: { ...draft.sections, [k]: e.target.checked } })} className="h-5 w-5" />
                </label>
              ))}
            </section>
          </div>
        )}

        {/* Barra de ações */}
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+88px)] z-20 flex gap-2 rounded-[22px] border p-2 backdrop-blur-xl lg:bottom-4"
             style={{ borderColor: 'var(--fc-line)', background: 'color-mix(in oklab, var(--fc-surface) 88%, transparent)', boxShadow: '0 12px 30px -16px rgba(0,0,0,0.25)' }}>
          <button type="button" onClick={undo} disabled={!canUndo || !!building} className="flex h-12 items-center gap-1.5 rounded-2xl px-3 text-[13.5px] font-bold disabled:opacity-40" style={{ color: 'var(--fc-text-700)' }}><RotateCcw size={16} /><span className="hidden sm:inline">Desfazer</span></button>
          <button type="button" onClick={() => setPreviewOpen(true)} className="flex h-12 items-center gap-1.5 rounded-2xl border px-3 text-[13.5px] font-bold lg:hidden" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}><Eye size={16} />Prévia</button>
          <button type="button" onClick={publish} disabled={saving || !!building || !dirty}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--fc-text-900)' }}>
            {saving ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />} {saving ? 'Publicando…' : dirty ? 'Publicar site' : 'Site publicado'}
          </button>
        </div>
      </div>

      {/* Prévia ao vivo (computador) */}
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <p className="mb-2 flex items-center justify-center gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: 'var(--fc-income)' }} /><span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: 'var(--fc-income)' }} /></span>
            Prévia ao vivo
          </p>
          {preview('h-[680px] w-[340px]')}
        </div>
      </aside>

      {/* Prévia ao vivo (celular) */}
      {createPortal(
        <AnimatePresence>
          {previewOpen && (
            <motion.div className="fixed inset-0 z-[90] flex flex-col bg-black/85 p-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur lg:hidden"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="mb-2 flex items-center justify-between text-white">
                <span className="text-[14px] font-bold">Prévia ao vivo</span>
                <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Fechar prévia" className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><X size={18} /></button>
              </div>
              {preview('h-full w-full max-w-[420px] flex-1')}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
