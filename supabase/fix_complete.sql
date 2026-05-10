-- =============================================================
-- FestCore CRM — SQL Completo para o Supabase SQL Editor
-- Execute este arquivo COMPLETO no Supabase SQL Editor.
-- Seguro para rodar múltiplas vezes (idempotente).
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- PARTE 1: EXTENSÕES
-- ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────────────────────
-- PARTE 2: TABELAS MULTI-TENANT (recria com segurança)
-- ─────────────────────────────────────────────────────────────

-- Planos
CREATE TABLE IF NOT EXISTS public.plans (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text        NOT NULL,
  display_name     text        NOT NULL,
  price_monthly    numeric(10,2) NOT NULL DEFAULT 0,
  features         jsonb       NOT NULL DEFAULT '[]',
  feature_ids      text[]      NOT NULL DEFAULT '{}',
  max_users        int         NOT NULL DEFAULT 1,
  max_users_count  int         NOT NULL DEFAULT 1,
  is_default       boolean     DEFAULT false,
  is_active        boolean     NOT NULL DEFAULT true,
  color            text        DEFAULT '#5B50F0',
  description      text,
  sort_order       int         DEFAULT 0,
  created_at       timestamptz DEFAULT now()
);

-- Empresas / Tenants
CREATE TABLE IF NOT EXISTS public.tenants (
  id                        uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      text        NOT NULL,
  slug                      text        UNIQUE NOT NULL,
  cnpj                      text,
  phone                     text,
  email                     text,
  logo_url                  text,
  -- Endereço
  cep                       text,
  street                    text,
  number                    text,
  complement                text,
  neighborhood              text,
  city                      text,
  state                     text,
  latitude                  numeric(10,8),
  longitude                 numeric(11,8),
  -- Plano e status
  plan_id                   uuid        REFERENCES public.plans(id),
  plan_status               text        NOT NULL DEFAULT 'trial',
  trial_ends_at             timestamptz DEFAULT (now() + interval '7 days'),
  plan_expires_at           timestamptz,
  -- Integrações
  google_calendar_enabled   boolean     DEFAULT false,
  google_calendar_token     jsonb,
  mercadopago_enabled       boolean     DEFAULT false,
  mercadopago_access_token  text,
  mercadopago_public_key    text,
  -- Configurações gerais
  settings                  jsonb       DEFAULT '{}',
  access_blocked            boolean     DEFAULT false,
  access_blocked_reason     text,
  is_active                 boolean     DEFAULT true,
  created_at                timestamptz DEFAULT now(),
  updated_at                timestamptz DEFAULT now()
);

-- Membros (usuários por tenant)
CREATE TABLE IF NOT EXISTS public.tenant_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role        text        NOT NULL DEFAULT 'member',
  is_active   boolean     DEFAULT true,
  joined_at   timestamptz DEFAULT now(),
  UNIQUE(tenant_id, user_id)
);

-- Administradores globais da plataforma
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  created_at timestamptz DEFAULT now()
);

-- Onboarding por tenant
CREATE TABLE IF NOT EXISTS public.tenant_onboarding (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE UNIQUE,
  completed                boolean     DEFAULT false,
  completed_at             timestamptz,
  completed_steps          text[]      DEFAULT '{}',
  plan_upgraded_at         timestamptz,
  upgrade_onboarding_shown boolean     DEFAULT false,
  created_at               timestamptz DEFAULT now(),
  updated_at               timestamptz DEFAULT now()
);

-- Features do sistema
CREATE TABLE IF NOT EXISTS public.system_features (
  id          text  PRIMARY KEY,
  name        text  NOT NULL,
  description text,
  category    text  NOT NULL,
  sort_order  int   DEFAULT 0
);

-- ─────────────────────────────────────────────────────────────
-- PARTE 3: RLS — habilitar em todas as tabelas multi-tenant
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.plans             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_onboarding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_features   ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────
-- PARTE 4: DROP e recriar todas as políticas RLS
-- ─────────────────────────────────────────────────────────────

-- PLANS -------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can read plans"           ON public.plans;
DROP POLICY IF EXISTS "Anyone can read active plans"    ON public.plans;
DROP POLICY IF EXISTS "Platform admins manage plans"    ON public.plans;

-- Qualquer pessoa (inclusive anon) pode ver planos ativos
CREATE POLICY "plans_select_public"
  ON public.plans FOR SELECT
  USING (is_active = true);

