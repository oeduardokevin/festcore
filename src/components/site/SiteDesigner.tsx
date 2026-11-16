// Aba "Visual" do site de reservas: montar com IA, escolher um modelo, cores da logo e ajuste fino
// (cores, fonte, cantos). O rascunho e a prévia ao vivo vêm do useSiteDraft (compartilhado com as outras abas).
import { useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ImageIcon, ListChecks, Loader2, Palette, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { normalizeGallery, normalizePublicSite } from '@/lib/publicSite';
import { FONTS, TEMPLATES, designFromTemplate, palettesFromLogo, readable, type FontId, type Radius, type SiteColors } from '@/lib/siteDesign';
import type { SiteDraftApi } from './useSiteDraft';
import { buildSteps } from './SitePreview';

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

function TemplateThumb({ colors, font }: { colors: SiteColors; font: FontId }) {
  const p = readable(colors.primary);
  return (
    <div className="relative h-28 overflow-hidden rounded-2xl p-2" style={{ background: colors.bg }} aria-hidden>
      <div className="mb-1.5 flex items-center gap-1"><i className="h-3 w-3 rounded-md" style={{ background: p }} /><i className="h-1.5 w-10 rounded-full" style={{ background: p, opacity: 0.7 }} /><i className="ml-auto h-3 w-8 rounded-full" style={{ background: p }} /></div>
      <div className="mb-1 flex gap-1">{[0, 1, 2].map((k) => <i key={k} className="h-3 flex-1 rounded-md" style={{ background: k === 0 ? p : '#fff' }} />)}</div>
      <div className="grid grid-cols-7 gap-[3px] rounded-lg bg-white p-1.5">
        {Array.from({ length: 21 }).map((_, k) => <i key={k} className="aspect-square rounded-[3px]" style={{ background: [5, 6, 12, 13, 19].includes(k) ? `${p}33` : k === 20 ? '#fca5a5' : '#f1f1f1', boxShadow: k === 12 ? `inset 0 0 0 1.5px ${p}` : undefined }} />)}
      </div>
      <span className="absolute bottom-1.5 right-2 rounded-md bg-white/80 px-1 text-[15px] font-bold" style={{ fontFamily: FONTS[font].css, color: p }}>Aa</span>
    </div>
  );
}

function Card({ icon, title, text, children, i = 0, right }: { icon: ReactNode; title: string; text?: string; children: ReactNode; i?: number; right?: ReactNode }) {
  return (
    <section className="fc-tile fc-rise space-y-3" style={{ ['--i' as string]: i }}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}>{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
          {text && <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{text}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function SiteDesigner({ api, tenant, goTo, onBuildStart }: { api: SiteDraftApi; tenant: any; goTo: (tab: string) => void; onBuildStart?: () => void }) {
  const { draft, patch, setDraft, building, logoPal, name, settings, published } = api;
  const gallery = useMemo(() => normalizeGallery(settings), [settings]);
  const ps = useMemo(() => normalizePublicSite(settings), [settings]);
  const photos = gallery.filter((g) => g.type === 'image');
  const [wish, setWish] = useState('');
  const [fine, setFine] = useState(false);
  if (!draft) return <div className="h-64 animate-pulse rounded-[22px] bg-black/[0.05]" />;
  const STEPS = buildSteps(building);
  const checklist = [
    { ok: !!tenant?.logo_url, label: tenant?.logo_url ? `Logo${logoPal.length ? ` (${logoPal.length} ${logoPal.length === 1 ? 'cor' : 'cores'})` : ''}` : 'Logo não enviada', icon: Palette, tab: null },
    { ok: photos.length > 0, label: photos.length ? `${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'} do espaço` : 'Nenhuma foto ainda', icon: ImageIcon, tab: 'fotos' },
    { ok: ps.amenities.length > 0, label: ps.amenities.length ? `${ps.amenities.length} itens inclusos` : 'O que está incluso vazio', icon: ListChecks, tab: 'reserva' },
    { ok: !!(ps.capacity || ps.price_from), label: ps.capacity || ps.price_from ? 'Capacidade e valores' : 'Sem capacidade e valores', icon: Check, tab: 'reserva' },
  ];

  return (
    <div className="space-y-4">
      <Card icon={<Wand2 size={20} />} title="A IA monta para você" text="Ela lê a logo, as fotos, o que está incluso e os valores, escolhe o modelo e escreve os textos. Você confere na prévia e publica só se gostar.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {checklist.map(({ ok, label, icon: Icon, tab }) => (
            <li key={label}>
              <button type="button" disabled={ok || !tab} onClick={() => tab && goTo(tab)}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-[13px] font-semibold disabled:cursor-default"
                      style={{ background: ok ? 'color-mix(in oklab, var(--fc-income) 8%, transparent)' : 'color-mix(in oklab, var(--fc-receivable) 8%, transparent)', color: ok ? 'var(--fc-text-900)' : 'var(--fc-text-700)' }}>
                <Icon size={16} style={{ color: ok ? 'var(--fc-income)' : 'var(--fc-receivable)' }} /><span className="flex-1">{label}</span>{!ok && tab && <span className="text-[12px] font-bold" style={{ color: 'var(--fc-primary)' }}>Preencher</span>}
              </button>
            </li>
          ))}
        </ul>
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
          <button type="button" onClick={() => { onBuildStart?.(); api.build(wish); }}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-lg transition active:scale-[0.99]"
                  style={{ background: 'linear-gradient(135deg, var(--fc-primary), #C026D3)' }}>
            <Sparkles size={18} /> {published ? 'Montar de novo com IA' : 'Montar meu site com IA'}
          </button>
        )}
        {draft.generated_by === 'auto' && !building && (
          <p className="rounded-2xl p-3 text-[12.5px]" style={{ background: 'color-mix(in oklab, var(--fc-receivable) 9%, transparent)', color: 'var(--fc-text-700)' }}>
            Esta versão foi montada automaticamente com os dados do espaço. A escrita pela IA (lendo as fotos) é liberada quando o FestCore ativar a IA.
          </p>
        )}
      </Card>

      <Card icon={<Palette size={20} />} title="Modelo" text="Escolha um ponto de partida. Trocar de modelo muda cores, fonte e cantos e mantém os seus textos." i={1}>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
          {TEMPLATES.map((t) => {
            const on = draft.template === t.id;
            return (
              <button key={t.id} type="button" onClick={() => { setDraft((d) => designFromTemplate(t.id, { ...d, hero: { ...d.hero } }, name)); toast.success(`Modelo ${t.name} aplicado`); }}
                      className="rounded-[20px] border p-2 text-left transition hover:-translate-y-0.5 active:scale-[0.99]" aria-pressed={on}
                      style={{ borderColor: on ? 'var(--fc-primary)' : 'var(--fc-line)', boxShadow: on ? '0 0 0 2px var(--fc-primary)' : undefined }}>
                <TemplateThumb colors={t.colors} font={t.font} />
                <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[14px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{t.name}</span>
                  {on && <span className="grid h-5 w-5 place-items-center rounded-full text-white" style={{ background: 'var(--fc-primary)' }}><Check size={12} /></span>}
                </div>
                <p className="line-clamp-2 px-0.5 text-[11.5px]" style={{ color: 'var(--fc-text-500)' }}>{t.forWho}</p>
              </button>
            );
          })}
        </div>
      </Card>

      {logoPal.length > 0 && (
        <Card icon={<Sparkles size={20} />} title="Cores tiradas da sua logo" text="3 combinações prontas. Toque para aplicar." i={2}>
          <div className="grid grid-cols-3 gap-2">
            {palettesFromLogo(logoPal).map((p, i) => {
              const on = draft.colors.primary === p.primary && draft.colors.bg === p.bg;
              return (
                <button key={i} type="button" onClick={() => patch({ colors: p })} aria-pressed={on} aria-label={`Aplicar combinação ${i + 1}`}
                        className="overflow-hidden rounded-2xl border transition hover:scale-[1.02]" style={{ borderColor: on ? 'var(--fc-primary)' : 'var(--fc-line)', boxShadow: on ? '0 0 0 2px var(--fc-primary)' : undefined }}>
                  <div className="flex h-12">{[p.primary, p.accent, p.bg].map((c, k) => <i key={k} className="flex-1" style={{ background: c }} />)}</div>
                  <span className="block py-1.5 text-[12px] font-bold" style={{ color: 'var(--fc-text-700)' }}>{on ? '✓ ' : ''}Opção {i + 1}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <section className="fc-tile fc-rise" style={{ ['--i' as string]: 3 }}>
        <button type="button" onClick={() => setFine((v) => !v)} aria-expanded={fine} className="flex min-h-[48px] w-full items-center gap-3 text-left">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 6%, transparent)', color: 'var(--fc-text-700)' }}><SlidersHorizontal size={19} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Ajuste fino</span>
            <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Cores uma a uma, fonte dos títulos e cantos</span>
          </span>
          <span className="flex -space-x-1.5" aria-hidden>{[draft.colors.primary, draft.colors.accent, draft.colors.bg].map((c, k) => <i key={k} className="h-6 w-6 rounded-full border-2 border-white" style={{ background: c }} />)}</span>
          <ChevronDown size={18} className="shrink-0 transition-transform" style={{ transform: fine ? 'rotate(180deg)' : undefined, color: 'var(--fc-text-500)' }} />
        </button>
        <AnimatePresence initial={false}>
          {fine && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
              <div className="space-y-3 pt-3">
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
                {readable(draft.colors.primary) !== draft.colors.primary && <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>A cor principal é clara demais para texto; no site usamos um tom um pouco mais escuro para dar leitura.</p>}
                <Field label="Fonte dos títulos">
                  <Choice<FontId> value={draft.font} onChange={(v) => patch({ font: v })}
                                  options={(Object.keys(FONTS) as FontId[]).map((f) => ({ value: f, label: <span style={{ fontFamily: FONTS[f].css }}>{FONTS[f].label}</span> }))} />
                </Field>
                <Field label="Cantos">
                  <Choice<Radius> value={draft.radius} onChange={(v) => patch({ radius: v })} options={[{ value: 'square', label: 'Retos' }, { value: 'soft', label: 'Suaves' }, { value: 'round', label: 'Redondos' }]} />
                </Field>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
