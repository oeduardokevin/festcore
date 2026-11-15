-- FestCore: registro de aceite dos Termos de Uso e da Política de Privacidade (LGPD).
-- Cada aceite guarda quem aceitou, qual documento, qual versão e quando.

CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  document text NOT NULL CHECK (document IN ('terms', 'privacy')),
  version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  UNIQUE (user_id, document, version)
);
CREATE INDEX IF NOT EXISTS legal_acceptances_user_idx ON public.legal_acceptances (user_id);

ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS legal_acceptances_select_own ON public.legal_acceptances;
CREATE POLICY legal_acceptances_select_own ON public.legal_acceptances
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_platform_admin());
-- Gravação só pela função abaixo (ninguém insere/edita/apaga direto).

CREATE OR REPLACE FUNCTION public.accept_legal_documents(p_version text, p_user_agent text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Faça login para aceitar os termos';
  END IF;
  IF p_version IS NULL OR length(trim(p_version)) = 0 OR length(p_version) > 40 THEN
    RAISE EXCEPTION 'Versão inválida';
  END IF;
  INSERT INTO public.legal_acceptances (user_id, tenant_id, document, version, user_agent)
  SELECT v_uid, public.default_tenant_id(), d, trim(p_version), left(p_user_agent, 400)
  FROM unnest(ARRAY['terms', 'privacy']) AS d
  ON CONFLICT (user_id, document, version) DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_legal_documents(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_legal_documents(text, text) TO authenticated;

-- Cadastro: grava o aceite feito na tela de cadastro junto com a criação da empresa.
CREATE OR REPLACE FUNCTION public.create_tenant_for_user(p_user_id uuid, p_company jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing text;
  v_name text;
  v_email text;
  v_tenant_id uuid := gen_random_uuid();
  v_slug text;
  c jsonb := coalesce(p_company, '{}'::jsonb);
BEGIN
  SELECT t.slug INTO v_existing
  FROM public.tenant_members tm JOIN public.tenants t ON t.id = tm.tenant_id
  WHERE tm.user_id = p_user_id AND COALESCE(tm.is_active, true)
  ORDER BY tm.joined_at LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT email, coalesce(c->>'name', raw_user_meta_data->>'full_name')
    INTO v_email, v_name
  FROM auth.users WHERE id = p_user_id;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;
  v_name := coalesce(nullif(trim(v_name), ''), split_part(v_email, '@', 1));
  v_slug := public.unique_tenant_slug(v_name);

  -- auth.uid() é nulo aqui (gatilho/definer), então o protect_tenant_billing deixa passar:
  -- os campos de cobrança são definidos explicitamente como teste de 7 dias.
  INSERT INTO public.tenants (id, name, slug, cnpj, phone, email, cep, street, number, complement,
                              neighborhood, city, state, latitude, longitude,
                              plan_status, trial_ends_at, plan_id, plan, is_active)
  VALUES (v_tenant_id, v_name, v_slug,
          nullif(regexp_replace(coalesce(c->>'cnpj', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(c->>'phone', ''), '\D', '', 'g'), ''),
          coalesce(nullif(c->>'email', ''), v_email),
          nullif(regexp_replace(coalesce(c->>'cep', ''), '\D', '', 'g'), ''),
          nullif(c->>'street', ''), nullif(c->>'number', ''), nullif(c->>'complement', ''),
          nullif(c->>'neighborhood', ''), nullif(c->>'city', ''), nullif(c->>'state', ''),
          nullif(c->>'latitude', '')::numeric, nullif(c->>'longitude', '')::numeric,
          'trial', now() + interval '7 days', NULL, NULL, true);

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (v_tenant_id, p_user_id, 'owner', true);

  INSERT INTO public.tenant_onboarding (tenant_id, completed, completed_steps)
  VALUES (v_tenant_id, false, '{}')
  ON CONFLICT (tenant_id) DO NOTHING;

  -- Aceite dos Termos de Uso e da Política de Privacidade feito na tela de cadastro
  IF nullif(c->>'accepted_terms_version', '') IS NOT NULL THEN
    INSERT INTO public.legal_acceptances (user_id, tenant_id, document, version, accepted_at, user_agent)
    SELECT p_user_id, v_tenant_id, d, c->>'accepted_terms_version',
           coalesce(nullif(c->>'accepted_terms_at', '')::timestamptz, now()),
           left(c->>'accepted_terms_user_agent', 400)
    FROM unnest(ARRAY['terms', 'privacy']) AS d
    ON CONFLICT (user_id, document, version) DO NOTHING;
  END IF;

  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'pending_company'
  WHERE id = p_user_id;

  RETURN v_slug;
END;
$$;
