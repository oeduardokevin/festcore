-- Tabela de planos (para futura monetização)
CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, -- 'starter', 'pro', 'enterprise'
  display_name text NOT NULL,
  price_monthly numeric(10,2) NOT NULL DEFAULT 0,
  features jsonb NOT NULL DEFAULT '[]',
  max_users int NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Tabela de empresas/tenants
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL, -- usado na URL e identificação
  cnpj text,
  phone text,
  email text,
  logo_url text,
  -- Endereço completo
  cep text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  -- Coordenadas para o mapa
  latitude numeric(10,8),
  longitude numeric(11,8),
  -- Plano e status
  plan_id uuid REFERENCES public.plans(id),
  plan_status text NOT NULL DEFAULT 'trial', -- 'trial', 'active', 'suspended', 'cancelled'
  trial_ends_at timestamptz DEFAULT (now() + interval '14 days'),
  plan_expires_at timestamptz,
  -- Integrações (cada empresa tem as suas)
  google_calendar_enabled boolean DEFAULT false,
  google_calendar_token jsonb,
  mercadopago_enabled boolean DEFAULT false,
  mercadopago_access_token text,
  mercadopago_public_key text,
  meta_pixel_id text,
  -- Configurações gerais
  settings jsonb DEFAULT '{}',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Tabela de membros (usuários por tenant)
CREATE TABLE IF NOT EXISTS public.tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member', -- 'owner', 'admin', 'member'
  is_active boolean DEFAULT true,
  joined_at timestamptz DEFAULT now(),
  UNIQUE(tenant_id, user_id)
);

-- Tabela de administradores globais da plataforma
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  created_at timestamptz DEFAULT now()
);

-- Adicionar tenant_id em todas as tabelas existentes que não o têm
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id);

-- RLS Policies
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant members can view their tenant"
  ON public.tenants FOR SELECT
  USING (
    id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Platform admins can view all tenants"
  ON public.tenants FOR ALL
  USING (
    auth.uid() IN (SELECT user_id FROM public.platform_admins)
  );

-- RLS para tenant_members: usuário vê apenas suas próprias associações
CREATE POLICY "Users can view their own memberships"
  ON public.tenant_members FOR SELECT
  USING (user_id = auth.uid());

-- Inserir planos padrão
INSERT INTO public.plans (name, display_name, price_monthly, features, max_users) VALUES
('starter', 'Starter', 97.00, '["Dashboard", "Clientes", "Contratos", "Agenda", "Visitas", "Orçamentos", "Relatórios básicos"]', 2),
('pro', 'Pro', 197.00, '["Tudo do Starter", "Financeiro completo", "IA Financeira", "Marketing", "Meta Pixel", "Google Agenda", "Mercado Pago", "Suporte prioritário"]', 5),
('enterprise', 'Enterprise', 397.00, '["Tudo do Pro", "Usuários ilimitados", "API access", "Customização avançada", "Suporte dedicado"]', 999)
ON CONFLICT DO NOTHING;