-- Platform admins gerenciam todos os planos
CREATE POLICY "plans_all_admins"
  ON public.plans FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- TENANTS -----------------------------------------------------
DROP POLICY IF EXISTS "Tenant members can view their tenant"    ON public.tenants;
DROP POLICY IF EXISTS "Platform admins can view all tenants"    ON public.tenants;
DROP POLICY IF EXISTS "Authenticated users can create tenants"  ON public.tenants;

-- SELECT: membro ativo vê seu próprio tenant
CREATE POLICY "tenants_select_members"
  ON public.tenants FOR SELECT
  USING (
    id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- INSERT: qualquer usuário autenticado pode criar um tenant
CREATE POLICY "tenants_insert_authenticated"
  ON public.tenants FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- UPDATE/DELETE: apenas membros owners/admins ou platform admins
CREATE POLICY "tenants_update_owners"
  ON public.tenants FOR UPDATE
  USING (
    id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid()
        AND is_active = true
        AND role IN ('owner', 'admin')
    )
    OR auth.uid() IN (SELECT user_id FROM public.platform_admins)
  );

CREATE POLICY "tenants_delete_admins"
  ON public.tenants FOR DELETE
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- Platform admins: acesso total
CREATE POLICY "tenants_all_platform_admins"
  ON public.tenants FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- TENANT_MEMBERS ----------------------------------------------
DROP POLICY IF EXISTS "Users can view their own memberships"   ON public.tenant_members;
DROP POLICY IF EXISTS "Users can create first own membership"  ON public.tenant_members;

-- SELECT: usuário vê suas próprias associações
CREATE POLICY "tenant_members_select_self"
  ON public.tenant_members FOR SELECT
  USING (user_id = auth.uid());

-- INSERT: apenas o próprio usuário pode criar sua primeira associação como owner
--   em um tenant que ainda não tem membros (bloqueio de invasão)
CREATE OR REPLACE FUNCTION public.tenant_has_no_members(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.tenant_members tm
    WHERE tm.tenant_id = p_tenant_id
  );
$$;

CREATE POLICY "tenant_members_insert_owner"
  ON public.tenant_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND public.tenant_has_no_members(tenant_id)
  );

-- Platform admins podem adicionar qualquer membro
CREATE POLICY "tenant_members_all_admins"
  ON public.tenant_members FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- UPDATE: owner/admin gerencia membros do seu tenant
CREATE POLICY "tenant_members_update_owners"
  ON public.tenant_members FOR UPDATE
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid()
        AND is_active = true
        AND role IN ('owner', 'admin')
    )
  );

-- TENANT_ONBOARDING -------------------------------------------
DROP POLICY IF EXISTS "Members can manage their onboarding" ON public.tenant_onboarding;

