import { useEffect, useState } from 'react';
import { Bell, BellOff, Moon, Send, Smartphone, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useTenant } from '@/contexts/TenantContext';
import { useNotificationPermission } from '@/hooks/useContractNotifications';
import { useInstallApp } from '@/components/pwa/InstallAppPrompt';

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

/** Configurações → Notificações: este aparelho, ligar/desligar por empresa e horário de silêncio. */
export default function NotificationSettings({ showToast }: { showToast: (msg: string, type?: 'success' | 'error') => void }) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const { permission, isSubscribed, busy, support, subscribeToPush, unsubscribeFromPush, sendTest } = useNotificationPermission();
  const { canInstall, install } = useInstallApp();
  const [enabled, setEnabled] = useState(true);
  const [quiet, setQuiet] = useState(false);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!user || !tenant) return;
    (supabase as any).from('notification_preferences').select('*')
      .eq('user_id', user.id).eq('tenant_id', tenant.id).maybeSingle()
      .then(({ data }: { data: any }) => {
        if (data) {
          setEnabled(data.enabled !== false);
          setQuiet(!!data.quiet_start && !!data.quiet_end);
          if (data.quiet_start) setQuietStart(data.quiet_start.slice(0, 5));
          if (data.quiet_end) setQuietEnd(data.quiet_end.slice(0, 5));
        }
        setLoaded(true);
      });
  }, [user?.id, tenant?.id]);

  const save = async (next?: Partial<{ enabled: boolean; quiet: boolean; quietStart: string; quietEnd: string }>) => {
    if (!user || !tenant) return;
    const v = { enabled, quiet, quietStart, quietEnd, ...next };
    setSaving(true);
    const { error } = await (supabase as any).from('notification_preferences').upsert({
      user_id: user.id,
      tenant_id: tenant.id,
      enabled: v.enabled,
      quiet_start: v.quiet ? v.quietStart : null,
      quiet_end: v.quiet ? v.quietEnd : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,tenant_id' });
    setSaving(false);
    if (error) showToast('Não foi possível salvar. Tente de novo.', 'error');
    else showToast('Preferências de notificação salvas!');
  };

  const onTest = async () => {
    setTesting(true);
    const ok = await sendTest();
    setTesting(false);
    showToast(ok ? 'Enviamos uma notificação de teste para este aparelho.' : 'Não chegou: ligue as notificações neste aparelho primeiro.', ok ? 'success' : 'error');
  };

  const card = 'bg-white rounded-2xl border p-5';
  const border = { borderColor: '#EAECF0' };

  const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
            className="relative h-7 w-12 shrink-0 rounded-full transition-colors" style={{ background: on ? '#5B50F0' : '#D0D5DD' }}>
      <span className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: on ? 26 : 4 }} />
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Este aparelho */}
      <div className={card} style={border}>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}>
            <Smartphone size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold" style={{ color: '#0F1117' }}>Este aparelho</p>
            <p className="text-[13px] mt-0.5" style={{ color: '#667085' }}>
              Receba avisos de visitas agendadas, contratos assinados e pagamentos, mesmo com o app fechado.
            </p>

            <div className="mt-4">
              {support === 'ios-needs-install' ? (
                <div className="rounded-xl p-3.5 text-[13px] flex gap-2.5" style={{ background: '#FFFAEB', color: '#93370D' }}>
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>No iPhone, as notificações funcionam depois de <b>instalar o app</b>: toque em <b>Compartilhar</b> no Safari e depois em <b>Adicionar à Tela de Início</b>. Abra pelo ícone e volte aqui.</span>
                </div>
              ) : support === 'unsupported' ? (
                <div className="rounded-xl p-3.5 text-[13px]" style={{ background: '#F2F4F7', color: '#475467' }}>
                  Este navegador não aceita notificações. Use o Chrome, o Edge ou instale o app.
                </div>
              ) : permission === 'denied' ? (
                <div className="rounded-xl p-3.5 text-[13px] flex gap-2.5" style={{ background: '#FFF1F3', color: '#C01048' }}>
                  <BellOff size={16} className="shrink-0 mt-0.5" />
                  <span>As notificações estão <b>bloqueadas</b> neste aparelho. Libere nas configurações do navegador (ícone de cadeado ao lado do endereço) e recarregue a página.</span>
                </div>
              ) : isSubscribed ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-bold" style={{ background: '#ECFDF3', color: '#027A48' }}>
                    <CheckCircle2 size={14} /> Ligadas neste aparelho
                  </span>
                  <button type="button" onClick={onTest} disabled={testing}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold border hover:bg-gray-50 disabled:opacity-50" style={border}>
                    {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Enviar teste
                  </button>
                  <button type="button" onClick={async () => { await unsubscribeFromPush(); showToast('Notificações desligadas neste aparelho.'); }} disabled={busy}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-gray-50" style={{ color: '#667085' }}>
                    <BellOff size={14} /> Desligar aqui
                  </button>
                </div>
              ) : (
                <button type="button" onClick={async () => { const ok = await subscribeToPush(); showToast(ok ? 'Notificações ligadas!' : 'Não foi possível ligar. Verifique a permissão do navegador.', ok ? 'success' : 'error'); }}
                        disabled={busy}
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                        style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Bell size={15} />} Ligar notificações neste aparelho
                </button>
              )}
            </div>

            {canInstall && (
              <button type="button" onClick={() => install()} className="mt-3 text-[13px] font-semibold" style={{ color: '#5B50F0' }}>
                Instalar o FestCore como app neste aparelho →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Preferências desta empresa */}
      <div className={card} style={border}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold" style={{ color: '#0F1117' }}>Receber avisos de {tenant?.name}</p>
            <p className="text-[13px] mt-0.5" style={{ color: '#667085' }}>Vale para todos os seus aparelhos.</p>
          </div>
          <Toggle on={enabled} label="Receber avisos desta empresa" onChange={(v) => { setEnabled(v); save({ enabled: v }); }} />
        </div>

        <div className="my-5 h-px" style={{ background: '#EAECF0' }} />

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Moon size={18} className="mt-0.5 shrink-0" style={{ color: '#667085' }} />
            <div>
              <p className="text-sm font-bold" style={{ color: '#0F1117' }}>Horário de silêncio</p>
              <p className="text-[13px] mt-0.5" style={{ color: '#667085' }}>Nesse período os avisos não tocam no celular. Eles continuam no sininho do sistema.</p>
            </div>
          </div>
          <Toggle on={quiet} label="Ativar horário de silêncio" onChange={(v) => { setQuiet(v); save({ quiet: v }); }} />
        </div>

        {quiet && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm" style={{ color: '#344054' }}>
            <span>Das</span>
            <select value={quietStart} onChange={(e) => { setQuietStart(e.target.value); save({ quietStart: e.target.value }); }}
                    className="border rounded-xl px-3 py-2 font-semibold" style={border}>
              {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <span>às</span>
            <select value={quietEnd} onChange={(e) => { setQuietEnd(e.target.value); save({ quietEnd: e.target.value }); }}
                    className="border rounded-xl px-3 py-2 font-semibold" style={border}>
              {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            {(saving || !loaded) && <Loader2 size={14} className="animate-spin text-gray-400" />}
          </div>
        )}
      </div>
    </div>
  );
}
