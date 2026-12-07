// festcore.com.br/para/<segmento>: página curta para cada tipo de espaço (anúncios e Google).
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Sparkles, X } from 'lucide-react';
import PhoneMock from './PhoneMock';
import { CTA, DemoButton, EASE, Eyebrow, Reveal, SimpleHeader, SiteFooter } from './shared';
import { SEGMENTS, segmentBySlug } from './segments';
import { track } from '@/lib/track';
import { CustomerStrip, Testimonials } from './SocialProof';

export default function SegmentPage() {
  const { segmento } = useParams();
  const seg = segmentBySlug(segmento);
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!seg) return;
    document.title = seg.seoTitle;
    document.querySelector('meta[name="description"]')?.setAttribute('content', seg.seoDesc);
    track('pagina', `segmento-${seg.slug}`);
    window.scrollTo({ top: 0 });
  }, [seg]);
  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setStep((s) => (s + 1) % 4), 3600);
    return () => window.clearInterval(t);
  }, [reduce]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 180);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!seg) return <Navigate to="/" replace />;
  const others = SEGMENTS.filter((s) => s.slug !== seg.slug);

  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      <SimpleHeader />

      <section className="relative px-4 pb-10 pt-20 sm:px-5 sm:pb-14 sm:pt-32">
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(122,90,248,0.2), transparent)' }} />
        <div className="relative mx-auto grid max-w-6xl items-center gap-7 sm:gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <motion.div className="text-center lg:text-left" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
            <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold" style={{ background: '#F4F3FF', color: '#4F46E5' }}>
              <Sparkles size={14} /> FestCore para {seg.name.toLowerCase()}
            </span>
            <h1 className="mt-3 text-[33px] font-extrabold leading-[1.04] tracking-tight sm:mt-5 sm:text-[50px]">
              {seg.title} <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(120deg, #5B50F0, #A855F7 50%, #F97316)' }}>{seg.highlight}</span>
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed sm:mt-5 sm:text-[17px] lg:mx-0" style={{ color: '#475467' }}>{seg.sub}</p>
            <div className="mt-5 flex flex-col items-center gap-2.5 sm:mt-8 sm:flex-row sm:justify-center lg:justify-start">
              <CTA where={`segmento-${seg.slug}`} className="w-full sm:w-auto" />
              <DemoButton where={`segmento-${seg.slug}`} className="w-full sm:w-auto" />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12.5px] font-semibold sm:mt-5 sm:gap-x-5 sm:gap-y-2 sm:text-[13.5px] lg:justify-start" style={{ color: '#475467' }}>
              {['14 dias grátis', 'Sem cartão de crédito', 'Sem taxa de implantação'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><Check size={16} style={{ color: '#12B76A' }} /> {t}</span>
              ))}
            </div>
          </motion.div>
          <motion.div initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2, ease: EASE }}>
            <PhoneMock step={step} />
          </motion.div>
        </div>
      </section>

      <CustomerStrip className="pb-12" />
      <Testimonials />

      <section className="px-5 pb-14">
        <Reveal className="mx-auto max-w-5xl">
          <div className="grid gap-3 sm:grid-cols-3">
            {seg.pains.map((p) => (
              <div key={p} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5" style={{ border: '1px solid #EAECF0' }}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: '#FEF3F2', color: '#D92D20' }}><X size={15} /></span>
                <span className="text-[14.5px] font-bold">Chega de {p.charAt(0).toLowerCase() + p.slice(1)}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <section className="px-5 py-14 sm:py-20" style={{ background: 'linear-gradient(180deg, #FBFAFF 0%, #F1EFFF 100%)' }}>
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Feito para o seu dia a dia</Eyebrow>
            <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[38px]">O que muda no seu {seg.name.toLowerCase()}</h2>
          </Reveal>
          <div className="mt-10 grid gap-3 sm:grid-cols-3">
            {seg.benefits.map((b, i) => (
              <Reveal key={b.title} delay={i * 0.06}>
                <div className="h-full rounded-3xl bg-white p-6" style={{ border: '1px solid #EAECF0' }}>
                  <span className="grid h-10 w-10 place-items-center rounded-2xl text-[15px] font-extrabold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>{i + 1}</span>
                  <p className="mt-4 text-[17px] font-extrabold">{b.title}</p>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed" style={{ color: '#667085' }}>{b.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-8 text-center text-[14.5px]" style={{ color: '#475467' }}>
            E mais: agenda, contratos digitais, Pix do sinal, financeiro, avisos no celular e o site montado pela IA. <Link to="/#recursos" className="font-bold underline-offset-2 hover:underline" style={{ color: '#5B50F0' }}>Ver tudo</Link>
          </p>
        </div>
      </section>

      <section className="px-5 py-14 sm:py-20">
        <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-[32px] px-6 py-12 text-center text-white sm:px-12">
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #7A5AF8 100%)' }} />
          <h2 className="relative mx-auto max-w-2xl text-[28px] font-extrabold leading-tight tracking-tight sm:text-[38px]" style={{ color: '#fff' }}>Teste no seu {seg.name.toLowerCase()} por 14 dias</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[15.5px] text-white/80">Crie a conta, deixe a IA montar o seu site e mande o link aos clientes ainda hoje.</p>
          <div className="relative mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <CTA variant="light" where={`segmento-final-${seg.slug}`} />
            <DemoButton dark where={`segmento-final-${seg.slug}`} />
          </div>
          <p className="relative mt-4 text-[13px] text-white/70">Sem cartão · sem fidelidade · reembolso em 7 dias se assinar e não gostar</p>
        </Reveal>
        <div className="mx-auto mt-10 max-w-5xl text-center">
          <p className="text-[13px] font-bold" style={{ color: '#667085' }}>Também para</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {others.map((o) => (
              <Link key={o.slug} to={`/para/${o.slug}`} className="rounded-full bg-white px-4 py-2 text-[13.5px] font-bold transition-colors hover:border-[#5B50F0]" style={{ border: '1px solid #EAECF0', color: '#344054' }}>{o.name}</Link>
            ))}
          </div>
        </div>
      </section>

      <SiteFooter />

      <div className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 transition-transform duration-300 md:hidden ${scrolled ? 'translate-y-0' : 'translate-y-full'}`} style={{ background: 'linear-gradient(180deg, rgba(251,250,255,0), rgba(251,250,255,0.95) 35%)' }}>
        <CTA where={`segmento-barra-${seg.slug}`} className="w-full">Testar grátis por 14 dias</CTA>
      </div>
    </div>
  );
}
