-- Security hardening for public link access and platform admin visibility.
-- Public pages should use token-scoped RPC/Edge Functions instead of broad anon table policies.

DROP POLICY IF EXISTS "platform_admins_select" ON public.platform_admins;
DROP POLICY IF EXISTS "Authenticated users can read platform_admins" ON public.platform_admins;
CREATE POLICY "platform_admins_select"
ON public.platform_admins
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_platform_admin()
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow update tenant plan" ON public.tenants;
DROP POLICY IF EXISTS "tenants_update_platform_admins" ON public.tenants;
CREATE POLICY "tenants_update_platform_admins"
ON public.tenants
FOR UPDATE
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Allow insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Allow read payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Users can insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Users can view own payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "view own payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_select_member_or_admin" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_insert_member" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_update_platform_admin" ON public.payment_proofs;

CREATE POLICY "payment_proofs_select_member_or_admin"
ON public.payment_proofs
FOR SELECT
TO authenticated
USING (
  public.is_platform_admin()
  OR tenant_id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.is_active = true
  )
);

CREATE POLICY "payment_proofs_insert_member"
ON public.payment_proofs
FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.is_active = true
  )
);

CREATE POLICY "payment_proofs_update_platform_admin"
ON public.payment_proofs
FOR UPDATE
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Public can read signatures by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "contract_sigs_anon_read" ON public.contract_signatures;
DROP POLICY IF EXISTS "Anyone can read by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "Anyone can sign via token" ON public.contract_signatures;
DROP POLICY IF EXISTS "contract_sigs_anon_sign" ON public.contract_signatures;
DROP POLICY IF EXISTS "Public can update signatures by token" ON public.contract_signatures;

DROP POLICY IF EXISTS "Public can read event checkouts" ON public.event_checkouts;
DROP POLICY IF EXISTS "checkouts_public" ON public.event_checkouts;

CREATE OR REPLACE FUNCTION public.get_public_visit_by_slug(p_confirmation_slug text)
RETURNS TABLE (
  id uuid,
  client_name text,
  visit_date date,
  visit_time time without time zone,
  interest_event_date date,
  event_type_desired text,
  event_value numeric,
  deposit_percent numeric,
  guest_count integer,
  status text,
  confirmation_token text,
  confirmed_at timestamp with time zone,
  confirmation_slug text,
  user_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.id,
    v.client_name,
    v.visit_date,
    v.visit_time,
    v.interest_event_date,
    v.event_type_desired,
    v.event_value,
    v.deposit_percent,
    v.guest_count,
    v.status,
    v.confirmation_token,
    v.confirmed_at,
    v.confirmation_slug,
    v.user_id
  FROM public.visits v
  WHERE v.confirmation_slug = p_confirmation_slug
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_public_visit_by_slug(text) TO anon, authenticated;

DROP POLICY IF EXISTS "visits_public_slug" ON public.visits;
DROP POLICY IF EXISTS "Public can read visits by slug" ON public.visits;
DROP POLICY IF EXISTS "visits_public_confirm" ON public.visits;
DROP POLICY IF EXISTS "Public can confirm visits by token" ON public.visits;

CREATE OR REPLACE FUNCTION public.get_key_delivery_term_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  contract_id uuid,
  client_name text,
  client_cpf text,
  event_type text,
  event_date date,
  event_time text,
  delivery_datetime timestamp with time zone,
  status text,
  token text,
  signed_at timestamp with time zone
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    k.id,
    k.contract_id,
    k.client_name,
    k.client_cpf,
    k.event_type,
    k.event_date,
    k.event_time,
    k.delivery_datetime,
    k.status,
    k.token,
    k.signed_at
  FROM public.key_delivery_terms k
  WHERE k.token = p_token
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.public_sign_key_delivery_term(
  p_token text,
  p_signature_image text,
  p_rubric_image text,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term public.key_delivery_terms%ROWTYPE;
BEGIN
  UPDATE public.key_delivery_terms
  SET signature_image = p_signature_image,
      rubric_image = p_rubric_image,
      status = 'signed',
      signed_at = now(),
      signed_ip = '',
      user_agent = coalesce(p_user_agent, ''),
      updated_at = now()
  WHERE token = p_token
    AND status <> 'signed'
  RETURNING * INTO v_term;

  IF v_term.id IS NULL THEN
    RAISE EXCEPTION 'Termo não encontrado ou já assinado';
  END IF;

  RETURN jsonb_build_object('ok', true, 'signed_at', v_term.signed_at);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_key_delivery_term_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_sign_key_delivery_term(text, text, text, text) TO anon, authenticated;

DROP POLICY IF EXISTS "Public can read key delivery terms by token" ON public.key_delivery_terms;
DROP POLICY IF EXISTS "kdt_public" ON public.key_delivery_terms;
