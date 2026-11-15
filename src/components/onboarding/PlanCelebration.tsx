import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Award, Check } from 'lucide-react';
import { ConfettiBurst } from '@/components/billing/PricingTable';
import { PLAN_BADGE, unlocksBetween } from '@/lib/onboarding';
import type { PlanKey } from '@/lib/plans';

/** Tela de conquista: plano ativado ou subiu de plano. Mostra o que foi liberado. */
export function PlanCelebration({ from, to, slug, onClose }: { from: string | null; to: PlanKey; slug?: string; onClose: () => void }) {
  const navigate = useNavigate();
  const [fire, setFire] = useState(0);
  const badge = PLAN_BADGE[to];
  const items = unlocksBetween(from, to);
  const upgrade = !!from;

  useEffect(() => { const id = window.setTimeout(() => setFire(1), 350); return () => window.clearTimeout(id); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const go = (to: string) => { onClose(); navigate(slug ? `/${slug}${to}` : to); };

  return (
    <motion.div className="fixed inset-0 z-[85] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Plano ${badge.label} liberado`}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-[#0B0A1F]/55 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ y: 40, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white p-6 pb-[calc(env(safe-area-inset-bottom)+24px)] shadow-2xl dark:bg-[#15142B] sm:rounded-[28px] sm:p-8">
        <ConfettiBurst fire={fire} count={70} spread={700} />
        <div className="flex flex-col items-center text-center">
          <motion.div initial={{ rotate: -20, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12, delay: 0.15 }}
                      className="relative flex h-24 w-24 items-center justify-center rounded-[30px] text-white"
                      style={{ background: `linear-gradient(135deg, ${badge.from}, ${badge.to})`, boxShadow: `0 24px 40px -18px ${badge.to}` }}>
            <Award size={44} strokeWidth={1.8} />
            <span className="absolute -bottom-2 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider shadow" style={{ color: badge.to }}>{badge.label}</span>
          </motion.div>
          <p className="mt-6 text-[12.5px] font-extrabold uppercase tracking-[0.16em]" style={{ color: badge.to }}>Conquista desbloqueada</p>
          <h2 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--fc-text-900)' }}>
            {upgrade ? `Bem-vindo ao ${badge.label}!` : `Plano ${badge.label} ativado!`}
          </h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>{upgrade ? 'Isto acabou de ser liberado para você:' : 'Obrigado pela confiança. Está tudo liberado:'}</p>
        </div>
        <ul className="mt-6 space-y-2">
          {items.map((it, i) => (
            <motion.li key={it.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.07 }}
                       className="flex items-center gap-3 rounded-2xl p-3" style={{ background: 'rgba(91,80,240,0.05)' }}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(18,183,106,0.14)', color: '#12B76A' }}><Check size={16} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{it.title}</span>
                <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{it.text}</span>
              </span>
              <button type="button" onClick={() => go(it.to)} className="shrink-0 rounded-lg px-2.5 py-1.5 text-[12.5px] font-bold hover:bg-white" style={{ color: '#5B50F0' }}>Ver agora</button>
            </motion.li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-extrabold text-white"
                style={{ background: `linear-gradient(135deg, ${badge.from}, ${badge.to})` }}>
          Continuar <ArrowRight size={17} />
        </button>
      </motion.div>
    </motion.div>
  );
}
