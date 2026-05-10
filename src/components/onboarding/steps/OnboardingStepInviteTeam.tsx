import { useState } from 'react';
import { UserPlus, Mail } from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';

export function OnboardingStepInviteTeam({ onComplete }: { onComplete: () => void }) {
  const { plan } = useTenant();
  const maxUsers = (plan as any)?.max_users_count ?? 1;
  const [emails, setEmails] = useState(['']);
  const [sending, setSending] = useState(false);

  const addEmail = () => {
    if (emails.length < maxUsers - 1) setEmails(prev => [...prev, '']);
  };

  const handleSend = async () => {
    setSending(true);
    // TODO: implementar convite por e-mail via Supabase Edge Function
    await new Promise(r => setTimeout(r, 1000));
    setSending(false);
    onComplete();
  };

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl" style={{ background: '#EEF0FD' }}>
        <p className="text-sm font-semibold" style={{ color: '#5B50F0' }}>
          Seu plano permite até <strong>{maxUsers} usuário{maxUsers !== 1 ? 's' : ''}</strong> (incluindo você)
        </p>
        <p className="text-xs mt-1" style={{ color: '#667085' }}>
          {maxUsers <= 1
            ? 'Faça upgrade do plano para adicionar funcionários'
            : `Você pode convidar até ${maxUsers - 1} funcionário${maxUsers - 1 !== 1 ? 's' : ''}`}
        </p>
      </div>

      <div className="space-y-3">
        {emails.map((email, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#98A2B3' }} />
              <input
                type="email"
                value={email}
                onChange={e => setEmails(prev => prev.map((v, idx) => idx === i ? e.target.value : v))}
                placeholder="email@funcionario.com"
                className="w-full border rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none"
                style={{ borderColor: '#EAECF0' }}
              />
            </div>
          </div>
        ))}
      </div>

      {emails.length < maxUsers - 1 && (
        <button onClick={addEmail}
                className="flex items-center gap-2 text-sm font-semibold transition-colors"
                style={{ color: '#5B50F0' }}>
          <UserPlus size={16} /> Adicionar outro
        </button>
      )}

      <div className="flex gap-3 pt-2">
        <button onClick={onComplete}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border transition-all"
                style={{ borderColor: '#EAECF0', color: '#667085' }}>
          Fazer depois
        </button>
        <button onClick={handleSend} disabled={sending || emails.every(e => !e)}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          {sending ? 'Enviando...' : 'Enviar convites →'}
        </button>
      </div>
    </div>
  );
}
