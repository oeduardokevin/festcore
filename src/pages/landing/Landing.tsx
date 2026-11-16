// Landing do FestCore (festcore.com.br): curta e objetiva, focada em levar ao teste grátis.
// Animações com framer-motion (sem GSAP): entrada do topo, revelar ao rolar, menu e perguntas suaves.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, Sparkles, CalendarDays, FileSignature, QrCode, Users, Bell, ScanLine, Check, Plus, ShieldCheck, Smartphone, Globe,
} from 'lucide-react';
import PhoneMock from './PhoneMock';
import AiSiteShowcase from './AiSiteShowcase';
import { track } from '@/lib/track';
import { type Cycle, type PlanInfo } from '@/lib/plans';
import { CycleToggle, Guarantees, PlanCards, type PlanAction } from '@/components/billing/PricingTable';
import { trackLead } from '@/lib/tracking';

const SIGNUP = '/cadastro';
const EASE = [0.22, 1, 0.36, 1] as const;

const STEPS = [
  { title: 'O cliente escolhe a data', text: 'No site do seu espaço ele vê na hora os dias livres. Ninguém precisa perguntar no WhatsApp.' },
  { title: 'Vê o valor e o que está incluso', text: 'Preço do dia, sinal, horário e capacidade, tudo claro antes de decidir.' },
  { title: 'Assina o contrato no celular', text: 'O contrato sai pronto com os dados dele e é assinado com o dedo, com registro de cada passo.' },
  { title: 'Paga o sinal no Pix', text: 'O dinheiro cai direto na sua conta, a data é bloqueada na agenda e você recebe o aviso.' },
];

const FEATURES = [
  { icon: CalendarDays, title: 'Agenda sem erro', text: 'Festas, visitas e bloqueios num calendário só. Nada de reservar duas vezes.', tone: '#2E90FA' },
  { icon: FileSignature, title: 'Contrato digital', text: 'Gerado sozinho e assinado pelo celular. Sem papel e sem ir até o cliente.', tone: '#7A5AF8' },
  { icon: QrCode, title: 'Pix e financeiro', text: 'Entradas, despesas e o que falta receber, sem planilha nem caderno.', tone: '#12B76A' },
  { icon: ScanLine, title: 'Comprovante lido por IA', text: 'Tire foto do Pix e o lançamento sai pronto: valor, data e quem pagou.', tone: '#5B50F0' },
  { icon: Users, title: 'Clientes e visitas', text: 'O histórico de cada cliente e lembrete das visitas marcadas.', tone: '#F79009' },
  { icon: Bell, title: 'Avisos no celular', text: 'Instale como app e saiba na hora de cada visita, contrato e pagamento.', tone: '#EC4899' },
];

const FAQ = [
  { q: 'Preciso entender de tecnologia?', a: 'Não. Você coloca a logo, as fotos e os valores e a IA monta o site de reservas. Em poucos minutos já dá para mandar o link aos clientes.' },
  { q: 'O teste grátis pede cartão?', a: 'Não. São 7 dias com tudo liberado, sem cartão. Se gostar, escolhe um plano e paga no cartão ou no Pix.' },
  { q: 'O dinheiro das reservas passa pelo FestCore?', a: 'Não. O Pix e os pagamentos dos seus clientes caem direto na sua conta.' },
  { q: 'E se eu não gostar depois de pagar?', a: 'Você tem 7 dias depois do primeiro pagamento para pedir o reembolso integral com um clique. Sem fidelidade e sem multa.' },
  { q: 'Meus dados ficam seguros?', a: 'Sim. A conexão é criptografada e os dados de cada espaço ficam separados. Seguimos a LGPD.' },
];

