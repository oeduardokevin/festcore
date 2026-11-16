-- FestCore — assinatura paga com Pix (Stripe, pagamento avulso mês a mês)
-- billing_method: 'card' (assinatura com renovação automática) ou 'pix' (paga cada período com Pix)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS billing_method text,
  ADD COLUMN IF NOT EXISTS stripe_first_payment_intent text;
