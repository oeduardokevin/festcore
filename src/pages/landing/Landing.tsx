// Landing do FestCore (festcore.com.br): curta e objetiva, focada em levar ao teste grátis.
// Animações com framer-motion (sem GSAP): entrada do topo, revelar ao rolar, menu e perguntas suaves.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ChevronDown, Sparkles, X, CalendarDays, FileSignature, QrCode, Users, Bell, ScanLine, Check, Plus, ShieldCheck, Smartphone, Pause, Play, Landmark, Wand2, Wallet, Timer,
} from 'lucide-react';
import AiSiteShowcase from './AiSiteShowcase';
import { track } from '@/lib/track';
import { type Cycle, type PlanInfo } from '@/lib/plans';
import { CycleToggle, Guarantees, PlanCards, PromoStrip, type PlanAction } from '@/components/billing/PricingTable';
import { trackDemoClick, trackLead } from '@/lib/tracking';
import { platformWhatsApp } from '@/lib/legal';
import { CTA, DemoButton, EASE, Eyebrow, Reveal, SIGNUP, SiteFooter } from './shared';
import { SEGMENTS } from './segments';
import { CustomerStrip, Testimonials, TESTIMONIALS } from './SocialProof';



/** Tour em vídeo do sistema (telas reais, dados de exemplo). Toca sozinho e mudo; o botão pausa. */
function HeroVideo({ reduce }: { reduce: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(!reduce);
  // O vídeo (1,6 MB) só começa a baixar depois que o topo apareceu: no 4G do celular ele disputava a banda com a página.
  const [src, setSrc] = useState<string | undefined>(undefined);
  useEffect(() => {
    const go = () => window.setTimeout(() => setSrc('/video/festcore-tour.mp4'), 1200);
    if (document.readyState === 'complete') { go(); return; }
    window.addEventListener('load', go, { once: true });
    return () => window.removeEventListener('load', go);
  }, []);
  const toggle = () => {
    const v = ref.current; if (!v) return;
    if (v.paused) { void v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
  };
  return (
    <figure className="relative mx-auto w-full max-w-[440px] lg:ml-auto lg:mr-0">
      <div className="relative overflow-hidden rounded-[32px] bg-[#F4F3FF]" style={{ aspectRatio: '4 / 5', boxShadow: '0 40px 80px -36px rgba(49,46,129,0.45)', border: '1px solid rgba(91,80,240,0.12)' }}>
        <video ref={ref} className="h-full w-full object-cover" src={src} poster="/video/festcore-tour-poster.jpg"
               autoPlay={!reduce} muted loop playsInline preload="none"
               aria-label="Tour pelo FestCore: site de reservas, contrato assinado no celular, Pix do sinal, agenda e financeiro" />
        <button type="button" onClick={toggle} aria-label={playing ? 'Pausar vídeo' : 'Tocar vídeo'}
                className="absolute bottom-4 right-4 flex h-12 w-12 items-center justify-center rounded-full text-white backdrop-blur transition-transform active:scale-95"
                style={{ background: 'rgba(16,24,40,0.72)' }}>
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
        </button>
      </div>
      <figcaption className="mt-3 text-center text-[12.5px]" style={{ color: '#667085' }}>Telas reais do FestCore, com dados de exemplo.</figcaption>
    </figure>
  );
}

const FEATURES = [
  { icon: CalendarDays, title: 'Agenda sem erro', text: 'Festas, visitas e bloqueios num calendário só. Nada de reservar duas vezes.', tone: '#2E90FA' },
  { icon: FileSignature, title: 'Contrato digital', text: 'Gerado sozinho e assinado pelo celular. Sem papel e sem ir até o cliente.', tone: '#7A5AF8' },
  { icon: QrCode, title: 'Pix e financeiro', text: 'Entradas, despesas e o que falta receber, sem planilha nem caderno.', tone: '#12B76A' },
  { icon: ScanLine, title: 'Comprovante lido por IA', text: 'Tire foto do Pix e o lançamento sai pronto: valor, data e quem pagou.', tone: '#5B50F0' },
  { icon: Users, title: 'Clientes e visitas', text: 'O histórico de cada cliente e lembrete das visitas marcadas.', tone: '#F79009' },
  { icon: Bell, title: 'Avisos no celular', text: 'Instale como app e saiba na hora de cada visita, contrato e pagamento.', tone: '#EC4899' },
  { icon: Landmark, title: 'Extrato do banco por IA', text: 'Mande o extrato do banco e as entradas e saídas do mês são lançadas sozinhas.', tone: '#0BA5EC', plan: 'No Elite' },
  { icon: Sparkles, title: 'Consultor com IA', text: 'Pergunte sobre o caixa, a agenda e os clientes e receba a resposta na hora.', tone: '#C026D3', plan: 'No Elite' },
];

const FAQ = [
  { q: 'Preciso entender de tecnologia?', a: 'Não. Você coloca a logo, as fotos e os valores e a IA monta o site de reservas. Em poucos minutos já dá para mandar o link aos clientes.' },
  { q: 'Como funcionam os 30 dias grátis?', a: 'Você cria a conta e usa o FestCore completo por 30 dias, com tudo liberado e sem cartão. No fim, escolhe um plano e paga no cartão ou no Pix. Se não assinar, nada é cobrado.' },
  { q: 'O dinheiro das reservas passa pelo FestCore?', a: 'Não. O Pix e os pagamentos dos seus clientes caem direto na sua conta.' },
  { q: 'E se eu não gostar depois de pagar?', a: 'Você tem 7 dias depois do primeiro pagamento para pedir o reembolso integral com um clique. Sem fidelidade e sem multa.' },
  { q: 'Quem já usa o FestCore?', a: 'A tecnologia do FestCore já cuida das reservas de espaços como o Espaço Lamoniê e o Espaço Maljj, do mesmo criador e da mesma empresa.' },
  { q: 'Meus dados ficam seguros?', a: 'Sim. A conexão é criptografada e os dados de cada espaço ficam separados. Seguimos a LGPD.' },
];

/** "Começar é fácil": o que tira o medo de trocar o caderno pelo sistema. */
const EASY = [
  { icon: Wand2, title: 'A IA monta o seu site', text: 'Você manda a logo, as fotos e os valores. O site de reservas fica pronto em minutos.', tone: '#7A5AF8' },
  { icon: Timer, title: 'Sem treinamento', text: 'Feito para quem nunca usou sistema. Cada tela explica o que fazer.', tone: '#2E90FA' },
  { icon: Wallet, title: 'O dinheiro é seu', text: 'Pix e pagamentos dos clientes caem direto na sua conta. Sem taxa sobre as reservas.', tone: '#12B76A' },
  { icon: Smartphone, title: 'Tudo no celular', text: 'Instale como app e acompanhe reservas, contratos e pagamentos de onde estiver.', tone: '#F79009' },
];

/** Prova social logo abaixo do botão principal (onde a dúvida aparece). */
function HeroProof() {
  return (
    <div className="mx-auto mt-5 flex max-w-md items-center gap-3 rounded-2xl bg-white/80 p-3 text-left lg:mx-0" style={{ border: '1px solid #EAECF0' }}>
      <div className="flex shrink-0 -space-x-2">
        <img src="/clientes/lamonie.webp" alt="Espaço Lamoniê" width={40} height={40} className="h-10 w-10 rounded-full bg-white object-contain ring-2 ring-white" />
        <img src="/clientes/maljj.webp" alt="Espaço Maljj" width={40} height={40} className="h-10 w-10 rounded-full bg-black object-cover ring-2 ring-white" />
      </div>
      <p className="text-[13px] leading-snug" style={{ color: '#475467' }}>
        <span className="font-bold" style={{ color: '#101828' }}>+120 contratos ativos</span> no Espaço Lamoniê
        <br /><span className="font-bold" style={{ color: '#101828' }}>+20 contratos no 1º mês</span> no Espaço Maljj
      </p>
    </div>
  );
}

/** Botão de menu que vira X (três linhas animadas). */
function Burger({ open, onClick }: { open: boolean; onClick: () => void }) {
  const line = 'absolute left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-[#101828]';
  const t = { type: 'spring', stiffness: 420, damping: 30 } as const;
  return (
    <button type="button" onClick={onClick} aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open}
            className="relative h-11 w-11 rounded-xl [-webkit-tap-highlight-color:transparent] md:hidden">
      <motion.span className={line} style={{ top: 15 }} animate={open ? { top: 21, rotate: 45 } : { top: 15, rotate: 0 }} transition={t} />
      <motion.span className={line} style={{ top: 21 }} animate={open ? { opacity: 0, scaleX: 0.3 } : { opacity: 1, scaleX: 1 }} transition={{ duration: 0.15 }} />
      <motion.span className={line} style={{ top: 27 }} animate={open ? { top: 21, rotate: -45 } : { top: 27, rotate: 0 }} transition={t} />
    </button>
  );
}

export default function Landing() {
  const reduce = useReducedMotion();
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [menu, setMenu] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { track('pagina', 'inicio'); }, []);
  // Menu aberto: a página não rola por baixo
  useEffect(() => {
    if (!menu) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [menu]);

  useEffect(() => {
    document.title = 'FestCore — Site de reservas e CRM para espaços de festas';
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', 'O cliente vê as datas livres, assina o contrato e paga o sinal no Pix pelo site do seu espaço. Agenda, contratos e financeiro num só lugar. Teste grátis por 30 dias, sem cartão.');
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
    ...(TESTIMONIALS.length ? [{ href: '#clientes', label: 'Clientes' }] : []),
    { href: '#recursos', label: 'Recursos' },
    { href: '#planos', label: 'Planos' },
    { href: '#duvidas', label: 'Dúvidas' },
  ];

  // O topo aparece sem animação de entrada: quem vem do anúncio decide nos primeiros segundos.
  // Sai a versão estática do index.html (pintada antes do JavaScript) assim que esta tela monta.
  useEffect(() => { document.getElementById('fc-static')?.remove(); }, []);

  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      {/* ─── Topo ─── */}
      <header className={`fixed inset-x-0 top-0 z-50 px-3 transition-[padding] duration-300 ${scrolled ? 'pt-2' : 'pt-3 sm:pt-4'}`}>
        <div className={`mx-auto flex h-14 w-full max-w-6xl items-center justify-between rounded-2xl px-4 transition-[background-color,box-shadow,border-color] duration-300 sm:px-5 ${scrolled || menu ? 'bg-white/90 shadow-[0_8px_30px_-12px_rgba(16,24,40,0.18)] backdrop-blur-md' : 'bg-transparent'}`}
             style={{ border: `1px solid ${scrolled || menu ? 'rgba(16,24,40,0.06)' : 'transparent'}` }}>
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
            {platformWhatsApp() && (
              <a href={platformWhatsApp()!} target="_blank" rel="noopener noreferrer" onClick={() => trackDemoClick('topo')}
                 className="hidden rounded-xl px-3.5 py-2.5 text-[14px] font-bold lg:inline-flex" style={{ border: '1px solid #EAECF0', color: '#344054', background: '#FFFFFF' }}>Agendar demonstração</a>
            )}
            <Link to={SIGNUP} onClick={() => trackLead('topo')} className="rounded-xl px-4 py-2.5 text-[14px] font-bold text-white transition-transform hover:-translate-y-0.5" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
          </div>
          <Burger open={menu} onClick={() => setMenu((m) => !m)} />
        </div>
        <AnimatePresence>
          {menu && (
            <motion.div key="menu" className="mx-auto mt-2 max-w-6xl overflow-hidden rounded-2xl bg-white md:hidden"
                        style={{ border: '1px solid rgba(16,24,40,0.06)', boxShadow: '0 20px 40px -20px rgba(16,24,40,0.25)' }}
                        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
                        transition={{ duration: 0.22, ease: EASE }}>
              <motion.nav className="p-2" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.04 } } }}>
                {nav.map((n) => (
                  <motion.a key={n.href} href={n.href} onClick={() => setMenu(false)} variants={{ hidden: { opacity: 0, y: -4 }, show: { opacity: 1, y: 0 } }}
                            className="flex h-12 items-center rounded-xl px-3 text-[16px] font-semibold [-webkit-tap-highlight-color:transparent] active:bg-[#F4F3FF]">{n.label}</motion.a>
                ))}
                <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="mt-2 grid grid-cols-2 gap-2 border-t pt-3" style={{ borderColor: '#F2F4F7' }}>
                  <Link to="/auth" className="flex h-12 items-center justify-center rounded-xl text-[15px] font-bold" style={{ border: '1px solid #EAECF0', color: '#344054' }}>Entrar</Link>
                  <Link to={SIGNUP} onClick={() => trackLead('menu')} className="flex h-12 items-center justify-center rounded-xl text-[15px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
                </motion.div>
              </motion.nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      {/* Área para fechar o menu ao tocar fora (transparente: não escurece a tela nem a barra do navegador) */}
      {menu && <button type="button" aria-label="Fechar menu" onClick={() => setMenu(false)} className="fixed inset-0 z-40 cursor-default md:hidden" style={{ background: 'transparent' }} />}

      {/* ─── Hero ─── */}
      <section id="topo" className="relative px-4 pb-10 pt-20 sm:px-5 sm:pb-12 sm:pt-32 lg:pb-20">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <motion.div className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(122,90,248,0.22), transparent)' }}
                      animate={reduce ? undefined : { x: [0, 30, 0], y: [0, 20, 0] }} transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.div className="absolute -right-40 top-20 h-[520px] w-[520px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.18), transparent)' }}
                      animate={reduce ? undefined : { x: [0, -24, 0], y: [0, 26, 0] }} transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-8 sm:gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold" style={{ background: '#F4F3FF', color: '#4F46E5' }}>
              <Sparkles size={13} /> Para salões, sítios, chácaras e espaços de festas
            </span>
            <h1 className="mt-3 text-[32px] font-extrabold leading-[1.04] tracking-tight sm:mt-4 sm:text-[50px] lg:text-[56px]">
              Chega de reservas <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(120deg, #5B50F0, #A855F7 50%, #F97316)' }}>perdidas no WhatsApp.</span>
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed sm:mt-4 sm:text-[18px] lg:mx-0" style={{ color: '#475467' }}>
              O FestCore cria o site de reservas do seu espaço: o cliente vê a data livre, assina o contrato pelo celular e paga o sinal no Pix direto na sua conta.
            </p>
            <div className="mt-5 flex flex-col items-center gap-2.5 sm:mt-6 sm:flex-row sm:justify-center lg:justify-start">
              <CTA where="hero" className="w-full sm:w-auto">Criar minha conta grátis</CTA>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12.5px] font-semibold sm:text-[13px] lg:justify-start" style={{ color: '#475467' }}>
              {['30 dias grátis', 'Sem cartão', 'Cadastro em 2 minutos'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1"><Check size={15} style={{ color: '#12B76A' }} /> {t}</span>
              ))}
            </div>
            <HeroProof />
            {platformWhatsApp() && (
              <a href={platformWhatsApp()!} target="_blank" rel="noopener noreferrer" onClick={() => trackDemoClick('hero')}
                 className="mt-4 inline-block text-[14px] font-bold underline-offset-4 hover:underline" style={{ color: '#344054' }}>
                Prefere ver antes? <span style={{ color: '#16A34A' }}>Agende uma demonstração no WhatsApp</span>
              </a>
            )}
          </div>
          <div id="como-funciona" className="relative scroll-mt-24">
            <HeroVideo reduce={!!reduce} />
          </div>
        </div>
      </section>

      {/* ─── Quem já usa (logo abaixo do topo, como prova social) ─── */}
      <CustomerStrip className="pb-12 sm:pb-16" />
      <Testimonials />

      {/* ─── Como funciona (logo depois da prova social) ─── */}
      <section className="px-5 pb-14 sm:pb-20">
        <Reveal className="mx-auto grid max-w-6xl items-center gap-6 overflow-hidden rounded-[32px] bg-white p-6 sm:p-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Eyebrow>Como funciona</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[36px]">Do link no Instagram até o Pix na sua conta</h2>
            <p className="mt-3 text-[15.5px] leading-relaxed" style={{ color: '#475467' }}>
              Você manda o link do seu site para o cliente. Ele faz o resto sozinho, a qualquer hora, e você recebe o aviso de cada reserva.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <CTA where="demo-bloco" className="w-full sm:w-auto" />
              <DemoButton where="demo-bloco" className="w-full sm:w-auto" />
            </div>
          </div>
          <ul className="space-y-2.5">
            {['O cliente escolhe a data no seu site', 'Assina o contrato pelo celular', 'Paga o sinal no Pix e a data é travada', 'Você recebe o aviso e acompanha tudo'].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-2xl px-4 py-3 text-[14.5px] font-semibold" style={{ background: '#F9FAFB' }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold text-white" style={{ background: '#5B50F0' }}>{i + 1}</span>{t}
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* ─── Diferencial: o cliente reserva sozinho (comparação com o jeito antigo) ─── */}
      <section className="px-5 pb-14 sm:pb-20">
        <div className="mx-auto max-w-4xl">
          <Reveal className="text-center">
            <Eyebrow>O que só o FestCore faz</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[38px]">O cliente reserva sozinho. Você só confirma o Pix.</h2>
          </Reveal>
          <Reveal delay={0.05} className="mt-8 overflow-hidden rounded-3xl bg-white" >
            <div style={{ border: '1px solid #EAECF0', borderRadius: 24, overflow: 'hidden' }}>
              <div className="grid grid-cols-[1fr_1.3fr] items-center px-4 py-3 text-[12px] font-extrabold uppercase tracking-wide sm:grid-cols-[1.3fr_1fr_1fr] sm:px-6" style={{ background: '#F9FAFB', color: '#667085' }}>
                <span />
                <span className="hidden text-center sm:block">Planilha, caderno e WhatsApp</span>
                <span className="text-center" style={{ color: '#5B50F0' }}>Com o FestCore</span>
              </div>
              {[
                ['Datas livres', 'Você responde um por um', 'O cliente vê no site'],
                ['Valor e sinal', 'Calcula na mão', 'Aparece sozinho'],
                ['Contrato', 'Imprime e espera assinar', 'Assinado no celular'],
                ['Pix do sinal', 'Comprovante perdido na conversa', 'Cai na sua conta e dá baixa'],
                ['Agenda', 'Risco de marcar duas vezes', 'Data bloqueada na hora'],
                ['Fora do horário', 'Cliente fica sem resposta', 'Reserva 24 horas por dia'],
              ].map(([t, a1, b1]) => (
                <div key={t} className="grid grid-cols-[1fr_1.3fr] items-center gap-2 border-t px-4 py-2.5 sm:grid-cols-[1.3fr_1fr_1fr] sm:px-6 sm:py-3" style={{ borderColor: '#F2F4F7' }}>
                  <span className="text-[14px] font-extrabold sm:text-[15px]">{t}</span>
                  <span className="hidden items-center justify-center gap-1.5 text-center text-[12.5px] sm:flex sm:text-[13.5px]" style={{ color: '#98A2B3' }}><X size={14} className="hidden shrink-0 text-[#F04438] sm:block" />{a1}</span>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold sm:justify-center sm:text-center sm:text-[13.5px]" style={{ color: '#101828' }}><Check size={15} className="shrink-0 text-[#12B76A]" />{b1}</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── Diferencial: site montado pela IA ─── */}
      <AiSiteShowcase cta={<CTA where="site-ia">Quero meu site com IA</CTA>} />

      {/* ─── Recursos ─── */}
      <section id="recursos" className="scroll-mt-20 px-5 py-14 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Por dentro do FestCore</Eyebrow>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Tudo do seu espaço, num lugar só</h2>
            <p className="mt-3 hidden text-[16px] sm:block" style={{ color: '#475467' }}>No computador e no celular. Simples para quem nunca usou um sistema.</p>
          </Reveal>
          <motion.div className="mt-8 grid grid-cols-2 gap-2.5 sm:mt-12 sm:gap-3 lg:grid-cols-3" initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
                      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}>
            {FEATURES.map((f) => (
              <motion.div key={f.title} variants={reduce ? {} : { hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}
                          className="group flex flex-col gap-2.5 rounded-2xl bg-white p-4 transition-shadow duration-300 hover:shadow-[0_18px_40px_-24px_rgba(49,46,129,0.35)] sm:flex-row sm:gap-4 sm:rounded-3xl sm:p-5" style={{ border: '1px solid #EAECF0' }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110" style={{ background: `${f.tone}14`, color: f.tone }}><f.icon size={20} /></span>
                <span>
                  <span className="block text-[15px] font-extrabold leading-snug sm:text-[16.5px]">{f.title}</span>
                  {'plan' in f && f.plan && <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: '#F4F3FF', color: '#5B50F0' }}>{f.plan}</span>}
                  <span className="mt-1 hidden text-[14px] leading-relaxed sm:block" style={{ color: '#667085' }}>{f.text}</span>
                </span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ─── Começar é fácil ─── */}
      <section className="px-5 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Começar é fácil</Eyebrow>
            <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Do caderno para o site de reservas em um dia</h2>
          </Reveal>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {EASY.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.05}>
                <div className="h-full rounded-3xl bg-white p-5 sm:p-6" style={{ border: '1px solid #EAECF0' }}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: `${f.tone}18`, color: f.tone }}><f.icon size={22} /></span>
                  <p className="mt-4 text-[16.5px] font-extrabold">{f.title}</p>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed" style={{ color: '#667085' }}>{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.1} className="mt-8 flex justify-center"><CTA where="facil" /></Reveal>
        </div>
      </section>

      {/* ─── Planos ─── */}
      <section id="planos" className="relative scroll-mt-20 px-5 py-14 sm:py-24">
        <div className="fc-aurora !absolute" aria-hidden="true"><span /></div>
        <div className="relative mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <Eyebrow>Planos</Eyebrow>
            <h2 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Teste grátis. Escolha depois.</h2>
            <p className="mt-3 text-[16px]" style={{ color: '#475467' }}>30 dias com tudo liberado, sem cartão. Depois pague no cartão ou no Pix, sem fidelidade.</p>
          </Reveal>
          <div className="mt-6 flex justify-center"><PromoStrip /></div>
          <div className="mb-6 mt-5 flex justify-center sm:mb-10 sm:mt-6"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
          <PlanCards cycle={cycle} actionFor={planAction} compact />
          <div className="mt-8 hidden sm:block"><Guarantees /></div>
          <p className="mt-6 text-center text-[14px]" style={{ color: '#667085' }}>
            Quer ver tudo o que entra em cada plano? <Link to="/planos" className="font-bold underline-offset-2 hover:underline" style={{ color: '#5B50F0' }}>Comparar os planos</Link>
          </p>
        </div>
      </section>

      {/* ─── Para o seu tipo de espaço ─── */}
      <section className="px-5 pb-6">
        <Reveal className="mx-auto max-w-4xl text-center">
          <p className="text-[13px] font-bold" style={{ color: '#667085' }}>Feito para o seu tipo de espaço</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {SEGMENTS.map((sg) => (
              <Link key={sg.slug} to={`/para/${sg.slug}`} className="rounded-full bg-white px-4 py-2.5 text-[14px] font-bold transition-colors hover:border-[#5B50F0] hover:text-[#5B50F0]" style={{ border: '1px solid #EAECF0', color: '#344054' }}>{sg.name}</Link>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ─── Dúvidas ─── */}
      <section id="duvidas" className="scroll-mt-20 px-5 py-12 sm:py-20">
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
          <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"><CTA variant="light" where="final">Criar minha conta grátis</CTA><DemoButton dark where="final" /></div>
          <p className="relative mx-auto mt-6 max-w-xl text-[14.5px] italic text-white/85">“Ter o FestCore facilita muito a organização do nosso espaço.” <span className="not-italic text-white/65">Jéssica, Espaço Maljj</span></p>
          <p className="relative mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13.5px] text-white/75">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} /> Reembolso em 7 dias</span>
            <span className="inline-flex items-center gap-1.5"><Smartphone size={15} /> Funciona no celular</span>
            <span className="inline-flex items-center gap-1.5"><Check size={15} /> Sem cartão no teste</span>
          </p>
        </Reveal>
      </section>

      <SiteFooter />

      {/* Aviso para rolar (celular, antes de rolar): no lugar onde depois aparece o botão fixo */}
      <AnimatePresence>
        {!scrolled && !menu && (
          <motion.a href="#como-funciona" key="hint" aria-label="Role para ver como funciona"
                    className="fixed inset-x-0 bottom-0 z-40 flex flex-col items-center pb-[calc(env(safe-area-inset-bottom)+10px)] pt-6 text-[12.5px] font-bold md:hidden"
                    style={{ color: '#475467', background: 'linear-gradient(180deg, rgba(251,250,255,0), rgba(251,250,255,0.92) 55%)' }}
                    initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 1.2 } }} exit={{ opacity: 0 }}>
            Role para ver como funciona
            <motion.span animate={reduce ? undefined : { y: [0, 5, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}><ChevronDown size={20} /></motion.span>
          </motion.a>
        )}
      </AnimatePresence>

      {/* Botão fixo no celular */}
      <div className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 transition-transform duration-300 md:hidden ${scrolled && !menu ? 'translate-y-0' : 'translate-y-full'}`}
           style={{ background: 'linear-gradient(180deg, rgba(251,250,255,0), rgba(251,250,255,0.95) 35%)' }}>
        <CTA where="barra-celular" className="w-full">Testar grátis por 30 dias</CTA>
      </div>
    </div>
  );
}
