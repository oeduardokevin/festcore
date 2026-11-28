import { useEffect, useState, type ReactNode } from 'react';
import { ShieldCheck, FileText, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { LEGAL_VERSION, LEGAL_UPDATED_AT } from '@/lib/legal';

const BRAND = '#5B50F0';

/**
 * Pede o aceite dos Termos de Uso e da Política de Privacidade quando o usuário
 * logado ainda não aceitou a versão atual (contas antigas ou documentos atualizados).
 */
export default function LegalAcceptanceGate({ userId, skip, children }: { userId: string; skip?: boolean; children: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'needed' | 'ok'>(skip ? 'ok' : 'checking');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (skip) { setStatus('ok'); return; }
    let cancelled = false;
    (async () => {
      const { data, error } = await (supabase as any)
        .from('legal_acceptances')
        .select('document')
        .eq('user_id', userId)
        .eq('version', LEGAL_VERSION);
      if (cancelled) return;
      // Se a consulta falhar, não trava o uso do sistema.
      if (error) { setStatus('ok'); return; }
      const docs = new Set((data || []).map((r: any) => r.document));
      setStatus(docs.has('terms') && docs.has('privacy') ? 'ok' : 'needed');
    })();
    return () => { cancelled = true; };
  }, [userId, skip]);

  const accept = async () => {
    if (!checked || saving) return;
    setSaving(true);
    setError('');
    const { error } = await (supabase as any).rpc('accept_legal_documents', {
      p_version: LEGAL_VERSION,
      p_user_agent: navigator.userAgent,
    });
    setSaving(false);
    if (error) { setError('Não foi possível registrar o aceite. Tente de novo.'); return; }
    setStatus('ok');
  };

  if (status === 'ok') return <>{children}</>;
  if (status === 'checking') {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-gray-300" /></div>;
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10" style={{ background: `linear-gradient(180deg, ${BRAND}10, #F7F8FA 60%)` }}>
      <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-8" style={{ border: '1px solid #EAECF0', boxShadow: '0 20px 40px -12px rgba(16,24,40,0.12)' }}>
        <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: `${BRAND}14` }}>
          <ShieldCheck size={24} color={BRAND} />
        </span>
        <h1 className="mt-5 text-xl font-extrabold tracking-tight" style={{ color: '#0F1117' }}>Atualizamos nossos termos</h1>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: '#475467' }}>
          Para continuar usando o FestCore, leia e aceite os documentos abaixo. Eles explicam o teste grátis, a cobrança, o reembolso em 7 dias e como cuidamos dos seus dados.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {[
            { href: '/termos', label: 'Termos de Uso', Icon: FileText },
            { href: '/privacidade', label: 'Privacidade', Icon: ShieldCheck },
          ].map(({ href, label, Icon }) => (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer"
               className="flex items-center gap-2 rounded-xl px-3.5 py-3 text-sm font-semibold transition-colors hover:bg-gray-50"
               style={{ border: '1px solid #EAECF0', color: '#344054' }}>
              <Icon size={16} color={BRAND} /> {label}
            </a>
          ))}
        </div>

        <label className="mt-5 flex items-start gap-3 cursor-pointer select-none">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)}
                 className="mt-0.5 h-5 w-5 rounded accent-[#5B50F0] shrink-0" />
          <span className="text-sm leading-relaxed" style={{ color: '#344054' }}>
            Li e aceito os Termos de Uso e a Política de Privacidade.
          </span>
        </label>

        {error && <p className="mt-3 text-sm font-medium" style={{ color: '#C01048' }}>{error}</p>}

        <button type="button" onClick={accept} disabled={!checked || saving}
                className="mt-5 w-full h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity disabled:opacity-40"
                style={{ background: `linear-gradient(135deg, ${BRAND}, #7A5AF8)` }}>
          {saving ? <Loader2 size={16} className="animate-spin" /> : null}
          Aceitar e continuar
        </button>
        <p className="mt-4 text-center text-xs" style={{ color: '#98A2B3' }}>Versão de {LEGAL_UPDATED_AT}</p>
      </div>
    </div>
  );
}
