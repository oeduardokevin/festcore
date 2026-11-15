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

const WEEK = [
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

function AgendaCard() {
  return (
    <div className="rounded-3xl p-4" style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.16)', backdropFilter: 'blur(14px)' }}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-white">Agenda · novembro</span>
        <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: 'rgba(255,255,255,0.14)', color: '#E9E7FF' }}>3 eventos</span>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {WEEK.map((w) => (
          <div key={w.n} className="flex flex-col items-center gap-1 rounded-xl py-2"
               style={{ background: w.active ? '#FFFFFF' : 'rgba(255,255,255,0.06)' }}>
            <span className="text-[10px] font-semibold" style={{ color: w.active ? '#5B50F0' : 'rgba(233,231,255,0.7)' }}>{w.d}</span>
            <span className="text-[14px] font-extrabold" style={{ color: w.active ? '#101828' : '#FFFFFF' }}>{w.n}</span>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: w.dot || 'transparent' }} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2.5 rounded-2xl px-3 py-2.5" style={{ background: 'rgba(255,255,255,0.08)' }}>
        <span className="h-8 w-1 rounded-full" style={{ background: '#12B76A' }} />
        <span className="min-w-0">
          <span className="block text-[12.5px] font-bold text-white">Aniversário de 15 anos</span>
          <span className="block text-[11.5px]" style={{ color: 'rgba(233,231,255,0.75)' }}>Sábado · 120 convidados · contrato assinado</span>
        </span>
      </div>
    </div>
  );
}

export default function AuthShowcase({ variant }: { variant: 'login' | 'signup' }) {
  const reduce = useReducedMotion();
  const benefits = [
    { icon: Globe, text: 'Site de reservas com a sua marca para enviar aos clientes' },
    { icon: FileSignature, text: 'Contrato digital assinado pelo celular' },
    { icon: QrCode, text: 'Pix do sinal e controle financeiro do espaço' },
    { icon: Smartphone, text: 'App no celular com avisos de visitas e pagamentos' },
  ];
  return (
    <div className="relative flex h-full flex-col overflow-hidden px-10 py-10 xl:px-14"
         style={{ background: 'linear-gradient(150deg, #241C6B 0%, #3B2FC9 45%, #5B50F0 75%, #7A5AF8 100%)' }}>
      {/* luzes de fundo */}
      <motion.div aria-hidden className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full"
                  style={{ background: 'radial-gradient(closest-side, rgba(167,139,250,0.55), transparent)' }}
                  animate={reduce ? undefined : { x: [0, 40, 0], y: [0, 30, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div aria-hidden className="absolute -bottom-32 -right-20 h-[480px] w-[480px] rounded-full"
                  style={{ background: 'radial-gradient(closest-side, rgba(251,146,60,0.35), transparent)' }}
                  animate={reduce ? undefined : { x: [0, -30, 0], y: [0, -40, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} />

      <div className="relative flex items-center gap-2.5">
        <img src="/brand/festcore-mark-160.png" alt="" className="h-9 w-9 object-contain" />
        <span className="text-lg font-extrabold tracking-tight text-white">FestCore</span>
      </div>

      <div className="relative mt-auto mb-auto py-10">
        {variant === 'login' ? (
          <>
            <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                       className="max-w-md text-[34px] font-extrabold leading-[1.12] tracking-tight text-white xl:text-[40px]">
              Do primeiro contato até a festa, tudo num só lugar.
            </motion.h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed" style={{ color: 'rgba(233,231,255,0.82)' }}>
              Agenda, visitas, contratos, Pix e financeiro do seu espaço de festas, no computador e no celular.
            </p>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold"
                  style={{ background: 'rgba(255,255,255,0.14)', color: '#FFFFFF' }}>
              <Sparkles size={13} /> 7 dias grátis · sem cartão de crédito
            </span>
            <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                       className="mt-4 max-w-md text-[34px] font-extrabold leading-[1.12] tracking-tight text-white xl:text-[40px]">
              Seu espaço de festas com agenda cheia e contrato assinado.
            </motion.h2>
            <ul className="mt-6 space-y-3">
              {benefits.map((b, k) => (
                <motion.li key={b.text} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + k * 0.08 }}
                           className="flex items-center gap-3 text-[14.5px]" style={{ color: 'rgba(255,255,255,0.92)' }}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: 'rgba(255,255,255,0.14)' }}>
                    <b.icon size={16} color="#FFFFFF" />
                  </span>
                  {b.text}
                </motion.li>
              ))}
            </ul>
          </>
        )}

        <div className="mt-9 grid max-w-[460px] gap-4">
          {variant === 'login' && <AgendaCard />}
          <NotificationStack />
        </div>
      </div>

      <div className="relative flex items-center gap-2 text-[12.5px]" style={{ color: 'rgba(233,231,255,0.75)' }}>
        <ShieldCheck size={15} /> Dados protegidos e separados por empresa
        <span className="mx-1">·</span>
        <Check size={15} /> Cancele quando quiser
      </div>
    </div>
  );
}