CREATE POLICY "onboarding_select_members"
  ON public.tenant_onboarding FOR SELECT
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- INSERT: qualquer autenticado pode criar onboarding para seu tenant
CREATE POLICY "onboarding_insert_members"
  ON public.tenant_onboarding FOR INSERT
  TO authenticated
  WITH CHECK (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "onboarding_update_members"
  ON public.tenant_onboarding FOR UPDATE
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "onboarding_delete_members"
  ON public.tenant_onboarding FOR DELETE
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- SYSTEM_FEATURES ---------------------------------------------
DROP POLICY IF EXISTS "Anyone can read system features"  ON public.system_features;
DROP POLICY IF EXISTS "Platform admins manage features"  ON public.system_features;

CREATE POLICY "system_features_select_all"
  ON public.system_features FOR SELECT
  USING (true);

CREATE POLICY "system_features_all_admins"
  ON public.system_features FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- PLATFORM_ADMINS ---------------------------------------------
DROP POLICY IF EXISTS "platform_admins_select" ON public.platform_admins;

CREATE POLICY "platform_admins_select"
  ON public.platform_admins FOR SELECT
  USING (true);

-- ─────────────────────────────────────────────────────────────
-- PARTE 5: GRANTS para anon e authenticated
-- ─────────────────────────────────────────────────────────────
GRANT SELECT ON public.plans            TO anon, authenticated;
GRANT SELECT ON public.system_features  TO anon, authenticated;
GRANT ALL    ON public.tenants          TO authenticated;
GRANT ALL    ON public.tenant_members   TO authenticated;
GRANT ALL    ON public.tenant_onboarding TO authenticated;
GRANT SELECT ON public.platform_admins  TO authenticated;

-- ─────────────────────────────────────────────────────────────
-- PARTE 6: SYSTEM_FEATURES — sem Meta Pixel
-- ─────────────────────────────────────────────────────────────

-- Remover Meta Pixel se existir
DELETE FROM public.system_features WHERE id = 'integration_meta_pixel';

-- Resedar features (sem Meta Pixel)
INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
-- Abas core
('tab_clients',               'Clientes',                'Acesso à aba de clientes',               'core', 1),
('tab_contracts',             'Contratos',               'Acesso à aba de contratos',              'core', 2),
('tab_financial',             'Financeiro',              'Acesso ao módulo financeiro',             'core', 3),
('tab_visits',                'Visitas',                 'Acesso à aba de visitas',                'core', 4),
('tab_budgets',               'Orçamentos',              'Acesso à aba de orçamentos',             'core', 5),
('tab_agenda',                'Agenda',                  'Acesso à agenda de eventos',             'core', 6),
('tab_reports',               'Relatórios',              'Acesso aos relatórios',                  'core', 7),
('tab_marketing',             'Marketing',               'Acesso ao módulo de marketing',          'core', 8),
('tab_financial_ai',          'IA Financeira',           'Acesso à IA de análise financeira',      'advanced', 9),
-- Integrações (sem Meta Pixel)
('integration_google_calendar','Google Agenda',          'Integração com Google Agenda',           'integration', 10),
('integration_mercadopago',   'Mercado Pago',            'Integração com Mercado Pago',            'integration', 11),
-- Notificações
('notifications_pwa',         'Notificações PWA',        'Notificações push no app',               'advanced', 12),
('notifications_email',       'Notificações Email',      'Notificações por e-mail',                'advanced', 13),
-- Avançado
('whitelabel',                'Whitelabel',              'Logo própria nas páginas públicas',      'advanced', 14),
('custom_contract',           'Contrato personalizado',  'Template de contrato personalizado',     'advanced', 15),
('multi_user',                'Multi-usuário',           'Mais de 1 usuário por empresa',          'advanced', 16)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  sort_order = EXCLUDED.sort_order;

-- ─────────────────────────────────────────────────────────────
-- PARTE 7: PLANOS — remover referências ao Meta Pixel
-- ─────────────────────────────────────────────────────────────

-- Remover integration_meta_pixel de todos os planos existentes
UPDATE public.plans
SET
  feature_ids = array_remove(feature_ids, 'integration_meta_pixel'),
  features = (
    SELECT jsonb_agg(f)
    FROM jsonb_array_elements(features) AS f
    WHERE f::text NOT ILIKE '%pixel%'
  )
WHERE 'integration_meta_pixel' = ANY(feature_ids)
   OR features::text ILIKE '%pixel%';

-- Recriar planos padrão (limpos, sem Meta Pixel)
-- Free
INSERT INTO public.plans
  (name, display_name, price_monthly, feature_ids, max_users_count, is_default, color, description, sort_order, features)
VALUES (
  'free', 'Free', 0.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits'],
  1, true, '#6B7280',
  'Para começar a organizar seu espaço', 0,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "1 usuário"]'
)
ON CONFLICT DO NOTHING;

-- Starter
INSERT INTO public.plans
  (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'starter', 'Starter', 97.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits',
        'tab_budgets','tab_agenda','tab_reports','notifications_email'],
  2, '#5B50F0',
  'Para espaços que estão crescendo', 1,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "Orçamentos", "Agenda", "Relatórios", "2 usuários"]'
)
ON CONFLICT DO NOTHING;

-- Pro (sem Meta Pixel)
INSERT INTO public.plans
  (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'pro', 'Pro', 197.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  5, '#7A5AF8',
  'Para espaços profissionais', 2,
  '["Tudo do Starter", "Marketing", "IA Financeira", "Google Agenda", "Mercado Pago", "Notificações PWA", "Whitelabel", "5 usuários"]'
)
ON CONFLICT DO NOTHING;

-- Enterprise (sem Meta Pixel)
INSERT INTO public.plans
  (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'enterprise', 'Enterprise', 397.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  999, '#0F1117',
  'Para redes e franquias', 3,
  '["Tudo do Pro", "Usuários ilimitados", "Suporte dedicado"]'
)
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- PARTE 8: FUNÇÃO PÚBLICA para lookup de tenant por slug
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id       uuid,
  name     text,
  slug     text,
  logo_url text,
  phone    text,
  email    text,
  city     text,
  state    text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email, t.city, t.state
  FROM public.tenants t
  WHERE t.slug = p_slug AND t.is_active = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- PARTE 9: FUNÇÃO para verificar feature por tenant
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_plan_features   text[];
  v_trial_active    boolean;
  v_access_blocked  boolean;
