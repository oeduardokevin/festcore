-- FestCore: planos Essencial, Impulso e Elite + teste grátis de 7 dias (sem plano Free permanente)
-- e proteção dos campos de cobrança da empresa (o dono não pode se dar um plano sem pagar).

-- 1) Funções novas usadas pelos planos
INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
  ('online_booking',     'Reserva online com pagamento', 'Site de reservas com calendário, valor e sinal por Pix/cartão', 'core', 0),
  ('tab_leads',          'Funil de leads',               'Kanban de leads e modelos de WhatsApp',                         'core', 18),
  ('tab_employees',      'Funcionários',                 'Cadastro e pagamento de funcionários',                          'core', 19),
  ('ai_documents',       'Leitura por IA',               'Lê comprovantes, extratos e modelos de contrato',              'advanced', 20),
  ('custom_domain',      'Domínio próprio',              'Site de reservas no domínio do espaço',                         'advanced', 21),
  ('priority_support',   'Suporte prioritário',          'Atendimento prioritário por WhatsApp',                          'advanced', 22)
ON CONFLICT (id) DO NOTHING;

-- 2) Planos
UPDATE public.plans SET is_active = false, is_default = false
WHERE name NOT IN ('essencial', 'impulso', 'elite');

ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS price_yearly numeric(10,2);
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS stripe_price_id_monthly text;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS stripe_price_id_yearly text;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS is_recommended boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS plans_name_key ON public.plans (name);

INSERT INTO public.plans (name, display_name, price_monthly, price_yearly, feature_ids, max_users, max_users_count,
                          is_default, is_active, is_recommended, color, description, sort_order, features)
VALUES
(
  'essencial', 'Essencial', 97.00, 970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email'],
  2, 2, true, true, false, '#2563EB',
  'Para o espaço que quer parar de responder "tem data livre?" no WhatsApp',
  1,
  '["Site de reservas com a marca do seu espaço","Reserva online com valor na hora e sinal por Pix","Contrato digital com assinatura pelo celular","Agenda, clientes e visitas","Orçamentos","Financeiro do mês","2 usuários"]'
),
(
  'impulso', 'Impulso', 197.00, 1970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email','tab_reports','tab_marketing','tab_leads','tab_employees',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel','notifications_pwa',
        'whitelabel','multi_user'],
  5, 5, false, true, true, '#7C3AED',
  'Para o espaço que já roda tráfego pago e quer saber de onde vem cada reserva',
  2,
  '["Tudo do Essencial","Relatórios em PDF e origem das reservas (UTM)","Funil de leads e modelos de WhatsApp","Google Agenda e notificações no celular","Pixel e API de Conversões da Meta","Cartão de crédito no sinal","Funcionários","5 usuários"]'
),
(
  'elite', 'Elite', 297.00, 2970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email','tab_reports','tab_marketing','tab_leads','tab_employees',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel','notifications_pwa',
        'whitelabel','multi_user','tab_financial_ai','ai_documents','custom_domain','priority_support'],
  15, 15, false, true, false, '#0F172A',
  'Para o espaço com equipe e muito movimento, que quer a IA cuidando da papelada',
  3,
  '["Tudo do Impulso","IA lê comprovantes Pix, extratos e contratos","Consultor financeiro com IA","Domínio próprio no site de reservas","Suporte prioritário","15 usuários"]'
)
ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name, price_monthly = EXCLUDED.price_monthly, price_yearly = EXCLUDED.price_yearly,
  feature_ids = EXCLUDED.feature_ids, max_users = EXCLUDED.max_users, max_users_count = EXCLUDED.max_users_count,
  is_default = EXCLUDED.is_default, is_active = true, is_recommended = EXCLUDED.is_recommended,
  color = EXCLUDED.color, description = EXCLUDED.description, sort_order = EXCLUDED.sort_order,
  features = EXCLUDED.features;

-- 3) Teste grátis: 7 dias com tudo liberado; depois disso, sem plano pago = bloqueado
ALTER TABLE public.tenants ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '7 days');
ALTER TABLE public.tenants ALTER COLUMN plan DROP DEFAULT;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS billing_cycle text;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_t public.tenants%ROWTYPE;
  v_features text[];
BEGIN
  SELECT * INTO v_t FROM public.tenants WHERE id = p_tenant_id;
  IF v_t.id IS NULL OR COALESCE(v_t.access_blocked, false) THEN RETURN false; END IF;
  IF v_t.plan_status = 'trial' AND v_t.trial_ends_at > now() THEN RETURN true; END IF;
  IF v_t.plan_status <> 'active' OR (v_t.plan_expires_at IS NOT NULL AND v_t.plan_expires_at < now()) THEN
    RETURN false;
  END IF;
  SELECT feature_ids INTO v_features FROM public.plans WHERE id = v_t.plan_id;
  RETURN p_feature_id = ANY(COALESCE(v_features, '{}'));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;

-- 4) Campos de cobrança só mudam pelo admin da plataforma ou pelo servidor (webhook de pagamento)
CREATE OR REPLACE FUNCTION public.protect_tenant_billing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_privileged boolean := (auth.uid() IS NULL) OR public.is_platform_admin();
BEGIN
  IF v_privileged THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.plan_status := 'trial';
    NEW.trial_ends_at := now() + interval '7 days';
    NEW.plan_id := NULL;
    NEW.plan := NULL;
    NEW.plan_expires_at := NULL;
    NEW.access_blocked := false;
    NEW.access_blocked_reason := NULL;
    NEW.stripe_customer_id := NULL;
    NEW.stripe_subscription_id := NULL;
    NEW.billing_cycle := NULL;
    NEW.is_active := true;
  ELSE
    NEW.plan_status := OLD.plan_status;
    NEW.trial_ends_at := OLD.trial_ends_at;
    NEW.plan_id := OLD.plan_id;
    NEW.plan := OLD.plan;
    NEW.plan_expires_at := OLD.plan_expires_at;
    NEW.access_blocked := OLD.access_blocked;
    NEW.access_blocked_reason := OLD.access_blocked_reason;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.stripe_subscription_id := OLD.stripe_subscription_id;
    NEW.billing_cycle := OLD.billing_cycle;
    NEW.is_active := OLD.is_active;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_protect_tenant_billing ON public.tenants;
CREATE TRIGGER trg_protect_tenant_billing
  BEFORE INSERT OR UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.protect_tenant_billing();

-- 5) O cadastro mandava plan_status/plan; a tela de status do teste continua funcionando
CREATE OR REPLACE VIEW public.tenants_trial_status WITH (security_invoker = true) AS
SELECT id, name, plan_status, trial_ends_at,
  (trial_ends_at < now()) AS trial_expired,
  GREATEST(0, CEIL(EXTRACT(EPOCH FROM (trial_ends_at - now())) / 86400))::int AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days') AS expiring_soon,
  access_blocked
FROM public.tenants WHERE plan_status = 'trial';
