-- FestCore: escopo por empresa (tenant) em todas as tabelas de dados.
-- Antes, só 8 tabelas tinham tenant_id; as demais (orçamentos, leads, funcionários,
-- configurações etc.) eram separadas só por usuário, e o app já filtrava por tenant_id
-- nelas (o que dava erro). Aqui:
--   * tenant_id em todas as tabelas com user_id
--   * user_id e tenant_id preenchidos sozinhos no INSERT
--   * membros ativos da empresa acessam os dados da própria empresa

CREATE OR REPLACE FUNCTION public.current_tenant_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tm.tenant_id FROM public.tenant_members tm
  WHERE tm.user_id = auth.uid() AND COALESCE(tm.is_active, true);
$$;
REVOKE EXECUTE ON FUNCTION public.current_tenant_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_tenant_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.default_tenant_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tm.tenant_id FROM public.tenant_members tm
  WHERE tm.user_id = auth.uid() AND COALESCE(tm.is_active, true)
  ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.joined_at
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.default_tenant_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.default_tenant_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fill_tenant_and_user()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  IF NEW.tenant_id IS NULL THEN
    NEW.tenant_id := public.default_tenant_id();
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'booking_schedule_settings','budget_items','budget_items_catalog','budget_logs','budgets',
    'cash_balance_adjustments','clients','company_settings','contract_signatures','contracts',
    'daily_whatsapp_contacts','documents','employee_payments','employees','event_checkouts',
    'expenses','google_settings','google_sync_logs','key_delivery_terms','lead_status_history',
    'leads','manual_entries','mercado_pago_settings','meta_event_logs','meta_pixel_settings',
    'mp_payment_logs','payments','pipeline_stages','pix_settings','signature_audit_logs',
    'stage_automation_rules','visits','whatsapp_connection','whatsapp_logs','whatsapp_messages',
    'whatsapp_templates'
  ];
  pol record;
BEGIN
  FOREACH t IN ARRAY tables LOOP
    -- remove as regras antigas por usuário (deixavam gravar em outra empresa); mantém as públicas (anon)
    FOR pol IN SELECT policyname FROM pg_policies
               WHERE schemaname = 'public' AND tablename = t AND NOT ('anon' = ANY(roles)) LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id SET DEFAULT auth.uid()', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id)', 'idx_' || t || '_tenant', t);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_fill_tenant ON public.%I', t);
    EXECUTE format('CREATE TRIGGER trg_fill_tenant BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_and_user()', t);
    EXECUTE format('CREATE POLICY tenant_members_all ON public.%I FOR ALL TO authenticated USING (tenant_id IN (SELECT public.current_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.current_tenant_ids()))', t);
  END LOOP;
END $$;
