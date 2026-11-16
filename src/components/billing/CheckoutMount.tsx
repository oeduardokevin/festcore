// Só baixa a Stripe quando alguém abre um pagamento (o site e a landing ficam leves).
import { lazy, Suspense, useEffect, useState } from 'react';
import { CHECKOUT_EVENT, type CheckoutRequest } from '@/lib/checkoutEvent';

const Host = lazy(() => import('./EmbeddedCheckoutHost'));

export function CheckoutMount() {
  const [first, setFirst] = useState<CheckoutRequest | null>(null);
  useEffect(() => {
    if (first) return;
    const on = (e: Event) => setFirst((e as CustomEvent<CheckoutRequest>).detail);
    window.addEventListener(CHECKOUT_EVENT, on);
    return () => window.removeEventListener(CHECKOUT_EVENT, on);
  }, [first]);
  if (!first) return null;
  return <Suspense fallback={null}><Host initial={first} /></Suspense>;
}
