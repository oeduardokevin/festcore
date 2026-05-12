import { Calendar, CheckCircle2, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

export function OnboardingStepGoogleCalendar({ onComplete }: { onComplete: () => void }) {
  const { tenant } = useTenant();
  const connected = tenant?.google_calendar_enabled;
  const settingsUrl = tenant?.slug
    ? `${window.location.origin}/${tenant.slug}/settings?tab=integrations`
    : `${window.location.origin}/auth`;

  const handleConnect = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes: 'https://www.googleapis.com/auth/calendar',
        redirectTo: settingsUrl,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 p-5 rounded-2xl border"
           style={{ background: connected ? '#ECFDF3' : 'white', borderColor: connected ? '#ABEFC6' : '#EAECF0' }}>
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
             style={{ background: connected ? '#DCFCE7' : '#EFF8FF' }}>
          <Calendar size={28} color={connected ? '#16A34A' : '#2E90FA'} />
        </div>
        <div>
          <p className="font-bold" style={{ color: '#0F1117' }}>Google Agenda</p>
          <p className="text-sm mt-0.5" style={{ color: '#667085' }}>
            {connected ? '✓ Conectado com sucesso!' : 'Sincronize eventos automaticamente com seu calendário'}
          </p>
        </div>
        {connected && <CheckCircle2 size={24} color="#16A34A" className="ml-auto" />}
      </div>

      {!connected && (
        <div className="space-y-3 p-4 rounded-2xl" style={{ background: '#F7F8FA' }}>
          <p className="text-sm font-semibold" style={{ color: '#344054' }}>Como funciona:</p>
          {[
            'Clique em "Conectar com Google" abaixo',
            'Faça login com sua conta Google',
            'Autorize o FestCore a acessar sua agenda',
            'Novos eventos criados no CRM aparecerão automaticamente no Google Agenda',
          ].map((step, i) => (
            <div key={i} className="flex items-center gap-3 text-sm" style={{ color: '#667085' }}>
              <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                    style={{ background: '#EEF0FD', color: '#5B50F0' }}>{i + 1}</span>
              {step}
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <button onClick={onComplete}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border"
                style={{ borderColor: '#EAECF0', color: '#667085' }}>
          {connected ? 'Continuar →' : 'Fazer depois'}
        </button>
        {!connected && (
          <button onClick={handleConnect}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all hover:opacity-90"
                  style={{ background: '#2E90FA' }}>
            <ExternalLink size={15} /> Conectar com Google
          </button>
        )}
      </div>
    </div>
  );
}
