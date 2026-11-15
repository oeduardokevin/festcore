import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, Sparkles, MessageCircleQuestion, FileWarning, Wallet, CalendarX2, CalendarDays, FileSignature,
  QrCode, Users, Bell, BarChart3, Globe, Check, ShieldCheck, Smartphone, Menu, X, ChevronDown, ScanLine, Camera,
} from 'lucide-react';
import PhoneMock from './PhoneMock';
import AiSiteShowcase from './AiSiteShowcase';
import { track } from '@/lib/track';
import { type Cycle, type PlanInfo } from '@/lib/plans';
import { ComparisonTable, CycleToggle, Guarantees, PlanCards, type PlanAction } from '@/components/billing/PricingTable';
import { trackLead } from '@/lib/tracking';

gsap.registerPlugin(ScrollTrigger);

const SIGNUP = '/cadastro';

const PAINS = [
  { icon: MessageCircleQuestion, title: '"Tem data livre?" o dia inteiro', text: 'Você para tudo para responder a mesma pergunta no WhatsApp, inclusive de madrugada.' },
  { icon: FileWarning, title: 'Contrato no papel', text: 'Imprimir, levar, esperar assinar e guardar. Às vezes o cliente desiste no caminho.' },
  { icon: Wallet, title: 'Pix sem saber de quem é', text: 'Comprovantes perdidos na conversa e o financeiro anotado em caderno ou planilha.' },
  { icon: CalendarX2, title: 'Medo de reservar duas vezes', text: 'Agenda espalhada entre papel, celular e memória. Um erro e o fim de semana vira problema.' },
];

const STORY = [
  { title: 'O cliente escolhe a data', text: 'No site do seu espaço ele vê na hora os dias livres e os já reservados. Sem perguntar no WhatsApp.' },
  { title: 'Vê o valor e o que está incluso', text: 'Preço do dia, sinal para reservar, horário e capacidade — tudo claro antes de decidir.' },
  { title: 'Assina o contrato pelo celular', text: 'O contrato é gerado com os dados dele e assinado com o dedo, com validade e registro de cada passo.' },
  { title: 'Paga o sinal no Pix e a data é sua', text: 'O dinheiro cai direto na sua conta, a data é bloqueada na agenda e você recebe o aviso no celular.' },
];

const FEATURES = [
  { icon: CalendarDays, title: 'Agenda', text: 'Eventos, visitas e datas bloqueadas num só calendário.', span: 'md:col-span-2', tone: '#2E90FA' },
  { icon: FileSignature, title: 'Contratos', text: 'Gerados sozinhos e assinados no celular.', tone: '#7A5AF8' },
  { icon: QrCode, title: 'Pix e financeiro', text: 'Entradas, despesas e saldo do mês sem planilha.', tone: '#12B76A' },
  { icon: Users, title: 'Clientes e visitas', text: 'Histórico de cada cliente e lembrete das visitas.', tone: '#F79009' },
  { icon: Bell, title: 'Avisos no celular', text: 'Nova visita, contrato assinado, sinal pago: você fica sabendo na hora.', span: 'md:col-span-2', tone: '#EC4899' },
  { icon: Camera, title: 'Fotos e vídeos', text: 'Mostre o salão decorado no seu link.', tone: '#5B50F0' },
  { icon: Globe, title: 'Site com a sua marca', text: 'Logo, cores, fotos e valores do seu espaço. Você manda o link e o cliente reserva sem precisar baixar nada.', span: 'md:col-span-2', tone: '#0BA5EC' },
  { icon: ScanLine, title: 'Comprovante lido por IA', text: 'Tire foto do Pix e a IA preenche valor, data e quem pagou. O lançamento sai pronto, em todos os planos.', span: 'md:col-span-2', tone: '#7A5AF8' },
];

const FAQ = [
  { q: 'Preciso entender de tecnologia?', a: 'Não. O FestCore foi feito para quem cuida do espaço, não para técnicos. Em poucos minutos você coloca a logo, os valores e já tem o site de reservas pronto para mandar aos clientes.' },
  { q: 'O teste grátis pede cartão?', a: 'Não. São 7 dias com tudo liberado, sem cartão. Se gostar, escolhe um plano. Se assinar durante o teste, a primeira cobrança só acontece quando ele terminar.' },
  { q: 'O dinheiro das reservas passa pelo FestCore?', a: 'Não. O Pix e os pagamentos dos seus clientes caem direto na sua conta. O FestCore não segura valores.' },
  { q: 'Funciona no celular?', a: 'Sim. Você instala o FestCore na tela do celular como um aplicativo e recebe os avisos de visitas, contratos e pagamentos.' },
  { q: 'E se eu não gostar depois de pagar?', a: 'Você tem 7 dias depois do primeiro pagamento para pedir o reembolso integral com um clique. Sem fidelidade e sem multa para cancelar.' },
  { q: 'Meus dados ficam seguros?', a: 'Sim. A conexão é criptografada e os dados de cada espaço ficam separados — uma empresa nunca vê os dados de outra. Seguimos a LGPD.' },
];

