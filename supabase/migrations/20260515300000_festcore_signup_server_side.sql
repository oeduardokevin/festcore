-- FestCore: cadastro do espaço feito no servidor.
-- Antes, o navegador criava a empresa logo depois do signUp. Com a confirmação de e-mail ligada
-- não existe sessão nesse momento, então a empresa nunca era criada (e a tela dizia que tinha sido).
-- Agora os dados da empresa vão junto no signUp (user_metadata.pending_company) e a empresa é criada:
--   * na hora, se já houver sessão (RPC complete_signup), ou
--   * quando o e-mail for confirmado (gatilho em auth.users), ou
--   * no primeiro login (o app chama complete_signup de novo, sem duplicar).

CREATE OR REPLACE FUNCTION public.unique_tenant_slug(p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base text := left(coalesce(nullif(public.slugify_public(p_name), ''), 'espaco'), 40);
  v_slug text := v_base;
  i int := 2;
BEGIN
  WHILE EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) LOOP
    v_slug := v_base || '-' || i;
    i := i + 1;
  END LOOP;
  RETURN v_slug;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.unique_tenant_slug(text) FROM PUBLIC, anon, authenticated;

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

  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'pending_company'
  WHERE id = p_user_id;

  RETURN v_slug;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_tenant_for_user(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- Chamado pelo app (logado). Idempotente: se a empresa já existe, só devolve o slug.
CREATE OR REPLACE FUNCTION public.complete_signup(p_company jsonb DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_company jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Faça login para concluir o cadastro';
  END IF;
  SELECT coalesce(p_company, raw_user_meta_data->'pending_company') INTO v_company
  FROM auth.users WHERE id = v_uid;
  IF v_company IS NULL AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid) THEN
    RETURN NULL; -- usuário sem empresa e sem dados pendentes (ex.: convidado da equipe)
  END IF;
  RETURN public.create_tenant_for_user(v_uid, v_company);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.complete_signup(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_signup(jsonb) TO authenticated;

-- Quando o e-mail é confirmado (ou o usuário já nasce confirmado), cria a empresa pendente.
CREATE OR REPLACE FUNCTION public.handle_signup_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.email_confirmed_at IS NULL)
     AND NEW.raw_user_meta_data ? 'pending_company' THEN
    BEGIN
      PERFORM public.create_tenant_for_user(NEW.id, NEW.raw_user_meta_data->'pending_company');
    EXCEPTION WHEN OTHERS THEN
      -- nunca impedir o login por causa disso; o app tenta de novo no primeiro acesso
      RAISE WARNING 'create_tenant_for_user falhou para %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_signup_confirmed ON auth.users;
CREATE TRIGGER trg_signup_confirmed
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_signup_confirmed();
