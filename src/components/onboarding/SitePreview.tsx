import { motion } from 'framer-motion';
import { Users, Clock, CalendarDays, MapPin } from 'lucide-react';
import { DAY_PRICE_LABELS, formatBRL, formatEventDays, type DayPrices } from '@/lib/publicSite';

export interface PreviewData {
  name: string;
  logoUrl?: string | null;
  color: string;
  slogan?: string;
  city?: string;
  capacity?: number | null;
  days: number[];
  hours?: string;
  prices: DayPrices;
  pix?: boolean;
  card?: boolean;
  cash?: boolean;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'FC';
}

/** Prévia ao vivo do site de reservas do espaço (muda conforme o dono preenche). */
export default function SitePreview({ data, highlight }: { data: PreviewData; highlight?: 'brand' | 'space' | 'prices' | 'payments' }) {
  const ring = (k: string) => (highlight === k ? { boxShadow: `0 0 0 2px ${data.color}`, borderRadius: 14 } : {});
  const filled = DAY_PRICE_LABELS.filter(({ key }) => data.prices[key]);
  return (
    <div className="relative mx-auto w-[248px]" aria-label="Prévia do seu site de reservas">
      <div className="rounded-[40px] p-[9px]" style={{ background: 'linear-gradient(160deg, #2A2A35, #0F0F14)', boxShadow: '0 30px 60px -30px rgba(30,27,75,0.55)' }}>
        <div className="relative h-[500px] overflow-hidden rounded-[32px] bg-[#FAFAF9]">
          <div className="absolute left-1/2 top-2 z-10 h-[20px] w-[80px] -translate-x-1/2 rounded-full bg-black" />
          <motion.div layout className="px-4 pb-4 pt-10 transition-colors duration-500" style={{ background: `linear-gradient(135deg, ${data.color}, ${data.color}CC)`, ...ring('brand') }}>
            <div className="flex items-center gap-2.5">
              {data.logoUrl
                ? <img src={data.logoUrl} alt="" className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
                : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-[14px] font-extrabold text-white">{initials(data.name)}</span>}
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-extrabold text-white">{data.name || 'Seu espaço'}</span>
                <span className="block truncate text-[10px] text-white/80">{data.slogan || 'Reserve a data da sua festa'}</span>
              </span>
            </div>
          </motion.div>

          <div className="space-y-2.5 p-3">
            <div className="rounded-2xl bg-white p-3" style={{ border: '1px solid #F0EEEC', ...ring('space') }}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">Sobre o espaço</p>
              <div className="mt-1.5 space-y-1 text-[11px] text-stone-600">
                <p className="flex items-center gap-1.5"><CalendarDays size={12} style={{ color: data.color }} /> Festas: {formatEventDays(data.days)}</p>
                {data.hours && <p className="flex items-center gap-1.5"><Clock size={12} style={{ color: data.color }} /> {data.hours}</p>}
                {data.capacity ? <p className="flex items-center gap-1.5"><Users size={12} style={{ color: data.color }} /> Até {data.capacity} pessoas</p> : null}
                {data.city && <p className="flex items-center gap-1.5"><MapPin size={12} style={{ color: data.color }} /> {data.city}</p>}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-3" style={{ border: '1px solid #F0EEEC', ...ring('prices') }}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">Valores da diária</p>
              {filled.length ? (
                <div className="mt-1.5 space-y-1">
                  {filled.map(({ key, label }) => (
                    <div key={key} className="flex justify-between text-[11px]"><span className="text-stone-600">{label}</span><b style={{ color: data.color }}>{formatBRL(data.prices[key] as number)}</b></div>
                  ))}
                </div>
              ) : <p className="mt-1.5 text-[11px] text-stone-400">Os valores aparecem aqui.</p>}
            </div>

            <div className="rounded-2xl bg-white p-3" style={{ border: '1px solid #F0EEEC', ...ring('payments') }}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">Formas de pagamento</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {data.pix && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${data.color}14`, color: data.color }}>Pix</span>}
                {data.card && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${data.color}14`, color: data.color }}>Cartão</span>}
                {data.cash && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${data.color}14`, color: data.color }}>Dinheiro</span>}
                {!data.pix && !data.card && !data.cash && <span className="text-[11px] text-stone-400">Escolha como quer receber.</span>}
              </div>
            </div>

            <div className="rounded-xl py-2.5 text-center text-[12px] font-bold text-white transition-colors duration-500" style={{ background: data.color }}>Ver datas livres</div>
          </div>
          <div className="absolute inset-x-0 bottom-2 flex justify-center"><span className="h-1 w-24 rounded-full bg-black/80" /></div>
        </div>
      </div>
    </div>
  );
}
