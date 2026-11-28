import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, CalendarDays, ChevronLeft, ChevronRight, MessageCircle, QrCode, Sparkles, MapPin } from 'lucide-react';

// Celular ilustrativo com o site de reservas de um espaço de exemplo, no visual atual do site público:
// agenda primeiro, próxima data livre, passos com barra fixa embaixo.
// step: 0 = escolhe a data · 1 = vê o valor · 2 = assina o contrato · 3 = paga o sinal no Pix

const C = '#2F7D5B'; // cor do espaço de exemplo
const CL = '#E8F3EE';
const DAYS = Array.from({ length: 35 }, (_, i) => i - 3); // grade de novembro (começa numa quarta)
const OPEN = [0, 5, 6]; // domingo, sexta e sábado
const BUSY = [7, 14, 15, 29];
const PICK = 22;
const STEP_LABEL = ['Data', 'Valor', 'Contrato', 'Pix'];

function Screen({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="px-3.5">
        <p className="text-[14px] font-extrabold leading-tight" style={{ color: '#101828' }}>Escolha a data da sua festa</p>
        <div className="mt-2.5 flex items-center gap-2 rounded-2xl p-2.5" style={{ background: CL }}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white" style={{ background: C }}><Sparkles size={14} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[9.5px] font-bold uppercase tracking-wide" style={{ color: C }}>Próxima data livre</span>
            <span className="block text-[12px] font-extrabold" style={{ color: '#101828' }}>Sábado, 22 de novembro</span>
          </span>
          <span className="rounded-full px-2.5 py-1 text-[10.5px] font-bold text-white" style={{ background: C }}>Quero</span>
        </div>
        <div className="mt-2.5 flex gap-1.5">
          {[['Nov', '6 livres', true], ['Dez', '4 livres', false], ['Jan', '9 livres', false]].map(([m, n, on]) => (
            <span key={m as string} className="flex-1 rounded-xl px-2 py-1.5 text-center" style={{ background: on ? '#101828' : '#F2F4F7', color: on ? '#fff' : '#475467' }}>
              <span className="block text-[10.5px] font-extrabold">{m}</span><span className="block text-[8.5px] opacity-80">{n}</span>
            </span>
          ))}
        </div>
        <div className="mt-2.5 grid grid-cols-7 gap-1 text-center text-[8.5px] font-semibold" style={{ color: '#98A2B3' }}>
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {DAYS.map((d, i) => {
            const valid = d >= 1 && d <= 30;
            const open = OPEN.includes(i % 7);
            const busy = BUSY.includes(d);
            const pick = d === PICK;
            return (
              <motion.span key={i} animate={pick ? { scale: [1, 1.15, 1] } : {}} transition={{ delay: 0.6, duration: 0.5 }}
                className="flex h-[26px] items-center justify-center rounded-lg text-[10.5px] font-bold"
                style={!valid ? { opacity: 0 } : pick ? { background: C, color: '#fff', boxShadow: `0 6px 14px -6px ${C}` }
                  : busy ? { background: '#F2F4F7', color: '#D0D5DD', textDecoration: 'line-through' }
                  : open ? { background: CL, color: C } : { color: '#D0D5DD' }}>
                {valid ? d : ''}
              </motion.span>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-3 text-[9px]" style={{ color: '#667085' }}>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: CL, border: `1px solid ${C}55` }} />Livre</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: '#F2F4F7' }} />Reservado</span>
          <span className="ml-auto font-semibold" style={{ color: '#B42318' }}>Restam 6 datas</span>
        </div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="px-3.5">
        <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C }}>Passo 2 de 4</p>
        <p className="text-[14px] font-extrabold leading-tight" style={{ color: '#101828' }}>O valor da sua data</p>
        <div className="mt-2.5 rounded-2xl p-3 text-white" style={{ background: `linear-gradient(140deg, ${C}, #1F5E43)` }}>
          <p className="text-[10px] opacity-80">Sábado, 22/11 · 12h às 22h</p>
          <p className="mt-0.5 text-[24px] font-extrabold leading-none tracking-tight">R$ 2.400</p>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px]">
            <span className="rounded-xl bg-white/15 px-2 py-1.5"><span className="block opacity-75">Sinal hoje</span><b className="text-[12px]">R$ 720</b></span>
            <span className="rounded-xl bg-white/15 px-2 py-1.5"><span className="block opacity-75">Restante</span><b className="text-[12px]">R$ 1.680</b></span>
          </div>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {[{ i: CalendarDays, t: 'Reservar esta data', d: 'Contrato e Pix pelo celular', on: true }, { i: MapPin, t: 'Agendar uma visita', d: 'Conhecer antes de fechar' }].map((r) => (
            <div key={r.t} className="flex items-center gap-2 rounded-xl p-2" style={{ border: `1.5px solid ${r.on ? C : '#EAECF0'}`, background: r.on ? CL : '#fff' }}>
              <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: r.on ? C : '#F2F4F7', color: r.on ? '#fff' : '#475467' }}><r.i size={13} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[11px] font-extrabold" style={{ color: '#101828' }}>{r.t}</span><span className="block text-[9px]" style={{ color: '#667085' }}>{r.d}</span></span>
              <ChevronRight size={13} style={{ color: '#98A2B3' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="px-3.5">
        <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C }}>Passo 3 de 4</p>
        <p className="text-[14px] font-extrabold leading-tight" style={{ color: '#101828' }}>Contrato da reserva</p>
        <div className="mt-2 space-y-1.5 rounded-xl p-3" style={{ background: '#F9FAFB' }}>
          {[92, 100, 84, 96, 70, 88].map((w, i) => <div key={i} className="h-1.5 rounded-full" style={{ width: `${w}%`, background: '#E4E7EC' }} />)}
        </div>
        <p className="mt-2.5 text-[10.5px] font-semibold" style={{ color: '#344054' }}>Assine com o dedo:</p>
        <div className="relative mt-1 h-16 rounded-xl" style={{ background: '#FFFFFF', border: `1.5px dashed ${C}66` }}>
          <svg viewBox="0 0 200 60" className="absolute inset-0 h-full w-full">
            <motion.path d="M14 40 C 30 10, 42 52, 58 30 S 84 18, 92 36 S 120 52, 132 24 S 160 30, 186 22" fill="none" stroke="#101828" strokeWidth="2.4" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeInOut', delay: 0.3 }} />
          </svg>
        </div>
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }}
                    className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11.5px] font-bold" style={{ background: CL, color: C }}>
          <Check size={13} /> Contrato assinado
        </motion.div>
      </div>
    );
  }
  return (
    <div className="px-3.5 text-center">
      <p className="text-left text-[10px] font-bold uppercase tracking-wide" style={{ color: C }}>Passo 4 de 4</p>
      <p className="text-left text-[14px] font-extrabold leading-tight" style={{ color: '#101828' }}>Pague o sinal no Pix</p>
      <p className="text-left text-[10.5px]" style={{ color: '#667085' }}>R$ 720,00 · direto para o espaço</p>
      <div className="mx-auto mt-3 grid h-[104px] w-[104px] grid-cols-8 gap-[2px] rounded-xl bg-white p-2" style={{ border: '1px solid #EAECF0' }}>
        {Array.from({ length: 64 }, (_, i) => <span key={i} className="rounded-[1px]" style={{ background: (i * 7 + (i % 5) * 3) % 3 === 0 || [0, 1, 8, 9, 6, 7, 14, 15, 48, 49, 56, 57].includes(i) ? '#101828' : 'transparent' }} />)}
      </div>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1, type: 'spring', stiffness: 300, damping: 18 }}
                  className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold" style={{ background: '#ECFDF3', color: '#027A48' }}>
        <Check size={13} /> Pago · data reservada!
      </motion.div>
    </div>
  );
}