BEGIN
  SELECT
    p.feature_ids,
    (t.plan_status = 'trial' AND t.trial_ends_at > now()),
    t.access_blocked
  INTO v_plan_features, v_trial_active, v_access_blocked
  FROM public.tenants t
  LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant_id;

  IF v_access_blocked THEN RETURN false; END IF;
  IF v_trial_active   THEN RETURN true;  END IF;

  IF v_plan_features IS NULL THEN
    RETURN p_feature_id = ANY(ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits']);
  END IF;

  RETURN p_feature_id = ANY(v_plan_features);
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- PARTE 10: VIEW de status de trial
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.tenants_trial_status AS
SELECT
  id,
  name,
  plan_status,
  trial_ends_at,
  (trial_ends_at < now())                                        AS trial_expired,
  GREATEST(0, EXTRACT(DAY FROM (trial_ends_at - now()))::int)   AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days')   AS expiring_soon,
  access_blocked
FROM public.tenants
WHERE plan_status = 'trial';

-- ─────────────────────────────────────────────────────────────
-- PARTE 11: COLUNAS tenant_id nas tabelas core (idempotente)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.company_settings  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id);
ALTER TABLE public.clients           ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.contracts         ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.visits            ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.expenses          ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.manual_entries    ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.payments          ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.documents         ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- Backfill tenant_id para registros legados via user_id → tenant_members
UPDATE public.clients c
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;

UPDATE public.contracts c
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;

UPDATE public.visits v
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = v.user_id AND tm.is_active = true AND v.tenant_id IS NULL;

UPDATE public.expenses e
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = e.user_id AND tm.is_active = true AND e.tenant_id IS NULL;

UPDATE public.manual_entries me
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = me.user_id AND tm.is_active = true AND me.tenant_id IS NULL;

UPDATE public.payments p
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = p.user_id AND tm.is_active = true AND p.tenant_id IS NULL;

UPDATE public.documents d
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = d.user_id AND tm.is_active = true AND d.tenant_id IS NULL;

-- ─────────────────────────────────────────────────────────────
-- PARTE 12: RLS COMPLETO das tabelas core com tenant_id
-- ─────────────────────────────────────────────────────────────

-- Helper: é membro ativo do tenant
-- (usado inline para clareza)

-- CLIENTS
DROP POLICY IF EXISTS "Users can view own clients"          ON public.clients;
DROP POLICY IF EXISTS "Users can insert own clients"        ON public.clients;
DROP POLICY IF EXISTS "Users can update own clients"        ON public.clients;
DROP POLICY IF EXISTS "Users can delete own clients"        ON public.clients;
DROP POLICY IF EXISTS "Tenant members can view clients"     ON public.clients;
DROP POLICY IF EXISTS "Tenant members can insert clients"   ON public.clients;
DROP POLICY IF EXISTS "Tenant members can update clients"   ON public.clients;
DROP POLICY IF EXISTS "Tenant members can delete clients"   ON public.clients;

CREATE POLICY "clients_select" ON public.clients FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "clients_insert" ON public.clients FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "clients_update" ON public.clients FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "clients_delete" ON public.clients FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- CONTRACTS
DROP POLICY IF EXISTS "Users can view own contracts"         ON public.contracts;
DROP POLICY IF EXISTS "Users can insert own contracts"       ON public.contracts;
DROP POLICY IF EXISTS "Users can update own contracts"       ON public.contracts;
DROP POLICY IF EXISTS "Users can delete own contracts"       ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can view contracts"    ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can insert contracts"  ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can update contracts"  ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can delete contracts"  ON public.contracts;

CREATE POLICY "contracts_select" ON public.contracts FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "contracts_insert" ON public.contracts FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "contracts_update" ON public.contracts FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "contracts_delete" ON public.contracts FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- VISITS
DROP POLICY IF EXISTS "Users can view own visits"         ON public.visits;
DROP POLICY IF EXISTS "Users can insert own visits"       ON public.visits;
DROP POLICY IF EXISTS "Users can update own visits"       ON public.visits;
DROP POLICY IF EXISTS "Users can delete own visits"       ON public.visits;
DROP POLICY IF EXISTS "Tenant members can view visits"    ON public.visits;
DROP POLICY IF EXISTS "Tenant members can insert visits"  ON public.visits;
DROP POLICY IF EXISTS "Tenant members can update visits"  ON public.visits;
DROP POLICY IF EXISTS "Tenant members can delete visits"  ON public.visits;

