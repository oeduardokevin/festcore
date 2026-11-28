-- ═══════════════════════════════════════════════════
-- 1. FEATURES GRANULARES DO SISTEMA
-- ═══════════════════════════════════════════════════
-- Tabela com TODAS as features disponíveis no CRM
CREATE TABLE IF NOT EXISTS public.system_features (
  id text PRIMARY KEY, -- ex: 'clients', 'contracts', 'financial', 'google_calendar'
  name text NOT NULL,
  description text,
  category text NOT NULL, -- 'core', 'integration', 'advanced', 'limit'
  sort_order int DEFAULT 0
);

-- Inserir todas as features disponíveis
INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
-- Core (abas principais)
('tab_clients',        'Clientes',           'Acesso à aba de clientes',             'core', 1),
('tab_contracts',      'Contratos',          'Acesso à aba de contratos',            'core', 2),
('tab_financial',      'Financeiro',         'Acesso ao módulo financeiro',          'core', 3),
('tab_visits',         'Visitas',            'Acesso à aba de visitas',              'core', 4),
('tab_budgets',        'Orçamentos',         'Acesso à aba de orçamentos',           'core', 5),
('tab_agenda',         'Agenda',             'Acesso à agenda de eventos',           'core', 6),
('tab_reports',        'Relatórios',         'Acesso aos relatórios',                'core', 7),
('tab_marketing',      'Marketing',          'Acesso ao módulo de marketing',        'core', 8),
('tab_financial_ai',   'IA Financeira',      'Acesso à IA de análise financeira',    'advanced', 9),
-- Integrações
('integration_google_calendar', 'Google Agenda',   'Integração com Google Agenda',   'integration', 10),
('integration_mercadopago',     'Mercado Pago',    'Integração com Mercado Pago',    'integration', 11),
('integration_meta_pixel',      'Meta Pixel',      'Integração com Meta Pixel',      'integration', 12),
-- Notificações
('notifications_pwa',  'Notificações PWA',   'Notificações push no app',            'advanced', 13),
('notifications_email','Notificações Email', 'Notificações por e-mail',             'advanced', 14),
-- Avançado
('whitelabel',         'Whitelabel',         'Logo própria nas páginas públicas',    'advanced', 15),
('custom_contract',    'Contrato personalizado','Template de contrato personalizado','advanced', 16),
('multi_user',         'Multi-usuário',      'Mais de 1 usuário por empresa',        'advanced', 17)
ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════
-- 2. TABELA DE PLANOS CUSTOMIZÁVEIS (substituir plans)
-- ═══════════════════════════════════════════════════
-- Adicionar coluna de features granulares e max_users configurável
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS feature_ids text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS max_users_count int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_default boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS color text DEFAULT '#5B50F0',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS sort_order int DEFAULT 0;

-- Limpar planos antigos e recriar
DELETE FROM public.plans WHERE name IN ('starter', 'pro', 'enterprise');

-- Plano FREE (limitado — apenas abas core básicas)
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, is_default, color, description, sort_order, features)
VALUES (
  'free',
  'Free',
  0.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits'],
  1,
  true,
  '#6B7280',
  'Para começar a organizar seu espaço',
  0,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "1 usuário"]'
);

-- Plano STARTER
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'starter',
  'Starter',
  97.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda','tab_reports','notifications_email'],
  2,
  '#5B50F0',
  'Para espaços que estão crescendo',
  1,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "Orçamentos", "Agenda", "Relatórios", "2 usuários"]'
);

-- Plano PRO
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'pro',
  'Pro',
  197.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  5,
  '#7A5AF8',
  'Para espaços profissionais',
  2,
  '["Tudo do Starter", "Marketing", "IA Financeira", "Google Agenda", "Mercado Pago", "Meta Pixel", "Notificações PWA", "Whitelabel", "5 usuários"]'
);

-- Plano ENTERPRISE
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'enterprise',
  'Enterprise',
  397.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  999,
  '#0F1117',
  'Para redes e franquias',
  3,
  '["Tudo do Pro", "Usuários ilimitados", "Suporte dedicado", "API access"]'
);

-- ═══════════════════════════════════════════════════
-- 3. AJUSTAR TRIAL PARA 7 DIAS
-- ═══════════════════════════════════════════════════
-- Novos tenants já vão pegar 7 dias pelo DEFAULT
-- Tenants existentes em trial que ainda têm mais de 7 dias: ajustar
UPDATE public.tenants
SET trial_ends_at = created_at + interval '7 days'
WHERE plan_status = 'trial'
  AND trial_ends_at > now() + interval '7 days';

-- Alterar default para 7 dias nas próximas inserções
ALTER TABLE public.tenants
  ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '7 days');

-- ═══════════════════════════════════════════════════
-- 4. CONTROLE DE TRIAL EXPIRADO
-- ═══════════════════════════════════════════════════
-- Adicionar coluna de status de acesso
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS access_blocked boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS access_blocked_reason text;

-- View útil para checar tenants com trial expirado
CREATE OR REPLACE VIEW public.tenants_trial_status AS
SELECT
  id,
  name,
  plan_status,
  trial_ends_at,
  (trial_ends_at < now()) AS trial_expired,
  GREATEST(0, EXTRACT(DAY FROM (trial_ends_at - now()))::int) AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days') AS expiring_soon,
  access_blocked
FROM public.tenants
WHERE plan_status = 'trial';

-- ═══════════════════════════════════════════════════
-- 5. TABELA DE ONBOARDING
-- ═══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.tenant_onboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE UNIQUE,
  completed boolean DEFAULT false,
  completed_at timestamptz,
  -- Etapas concluídas (array de step ids)
  completed_steps text[] DEFAULT '{}',
  -- Trigger para reexibir após upgrade de plano
  plan_upgraded_at timestamptz,
  upgrade_onboarding_shown boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.tenant_onboarding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can manage their onboarding"
  ON public.tenant_onboarding FOR ALL
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- ═══════════════════════════════════════════════════
-- 6. RLS para system_features (leitura pública)
-- ═══════════════════════════════════════════════════
ALTER TABLE public.system_features ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read system features"
  ON public.system_features FOR SELECT
  USING (true);

-- Platform admins podem gerenciar
CREATE POLICY "Platform admins manage features"
  ON public.system_features FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- ═══════════════════════════════════════════════════
-- 7. RLS para plans (leitura pública)
-- ═══════════════════════════════════════════════════
DROP POLICY IF EXISTS "Anyone can read plans" ON public.plans;
CREATE POLICY "Anyone can read active plans"
  ON public.plans FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Platform admins manage plans" ON public.plans;
CREATE POLICY "Platform admins manage plans"
  ON public.plans FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- ═══════════════════════════════════════════════════
-- 8. FUNÇÃO para verificar acesso (usada no frontend via RPC)
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_plan_features text[];
  v_trial_active boolean;
  v_access_blocked boolean;
BEGIN
  SELECT
    p.feature_ids,
    (t.plan_status = 'trial' AND t.trial_ends_at > now()),
    t.access_blocked
  INTO v_plan_features, v_trial_active, v_access_blocked
  FROM public.tenants t
  LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant_id;

  -- Bloqueado
  IF v_access_blocked THEN RETURN false; END IF;

  -- Trial ativo: acesso total (exceto features premium como whitelabel)
  IF v_trial_active THEN RETURN true; END IF;

  -- Sem plano: só free
  IF v_plan_features IS NULL THEN
    RETURN p_feature_id = ANY(ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits']);
  END IF;

  RETURN p_feature_id = ANY(v_plan_features);
END;
$$;
