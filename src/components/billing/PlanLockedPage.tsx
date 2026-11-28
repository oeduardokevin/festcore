import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, ArrowRight } from 'lucide-react';
import type { NavItem } from '@/lib/navigation';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';

/** Tela que fica no lugar de uma aba que não está no plano atual (Etapa S). */
export function PlanLockedPage({ item, plan, plansHref }: { item: NavItem; plan: string; plansHref: string }) {
  const { isFree } = usePlanFeatures();
  const Icon = item.icon;
  const isSite = item.feature === 'online_booking';
  const title = isSite && isFree ? 'Seu site de reservas está fora do ar' : `${item.label} faz parte do plano ${plan}`;
  const text = isSite && isFree
    ? 'No plano Grátis o site fica desligado: os clientes veem um aviso para falar com você pelo WhatsApp. Tudo o que você montou continua guardado. Assine o Essencial ou outro plano e ele volta na hora.'
    : `${item.hint}. Suba para o plano ${plan} para liberar. Seus dados continuam todos guardados.`;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="mx-auto mt-6 max-w-lg rounded-3xl border p-7 text-center sm:mt-12 sm:p-9"
                style={{ background: 'var(--fc-surface, #fff)', borderColor: 'var(--fc-border, #E4E7EC)' }}>
      <div className="relative mx-auto h-16 w-16">
        <span className="flex h-16 w-16 items-center justify-center rounded-3xl" style={{ background: '#EEF0FD', color: '#5B50F0' }}>
          <Icon size={28} />
        </span>
        <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white" style={{ background: '#0F1117' }}>
          <Lock size={13} />
        </span>
      </div>
      <h1 className="mt-5 text-[22px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--fc-text-900)' }}>{title}</h1>
      <p className="mt-2.5 text-[14.5px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>{text}</p>
      <Link to={plansHref}
            className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-bold text-white transition hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
        {isSite && isFree ? 'Assinar e reativar o site' : `Ver o plano ${plan}`} <ArrowRight size={17} />
      </Link>
    </motion.div>
  );
}