function CTA({ children = 'Testar grátis por 7 dias', variant = 'primary', className = '', where }: { children?: React.ReactNode; variant?: 'primary' | 'light'; className?: string; where: string }) {
  return (
    <Link to={SIGNUP} onClick={() => trackLead(where)}
          className={`group inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-7 text-[16px] font-extrabold transition-all hover:-translate-y-0.5 active:translate-y-0 ${className}`}
          style={variant === 'primary'
            ? { background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', color: '#FFFFFF', boxShadow: '0 16px 32px -14px rgba(91,80,240,0.75), inset 0 1px 0 rgba(255,255,255,0.2)' }
            : { background: '#FFFFFF', color: '#1E1B4B', boxShadow: '0 16px 32px -14px rgba(0,0,0,0.4)' }}>
      {children} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

function useAutoStep(len: number, ms = 2800) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setStep((s) => (s + 1) % len), ms);
    return () => window.clearInterval(t);
  }, [len, ms]);
  return step;
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const storyRef = useRef<HTMLDivElement>(null);
  const [storyStep, setStoryStep] = useState(0);
  const heroStep = useAutoStep(4);
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [menu, setMenu] = useState(false);
  useEffect(() => { track('pagina', 'inicio'); }, []);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    document.title = 'FestCore — Site de reservas e CRM para espaços de festas';
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', 'Seu espaço de festas com agenda cheia e contrato assinado pelo celular. Site de reservas com a sua marca, Pix do sinal, contratos digitais e financeiro. Teste grátis por 7 dias, sem cartão.');
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-hero] > *', { y: 24, opacity: 0, duration: 0.8, stagger: 0.09, ease: 'power3.out' });
        gsap.from('[data-hero-phone]', { y: 40, opacity: 0, rotate: 4, duration: 1, ease: 'power3.out', delay: 0.2 });
        gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
          gsap.from(el, { y: 36, opacity: 0, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
        });
        gsap.utils.toArray<HTMLElement>('[data-stagger]').forEach((group) => {
          gsap.from(group.children, { y: 28, opacity: 0, duration: 0.6, stagger: 0.08, ease: 'power2.out', scrollTrigger: { trigger: group, start: 'top 82%' } });
        });
      });
      // História do site de reservas: no computador, a seção fica fixa e o celular troca de tela com a rolagem
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        if (!storyRef.current) return;
        ScrollTrigger.create({
          trigger: storyRef.current,
          start: 'top top',
          end: '+=1800',
          pin: true,
          scrub: true,
          onUpdate: (self) => setStoryStep(Math.min(3, Math.floor(self.progress * 4))),
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  // No celular (sem a seção fixa), as telas trocam sozinhas
  const mobileStoryStep = useAutoStep(4, 3200);
  const isDesktopPin = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const activeStory = isDesktopPin ? storyStep : mobileStoryStep;

  const planAction = (p: PlanInfo): PlanAction => ({
    label: 'Começar teste grátis', variant: p.recommended ? 'primary' : 'outline',
    onClick: () => { trackLead(`plano-${p.key}`); window.location.href = `${SIGNUP}?plano=${p.key}&ciclo=${cycle}`; },
  });

  const nav = [
    { href: '#como-funciona', label: 'Como funciona' },
    { href: '#site-com-ia', label: 'Site com IA' },
    { href: '#recursos', label: 'Recursos' },
    { href: '#planos', label: 'Planos' },
    { href: '#duvidas', label: 'Dúvidas' },
  ];

  return (
    <div ref={root} className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      {/* ─── Topo ─── */}
      <header className={`fixed inset-x-0 top-0 z-50 transition-all ${scrolled ? 'py-2' : 'py-4'}`}>
        <div className={`mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 transition-all sm:px-5 ${scrolled ? 'glass-strong mx-3 h-14 sm:mx-auto' : 'h-14'}`}>
          <a href="#topo" className="flex items-center gap-2">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight">FestCore</span>
          </a>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((n) => <a key={n.href} href={n.href} className="rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-black/[0.04]" style={{ color: '#475467' }}>{n.label}</a>)}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <Link to="/auth" className="rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-black/[0.04]" style={{ color: '#344054' }}>Entrar</Link>
            <Link to={SIGNUP} onClick={() => trackLead('topo')} className="rounded-xl px-4 py-2.5 text-[14px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
          </div>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {menu && (
          <div className="glass-strong mx-3 mt-2 rounded-2xl p-3 md:hidden">
            {nav.map((n) => <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="block rounded-xl px-3 py-3 text-[15px] font-semibold">{n.label}</a>)}
            <Link to="/auth" className="block rounded-xl px-3 py-3 text-[15px] font-semibold">Entrar</Link>
          </div>
        )}
      </header>

      {/* ─── Hero ─── */}
      <section id="topo" className="relative px-5 pb-20 pt-28 sm:pt-32 lg:pb-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-0">
          <div className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(122,90,248,0.22), transparent)' }} />
          <div className="absolute -right-40 top-20 h-[520px] w-[520px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.18), transparent)' }} />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
          <div data-hero className="text-center lg:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold" style={{ background: '#F4F3FF', color: '#4F46E5' }}>
              <Sparkles size={14} /> Para salões, sítios, chácaras e espaços de festas
            </span>
            <h1 className="mt-5 text-[40px] font-extrabold leading-[1.05] tracking-tight sm:text-[54px] lg:text-[60px]">
              Seu espaço com <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(120deg, #5B50F0, #A855F7 50%, #F97316)' }}>agenda cheia</span> e contrato assinado pelo celular.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed lg:mx-0" style={{ color: '#475467' }}>
              O cliente vê as datas livres, assina o contrato e paga o sinal no Pix pelo site do seu espaço. Você acompanha tudo — agenda, clientes e financeiro — num só lugar.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <CTA where="hero" />
              <a href="#como-funciona" className="inline-flex h-14 items-center gap-2 rounded-2xl px-5 text-[15px] font-bold hover:bg-black/[0.04]" style={{ color: '#344054' }}>
                Ver como funciona <ChevronDown size={17} />
              </a>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13.5px] font-semibold lg:justify-start" style={{ color: '#475467' }}>
              {['7 dias grátis', 'Sem cartão de crédito', 'Cancele quando quiser'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><Check size={16} style={{ color: '#12B76A' }} /> {t}</span>
              ))}
            </div>
          </div>
          <div data-hero-phone className="relative">
            <PhoneMock step={heroStep} />
            <div className="glass-strong absolute -left-2 top-16 hidden items-center gap-2.5 rounded-2xl px-3.5 py-3 sm:flex lg:-left-10">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: '#ECFDF3', color: '#12B76A' }}><QrCode size={17} /></span>
              <span><span className="block text-[12.5px] font-bold">Sinal recebido</span><span className="block text-[11.5px]" style={{ color: '#667085' }}>R$ 720,00 · agora</span></span>
            </div>
            <div className="glass-strong absolute -right-2 bottom-24 hidden items-center gap-2.5 rounded-2xl px-3.5 py-3 sm:flex lg:-right-8">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: '#F4F3FF', color: '#7A5AF8' }}><FileSignature size={17} /></span>
              <span><span className="block text-[12.5px] font-bold">Contrato assinado</span><span className="block text-[11.5px]" style={{ color: '#667085' }}>pelo celular</span></span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Dores ─── */}
      <section className="px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>Você conhece essa rotina</p>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Muito trabalho para fechar cada festa</h2>
          </div>
          <div data-stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PAINS.map((p) => (
              <div key={p.title} className="rounded-3xl bg-white p-6" style={{ border: '1px solid #EAECF0', boxShadow: '0 1px 2px rgba(16,24,40,0.04)' }}>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: '#FEF3F2', color: '#D92D20' }}><p.icon size={20} /></span>
                <p className="mt-4 text-[16px] font-extrabold">{p.title}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: '#667085' }}>{p.text}</p>
              </div>
            ))}
          </div>
          <p data-reveal className="mt-10 text-center text-[18px] font-bold" style={{ color: '#344054' }}>
            Com o FestCore, o seu site de reservas faz esse trabalho por você — 24 horas por dia.
          </p>
        </div>
      </section>

      {/* ─── Como funciona: o site de reservas ─── */}
      <section id="como-funciona" className="relative">
        <div ref={storyRef} className="flex min-h-[100dvh] items-center px-5 py-20" style={{ background: 'linear-gradient(180deg, #FBFAFF 0%, #F1EFFF 100%)' }}>
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>O site de reservas do seu espaço</p>
              <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Mande o link e o cliente reserva sozinho</h2>
              <p className="mt-3 max-w-lg text-[16px] leading-relaxed" style={{ color: '#475467' }}>
                Cada espaço ganha um site com a própria marca para enviar no WhatsApp, no Instagram e nos anúncios.
              </p>
              <ol className="mt-8 space-y-3">
                {STORY.map((s, i) => {
                  const on = i === activeStory;
                  return (
                    <li key={s.title} className="flex gap-4 rounded-3xl p-4 transition-all duration-500"
                        style={{ background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 16px 40px -20px rgba(49,46,129,0.35)' : 'none', opacity: on ? 1 : 0.55 }}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[15px] font-extrabold transition-colors duration-500"
                            style={{ background: on ? 'linear-gradient(135deg, #5B50F0, #7A5AF8)' : '#E9E7FF', color: on ? '#FFFFFF' : '#5B50F0' }}>{i + 1}</span>
                      <span>
                        <span className="block text-[17px] font-extrabold">{s.title}</span>
                        <span className="mt-1 block text-[14.5px] leading-relaxed" style={{ color: '#667085' }}>{s.text}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="flex justify-center"><PhoneMock step={activeStory} /></div>
          </div>
        </div>
      </section>

      {/* ─── Diferencial: site montado pela IA ─── */}
      <AiSiteShowcase cta={<CTA where="site-ia">Quero meu site com IA</CTA>} />

      {/* ─── Recursos ─── */}
      <section id="recursos" className="px-5 py-24">
        <div className="mx-auto max-w-6xl">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>Por dentro do FestCore</p>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Tudo do seu espaço, num lugar só</h2>
            <p className="mt-3 text-[16px]" style={{ color: '#475467' }}>No computador e no celular. Simples para quem nunca usou um sistema.</p>
          </div>
          <div data-stagger className="mt-12 grid gap-4 md:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className={`group relative overflow-hidden rounded-3xl bg-white p-6 ${f.span || ''}`} style={{ border: '1px solid #EAECF0' }}>
                <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-60 transition-transform duration-500 group-hover:scale-125" style={{ background: `radial-gradient(closest-side, ${f.tone}22, transparent)` }} />
                <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: `${f.tone}14`, color: f.tone }}><f.icon size={20} /></span>
                <p className="relative mt-4 text-[17px] font-extrabold">{f.title}</p>
                <p className="relative mt-1.5 text-[14px] leading-relaxed" style={{ color: '#667085' }}>{f.text}</p>
              </div>
            ))}
          </div>
          <div data-reveal className="mt-6 flex flex-col items-center justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:p-8" style={{ background: 'linear-gradient(135deg, #1E1B4B, #4338CA)' }}>
            <div className="flex items-center gap-4 text-white">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Smartphone size={22} /></span>
              <span>
                <span className="block text-[18px] font-extrabold">Instale no celular como um aplicativo</span>
                <span className="block text-[14px] text-white/75">Receba os avisos de visitas, contratos e pagamentos na hora.</span>
              </span>
            </div>
            <CTA variant="light" where="app">Quero testar</CTA>
          </div>
        </div>
      </section>

      {/* ─── 3 passos ─── */}
      <section className="px-5 py-20" style={{ background: '#FFFFFF' }}>
        <div className="mx-auto max-w-6xl">
          <div data-reveal className="text-center">
            <h2 className="text-[32px] font-extrabold tracking-tight sm:text-[40px]">Comece em 3 passos</h2>
          </div>
          <div data-stagger className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              { n: '1', t: 'Crie sua conta grátis', d: 'Nome, e-mail, o nome do espaço e o WhatsApp. Leva 1 minuto e não pede cartão.' },
              { n: '2', t: 'Deixe a IA montar seu site', d: 'Envie a logo, as fotos e os valores. A IA monta o site de reservas com a cara do seu espaço, e você ajusta o que quiser.' },
              { n: '3', t: 'Mande o link aos clientes', d: 'No WhatsApp, no Instagram e nos anúncios. As reservas chegam com contrato e sinal.' },
            ].map((s) => (
              <div key={s.n} className="relative rounded-3xl p-7" style={{ background: '#F9F9FF', border: '1px solid #EEF0FD' }}>
                <span className="text-[56px] font-extrabold leading-none" style={{ color: '#E2DFFF' }}>{s.n}</span>
                <p className="mt-2 text-[18px] font-extrabold">{s.t}</p>
                <p className="mt-2 text-[14.5px] leading-relaxed" style={{ color: '#667085' }}>{s.d}</p>
              </div>
            ))}
          </div>
          <div data-reveal className="mt-10 flex justify-center"><CTA where="passos">Criar minha conta grátis</CTA></div>
        </div>
      </section>

      {/* ─── Planos ─── */}
      <section id="planos" className="relative px-5 py-24">
        <div className="fc-aurora !absolute" aria-hidden="true"><span /></div>
        <div className="relative mx-auto max-w-6xl">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>Planos</p>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Escolha depois de testar</h2>
            <p className="mt-3 text-[16px]" style={{ color: '#475467' }}>Todos os planos têm site de reservas, contrato digital e Pix. 7 dias grátis em qualquer um.</p>
          </div>
          <div className="mb-10 mt-8 flex justify-center"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
          <PlanCards cycle={cycle} actionFor={planAction} />
          <div className="mt-10 space-y-6">
            <Guarantees />
            <ComparisonTable />
          </div>
        </div>
      </section>

      {/* ─── Garantia ─── */}
      <section className="px-5 py-16">
        <div data-reveal className="mx-auto flex max-w-4xl flex-col items-center gap-5 rounded-[32px] bg-white p-8 text-center sm:p-12" style={{ border: '1px solid #EAECF0', boxShadow: '0 30px 60px -40px rgba(49,46,129,0.35)' }}>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: '#ECFDF3', color: '#12B76A' }}><ShieldCheck size={28} /></span>
          <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">Risco zero para você</h2>
          <p className="max-w-2xl text-[16px] leading-relaxed" style={{ color: '#475467' }}>
            Teste tudo por <b>7 dias sem cartão</b>. Se assinar e não gostar, peça o <b>reembolso integral em até 7 dias</b> com um clique. Sem fidelidade, sem multa.
          </p>
        </div>
      </section>

      {/* ─── Dúvidas ─── */}
      <section id="duvidas" className="px-5 py-20">
        <div className="mx-auto max-w-3xl">
          <h2 data-reveal className="text-center text-[32px] font-extrabold tracking-tight sm:text-[40px]">Perguntas frequentes</h2>
          <div className="mt-10 space-y-3">
            {FAQ.map((f, i) => (
              <div key={f.q} className="overflow-hidden rounded-2xl bg-white" style={{ border: '1px solid #EAECF0' }}>
                <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left">
                  <span className="text-[16px] font-bold">{f.q}</span>
                  <ChevronDown size={19} className="shrink-0 transition-transform" style={{ transform: openFaq === i ? 'rotate(180deg)' : 'none' }} />
                </button>
                {openFaq === i && <p className="px-5 pb-5 text-[15px] leading-relaxed" style={{ color: '#475467' }}>{f.a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Chamada final ─── */}
      <section className="px-5 pb-28 pt-10">
        <div data-reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] px-6 py-16 text-center text-white sm:px-12"
             style={{ background: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #7A5AF8 100%)' }}>
          <div aria-hidden className="absolute -right-20 -top-20 h-80 w-80 rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.45), transparent)' }} />
          <h2 className="relative mx-auto max-w-3xl text-[32px] font-extrabold leading-tight tracking-tight sm:text-[44px]" style={{ color: '#FFFFFF' }}>Seu próximo fim de semana reservado pelo site</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-[16px] text-white/80">Crie sua conta agora e mande o link do seu site de reservas ainda hoje.</p>
          <div className="relative mt-8 flex justify-center"><CTA variant="light" where="final" /></div>
          <p className="relative mt-4 text-[13.5px] text-white/70">7 dias grátis · sem cartão de crédito · cancele quando quiser</p>
        </div>
      </section>

      <footer className="px-5 pb-28 sm:pb-12" style={{ borderTop: '1px solid #EAECF0' }}>
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 pt-8 text-[13px] sm:flex-row" style={{ color: '#667085' }}>
          <div className="flex items-center gap-2">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-6 w-6 object-contain" />
            <span className="font-bold" style={{ color: '#101828' }}>FestCore</span> · © {new Date().getFullYear()}
          </div>
          <div className="flex gap-4">
            <Link to="/planos" className="hover:underline">Planos</Link>
            <Link to="/termos" className="hover:underline">Termos de Uso</Link>
            <Link to="/privacidade" className="hover:underline">Privacidade</Link>
            <Link to="/auth" className="hover:underline">Entrar</Link>
          </div>
        </div>
      </footer>

      {/* Botão fixo no celular */}
      <div className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 transition-transform duration-300 md:hidden ${scrolled ? 'translate-y-0' : 'translate-y-full'}`}
           style={{ background: 'linear-gradient(180deg, rgba(251,250,255,0), rgba(251,250,255,0.95) 35%)' }}>
        <CTA where="barra-celular" className="w-full">Testar grátis por 7 dias</CTA>
      </div>
    </div>
  );
}
