import { useEffect, useState } from 'react';
import { useTenant } from '@/contexts/TenantContext';
import { Lock, Zap, ArrowRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export function TrialExpiredScreen() {
  const { tenant } = useTenant();
  const [plans, setPlans] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('plans')
      .select('*')
      .eq('is_active', true)
      .order('price_monthly', { ascending: true })
      .then(({ data }) => {
        if (!cancelled) setPlans((data || []).slice(0, 3));
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 sm:p-6"
         style={{ background: 'linear-gradient(135deg, #F7F8FA 0%, #EEF0FD 100%)' }}>
      <div className="max-w-md w-full text-center">

        {/* Ícone */}
        <div className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6"
             style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 8px 32px rgba(91,80,240,0.3)' }}>
          <Lock size={36} color="white" />
        </div>

        {/* Texto */}
        <h1 className="text-2xl font-extrabold mb-2" style={{ color: '#0F1117', letterSpacing: '-0.5px' }}>
          Seu teste grátis terminou
        </h1>
        <p className="text-base mb-2" style={{ color: '#667085' }}>
          O período de avaliação gratuita de <strong>{tenant?.name}</strong> chegou ao fim.
        </p>
        <p className="text-sm mb-8" style={{ color: '#98A2B3' }}>
          Escolha um plano para continuar usando a plataforma e não perder nenhum dado.
        </p>

        {/* Cards de plano resumidos */}
        <div className="grid grid-cols-1 xs:grid-cols-3 sm:grid-cols-3 gap-3 mb-8">
          {(plans.length ? plans : [
            { id: 'essencial', name: 'essencial', display_name: 'Essencial', price_monthly: 97, color: '#2563EB', features: ['Reserva online'], max_users_count: 2 },
            { id: 'impulso', name: 'impulso', display_name: 'Impulso', price_monthly: 197, color: '#7C3AED', features: ['Marketing e relatórios'], max_users_count: 5, highlight: true },
            { id: 'elite', name: 'elite', display_name: 'Elite', price_monthly: 297, color: '#0F172A', features: ['IA e domínio próprio'], max_users_count: 15 },
          ]).map((plan: any, index: number) => (
            <div key={plan.name}
                 className="rounded-2xl p-3 border text-left"
                 style={{
                   background: index === 1 ? '#EEF0FD' : 'white',
                   borderColor: index === 1 ? '#5B50F0' : '#EAECF0',
                   borderWidth: index === 1 ? 2 : 1,
                 }}>
              <p className="text-xs font-bold mb-1" style={{ color: plan.color || '#5B50F0' }}>{plan.display_name || plan.name}</p>
              <p className="text-lg font-extrabold" style={{ color: '#0F1117' }}>
                R$ {Number(plan.price_monthly || 0).toFixed(0)}<span className="text-xs font-normal" style={{ color: '#98A2B3' }}>/mês</span>
              </p>
              <p className="text-xs mt-1" style={{ color: '#667085' }}>
                {(Array.isArray(plan.features) ? plan.features[0] : plan.features) || 'CRM'} · {plan.max_users_count === 999 ? 'usuários ilimitados' : `${plan.max_users_count || 1} usuário${Number(plan.max_users_count || 1) > 1 ? 's' : ''}`}
              </p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <a href="/planos"
           className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-white font-bold text-base transition-all hover:opacity-90"
           style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 4px 20px rgba(91,80,240,0.4)' }}>
          <Zap size={18} />
          Escolher meu plano
          <ArrowRight size={18} />
        </a>

        <p className="text-xs mt-4" style={{ color: '#98A2B3' }}>
          Seus dados estão seguros e serão mantidos após a assinatura.
        </p>
      </div>
    </div>
  );
}
