import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { CheckCircle2, Zap, ArrowRight, Star } from 'lucide-react';
import { FestCoreLogo } from '@/components/ui/fc-components';

export default function Plans() {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (supabase as any)
      .from('plans')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }: { data: any[] | null }) => {
        if (data) setPlans(data);
        setLoading(false);
      });
  }, []);

  return (
    <div className="min-h-screen" style={{ background: '#F7F8FA' }}>
      {/* Header */}
      <div className="bg-white border-b" style={{ borderColor: '#EAECF0' }}>
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <FestCoreLogo />
          <a
            href="/auth"
            className="text-sm font-semibold transition-colors"
            style={{ color: '#5B50F0' }}
          >
            Já tenho conta →
          </a>
        </div>
      </div>

      {/* Hero */}
      <div className="text-center py-14 px-6">
        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold mb-5"
          style={{ background: '#EEF0FD', color: '#5B50F0' }}
        >
          <Zap size={13} /> Planos e Preços
        </div>
        <h1
          className="text-4xl font-extrabold mb-3 max-w-lg mx-auto"
          style={{ color: '#0F1117', letterSpacing: '-0.8px', lineHeight: 1.15 }}
        >
          Escolha o plano ideal para seu espaço
        </h1>
        <p className="text-base max-w-md mx-auto" style={{ color: '#667085' }}>
          Comece grátis e escale conforme seu negócio cresce.
          Cancele quando quiser.
        </p>
      </div>

      {/* Cards de planos */}
      {loading ? (
        <div className="flex justify-center pb-20">
          <div
            className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
            style={{ borderColor: '#5B50F0', borderTopColor: 'transparent' }}
          />
        </div>
      ) : (
        <div className="max-w-5xl mx-auto px-6 pb-20">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {plans.map(plan => {
              const isPopular = plan.name === 'pro';
              const isFree    = plan.price_monthly === 0;
              const features  = plan.features as string[] ?? [];

              return (
                <div
                  key={plan.id}
                  className="relative bg-white rounded-3xl border flex flex-col overflow-hidden transition-transform hover:-translate-y-1"
                  style={{
                    borderColor:  isPopular ? plan.color : '#EAECF0',
                    borderWidth:  isPopular ? 2 : 1,
                    boxShadow:    isPopular
                      ? `0 8px 32px ${plan.color}25`
                      : '0 2px 8px rgba(0,0,0,0.05)',
                  }}
                >
                  {/* Badge popular */}
                  {isPopular && (
                    <div
                      className="absolute top-0 left-0 right-0 py-1.5 text-center text-xs font-bold text-white"
                      style={{ background: plan.color }}
                    >
                      ⭐ Mais popular
                    </div>
                  )}

                  <div className={`p-6 flex flex-col flex-1 ${isPopular ? 'pt-10' : ''}`}>
                    {/* Header do plano */}
                    <div className="mb-5">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                        style={{ background: `${plan.color ?? '#5B50F0'}18` }}
                      >
                        <Star size={20} color={plan.color ?? '#5B50F0'} />
                      </div>
                      <h3
                        className="text-lg font-extrabold mb-0.5"
                        style={{ color: '#0F1117' }}
                      >
                        {plan.display_name}
                      </h3>
                      <p className="text-xs" style={{ color: '#98A2B3' }}>
                        {plan.description}
                      </p>
                    </div>

                    {/* Preço */}
                    <div className="mb-5">
                      {isFree ? (
                        <p
                          className="text-3xl font-extrabold"
                          style={{ color: '#0F1117', letterSpacing: '-0.5px' }}
                        >
                          Grátis
                        </p>
                      ) : (
                        <div className="flex items-end gap-1">
                          <span
                            className="text-xs font-semibold mt-1"
                            style={{ color: '#98A2B3' }}
                          >
                            R$
                          </span>
                          <span
                            className="text-3xl font-extrabold"
                            style={{ color: '#0F1117', letterSpacing: '-0.5px' }}
                          >
                            {plan.price_monthly.toLocaleString('pt-BR')}
                          </span>
                          <span
                            className="text-xs font-medium mb-1"
                            style={{ color: '#98A2B3' }}
                          >
                            /mês
                          </span>
                        </div>
                      )}
                      <p className="text-xs mt-1" style={{ color: '#98A2B3' }}>
                        {plan.max_users_count === 999
                          ? 'Usuários ilimitados'
                          : `Até ${plan.max_users_count} usuário${plan.max_users_count > 1 ? 's' : ''}`
                        }
                      </p>
                    </div>

                    {/* Features */}
                    <div className="space-y-2 flex-1 mb-6">
                      {features.map((f: string) => (
                        <div key={f} className="flex items-center gap-2 text-sm">
                          <CheckCircle2
                            size={14}
                            color={plan.color ?? '#5B50F0'}
                            className="flex-shrink-0"
                          />
                          <span style={{ color: '#344054' }}>{f}</span>
                        </div>
                      ))}
                    </div>

                    {/* CTA */}
                    <a
                      href={isFree ? '/cadastro' : `/cadastro?plano=${plan.name}`}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold transition-all hover:opacity-90"
                      style={{
                        background: isPopular
                          ? `linear-gradient(135deg, ${plan.color}, #9333EA)`
                          : isFree
                            ? '#F7F8FA'
                            : `${plan.color}18`,
                        color: isPopular
                          ? 'white'
                          : isFree
                            ? '#344054'
                            : plan.color,
                      }}
                    >
                      {isFree ? 'Começar grátis' : 'Assinar agora'}
                      <ArrowRight size={15} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Nota de rodapé */}
          <p className="text-center text-sm mt-8" style={{ color: '#98A2B3' }}>
            Todos os planos incluem 7 dias de trial gratuito com acesso completo.
            Não é necessário cartão de crédito para começar.
          </p>
        </div>
      )}
    </div>
  );
}
