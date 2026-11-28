-- FestCore: cobrança dos planos pela Stripe (assinatura mensal/anual, troca de plano,
-- bloqueio ao vencer e reembolso automático em 7 dias).

-- Primeiro pagamento (para o prazo de reembolso de 7 dias)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS stripe_first_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_first_invoice_id text;

-- Configurações internas da plataforma (segredo do webhook, ids da Stripe). Só o servidor lê.
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
-- Sem políticas: ninguém pelo app lê ou grava; só funções do servidor (service role).
REVOKE ALL ON public.platform_settings FROM anon, authenticated;

-- Eventos recebidos da Stripe (evita processar o mesmo evento duas vezes; histórico para o admin)
CREATE TABLE IF NOT EXISTS public.billing_events (
  id text PRIMARY KEY,                 -- id do evento na Stripe
  type text NOT NULL,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  livemode boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  summary jsonb
);
CREATE INDEX IF NOT EXISTS billing_events_tenant_idx ON public.billing_events (tenant_id, created_at DESC);
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_events_admin ON public.billing_events;
CREATE POLICY billing_events_admin ON public.billing_events
  FOR SELECT TO authenticated USING (public.is_platform_admin());

-- Reembolsos (um por empresa)
CREATE TABLE IF NOT EXISTS public.billing_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stripe_refund_id text,
  stripe_subscription_id text,
  amount numeric(12,2),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_refunds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_refunds_read ON public.billing_refunds;
CREATE POLICY billing_refunds_read ON public.billing_refunds
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());
