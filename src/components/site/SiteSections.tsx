// Blocos do site público montados pelo espaço (ou pela IA): capa, "por que escolher", sobre e dúvidas.
// As cores vêm das variáveis CSS do design (--sp, --sp2, --sbg...), definidas em designVars().
import { useState } from 'react';
import { CalendarHeart, Check, ChevronDown, Sparkles, Users, Instagram as InstagramIcon, MapPin as MapPinIcon, ExternalLink as ExtIcon, CheckCircle2 as Check2 } from 'lucide-react';
import type { SiteDesign } from '@/lib/siteDesign';

const card = 'bg-white border border-black/[0.06] shadow-sm';

export function SiteHero({ design, name, logo, cover, priceFrom, capacity, eventDaysText, onCta }: {
  design: SiteDesign; name: string; logo?: string | null; cover?: string | null;
  priceFrom?: string | null; capacity?: number | null; eventDaysText?: string | null; onCta: () => void;
}) {
  const img = design.hero.cover || cover || null;
  const facts = (
    <div className="mt-3 flex flex-wrap gap-2">
      {priceFrom && <span className="rounded-full bg-white/90 px-3 py-1 text-[12px] font-bold text-stone-800">A partir de {priceFrom}</span>}
      {capacity && <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[12px] font-bold text-stone-800"><Users className="h-3.5 w-3.5" />até {capacity} pessoas</span>}
    </div>
  );
  const cta = (
    <button type="button" onClick={onCta}
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 px-5 text-[15px] font-bold shadow-lg transition active:scale-[0.98]"
            style={{ background: 'var(--sp)', color: 'var(--sp-on)', borderRadius: 'var(--sr)' }}>
      <CalendarHeart className="h-5 w-5" /> {design.hero.cta}
    </button>
  );

  if (design.hero.style === 'split') {
    return (
      <section className={`${card} overflow-hidden`} style={{ borderRadius: 'var(--sr)' }} aria-label="Apresentação">
        {img && <img src={img} alt={`Foto do ${name}`} className="h-48 w-full object-cover" loading="eager" />}
        <div className="p-5">
          <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--sp)' }}><Sparkles className="h-3.5 w-3.5" />{eventDaysText || name}</p>
          <h2 className="text-[26px] font-extrabold leading-[1.1] text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>{design.hero.title}</h2>
          {design.hero.subtitle && <p className="mt-2 text-[14px] leading-relaxed text-stone-600">{design.hero.subtitle}</p>}
          <div className="[&_span]:!bg-stone-100">{facts}</div>
          {cta}
        </div>
      </section>
    );
  }
  if (design.hero.style === 'card' || !img) {
    return (
      <section className="relative overflow-hidden p-6" style={{ borderRadius: 'var(--sr)', background: 'linear-gradient(135deg, var(--sp), color-mix(in oklab, var(--sp) 55%, var(--sp2)))', color: 'var(--sp-on)' }} aria-label="Apresentação">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-20" style={{ background: 'var(--sp2)' }} />
        <div className="relative">
          {logo && <img src={logo} alt="" className="mb-3 h-12 w-12 rounded-2xl bg-white object-cover p-0.5" />}
          <h2 className="text-[26px] font-extrabold leading-[1.1]" style={{ fontFamily: 'var(--sfont)', color: 'var(--sp-on)' }}>{design.hero.title}</h2>
          {design.hero.subtitle && <p className="mt-2 text-[14px] leading-relaxed opacity-90">{design.hero.subtitle}</p>}
          {facts}
          <button type="button" onClick={onCta}
                  className="mt-4 inline-flex min-h-[48px] items-center gap-2 bg-white px-5 text-[15px] font-bold text-stone-900 shadow-lg transition active:scale-[0.98]"
                  style={{ borderRadius: 'var(--sr)' }}>
            <CalendarHeart className="h-5 w-5" style={{ color: 'var(--sp)' }} /> {design.hero.cta}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="relative overflow-hidden" style={{ borderRadius: 'var(--sr)' }} aria-label="Apresentação">
      <img src={img} alt={`Foto do ${name}`} className="absolute inset-0 h-full w-full object-cover" loading="eager" />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.25) 40%, rgba(0,0,0,0.78) 100%)' }} />
      <div className="relative flex min-h-[340px] flex-col justify-end p-5 text-white">
        <h2 className="text-[28px] font-extrabold leading-[1.08] drop-shadow" style={{ fontFamily: 'var(--sfont)', color: '#fff' }}>{design.hero.title}</h2>
        {design.hero.subtitle && <p className="mt-2 text-[14px] leading-relaxed text-white/90">{design.hero.subtitle}</p>}
        {facts}
        {cta}
      </div>
    </section>
  );
}

