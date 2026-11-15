import { useState, useEffect } from 'react';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { X, Zap, ArrowRight, CheckCircle2 } from 'lucide-react';

const STORAGE_KEY = 'festcore_trial_modal_dismissed';

export function TrialExpiringModal() {
  const { tenant, plan } = useTenant();
  const { isExpiringSoon, trialDaysLeft, isTrialExpired } = usePlanFeatures();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isExpiringSoon || isTrialExpired || plan) return;

    const dismissed = localStorage.getItem(STORAGE_KEY);
    if (dismissed) {
      const dismissedDate = new Date(dismissed).toDateString();
      const today = new Date().toDateString();
      if (dismissedDate === today) return;
    }

    const timer = setTimeout(() => setVisible(true), 3000);
    return () => clearTimeout(timer);
  }, [isExpiringSoon, isTrialExpired, plan]);

  const handleDismiss = () => {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString());
    setVisible(false);
  };

  if (!visible) return null;

  const urgentColor = trialDaysLeft === 0 ? '#E11D48' : '#F79009';
  const urgentBg    = trialDaysLeft === 0 ? '#FFF1F3' : '#FFFAEB';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,17,23,0.55)', backdropFilter: 'blur(6px)' }}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl overflow-hidden"
        style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}
      >
        {/* Topo colorido */}
        <div
          className="relative px-7 pt-7 pb-5 text-center"
          style={{ background: `linear-gradient(135deg, ${urgentBg}, white)` }}
        >
          <button
            onClick={handleDismiss}
            className="absolute top-4 right-4 w-8 h-8 rounded-xl flex items-center justify-center hover:bg-black/5 transition-colors"
          >
            <X size={16} color="#98A2B3" />
          </button>

          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-4"
            style={{ background: urgentBg }}
          >
            <Zap size={30} color={urgentColor} />
          </div>

          <h2
            className="text-xl font-extrabold mb-1"
            style={{ color: '#0F1117', letterSpacing: '-0.4px' }}
          >
            {trialDaysLeft === 0
              ? 'Seu trial expira hoje!'
              : `${trialDaysLeft} dia${trialDaysLeft > 1 ? 's' : ''} para o fim do trial`
            }
          </h2>
          <p className="text-sm" style={{ color: '#667085' }}>
            Não perca acesso ao {tenant?.name ?? 'FestCore CRM'}.
            Escolha um plano agora e continue sem interrupções.
          </p>
        </div>

        {/* Planos resumidos */}
        <div className="px-7 py-5">
          <div className="grid grid-cols-3 gap-3 mb-5">
            {[
              { name: 'Essencial', price: 'R$ 89',  color: '#2563EB', note: 'Reserva online' },
              { name: 'Impulso',   price: 'R$ 129', color: '#7C3AED', note: 'Orçamentos e equipe', highlight: true },
              { name: 'Elite',     price: 'R$ 189', color: '#0F172A', note: 'Consultor com IA' },
            ].map(p => (
              <div
                key={p.name}
                className="rounded-2xl p-3 text-center border"
                style={{
                  background:  (p as any).highlight ? '#EEF0FD' : '#F7F8FA',
                  borderColor: (p as any).highlight ? '#C7D2FE' : '#EAECF0',
                  borderWidth: (p as any).highlight ? 2 : 1,
                }}
              >
                <p className="text-xs font-bold mb-1" style={{ color: p.color }}>{p.name}</p>
                <p
                  className="text-base font-extrabold leading-none"
                  style={{ color: '#0F1117' }}
                >
                  {p.price}
                </p>
                <p className="text-xs mt-1" style={{ color: '#98A2B3' }}>{p.note}</p>
              </div>
            ))}
          </div>

          {/* Garantias */}
          <div className="space-y-1.5 mb-5">
            {[
              'Seus dados permanecem salvos após a assinatura',
              'Cancele a qualquer momento',
              'Suporte em português',
            ].map(item => (
              <div key={item} className="flex items-center gap-2 text-xs" style={{ color: '#667085' }}>
                <CheckCircle2 size={13} color="#16A34A" className="flex-shrink-0" />
                {item}
              </div>
            ))}
          </div>

          {/* CTAs */}
          <div className="flex flex-col gap-2">
            <a
              href={`/${localStorage.getItem("tenant_slug") || ""}/settings?tab=plan`}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold text-white transition-all hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
              onClick={handleDismiss}
            >
              <Zap size={16} />
              Escolher meu plano agora
              <ArrowRight size={16} />
            </a>
            <button
              onClick={handleDismiss}
              className="w-full py-2.5 rounded-2xl text-sm font-medium transition-all hover:bg-gray-50"
              style={{ color: '#98A2B3' }}
            >
              Lembrar depois
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
