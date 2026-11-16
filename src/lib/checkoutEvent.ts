// Pede para abrir o pagamento embutido (EmbeddedCheckoutHost escuta este evento).
export interface CheckoutRequest {
  title: string;
  subtitle?: string;
  clientSecret: string;
  returnUrl: string;
}

export const CHECKOUT_EVENT = 'fc:checkout';

export function openEmbeddedCheckout(req: CheckoutRequest) {
  window.dispatchEvent(new CustomEvent<CheckoutRequest>(CHECKOUT_EVENT, { detail: req }));
}
