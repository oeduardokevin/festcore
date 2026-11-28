import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type Cycle, type PlanInfo } from '@/lib/plans';
import { ComparisonTable, CycleToggle, Guarantees, PlanCards, PricingFAQ, type PlanAction } from '@/components/billing/PricingTable';

/** Página pública de planos (/planos). Quem já tem conta assina pelas Configurações → Plano. */
export default function Plans() {
  const navigate = useNavigate();
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [slug, setSlug] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Planos e preços — FestCore';
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      const s = localStorage.getItem('tenant_slug');
      if (s && s !== 'null' && s !== 'undefined') setSlug(s);
    });
  }, []);

  const actionFor = (p: PlanInfo): PlanAction => slug
    ? { label: `Assinar ${p.name}`, variant: p.recommended ? 'primary' : 'outline', onClick: () => navigate(`/${slug}/settings?tab=plan`) }
    : { label: 'Começar teste grátis', variant: p.recommended ? 'primary' : 'outline', onClick: () => navigate(`/cadastro?plano=${p.key}&ciclo=${cycle}`) };

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden" style={{ background: 'var(--fc-bg)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>
      <div className="relative z-10">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5 sm:px-6">
          <Link to={slug ? `/${slug}/dashboard` : '/'} className="flex items-center gap-2">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>FestCore</span>
          </Link>
          {slug ? (
            <Link to={`/${slug}/dashboard`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>
              <ArrowLeft size={16} /> Voltar ao painel
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/auth" className="rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-700)' }}>Entrar</Link>
              <Link to="/cadastro" className="rounded-xl px-4 py-2 text-[14px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Teste grátis</Link>
            </div>
          )}
        </header>

        <main className="mx-auto max-w-6xl px-5 pb-20 sm:px-6">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-12 max-w-2xl text-center">
            <h1 className="text-[34px] font-extrabold leading-tight tracking-tight sm:text-[44px]" style={{ color: 'var(--fc-text-900)' }}>
              Planos simples, sem surpresa
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
              Todos os planos têm site de reservas, contrato digital e Pix. Teste grátis por 14 dias, sem cartão de crédito.
            </p>
          </motion.div>
          <div className="mb-10 mt-8 flex justify-center"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
          <PlanCards cycle={cycle} actionFor={actionFor} />
          <div className="mt-12 space-y-8">
            <Guarantees />
            <ComparisonTable />
            <section>
              <h2 className="mb-4 text-center text-[24px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Perguntas frequentes</h2>
              <div className="mx-auto max-w-3xl"><PricingFAQ /></div>
            </section>
          </div>
        </main>

        <footer className="pb-10 text-center text-[12px]" style={{ color: 'var(--fc-text-300)' }}>
          <Link to="/termos" className="hover:underline">Termos de Uso</Link>
          <span className="mx-2">·</span>
          <Link to="/privacidade" className="hover:underline">Política de Privacidade</Link>
        </footer>
      </div>
    </div>
  );
}