export function SiteHighlights({ design }: { design: SiteDesign }) {
  if (!design.sections.highlights || !design.highlights.length) return null;
  return (
    <section className={`${card} p-5`} style={{ borderRadius: 'var(--sr)' }} aria-label="Por que escolher">
      <h3 className="mb-3 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>Por que fazer sua festa aqui</h3>
      <ul className="grid gap-2.5">
        {design.highlights.map((h) => (
          <li key={h} className="flex items-start gap-2.5 text-[14px] text-stone-700">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full" style={{ background: 'color-mix(in oklab, var(--sp) 15%, white)', color: 'var(--sp)' }}><Check className="h-3.5 w-3.5" /></span>
            {h}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SiteAbout({ design, name }: { design: SiteDesign; name: string }) {
  if (!design.sections.about || !design.about) return null;
  return (
    <section className={`${card} p-5`} style={{ borderRadius: 'var(--sr)' }} aria-label={`Sobre o ${name}`}>
      <h3 className="mb-2 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>Sobre o espaço</h3>
      <p className="whitespace-pre-line text-[14px] leading-relaxed text-stone-600">{design.about}</p>
    </section>
  );
}

export function SiteFaq({ design }: { design: SiteDesign }) {
  const [open, setOpen] = useState<number | null>(0);
  if (!design.sections.faq || !design.faq.length) return null;
  return (
    <section className={`${card} p-5`} style={{ borderRadius: 'var(--sr)' }} aria-label="Dúvidas frequentes">
      <h3 className="mb-2 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>Dúvidas frequentes</h3>
      <div className="divide-y divide-stone-100">
        {design.faq.map((f, i) => (
          <div key={f.q}>
            <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left text-[14.5px] font-bold text-stone-800">
              {f.q}
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open === i ? 'rotate-180' : ''}`} style={{ color: 'var(--sp)' }} />
            </button>
            {open === i && <p className="pb-3 text-[13.5px] leading-relaxed text-stone-600">{f.a}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Blocos de conteúdo (Etapa K) ──

export function SiteIncluded({ amenities, capacity }: { amenities: string[]; capacity: number | null }) {
  if (!amenities.length && !capacity) return null;
  return (
    <section className={`${card} p-5`} style={{ borderRadius: 'var(--sr)' }} aria-label="O que está incluso">
      <h3 className="mb-3 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>O que está incluso</h3>
      {amenities.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {amenities.map((a) => (
            <li key={a} className="flex items-center gap-2 text-[14px] text-stone-700"><Check2 className="h-4 w-4 shrink-0" style={{ color: 'var(--sp)' }} />{a}</li>
          ))}
        </ul>
      )}
      {capacity && <p className={`flex items-center gap-1.5 text-[13.5px] font-bold ${amenities.length ? 'mt-3 border-t border-stone-100 pt-3' : ''}`} style={{ color: 'var(--sp)' }}><Users className="h-4 w-4" />Para até {capacity} pessoas</p>}
    </section>
  );
}

export function SitePrices({ rows, priceFrom }: { rows: { label: string; value: string }[]; priceFrom?: string | null }) {
  if (!rows.length && !priceFrom) return null;
  return (
    <section className={`${card} p-5`} style={{ borderRadius: 'var(--sr)' }} aria-label="Valores da diária">
      <h3 className="mb-3 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>Valores da diária</h3>
      {rows.length ? (
        <div className="divide-y divide-stone-100">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between py-2 text-[14.5px]"><span className="text-stone-600">{r.label}</span><b style={{ color: 'var(--sp)' }}>{r.value}</b></div>
          ))}
        </div>
      ) : <p className="text-[14.5px] text-stone-600">A partir de <b style={{ color: 'var(--sp)' }}>{priceFrom}</b></p>}
      <p className="mt-2 text-[12px] text-stone-400">Escolha a data no calendário para ver o valor certinho, com os adicionais.</p>
    </section>
  );
}

export function SiteLocation({ address }: { address: string }) {
  if (!address.trim()) return null;
  const q = encodeURIComponent(address);
  return (
    <section className={`${card} overflow-hidden`} style={{ borderRadius: 'var(--sr)' }} aria-label="Como chegar">
      <div className="p-5 pb-3">
        <h3 className="mb-1 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: 'var(--sfont)' }}>Como chegar</h3>
        <p className="flex items-start gap-1.5 text-[14px] text-stone-600"><MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--sp)' }} />{address}</p>
      </div>
      <iframe title="Mapa" src={`https://www.google.com/maps?q=${q}&output=embed`} className="h-48 w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      <a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener noreferrer"
         className="flex min-h-[48px] items-center justify-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--sp)' }}>
        Abrir no mapa <ExtIcon className="h-4 w-4" />
      </a>
    </section>
  );
}

export function SiteInstagram({ handle, name }: { handle: string; name: string }) {
  if (!handle) return null;
  return (
    <a href={`https://www.instagram.com/${handle}`} target="_blank" rel="noopener noreferrer"
       className={`${card} flex items-center gap-3 p-4 transition hover:shadow-md`} style={{ borderRadius: 'var(--sr)' }}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: 'linear-gradient(135deg,#8B5CF6,#EC4899,#F59E0B)' }}><InstagramIcon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold text-stone-800">{name}</span><span className="block text-[12.5px] text-stone-500">@{handle} · veja mais fotos</span></span>
      <ExtIcon className="h-4 w-4 text-stone-400" />
    </a>
  );
}
