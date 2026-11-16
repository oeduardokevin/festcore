// Landing: o diferencial do site de reservas montado pela IA, com o site "nascendo" ao vivo num celular.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ImageIcon, LayoutTemplate, Palette, Sparkles, Wand2 } from 'lucide-react';

const THEMES = [
  { name: 'Celebração', primary: '#E0457B', accent: '#F59E0B', bg: '#FFF7F2', font: "'Poppins', system-ui, sans-serif", title: 'Escolha a data da sua festa' },
  { name: 'Jardim', primary: '#2F7D5B', accent: '#C9A227', bg: '#F5F7F0', font: "'Fraunces', Georgia, serif", title: 'Sua festa ao ar livre começa aqui' },
  { name: 'Noite de gala', primary: '#9A7A2F', accent: '#E9D8A6', bg: '#14161F', font: "'Playfair Display', Georgia, serif", title: 'Reserve sua noite inesquecível' },
];
const ITEMS = ['Salão climatizado', 'Cozinha equipada', 'Espaço kids', 'Estacionamento'];
const STEPS = ['Lendo a logo e as cores', 'Olhando as fotos', 'Escrevendo os textos', 'Montando os blocos'];

function useFonts() {
  useEffect(() => {
    const id = 'fc-lp-site-fonts';
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Poppins:wght@700;800&family=Fraunces:opsz,wght@9..144,700&family=Playfair+Display:wght@700&display=swap';
    document.head.appendChild(l);
  }, []);
}