export default function PhoneMock({ step, className = '' }: { step: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`relative mx-auto w-[260px] ${className}`} aria-hidden="true">
      <div className="rounded-[42px] p-[10px]" style={{ background: 'linear-gradient(160deg, #2A2A35, #0F0F14)', boxShadow: '0 40px 80px -30px rgba(30,27,75,0.55), inset 0 0 0 1.5px rgba(255,255,255,0.08)' }}>
        <div className="relative h-[520px] overflow-hidden rounded-[33px] bg-white">
          <div className="absolute left-1/2 top-2 z-10 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-black" />
          {/* topo do site do espaço: logo, nome e "Mensagem" */}
          <div className="flex items-center gap-2 px-3.5 pb-2.5 pt-10" style={{ borderBottom: '1px solid #F2F4F7' }}>
            <span className="grid h-8 w-8 place-items-center rounded-full text-[11px] font-extrabold text-white" style={{ background: C }}>EJ</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-extrabold" style={{ color: '#101828' }}>Espaço Jardim</span>
              <span className="block text-[9px]" style={{ color: '#667085' }}>Exemplo de site de reservas</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9.5px] font-bold text-white" style={{ background: '#16A34A' }}><MessageCircle size={10} /> Mensagem</span>
          </div>
          <div className="flex gap-1 px-3.5 pt-2">
            {STEP_LABEL.map((l, i) => (
              <span key={l} className="flex-1">
                <span className="block h-1 rounded-full transition-colors duration-500" style={{ background: i <= step ? C : '#EAECF0' }} />
                <span className="mt-0.5 block text-[8px] font-bold" style={{ color: i === step ? C : '#98A2B3' }}>{l}</span>
              </span>
            ))}
          </div>
          <div className="pt-2.5">
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -20 }} transition={{ duration: 0.3 }}>
                <Screen step={step} />
              </motion.div>
            </AnimatePresence>
          </div>
          {/* barra fixa embaixo (voltar · resumo · continuar) */}
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 border-t bg-white px-3 pb-5 pt-2.5" style={{ borderColor: '#F2F4F7' }}>
            <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: '#F2F4F7', color: '#475467' }}><ChevronLeft size={14} /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[9px]" style={{ color: '#667085' }}>{step === 0 ? 'Toque numa data livre' : 'Sáb, 22/11'}</span>
              <span className="block text-[11.5px] font-extrabold" style={{ color: '#101828' }}>{step === 0 ? 'A partir de R$ 1.800' : 'R$ 2.400 · sinal R$ 720'}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-[10.5px] font-bold text-white" style={{ background: step === 3 ? '#16A34A' : C }}>
              {step === 3 ? <><QrCode size={11} /> Pix</> : <>Continuar <ChevronRight size={11} /></>}
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-1.5 flex justify-center"><span className="h-1 w-20 rounded-full bg-black/80" /></div>
        </div>
      </div>
    </div>
  );
}
