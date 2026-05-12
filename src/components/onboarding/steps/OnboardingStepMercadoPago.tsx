import { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

const TUTORIAL_STEPS = [
  { title: 'Acesse sua conta Mercado Pago', desc: 'Entre em mercadopago.com.br com sua conta de negócio', link: 'https://mercadopago.com.br' },
  { title: 'Vá em "Seu negócio" → "Configurações"', desc: 'No menu lateral, clique em "Seu negócio" e depois "Configurações"', link: null },
  { title: 'Acesse "Credenciais"', desc: 'Clique em "Credenciais" e selecione o modo "Produção"', link: null },
  { title: 'Copie o Access Token e a Public Key', desc: 'Copie as duas chaves e cole nos campos abaixo', link: null },
];

export function OnboardingStepMercadoPago({ onComplete }: { onComplete: () => void }) {
  const { tenant } = useTenant();
  const [connected, setConnected] = useState(false);
  const [accessToken, setAccessToken] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const loadSettings = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from('mercado_pago_settings' as any)
        .select('access_token, public_key, is_active')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) {
        setAccessToken((data as any).access_token || '');
        setPublicKey((data as any).public_key || '');
        setConnected(Boolean((data as any).is_active));
      }
    };
    loadSettings();
  }, []);

  const handleSave = async () => {
    if (!tenant || !accessToken || !publicKey) return;
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setSaving(false);
      return;
    }

    const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mp-webhook`;
    const payload = {
      user_id: user.id,
      access_token: accessToken,
      public_key: publicKey,
      webhook_url: webhookUrl,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    const { data: existing } = await supabase
      .from('mercado_pago_settings' as any)
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('mercado_pago_settings' as any)
        .update(payload as any)
        .eq('id', (existing as any).id);
    } else {
      await supabase
        .from('mercado_pago_settings' as any)
        .insert(payload as any);
    }
    setConnected(true);
    setSaving(false);
    onComplete();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 p-4 rounded-2xl border"
           style={{ background: connected ? '#ECFDF3' : '#FFF6ED', borderColor: connected ? '#ABEFC6' : '#FDBA74' }}>
        <CreditCard size={22} color={connected ? '#16A34A' : '#EF6820'} />
        <div className="flex-1">
          <p className="font-semibold text-sm" style={{ color: '#0F1117' }}>
            {connected ? '✓ Mercado Pago conectado!' : 'Configure o Mercado Pago em 4 passos simples'}
          </p>
        </div>
        {connected && <CheckCircle2 size={20} color="#16A34A" />}
      </div>

      {!connected && (
        <>
          <div className="space-y-2">
            {TUTORIAL_STEPS.map((step, i) => (
              <div key={i}
                   onClick={() => setActiveStep(i)}
                   className="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all"
                   style={{
                     background: activeStep === i ? '#FFF6ED' : 'white',
                     borderColor: activeStep === i ? '#FDBA74' : '#EAECF0',
                   }}>
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5"
                      style={{ background: i <= activeStep ? '#EF6820' : '#F7F8FA', color: i <= activeStep ? 'white' : '#98A2B3' }}>
                  {i + 1}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold" style={{ color: '#344054' }}>{step.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: '#667085' }}>{step.desc}</p>
                </div>
                {step.link && (
                  <a href={step.link} target="_blank" rel="noopener noreferrer"
                     className="flex-shrink-0 px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1"
                     style={{ background: '#EEF0FD', color: '#5B50F0' }}
                     onClick={e => e.stopPropagation()}>
                    <ExternalLink size={11} /> Abrir
                  </a>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Access Token (Produção)
              </label>
              <input
                type="password"
                value={accessToken}
                onChange={e => setAccessToken(e.target.value)}
                placeholder="APP_USR-..."
                className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none font-mono"
                style={{ borderColor: '#EAECF0' }}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Public Key (Produção)
              </label>
              <input
                type="text"
                value={publicKey}
                onChange={e => setPublicKey(e.target.value)}
                placeholder="APP_USR-..."
                className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none font-mono"
                style={{ borderColor: '#EAECF0' }}
              />
            </div>
          </div>
        </>
      )}

      <div className="flex gap-3 pt-1">
        <button onClick={onComplete}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border"
                style={{ borderColor: '#EAECF0', color: '#667085' }}>
          {connected ? 'Continuar →' : 'Fazer depois'}
        </button>
        {!connected && (
          <button onClick={handleSave} disabled={saving || !accessToken || !publicKey}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg, #EF6820, #DC6803)' }}>
            {saving ? 'Salvando...' : '✓ Conectar Mercado Pago'}
          </button>
        )}
      </div>
    </div>
  );
}