function BuildingPhone() {
  const reduce = useReducedMotion();
  const [theme, setTheme] = useState(0);
  const [stage, setStage] = useState(reduce ? 6 : 0); // 0 vazio → 6 completo
  useFonts();
  useEffect(() => {
    if (reduce) return;
    const t = window.setTimeout(() => {
      if (stage < 7) setStage(stage + 1);
      else { setStage(0); setTheme((x) => (x + 1) % THEMES.length); }
    }, stage === 0 ? 700 : stage === 7 ? 2600 : 900);
    return () => window.clearTimeout(t);
  }, [stage, reduce]);
  const th = THEMES[theme];
  const dark = th.bg === '#14161F';
  const show = (n: number) => stage >= n;
  const titleChars = show(3) ? th.title.length : show(2) ? Math.floor(th.title.length / 2) : show(1) ? 0 : 0;

  return (
    <div className="relative mx-auto w-[290px]">
      <div className="relative h-[560px] overflow-hidden rounded-[44px] border-[11px] shadow-2xl" style={{ borderColor: '#0F0F14', background: show(1) ? th.bg : '#F3F4F6', transition: 'background .6s' }}>
        <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
        <div className="space-y-2.5 p-3 pt-9">
          <div className="flex items-center gap-2 rounded-2xl bg-white/90 p-2">
            <span className="h-8 w-8 rounded-xl transition-colors duration-500" style={{ background: show(1) ? th.primary : '#E5E7EB' }} />
            <span className="text-[12px] font-bold transition-colors duration-500" style={{ color: show(1) ? th.primary : '#9CA3AF', fontFamily: th.font }}>Seu Espaço</span>
          </div>
          {/* Agenda primeiro (como no site público de hoje): título, próxima data livre e calendário */}
          <div className="rounded-[20px] bg-white p-3">
            <p className="min-h-[38px] text-[15px] font-extrabold leading-tight" style={{ fontFamily: th.font, color: show(1) ? th.primary : '#9CA3AF' }}>
              {th.title.slice(0, titleChars)}{show(2) && !show(3) && <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse align-middle" style={{ background: th.primary }} />}
            </p>
            <AnimatePresence>{show(3) && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 flex items-center gap-2 rounded-xl p-2" style={{ background: `${th.primary}14` }}>
                <span className="min-w-0 flex-1"><span className="block text-[8.5px] font-bold uppercase" style={{ color: th.primary }}>Próxima data livre</span><span className="block text-[11px] font-extrabold text-stone-800">Sábado, 22/11</span></span>
                <span className="rounded-full px-2.5 py-1 text-[10px] font-bold text-white" style={{ background: th.primary }}>Quero</span>
              </motion.div>
            )}</AnimatePresence>
            <div className="mt-2 grid grid-cols-7 gap-1">
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} className="grid h-6 place-items-center rounded-lg text-[9px] font-bold transition-colors duration-500"
                      style={{ background: show(5) && [4, 5, 11, 12].includes(i) ? `${th.primary}22` : '#F3F4F6', color: show(5) && [4, 5, 11, 12].includes(i) ? th.primary : '#9CA3AF' }}>{i + 15}</span>
              ))}
            </div>
          </div>
          <div className="rounded-[18px] bg-white p-3">
            <p className="mb-1.5 text-[12px] font-extrabold text-stone-800" style={{ fontFamily: th.font }}>Por que fazer sua festa aqui</p>
            {ITEMS.map((it, i) => (
              <motion.div key={it + theme} initial={false} animate={{ opacity: show(4) ? 1 : 0.15, x: show(4) ? 0 : -6 }} transition={{ delay: show(4) ? i * 0.12 : 0 }}
                          className="flex items-center gap-1.5 py-0.5 text-[11px] text-stone-600">
                <span className="grid h-3.5 w-3.5 place-items-center rounded-full" style={{ background: `${th.primary}22`, color: th.primary }}><Check className="h-2.5 w-2.5" /></span>{show(4) ? it : '▬▬▬▬▬▬'}
              </motion.div>
            ))}
          </div>
          <div className="rounded-[18px] bg-white p-3" style={{ opacity: show(6) ? 1 : 0.2, transition: 'opacity .5s' }}>
            <p className="text-[12px] font-extrabold text-stone-800" style={{ fontFamily: th.font }}>Dúvidas frequentes</p>
            <p className="mt-1 text-[10.5px] text-stone-500">Quantas pessoas cabem? · O que está incluso?</p>
          </div>
        </div>
        <AnimatePresence>
          {stage > 0 && stage < 7 && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl bg-black/80 px-3 py-2.5 text-[11.5px] font-bold text-white backdrop-blur">
              <Sparkles className="h-4 w-4 animate-pulse" style={{ color: dark ? th.accent : '#F0ABFC' }} />{STEPS[Math.min(stage - 1, 3)]}…
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {THEMES.map((t, i) => (
          <button key={t.name} type="button" onClick={() => { setTheme(i); setStage(reduce ? 6 : 1); }} aria-pressed={theme === i}
                  className="flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-[12px] font-bold shadow-sm transition"
                  style={{ border: `1.5px solid ${theme === i ? t.primary : '#EAECF0'}`, color: '#344054' }}>
            <i className="h-3 w-3 rounded-full" style={{ background: t.primary }} />{t.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AiSiteShowcase({ cta }: { cta: React.ReactNode }) {
  const points = [
    { icon: Palette, t: 'Cores tiradas da sua logo', d: 'A IA lê a logo e monta combinações que combinam e dão boa leitura.' },
    { icon: ImageIcon, t: 'Textos a partir das suas fotos e dados', d: 'Ela olha as fotos, o que está incluso, valores e capacidade — e não inventa nada.' },
    { icon: LayoutTemplate, t: 'Modelos prontos para começar', d: 'Celebração, Jardim, Noite de gala, Clássico, Minimalista e Infantil.' },
    { icon: Wand2, t: 'Prévia ao vivo', d: 'Você vê o seu site nascendo, ajusta o que quiser e publica com um toque.' },
  ];
  return (
    <section id="site-com-ia" className="relative overflow-hidden px-5 py-16 sm:py-24" style={{ background: 'linear-gradient(180deg, #FBFAFF 0%, #F4F1FF 100%)' }}>
      <div aria-hidden className="pointer-events-none absolute -left-32 top-10 h-80 w-80 rounded-full opacity-50 blur-3xl" style={{ background: '#E9D5FF' }} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
        <div data-reveal>
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #C026D3)' }}>
            <Sparkles size={13} /> Exclusivo do FestCore
          </span>
          <h2 className="mt-4 text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">
            Seu site de reservas <span style={{ background: 'linear-gradient(135deg, #5B50F0, #C026D3)', WebkitBackgroundClip: 'text', color: 'transparent' }}>montado pela IA</span>, com a cara do seu espaço
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed sm:text-[17px]" style={{ color: '#475467' }}>Você envia a logo e as fotos. A IA escreve os textos, escolhe as cores e monta tudo. <span className="hidden sm:inline">Cada espaço fica com o seu próprio site, nada igual ao do vizinho.</span></p>
          <div className="mt-5 flex flex-wrap gap-2 sm:hidden">{points.map(({ icon: Icon, t }) => <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-bold" style={{ border: '1px solid #EEEAFD', color: '#344054' }}><Icon size={13} style={{ color: '#5B50F0' }} />{t.replace(' para começar', '').replace(' a partir das suas fotos e dados', ' com as suas fotos')}</span>)}</div>
          <ul className="mt-7 hidden gap-4 sm:grid sm:grid-cols-2">
            {points.map(({ icon: Icon, t, d }) => (
              <li key={t} className="rounded-3xl bg-white p-5" style={{ border: '1px solid #EEEAFD' }}>
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: '#F1EEFF', color: '#5B50F0' }}><Icon size={19} /></span>
                <p className="mt-3 text-[15.5px] font-extrabold">{t}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: '#667085' }}>{d}</p>
              </li>
            ))}
          </ul>
          <div className="mt-7 hidden sm:block">{cta}</div>
        </div>
        <div><BuildingPhone /><div className="mt-6 flex justify-center sm:hidden">{cta}</div></div>
      </div>
    </section>
  );
}