CREATE POLICY "visits_select" ON public.visits FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "visits_insert" ON public.visits FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "visits_update" ON public.visits FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "visits_delete" ON public.visits FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- EXPENSES
DROP POLICY IF EXISTS "Users can view own expenses"         ON public.expenses;
DROP POLICY IF EXISTS "Users can insert own expenses"       ON public.expenses;
DROP POLICY IF EXISTS "Users can update own expenses"       ON public.expenses;
DROP POLICY IF EXISTS "Users can delete own expenses"       ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can view expenses"    ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can insert expenses"  ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can update expenses"  ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can delete expenses"  ON public.expenses;

CREATE POLICY "expenses_select" ON public.expenses FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "expenses_insert" ON public.expenses FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "expenses_update" ON public.expenses FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "expenses_delete" ON public.expenses FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- MANUAL_ENTRIES
DROP POLICY IF EXISTS "Users can view own manual_entries"         ON public.manual_entries;
DROP POLICY IF EXISTS "Users can insert own manual_entries"       ON public.manual_entries;
DROP POLICY IF EXISTS "Users can update own manual_entries"       ON public.manual_entries;
DROP POLICY IF EXISTS "Users can delete own manual_entries"       ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can view manual_entries"    ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can insert manual_entries"  ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can update manual_entries"  ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can delete manual_entries"  ON public.manual_entries;

CREATE POLICY "manual_entries_select" ON public.manual_entries FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "manual_entries_insert" ON public.manual_entries FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "manual_entries_update" ON public.manual_entries FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "manual_entries_delete" ON public.manual_entries FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- PAYMENTS
DROP POLICY IF EXISTS "Users can view own payments"         ON public.payments;
DROP POLICY IF EXISTS "Users can insert own payments"       ON public.payments;
DROP POLICY IF EXISTS "Users can update own payments"       ON public.payments;
DROP POLICY IF EXISTS "Users can delete own payments"       ON public.payments;
DROP POLICY IF EXISTS "Tenant members can view payments"    ON public.payments;
DROP POLICY IF EXISTS "Tenant members can insert payments"  ON public.payments;
DROP POLICY IF EXISTS "Tenant members can update payments"  ON public.payments;
DROP POLICY IF EXISTS "Tenant members can delete payments"  ON public.payments;

CREATE POLICY "payments_select" ON public.payments FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "payments_insert" ON public.payments FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "payments_update" ON public.payments FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "payments_delete" ON public.payments FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- DOCUMENTS
DROP POLICY IF EXISTS "Users can view own documents"         ON public.documents;
DROP POLICY IF EXISTS "Users can insert own documents"       ON public.documents;
DROP POLICY IF EXISTS "Users can update own documents"       ON public.documents;
DROP POLICY IF EXISTS "Users can delete own documents"       ON public.documents;
DROP POLICY IF EXISTS "Tenant members can view documents"    ON public.documents;
DROP POLICY IF EXISTS "Tenant members can insert documents"  ON public.documents;
DROP POLICY IF EXISTS "Tenant members can update documents"  ON public.documents;
DROP POLICY IF EXISTS "Tenant members can delete documents"  ON public.documents;

CREATE POLICY "documents_select" ON public.documents FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "documents_insert" ON public.documents FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
           OR (tenant_id IS NULL AND user_id = auth.uid()));

CREATE POLICY "documents_update" ON public.documents FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

CREATE POLICY "documents_delete" ON public.documents FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true)
      OR user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- PARTE 13: ÍNDICES para performance
-- ─────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tenant_members_user_id   ON public.tenant_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant_id ON public.tenant_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenants_slug             ON public.tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_plan_id          ON public.tenants(plan_id);
CREATE INDEX IF NOT EXISTS idx_clients_tenant_id        ON public.clients(tenant_id);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_id      ON public.contracts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_id         ON public.visits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_id       ON public.expenses(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_id       ON public.payments(tenant_id);

-- ─────────────────────────────────────────────────────────────
-- PARTE 14: LIMPEZA — remover coluna meta_pixel_id do tenants
-- (não usada mais, evita confusão)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.tenants DROP COLUMN IF EXISTS meta_pixel_id;

-- ─────────────────────────────────────────────────────────────
-- FIM — Executado com sucesso!
-- ─────────────────────────────────────────────────────────────
SELECT 'FestCore CRM — SQL aplicado com sucesso! 🎉' AS resultado;
