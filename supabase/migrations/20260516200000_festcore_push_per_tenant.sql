-- FestCore: notificações no celular separadas por empresa.
-- Cada aparelho fica ligado ao usuário E à empresa; quem participa de mais de uma
-- empresa recebe cada aviso só da empresa certa. Preferências: ligar/desligar e horário de silêncio.

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz DEFAULT now();

-- O mesmo aparelho pode estar inscrito em mais de uma empresa
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_key;
DROP INDEX IF EXISTS public.push_subscriptions_endpoint_tenant_key;
CREATE UNIQUE INDEX push_subscriptions_endpoint_tenant_key
  ON public.push_subscriptions (endpoint, tenant_id);
CREATE INDEX IF NOT EXISTS push_subscriptions_tenant_idx ON public.push_subscriptions (tenant_id);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  quiet_start time,          -- início do silêncio (ex.: 22:00); nulo = sem silêncio
  quiet_end time,            -- fim do silêncio (ex.: 07:00)
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tenant_id)
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_preferences_own ON public.notification_preferences;
CREATE POLICY notification_preferences_own ON public.notification_preferences
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND tenant_id IN (SELECT public.current_tenant_ids()));