function CTA({ children = 'Testar grátis por 7 dias', variant = 'primary', className = '', where }: { children?: ReactNode; variant?: 'primary' | 'light'; className?: string; where: string }) {
  return (
    <Link to={SIGNUP} onClick={() => trackLead(where)}
          className={`group inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-7 text-[16px] font-extrabold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.98] ${className}`}
          style={variant === 'primary'
            ? { background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', color: '#FFFFFF', boxShadow: '0 16px 32px -14px rgba(91,80,240,0.75), inset 0 1px 0 rgba(255,255,255,0.2)' }
            : { background: '#FFFFFF', color: '#1E1B4B', boxShadow: '0 16px 32px -14px rgba(0,0,0,0.4)' }}>
      {children} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

/** Revela o bloco ao entrar na tela (sobe e aparece). */
function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>{children}</p>;
}

/** Botão de menu que vira X (três linhas animadas). */
function Burger({ open, onClick }: { open: boolean; onClick: () => void }) {
  const line = 'absolute left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-[#101828]';
  const t = { type: 'spring', stiffness: 420, damping: 30 } as const;
  return (
    <button type="button" onClick={onClick} aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open}
            className="relative h-11 w-11 rounded-xl transition-colors hover:bg-black/[0.04] md:hidden">
      <motion.span className={line} style={{ top: 15 }} animate={open ? { top: 21, rotate: 45 } : { top: 15, rotate: 0 }} transition={t} />
      <motion.span className={line} style={{ top: 21 }} animate={open ? { opacity: 0, scaleX: 0.3 } : { opacity: 1, scaleX: 1 }} transition={{ duration: 0.15 }} />
      <motion.span className={line} style={{ top: 27 }} animate={open ? { top: 21, rotate: -45 } : { top: 27, rotate: 0 }} transition={t} />
    </button>
  );
}

/** "Como funciona": 4 passos que trocam sozinhos (com barra de tempo) e por toque. */
function HowItWorks() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-120px' });
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const DURATION = 4500;
  useEffect(() => {
    if (reduce || paused || !inView) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), DURATION);
    return () => window.clearTimeout(t);
  }, [step, paused, inView, reduce]);
  const pick = (i: number) => { setStep(i); setPaused(true); };

  return (
    <section id="como-funciona" className="px-5 py-20 sm:py-24" style={{ background: 'linear-gradient(180deg, #FBFAFF 0%, #F1EFFF 100%)' }}>
      <div ref={ref} className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        <div>
          <Reveal>
            <Eyebrow>Como funciona</Eyebrow>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Mande o link. O cliente reserva sozinho.</h2>
            <p className="mt-3 max-w-lg text-[16px] leading-relaxed" style={{ color: '#475467' }}>
              Seu espaço ganha um site com a sua marca. Ele responde “tem data livre?”, fecha o contrato e recebe o sinal por você, 24 horas por dia.
            </p>
          </Reveal>
          <ol className="mt-8 space-y-2" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            {STEPS.map((s, i) => {
              const on = i === step;
              return (
                <li key={s.title}>
                  <button type="button" onClick={() => pick(i)} aria-current={on ? 'step' : undefined}
                          className="relative flex w-full gap-4 overflow-hidden rounded-3xl p-4 text-left transition-colors duration-300"
                          style={{ background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 16px 40px -22px rgba(49,46,129,0.4)' : 'none' }}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[15px] font-extrabold transition-colors duration-300"
                          style={{ background: on ? 'linear-gradient(135deg, #5B50F0, #7A5AF8)' : '#E9E7FF', color: on ? '#FFFFFF' : '#5B50F0' }}>{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-[17px] font-extrabold" style={{ color: on ? '#101828' : '#475467' }}>{s.title}</span>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.span key="t" className="block overflow-hidden text-[14.5px] leading-relaxed" style={{ color: '#667085' }}
                                       initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                       transition={{ duration: 0.35, ease: EASE }}>
                            <span className="block pt-1">{s.text}</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    {on && !reduce && !paused && inView && (
                      <motion.span key={`bar-${step}`} aria-hidden className="absolute bottom-0 left-0 h-[3px] rounded-full" style={{ background: '#7A5AF8' }}
                                   initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: DURATION / 1000, ease: 'linear' }} />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <Reveal delay={0.1} className="flex justify-center"><PhoneMock step={step} /></Reveal>
      </div>
    </section>
  );
}

export default function Landing() {
  const reduce = useReducedMotion();
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [menu, setMenu] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);
  const [heroStep, setHeroStep] = useState(0);
  useEffect(() => { track('pagina', 'inicio'); }, []);
  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setHeroStep((s) => (s + 1) % 4), 3000);
    return () => window.clearInterval(t);
  }, [reduce]);

  useEffect(() => {
    document.title = 'FestCore — Site de reservas e CRM para espaços de festas';
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', 'O cliente vê as datas livres, assina o contrato e paga o sinal no Pix pelo site do seu espaço. Agenda, contratos e financeiro num só lugar. Teste grátis por 7 dias, sem cartão.');
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const planAction = (p: PlanInfo): PlanAction => ({
    label: 'Começar teste grátis', variant: p.recommended ? 'primary' : 'outline',
    onClick: () => { trackLead(`plano-${p.key}`); window.location.href = `${SIGNUP}?plano=${p.key}&ciclo=${cycle}`; },
  });

  const nav = [
    { href: '#como-funciona', label: 'Como funciona' },
    { href: '#recursos', label: 'Recursos' },
    { href: '#planos', label: 'Planos' },
    { href: '#duvidas', label: 'Dúvidas' },
  ];

  // Entrada do topo: cada linha sobe e aparece, uma depois da outra
  const heroParent = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } };
  const heroChild = reduce ? { hidden: {}, show: {} } : {
    hidden: { opacity: 0, y: 22, filter: 'blur(6px)' },
    show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.7, ease: EASE } },
  };

  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      {/* ─── Topo ─── */}
      <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled || menu ? 'py-2' : 'py-4'}`}>
        <div className={`mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 transition-all duration-300 sm:px-5 ${scrolled || menu ? 'glass-strong mx-3 h-14 sm:mx-auto' : 'h-14'}`}>
          <a href="#topo" className="flex items-center gap-2" onClick={() => setMenu(false)}>
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight">FestCore</span>
          </a>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="group relative rounded-xl px-3 py-2 text-[14px] font-semibold transition-colors hover:text-[#101828]" style={{ color: '#475467' }}>
                {n.label}
                <span className="absolute inset-x-3 bottom-1 h-[2px] origin-left scale-x-0 rounded-full bg-[#5B50F0] transition-transform duration-300 group-hover:scale-x-100" />
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <Link to="/auth" className="rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-black/[0.04]" style={{ color: '#344054' }}>Entrar</Link>
            <Link to={SIGNUP} onClick={() => trackLead('topo')} className="rounded-xl px-4 py-2.5 text-[14px] font-bold text-white transition-transform hover:-translate-y-0.5" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
          </div>
          <Burger open={menu} onClick={() => setMenu((m) => !m)} />
        </div>
        <AnimatePresence>
          {menu && (
            <motion.div key="menu" className="glass-strong mx-3 mt-2 origin-top overflow-hidden rounded-2xl md:hidden"
                        initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }}
                        transition={{ duration: 0.25, ease: EASE }}>
              <motion.nav className="p-2" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.05 } } }}>
                {nav.map((n) => (
                  <motion.a key={n.href} href={n.href} onClick={() => setMenu(false)} variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }}
                            className="flex h-12 items-center rounded-xl px-3 text-[16px] font-semibold active:bg-black/[0.04]">{n.label}</motion.a>
                ))}
                <motion.div variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} className="mt-2 grid grid-cols-2 gap-2 border-t pt-3" style={{ borderColor: 'rgba(16,24,40,0.08)' }}>
                  <Link to="/auth" className="flex h-12 items-center justify-center rounded-xl text-[15px] font-bold" style={{ border: '1px solid #EAECF0', color: '#344054', background: '#fff' }}>Entrar</Link>
                  <Link to={SIGNUP} onClick={() => trackLead('menu')} className="flex h-12 items-center justify-center rounded-xl text-[15px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
                </motion.div>
              </motion.nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <AnimatePresence>
        {menu && <motion.button key="veil" type="button" aria-label="Fechar menu" onClick={() => setMenu(false)} className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px] md:hidden"
                                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
      </AnimatePresence>

      {/* ─── Hero ─── */}
      <section id="topo" className="relative px-5 pb-16 pt-28 sm:pt-32 lg:pb-24">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <motion.div className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(122,90,248,0.22), transparent)' }}
                      animate={reduce ? undefined : { x: [0, 30, 0], y: [0, 20, 0] }} transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.div className="absolute -right-40 top-20 h-[520px] w-[520px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.18), transparent)' }}
                      animate={reduce ? undefined : { x: [0, -24, 0], y: [0, 26, 0] }} transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <motion.div className="text-center lg:text-left" variants={heroParent} initial="hidden" animate="show">
            <motion.span variants={heroChild} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold" style={{ background: '#F4F3FF', color: '#4F46E5' }}>
              <Sparkles size={14} /> Para salões, sítios, chácaras e espaços de festas
            </motion.span>
            <motion.h1 variants={heroChild} className="mt-5 text-[38px] font-extrabold leading-[1.05] tracking-tight sm:text-[52px] lg:text-[58px]">
              Seu espaço com <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(120deg, #5B50F0, #A855F7 50%, #F97316)' }}>agenda cheia</span> e contrato assinado pelo celular.
            </motion.h1>
            <motion.p variants={heroChild} className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed lg:mx-0" style={{ color: '#475467' }}>
              O cliente vê as datas livres, assina o contrato e paga o sinal no Pix pelo site do seu espaço. Você acompanha tudo num só lugar.
            </motion.p>
            <motion.div variants={heroChild} className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <CTA where="hero" className="w-full sm:w-auto" />
              <a href="#como-funciona" className="inline-flex h-14 items-center gap-2 rounded-2xl px-5 text-[15px] font-bold hover:bg-black/[0.04]" style={{ color: '#344054' }}>
                Ver como funciona
              </a>
            </motion.div>
            <motion.div variants={heroChild} className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13.5px] font-semibold lg:justify-start" style={{ color: '#475467' }}>
              {['7 dias grátis', 'Sem cartão de crédito', 'Pronto em minutos'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><Check size={16} style={{ color: '#12B76A' }} /> {t}</span>
              ))}
            </motion.div>
          </motion.div>
          <motion.div className="relative" initial={reduce ? false : { opacity: 0, y: 40, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.9, delay: 0.25, ease: EASE }}>
            <PhoneMock step={heroStep} />
            <motion.div className="glass-strong absolute -left-2 top-16 hidden items-center gap-2.5 rounded-2xl px-3.5 py-3 sm:flex lg:-left-10"
                        initial={reduce ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8, duration: 0.5, ease: EASE }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: '#ECFDF3', color: '#12B76A' }}><QrCode size={17} /></span>
              <span><span className="block text-[12.5px] font-bold">Sinal recebido</span><span className="block text-[11.5px]" style={{ color: '#667085' }}>R$ 720,00 · agora</span></span>
            </motion.div>
            <motion.div className="glass-strong absolute -right-2 bottom-24 hidden items-center gap-2.5 rounded-2xl px-3.5 py-3 sm:flex lg:-right-8"
                        initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1, duration: 0.5, ease: EASE }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: '#F4F3FF', color: '#7A5AF8' }}><FileSignature size={17} /></span>
              <span><span className="block text-[12.5px] font-bold">Contrato assinado</span><span className="block text-[11.5px]" style={{ color: '#667085' }}>pelo celular</span></span>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ─── Antes x depois (a dor em uma linha) ─── */}
      <section className="px-5 pb-16">
        <Reveal className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-3">
          {[
            { icon: Globe, t: 'Chega de “tem data livre?”', d: 'O site mostra as datas e os valores sozinho.' },
            { icon: FileSignature, t: 'Chega de contrato no papel', d: 'Assinado pelo celular em poucos minutos.' },
            { icon: CalendarDays, t: 'Chega de reservar duas vezes', d: 'A data paga é bloqueada na hora.' },
          ].map((x) => (
            <div key={x.t} className="flex items-start gap-3 rounded-3xl bg-white p-5" style={{ border: '1px solid #EAECF0' }}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}><x.icon size={19} /></span>
              <span><span className="block text-[15.5px] font-extrabold">{x.t}</span><span className="mt-0.5 block text-[14px]" style={{ color: '#667085' }}>{x.d}</span></span>
            </div>
          ))}
        </Reveal>
      </section>

      <HowItWorks />

      {/* ─── Diferencial: site montado pela IA ─── */}
      <AiSiteShowcase cta={<CTA where="site-ia">Quero meu site com IA</CTA>} />

      {/* ─── Recursos ─── */}
      <section id="recursos" className="px-5 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Por dentro do FestCore</Eyebrow>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Tudo do seu espaço, num lugar só</h2>
            <p className="mt-3 text-[16px]" style={{ color: '#475467' }}>No computador e no celular. Simples para quem nunca usou um sistema.</p>
          </Reveal>
          <motion.div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
                      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}>
            {FEATURES.map((f) => (
              <motion.div key={f.title} variants={reduce ? {} : { hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}
                          className="group flex gap-4 rounded-3xl bg-white p-5 transition-shadow duration-300 hover:shadow-[0_18px_40px_-24px_rgba(49,46,129,0.35)]" style={{ border: '1px solid #EAECF0' }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110" style={{ background: `${f.tone}14`, color: f.tone }}><f.icon size={20} /></span>
                <span>
                  <span className="block text-[16.5px] font-extrabold">{f.title}</span>
                  <span className="mt-1 block text-[14px] leading-relaxed" style={{ color: '#667085' }}>{f.text}</span>
                </span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ─── Planos ─── */}
      <section id="planos" className="relative px-5 py-20 sm:py-24">
        <div className="fc-aurora !absolute" aria-hidden="true"><span /></div>
        <div className="relative mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Planos</Eyebrow>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Teste grátis. Escolha depois.</h2>
            <p className="mt-3 text-[16px]" style={{ color: '#475467' }}>7 dias com tudo liberado, sem cartão. Depois pague no cartão ou no Pix, sem fidelidade.</p>
          </Reveal>
          <div className="mb-10 mt-8 flex justify-center"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
          <PlanCards cycle={cycle} actionFor={planAction} />
          <div className="mt-8"><Guarantees /></div>
          <p className="mt-6 text-center text-[14px]" style={{ color: '#667085' }}>
            Quer ver tudo o que entra em cada plano? <Link to="/planos" className="font-bold underline-offset-2 hover:underline" style={{ color: '#5B50F0' }}>Comparar os planos</Link>
          </p>
        </div>
      </section>

      {/* ─── Dúvidas ─── */}
      <section id="duvidas" className="px-5 py-16 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <Reveal><h2 className="text-center text-[32px] font-extrabold tracking-tight sm:text-[40px]">Perguntas frequentes</h2></Reveal>
          <div className="mt-10 space-y-3">
            {FAQ.map((f, i) => {
              const open = openFaq === i;
              return (
                <Reveal key={f.q} delay={i * 0.04}>
                  <div className="overflow-hidden rounded-2xl bg-white transition-shadow duration-300" style={{ border: '1px solid #EAECF0', boxShadow: open ? '0 18px 40px -28px rgba(49,46,129,0.4)' : 'none' }}>
                    <button type="button" onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open} aria-controls={`faq-${i}`}
                            className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left">
                      <span className="text-[16px] font-bold">{f.q}</span>
                      <motion.span animate={{ rotate: open ? 45 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                                   className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                                   style={{ background: open ? '#5B50F0' : '#F4F3FF', color: open ? '#FFFFFF' : '#5B50F0' }}>
                        <Plus size={17} />
                      </motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div id={`faq-${i}`} key="a" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                    transition={{ height: { duration: 0.35, ease: EASE }, opacity: { duration: 0.25 } }} className="overflow-hidden">
                          <p className="px-5 pb-5 text-[15px] leading-relaxed" style={{ color: '#475467' }}>{f.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── Chamada final ─── */}
      <section className="px-5 pb-24 pt-6">
        <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] px-6 py-14 text-center text-white sm:px-12 sm:py-16"
                >
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #7A5AF8 100%)' }} />
          <div aria-hidden className="absolute -right-20 -top-20 h-80 w-80 rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.45), transparent)' }} />
          <h2 className="relative mx-auto max-w-3xl text-[30px] font-extrabold leading-tight tracking-tight sm:text-[42px]" style={{ color: '#FFFFFF' }}>Seu próximo fim de semana reservado pelo site</h2>
          <ol className="relative mx-auto mt-7 grid max-w-3xl gap-2 text-left sm:grid-cols-3">
            {['Crie sua conta grátis (1 minuto)', 'A IA monta o site com a sua marca', 'Mande o link e receba reservas'].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-2xl px-4 py-3 text-[14.5px] font-semibold" style={{ background: 'rgba(255,255,255,0.1)' }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-extrabold" style={{ color: '#3730A3' }}>{i + 1}</span>{t}
              </li>
            ))}
          </ol>
          <div className="relative mt-8 flex justify-center"><CTA variant="light" where="final" /></div>
          <p className="relative mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13.5px] text-white/75">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} /> Reembolso em 7 dias</span>
            <span className="inline-flex items-center gap-1.5"><Smartphone size={15} /> Funciona no celular</span>
            <span className="inline-flex items-center gap-1.5"><Check size={15} /> Sem cartão no teste</span>
          </p>
        </Reveal>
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
      <div className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 transition-transform duration-300 md:hidden ${scrolled && !menu ? 'translate-y-0' : 'translate-y-full'}`}
           style={{ background: 'linear-gradient(180deg, rgba(251,250,255,0), rgba(251,250,255,0.95) 35%)' }}>
        <CTA where="barra-celular" className="w-full">Testar grátis por 7 dias</CTA>
      </div>
    </div>
  );
}
