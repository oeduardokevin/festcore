import { AnimatePresence, motion } from 'framer-motion';
import { Check, CalendarDays, QrCode, FileSignature, Users, Clock, PartyPopper } from 'lucide-react';

// Celular ilustrativo com o site de reservas de um espaço de exemplo ("Espaço Jardim").
// step: 0 = escolhe a data · 1 = vê o valor · 2 = assina o contrato · 3 = paga o sinal no Pix

const DAYS = Array.from({ length: 35 }, (_, i) => i - 3); // grade de novembro (começa numa quarta)
const BUSY = [7, 8, 14, 21];
const PICK = 22;

function Screen({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="px-4">
        <p className="text-[13px] font-extrabold" style={{ color: '#101828' }}>Escolha a data da festa</p>
        <p className="text-[10.5px]" style={{ color: '#667085' }}>Novembro · toque em um dia livre</p>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[9px] font-semibold" style={{ color: '#98A2B3' }}>
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {DAYS.map((d, i) => {
            const valid = d >= 1 && d <= 30;
            const busy = BUSY.includes(d);
            const pick = d === PICK;
            return (
              <motion.span key={i}
                animate={pick ? { scale: [1, 1.18, 1] } : {}}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="flex h-7 items-center justify-center rounded-lg text-[11px] font-bold"
                style={!valid ? { opacity: 0 } : pick ? { background: '#5B50F0', color: '#FFFFFF', boxShadow: '0 6px 14px -6px rgba(91,80,240,0.8)' }
                  : busy ? { background: '#F2F4F7', color: '#D0D5DD', textDecoration: 'line-through' } : { background: '#F4F3FF', color: '#3E37B4' }}>
                {valid ? d : ''}
              </motion.span>
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-3 text-[9.5px]" style={{ color: '#667085' }}>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: '#F4F3FF', border: '1px solid #C7C3FF' }} />Livre</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: '#F2F4F7' }} />Reservado</span>
        </div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="px-4">
        <p className="text-[13px] font-extrabold" style={{ color: '#101828' }}>Sábado, 22 de novembro</p>
        <p className="text-[10.5px]" style={{ color: '#12B76A' }}>● Data livre</p>
        <div className="mt-3 space-y-2">
          {[{ i: Clock, t: 'Das 12h às 22h' }, { i: Users, t: 'Até 120 convidados' }, { i: PartyPopper, t: 'Piscina, churrasqueira e salão' }].map((r) => (
            <div key={r.t} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[11px]" style={{ background: '#F9FAFB', color: '#344054' }}>
              <r.i size={13} style={{ color: '#5B50F0' }} /> {r.t}
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-2xl p-3" style={{ background: 'linear-gradient(135deg, #F4F3FF, #FFF6ED)' }}>
          <div className="flex justify-between text-[10.5px]" style={{ color: '#667085' }}><span>Diária de sábado</span><span>R$ 2.400</span></div>
          <div className="mt-1 flex justify-between text-[10.5px]" style={{ color: '#667085' }}><span>Sinal para reservar (30%)</span><span>R$ 720</span></div>
          <div className="mt-2 flex justify-between text-[13px] font-extrabold" style={{ color: '#101828' }}><span>Total</span><span>R$ 2.400</span></div>
        </div>
        <div className="mt-3 rounded-xl py-2.5 text-center text-[12px] font-bold text-white" style={{ background: '#5B50F0' }}>Reservar esta data</div>
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="px-4">
        <p className="text-[13px] font-extrabold" style={{ color: '#101828' }}>Contrato da reserva</p>
        <div className="mt-2 space-y-1.5 rounded-xl p-3" style={{ background: '#F9FAFB' }}>
          {[92, 100, 84, 96, 70, 88].map((w, i) => <div key={i} className="h-1.5 rounded-full" style={{ width: `${w}%`, background: '#E4E7EC' }} />)}
        </div>
        <p className="mt-3 text-[10.5px] font-semibold" style={{ color: '#344054' }}>Assine com o dedo:</p>
        <div className="relative mt-1 h-16 rounded-xl" style={{ background: '#FFFFFF', border: '1.5px dashed #C7C3FF' }}>
          <svg viewBox="0 0 200 60" className="absolute inset-0 h-full w-full">
            <motion.path d="M14 40 C 30 10, 42 52, 58 30 S 84 18, 92 36 S 120 52, 132 24 S 160 30, 186 22" fill="none" stroke="#3E37B4" strokeWidth="2.6" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeInOut', delay: 0.3 }} />
          </svg>
        </div>
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }}
                    className="mt-3 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-bold text-white" style={{ background: '#12B76A' }}>
          <Check size={14} /> Contrato assinado
        </motion.div>
      </div>
    );
  }
  return (
    <div className="px-4 text-center">
      <p className="text-[13px] font-extrabold" style={{ color: '#101828' }}>Pague o sinal no Pix</p>
      <p className="text-[10.5px]" style={{ color: '#667085' }}>R$ 720,00 · direto para o espaço</p>
      <div className="mx-auto mt-3 grid h-[104px] w-[104px] grid-cols-8 gap-[2px] rounded-xl bg-white p-2" style={{ border: '1px solid #EAECF0' }}>
        {Array.from({ length: 64 }, (_, i) => <span key={i} className="rounded-[1px]" style={{ background: (i * 7 + (i % 5) * 3) % 3 === 0 || [0, 1, 8, 9, 6, 7, 14, 15, 48, 49, 56, 57].includes(i) ? '#101828' : 'transparent' }} />)}
      </div>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1, type: 'spring', stiffness: 300, damping: 18 }}
                  className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold" style={{ background: '#ECFDF3', color: '#027A48' }}>
        <Check size={13} /> Pagamento recebido · data reservada!
      </motion.div>
    </div>
  );
}

export default function PhoneMock({ step, className = '' }: { step: number; className?: string }) {
  const icons = [CalendarDays, Users, FileSignature, QrCode];
  return (
    <div className={`relative mx-auto w-[260px] ${className}`} aria-hidden="true">
      <div className="rounded-[42px] p-[10px]" style={{ background: 'linear-gradient(160deg, #2A2A35, #0F0F14)', boxShadow: '0 40px 80px -30px rgba(30,27,75,0.55), inset 0 0 0 1.5px rgba(255,255,255,0.08)' }}>
        <div className="relative h-[520px] overflow-hidden rounded-[33px] bg-white">
          <div className="absolute left-1/2 top-2 z-10 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-black" />
          {/* topo do site do espaço */}
          <div className="px-4 pb-3 pt-10" style={{ background: 'linear-gradient(135deg, #1F7A5C, #2BA37A)' }}>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-[13px] font-extrabold text-white">EJ</span>
              <span>
                <span className="block text-[12.5px] font-extrabold text-white">Espaço Jardim</span>
                <span className="block text-[9.5px] text-white/80">exemplo de site de reservas</span>
              </span>
            </div>
            <div className="mt-3 flex gap-1.5">
              {icons.map((I, i) => (
                <span key={i} className="flex h-1.5 flex-1 rounded-full" style={{ background: i <= step ? '#FFFFFF' : 'rgba(255,255,255,0.3)' }} />
              ))}
            </div>
          </div>
          <div className="pt-4">
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35 }}>
                <Screen step={step} />
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="absolute inset-x-0 bottom-2 flex justify-center"><span className="h-1 w-24 rounded-full bg-black/80" /></div>
        </div>
      </div>
    </div>
  );
}
