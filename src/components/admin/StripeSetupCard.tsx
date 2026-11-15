import { useState } from 'react';
import { CreditCard, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { billing } from '@/lib/plans';

/** Admin → Configurações: cria/atualiza na Stripe os planos, o portal do cliente e o webhook. */
export default function StripeSetupCard() {
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const run = async () => {
    setState('running');
    setError('');
    try {
      setResult(await billing.setup());
      setState('done');
    } catch (e: any) {
      setError(e.message);
      setState('error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}>
          <CreditCard size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-sm" style={{ color: '#0F1117' }}>Cobrança dos planos (Stripe)</h3>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: '#667085' }}>
            Cria ou atualiza na Stripe os 3 planos (mensal e anual), o portal onde o cliente troca cartão e plano, e o aviso automático de pagamentos.
            Rode de novo sempre que mudar um preço ou trocar a chave de teste pela chave real.
          </p>
          <button type="button" onClick={run} disabled={state === 'running'}
                  className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: '#5B50F0' }}>
            {state === 'running' && <Loader2 size={15} className="animate-spin" />} Configurar na Stripe
          </button>
          {state === 'done' && result && (
            <div className="mt-3 rounded-xl p-3 text-xs space-y-1" style={{ background: '#ECFDF3', color: '#05603A' }}>
              <p className="flex items-center gap-1.5 font-bold"><CheckCircle2 size={14} /> Pronto — modo {result.mode === 'live' ? 'REAL' : 'de teste'}</p>
              {(result.plans || []).map((p: any) => <p key={p.plan}>{p.plan}: {p.monthly} · {p.yearly}</p>)}
            </div>
          )}
          {state === 'error' && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl p-3 text-xs" style={{ background: '#FEF3F2', color: '#B42318' }}>
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
