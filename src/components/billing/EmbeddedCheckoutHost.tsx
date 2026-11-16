// Pagamento da assinatura dentro do app (Stripe Embedded Checkout): cartão e Pix sem sair do FestCore.
// Abre por evento ('fc:checkout') disparado em billing.subscribe / billing.pix (src/lib/plans.ts).
import { useCallback, useEffect, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js/pure';
import type { Stripe } from '@stripe/stripe-js';
import { CHECKOUT_EVENT, type CheckoutRequest } from '@/lib/checkoutEvent';
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js';
import { Lock, ShieldCheck } from 'lucide-react';
import { Sheet } from '@/components/kit/Sheet';

// Chave publicável (pública por natureza; a secreta fica só no servidor)
const PK = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined)
  || 'pk_live_51TRcXfCkxMLhFLQzokAfJKkgARogNhZrLl3YgjN12Ge4vtZop9tOCLSKsNfkchqTNbSSxvfjjE1h5Fayg8qK7Cuy00byFPZya1';

let stripePromise: Promise<Stripe | null> | null = null;
const getStripe = () => (stripePromise ??= loadStripe(PK, { locale: 'pt-BR' }));

export default function EmbeddedCheckoutHost({ initial }: { initial: CheckoutRequest | null }) {
  const [req, setReq] = useState<CheckoutRequest | null>(initial);

  useEffect(() => {
    const on = (e: Event) => setReq((e as CustomEvent<CheckoutRequest>).detail);
    window.addEventListener(CHECKOUT_EVENT, on);
    return () => window.removeEventListener(CHECKOUT_EVENT, on);
  }, []);

  const close = useCallback(() => setReq(null), []);
  // Pago: volta para a tela de plano com ?checkout=success, que confere a liberação do plano
  const onComplete = useCallback(() => {
    if (req) window.location.href = req.returnUrl;
  }, [req]);

  return (
    <Sheet open={!!req} onClose={close} wide icon={<Lock size={20} />}
           title={req?.title ?? 'Pagamento'} subtitle={req?.subtitle}>
      {req && (
        <div className="px-3 pb-4 sm:px-4">
          <div className="min-h-[420px] overflow-hidden rounded-2xl bg-white">
            <EmbeddedCheckoutProvider key={req.clientSecret} stripe={getStripe()}
                                      options={{ fetchClientSecret: async () => req.clientSecret, onComplete }}>
              <EmbeddedCheckout />
            </EmbeddedCheckoutProvider>
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12px]" style={{ color: 'var(--fc-text-500)' }}>
            <ShieldCheck size={14} /> Pagamento protegido pela Stripe, sem sair do FestCore. Não guardamos dados de cartão.
          </p>
        </div>
      )}
    </Sheet>
  );
}
