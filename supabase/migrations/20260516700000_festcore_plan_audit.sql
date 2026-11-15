-- Auditoria dos planos (15/11/2026)
-- 1) Orçamentos passa a ser do Impulso em diante
-- 2) Leitura de comprovantes por IA (ai_receipts) em TODOS os planos
-- 3) Site público sabe quando esconder a marca FestCore (whitelabel com plano pago ativo)
-- 4) Registro de uso de IA, com limite diário por empresa

UPDATE public.plans SET feature_ids = array_remove(feature_ids, 'tab_budgets') WHERE name = 'essencial';
UPDATE public.plans SET feature_ids = array_append(feature_ids, 'ai_receipts')
 WHERE name IN ('essencial','impulso','elite') AND NOT ('ai_receipts' = ANY (feature_ids));

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_tenant_day ON public.ai_usage (tenant_id, kind, created_at DESC);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_usage_read ON public.ai_usage;
CREATE POLICY ai_usage_read ON public.ai_usage FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid, name text, slug text, logo_url text, phone text, email text,
  street text, number text, complement text, neighborhood text, city text, state text, cep text,
  settings jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'hide_branding', (t.plan_status IN ('active','past_due') AND 'whitelabel' = ANY (coalesce(p.feature_ids, '{}')))
         )) AS settings
  FROM public.tenants t
  LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.slug = p_slug AND t.is_active = true
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;
