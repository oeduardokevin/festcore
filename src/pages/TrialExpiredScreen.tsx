import { useTenant } from '@/contexts/TenantContext';
import { Lock, Zap, ArrowRight } from 'lucide-react';

export function TrialExpiredScreen() {
  const { tenant } = useTenant();

  return (
    <div className="min-h-screen flex items-center justify-center p-6"
         style={{ background: 'linear-gradient(135deg, #F7F8FA 0%, #EEF0FD 100%)' }}>
      <div className="max-w-md w-full text-center">

        {/* Ícone */}
        <div className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6"
             style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 8px 32px rgba(91,80,240,0.3)' }}>
          <Lock size={36} color="white" />
        </div>

        {/* Texto */}
        <h1 className="text-2xl font-extrabold mb-2" style={{ color: '#0F1117', letterSpacing: '-0.5px' }}>
          Seu trial expirou
        </h1>
        <p className="text-base mb-2" style={{ color: '#667085' }}>
          O período de avaliação gratuita de <strong>{tenant?.name}</strong> chegou ao fim.
        </p>
        <p className="text-sm mb-8" style={{ color: '#98A2B3' }}>
          Escolha um plano para continuar usando a plataforma e não perder nenhum dado.
        </p>

        {/* Cards de plano resumidos */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { name: 'Free', price: 'R$ 0', color: '#6B7280', features: '4 módulos · 1 usuário' },
            { name: 'Starter', price: 'R$ 97', color: '#5B50F0', features: '8 módulos · 2 usuários', highlight: true },
            { name: 'Pro', price: 'R$ 197', color: '#7A5AF8', features: 'Tudo · 5 usuários' },
          ].map(plan => (
            <div key={plan.name}
                 className="rounded-2xl p-3 border text-left"
                 style={{
                   background: plan.highlight ? '#EEF0FD' : 'white',
                   borderColor: plan.highlight ? '#5B50F0' : '#EAECF0',
                   borderWidth: plan.highlight ? 2 : 1,
                 }}>
              <p className="text-xs font-bold mb-1" style={{ color: plan.color }}>{plan.name}</p>
              <p className="text-lg font-extrabold" style={{ color: '#0F1117' }}>
                {plan.price}<span className="text-xs font-normal" style={{ color: '#98A2B3' }}>/mês</span>
              </p>
              <p className="text-xs mt-1" style={{ color: '#667085' }}>{plan.features}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <a href={tenant?.slug ? `/${tenant.slug}/settings?tab=plano` : "/auth"}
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
