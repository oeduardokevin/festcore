import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CalendarCheck2, FileSignature, QrCode, CalendarClock, Check, Globe, Smartphone, ShieldCheck, Sparkles } from 'lucide-react';

// Painel ilustrativo do login e do cadastro: mostra, em movimento, o que o FestCore faz.
// Os cartões são exemplos de tela (sem números de clientes nem depoimentos).

const EVENTS = [
  { icon: CalendarClock, color: '#2E90FA', bg: '#EFF8FF', title: 'Nova visita agendada', text: 'Pelo seu site · amanhã às 15h' },
  { icon: FileSignature, color: '#7A5AF8', bg: '#F4F3FF', title: 'Contrato assinado', text: 'Assinado pelo celular, em 2 minutos' },
  { icon: QrCode, color: '#12B76A', bg: '#ECFDF3', title: 'Pix do sinal recebido', text: 'R$ 1.200,00 · reserva confirmada' },
  { icon: CalendarCheck2, color: '#F79009', bg: '#FFFAEB', title: 'Data reservada', text: 'Sábado bloqueado na agenda' },
];

const _WEEK = [
  { d: 'S', n: 17 }, { d: 'T', n: 18 }, { d: 'Q', n: 19 }, { d: 'Q', n: 20 },
  { d: 'S', n: 21, dot: '#7A5AF8' }, { d: 'S', n: 22, dot: '#12B76A', active: true }, { d: 'D', n: 23, dot: '#F79009' },
];

function NotificationStack() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setI((v) => (v + 1) % EVENTS.length), 2600);
    return () => window.clearInterval(t);
  }, [reduce]);
  const visible = [0, 1, 2].map((k) => EVENTS[(i + k) % EVENTS.length]);
  return (
    <div className="relative h-[196px]">
      <AnimatePresence initial={false}>
        {visible.map((e, k) => (
          <motion.div
            key={`${e.title}-${(i + k) % EVENTS.length}`}
            layout
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1 - k * 0.22, y: k * 64, scale: 1 - k * 0.03 }}
            exit={{ opacity: 0, y: 200, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="absolute inset-x-0 top-0 flex items-center gap-3 rounded-2xl px-3.5 py-3"
            style={{ background: 'rgba(255,255,255,0.92)', boxShadow: '0 12px 30px -12px rgba(17,12,64,0.45)', zIndex: 10 - k }}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: e.bg, color: e.color }}>
              <e.icon size={19} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-bold" style={{ color: '#101828' }}>{e.title}</span>
              <span className="block text-[12px] truncate" style={{ color: '#667085' }}>{e.text}</span>
            </span>
            <span className="ml-auto text-[11px] font-medium" style={{ color: '#98A2B3' }}>agora</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export default function AuthShowcase({ variant }: { variant: 'login' | 'signup' }) {
  const reduce = useReducedMotion();
  const benefits = [
    { icon: Globe, text: 'Site de reservas' },
    { icon: FileSignature, text: 'Contrato no celular' },
    { icon: QrCode, text: 'Pix do sinal' },
    { icon: Smartphone, text: 'Avisos no celular' },
  ];
  const copy = variant === 'login'
    ? { badge: 'Bom te ver de novo', title: 'Do primeiro contato até a festa, tudo num só lugar.', text: 'Agenda, contratos, Pix e financeiro do seu espaço, no computador e no celular.' }
    : { badge: '30 dias grátis · sem cartão', title: 'Seu espaço com agenda cheia e contrato assinado.', text: 'O cliente vê as datas livres, assina e paga o sinal pelo seu site. Você só acompanha.' };
  return (
    <div className="relative flex h-full flex-col items-center overflow-hidden px-10 py-9 text-center xl:px-14"
         style={{ background: 'linear-gradient(155deg, #241C6B 0%, #3B2FC9 45%, #5B50F0 78%, #7A5AF8 100%)' }}>
      {/* luzes de fundo */}
      <motion.div aria-hidden className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full"
                  style={{ background: 'radial-gradient(closest-side, rgba(167,139,250,0.5), transparent)' }}
                  animate={reduce ? undefined : { x: [0, 40, 0], y: [0, 30, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div aria-hidden className="absolute -bottom-32 -right-20 h-[480px] w-[480px] rounded-full"
                  style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.32), transparent)' }}
                  animate={reduce ? undefined : { x: [0, -30, 0], y: [0, -40, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} />

      <a href="/" className="relative flex items-center gap-2.5">
        <img src="/brand/festcore-mark-claro-160.png" alt="" className="h-9 w-9 object-contain" />
        <span className="text-lg font-extrabold tracking-tight text-white">FestCore</span>
      </a>

      <div className="relative my-auto flex w-full max-w-[460px] flex-col items-center py-10">
        <AnimatePresence mode="wait">
          <motion.div key={variant} initial={reduce ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={reduce ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col items-center">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold" style={{ background: 'rgba(255,255,255,0.14)', color: '#FFFFFF' }}>
              <Sparkles size={13} /> {copy.badge}
            </span>
            <h2 className="mt-5 text-[32px] font-extrabold leading-[1.12] tracking-tight text-white xl:text-[38px]">{copy.title}</h2>
            <p className="mt-3 max-w-[400px] text-[15px] leading-relaxed" style={{ color: 'rgba(233,231,255,0.85)' }}>{copy.text}</p>
          </motion.div>
        </AnimatePresence>

        <ul className="mt-6 flex flex-wrap justify-center gap-2">
          {benefits.map((b, k) => (
            <motion.li key={b.text} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + k * 0.06 }}
                       className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{ background: 'rgba(255,255,255,0.12)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.14)' }}>
              <b.icon size={14} /> {b.text}
            </motion.li>
          ))}
        </ul>

        <div className="mt-9 w-full max-w-[400px] text-left"><NotificationStack /></div>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12.5px]" style={{ color: 'rgba(233,231,255,0.78)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} /> Dados protegidos e separados por empresa</span>
        <span className="inline-flex items-center gap-1.5"><Check size={15} /> Cancele quando quiser</span>
      </div>
    </div>
  );
}
