// Blocos do site público montados pelo espaço (ou pela IA): capa, "por que escolher", sobre e dúvidas.
// As cores vêm das variáveis CSS do design (--sp, --sp2, --sbg...), definidas em designVars().
import { useState } from 'react';
import { CalendarHeart, Check, ChevronDown, Sparkles, Users } from 'lucide-react';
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
