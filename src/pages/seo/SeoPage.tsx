// festcore.com.br/<slug>: páginas de conteúdo para o Google (sistema para salão de festas, agenda, contrato...).
// O texto vem de seo-pages.json; o build também grava o HTML pronto de cada página (scripts/prerender-seo.mjs).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { CTA, Eyebrow, Reveal, SimpleHeader, SiteFooter } from '@/pages/landing/shared';
import { CustomerStrip } from '@/pages/landing/SocialProof';
import { SITE_ORIGIN } from '@/lib/hosts';
import { track } from '@/lib/track';
import { SEO_PAGES, seoPageBySlug } from './seoPages';
import SeoTool from './SeoTools';

function setHead(title: string, desc: string, url: string) {
  document.title = title;
  const meta = (sel: string, attr: string, key: string, value: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(sel);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute('content', value);
  };
  meta('meta[name="description"]', 'name', 'description', desc);
  meta('meta[property="og:title"]', 'property', 'og:title', title);
  meta('meta[property="og:description"]', 'property', 'og:description', desc);
  meta('meta[property="og:url"]', 'property', 'og:url', url);
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
  link.href = url;
}

export default function SeoPage({ slug }: { slug: string }) {
  const page = seoPageBySlug(slug);

  useEffect(() => {
    if (!page) return;
    setHead(page.metaTitle, page.metaDesc, `${SITE_ORIGIN}/${page.slug}`);
    track('pagina', `seo-${page.slug}`);
    window.scrollTo({ top: 0 });
  }, [page]);

  if (!page) return null;
  const related = page.related.map((s) => seoPageBySlug(s)).filter(Boolean);

  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      <SimpleHeader />

      <section className="relative px-5 pb-10 pt-24 sm:pb-14 sm:pt-32">
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(122,90,248,0.18), transparent)' }} />
        <div className="relative mx-auto max-w-3xl">
          <nav aria-label="Você está em" className="flex flex-wrap items-center gap-1 text-[13px] font-semibold" style={{ color: '#667085' }}>
            <Link to="/" className="hover:underline">Início</Link>
            <ChevronRight size={14} />
            <span style={{ color: '#344054' }}>{page.menu}</span>
          </nav>
          <div className="mt-5"><Eyebrow>{page.eyebrow}</Eyebrow></div>
          <h1 className="mt-3 text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">{page.h1}</h1>
          <p className="mt-4 text-[16px] leading-relaxed sm:text-[18px]" style={{ color: '#475467' }}>{page.lead}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <CTA where={`seo-${page.slug}`} className="w-full sm:w-auto" />
            <Link to="/planos" className="inline-flex h-14 items-center justify-center rounded-2xl bg-white px-6 text-[15px] font-bold" style={{ border: '1px solid #EAECF0', color: '#344054' }}>Ver planos e preços</Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px] font-semibold" style={{ color: '#475467' }}>
            {['30 dias grátis', 'Sem cartão de crédito', 'Sem taxa sobre as reservas'].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5"><Check size={16} style={{ color: '#12B76A' }} /> {t}</span>
            ))}
          </div>
        </div>
      </section>

      <CustomerStrip className="pb-10" />

      <article className="px-5 pb-8">
        <div className="mx-auto max-w-3xl space-y-5">
          {page.tool && <SeoTool tool={page.tool} />}
          {page.sections.map((s) => (
            <section key={s.h2} className="rounded-3xl bg-white p-6 sm:p-8" style={{ border: '1px solid #EAECF0' }}>
                <h2 className="text-[22px] font-extrabold leading-tight tracking-tight sm:text-[26px]">{s.h2}</h2>
                {s.p?.map((t) => <p key={t} className="mt-3 text-[15.5px] leading-relaxed sm:text-[16.5px]" style={{ color: '#475467' }}>{t}</p>)}
                {s.list && (
                  <ul className="mt-4 space-y-2.5">
                    {s.list.map((t) => (
                      <li key={t} className="flex gap-3 text-[15.5px] leading-relaxed sm:text-[16px]" style={{ color: '#344054' }}>
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: '#ECFDF3', color: '#12B76A' }}><Check size={14} /></span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          ))}
        </div>
      </article>

      {page.faq.length > 0 && (
        <section className="px-5 py-12">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">Perguntas frequentes</h2>
            <div className="mt-5 space-y-2.5">
              {page.faq.map((f) => (
                <details key={f.q} className="group rounded-2xl bg-white px-5 py-4" style={{ border: '1px solid #EAECF0' }}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-bold">
                    <h3>{f.q}</h3>
                    <ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" style={{ color: '#667085' }} />
                  </summary>
                  <p className="mt-2.5 text-[15px] leading-relaxed" style={{ color: '#475467' }}>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="px-5 pb-14">
        <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-[32px] px-6 py-12 text-center text-white sm:px-12">
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #7A5AF8 100%)' }} />
          <h2 className="relative mx-auto max-w-2xl text-[27px] font-extrabold leading-tight tracking-tight sm:text-[36px]" style={{ color: '#fff' }}>Teste o FestCore no seu espaço por 30 dias</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[15.5px] text-white/80">Crie a conta, deixe a IA montar o seu site e mande o link aos clientes ainda hoje.</p>
          <div className="relative mt-7 flex justify-center"><CTA variant="light" where={`seo-final-${page.slug}`} /></div>
          <p className="relative mt-4 text-[13px] text-white/70">Sem cartão · sem fidelidade · reembolso em 7 dias se assinar e não gostar</p>
        </Reveal>

        {related.length > 0 && (
          <div className="mx-auto mt-12 max-w-5xl">
            <p className="text-[13px] font-extrabold uppercase tracking-[0.14em]" style={{ color: '#667085' }}>Veja também</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map((r) => (
                <Link key={r!.slug} to={`/${r!.slug}`} className="group flex items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 transition-colors hover:border-[#5B50F0]" style={{ border: '1px solid #EAECF0' }}>
                  <span className="text-[15px] font-bold">{r!.h1}</span>
                  <ChevronRight size={18} className="shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: '#5B50F0' }} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}

const GROUPS: { id: string; title: string }[] = [
  { id: 'ferramenta', title: 'Ferramentas grátis' },
  { id: 'guia', title: 'Guias para o seu espaço' },
  { id: 'recurso', title: 'Recursos do FestCore' },
  { id: 'espaco', title: 'FestCore para cada tipo de espaço' },
];

/** festcore.com.br/guias: índice de todas as páginas de conteúdo. */
export function GuidesHub() {
  useEffect(() => {
    setHead('Guias e ferramentas grátis para salão de festas | FestCore', 'Guias práticos e ferramentas grátis para quem aluga salão de festas, chácara ou espaço de eventos: preço, contrato, regras, divulgação e organização.', `${SITE_ORIGIN}/guias`);
    track('pagina', 'seo-guias');
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      <SimpleHeader />
      <section className="px-5 pb-14 pt-24 sm:pt-32">
        <div className="mx-auto max-w-5xl">
          <Eyebrow>Guias e ferramentas</Eyebrow>
          <h1 className="mt-3 text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">Guias e ferramentas grátis para quem aluga espaço de festas</h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed sm:text-[18px]" style={{ color: '#475467' }}>Preço da diária, contrato, regras, divulgação e organização das reservas, explicados de forma prática.</p>
          {GROUPS.map((g) => {
            const items = SEO_PAGES.filter((p) => p.group === g.id);
            if (!items.length) return null;
            return (
              <div key={g.id} className="mt-10">
                <h2 className="text-[22px] font-extrabold tracking-tight sm:text-[26px]">{g.title}</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {items.map((p) => (
                    <Link key={p.slug} to={`/${p.slug}`} className="group rounded-2xl bg-white px-5 py-4 transition-colors hover:border-[#5B50F0]" style={{ border: '1px solid #EAECF0' }}>
                      <span className="flex items-center justify-between gap-3 text-[15.5px] font-bold">{p.h1}<ChevronRight size={18} className="shrink-0" style={{ color: '#5B50F0' }} /></span>
                      <span className="mt-1 block text-[13.5px] leading-relaxed" style={{ color: '#667085' }}>{p.metaDesc}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          {SEO_PAGES.some((p) => p.group === 'cidade') && (
            <p className="mt-10 text-[15px]" style={{ color: '#475467' }}>Procura a sua cidade? <Link to="/cidades" className="font-bold underline-offset-2 hover:underline" style={{ color: '#5B50F0' }}>Veja as páginas por cidade</Link>.</p>
          )}
          <div className="mt-12 flex justify-center"><CTA where="seo-guias" /></div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

/** festcore.com.br/cidades: índice das páginas de cidade (elas não aparecem no menu nem no rodapé). */
export function CitiesHub() {
  const cities = SEO_PAGES.filter((p) => p.group === 'cidade');
  const ufs = [...new Set(cities.map((c) => c.uf || ''))].sort();
  useEffect(() => {
    setHead('FestCore nas cidades do Brasil | Sistema para salão de festas', 'Sistema e site de reservas para salões de festas, chácaras e espaços de eventos nas cidades do Brasil. Veja a página da sua cidade.', `${SITE_ORIGIN}/cidades`);
    track('pagina', 'seo-cidades');
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      <SimpleHeader />
      <section className="px-5 pb-14 pt-24 sm:pt-32">
        <div className="mx-auto max-w-5xl">
          <Eyebrow>Cidades</Eyebrow>
          <h1 className="mt-3 text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">FestCore para espaços de festas em todo o Brasil</h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed sm:text-[18px]" style={{ color: '#475467' }}>O FestCore funciona em qualquer cidade. Nestas páginas você encontra informações para quem aluga espaço de festas em cada região.</p>
          {cities.length === 0 && <p className="mt-8 text-[15px]" style={{ color: '#667085' }}>As páginas por cidade estão sendo preparadas.</p>}
          {ufs.map((uf) => (
            <div key={uf} className="mt-8">
              <h2 className="text-[20px] font-extrabold tracking-tight">{uf}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {cities.filter((c) => c.uf === uf).sort((a, b) => (a.city || '').localeCompare(b.city || '', 'pt-BR')).map((c) => (
                  <Link key={c.slug} to={`/${c.slug}`} className="rounded-full bg-white px-4 py-2 text-[14px] font-bold transition-colors hover:border-[#5B50F0]" style={{ border: '1px solid #EAECF0', color: '#344054' }}>{c.city}</Link>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-12 flex justify-center"><CTA where="seo-cidades" /></div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
