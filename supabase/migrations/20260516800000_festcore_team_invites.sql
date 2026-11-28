-- FestCore — Equipe de verdade: convites por link, limite de usuários do plano, lista e remoção.
-- Antes: o botão "Convidar" só mostrava uma mensagem e a lista não enxergava os outros membros.

CREATE TABLE IF NOT EXISTS public.tenant_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email       text NOT NULL,
  role        text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  token       text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','canceled')),
  invited_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '14 days',
  created_at  timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz
);
CREATE INDEX IF NOT EXISTS tenant_invites_tenant_idx ON public.tenant_invites (tenant_id, status);
ALTER TABLE public.tenant_invites ENABLE ROW LEVEL SECURITY;
-- Sem políticas: tudo passa pelas funções abaixo (security definer).

-- Limite de usuários: plano pago ativo → max_users_count; teste grátis → 15; sem plano → 1
CREATE OR REPLACE FUNCTION public.tenant_user_limit(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN 15
    WHEN t.plan_status IN ('active','past_due') AND NOT coalesce(t.plan_expires_at < now(), false)
      THEN coalesce(p.max_users_count, 1)
    ELSE 1 END
  FROM public.tenants t LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant;
$$;

CREATE OR REPLACE FUNCTION public.team_is_manager(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.tenant_members
                 WHERE tenant_id = p_tenant AND user_id = auth.uid() AND is_active AND role IN ('owner','admin'))
      OR public.is_platform_admin();
$$;

-- Lista de membros + convites pendentes (qualquer membro vê)
CREATE OR REPLACE FUNCTION public.team_list(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT (p_tenant IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Sem acesso a esta empresa';
  END IF;
  RETURN jsonb_build_object(
    'limit', public.tenant_user_limit(p_tenant),
    'can_manage', public.team_is_manager(p_tenant),
    'me', auth.uid(),
    'members', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at,
               'email', u.email, 'name', coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)))
             ORDER BY (m.role = 'owner') DESC, m.joined_at)
      FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
      WHERE m.tenant_id = p_tenant AND m.is_active), '[]'::jsonb),
    'invites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'token', i.token,
                                          'expires_at', i.expires_at, 'created_at', i.created_at)
             ORDER BY i.created_at DESC)
      FROM public.tenant_invites i
      WHERE i.tenant_id = p_tenant AND i.status = 'pending' AND i.expires_at > now()
        AND public.team_is_manager(p_tenant)), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.team_invite(p_tenant uuid, p_email text, p_role text DEFAULT 'member')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_used integer;
  v_token text;
BEGIN
  IF NOT public.team_is_manager(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode convidar'; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
             WHERE m.tenant_id = p_tenant AND m.is_active AND lower(u.email) = v_email) THEN
    RAISE EXCEPTION 'Essa pessoa já faz parte da equipe';
  END IF;

  -- Já existe convite aberto para esse e-mail: devolve o mesmo link
  SELECT token INTO v_token FROM public.tenant_invites
   WHERE tenant_id = p_tenant AND lower(email) = v_email AND status = 'pending' AND expires_at > now()
   LIMIT 1;
  IF v_token IS NOT NULL THEN
    UPDATE public.tenant_invites SET role = p_role WHERE token = v_token;
    RETURN v_token;
  END IF;

  SELECT (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active)
       + (SELECT count(*) FROM public.tenant_invites WHERE tenant_id = p_tenant AND status = 'pending' AND expires_at > now())
    INTO v_used;
  IF v_used >= public.tenant_user_limit(p_tenant) THEN
    RAISE EXCEPTION 'Limite de usuários do seu plano atingido';
  END IF;

  INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by)
  VALUES (p_tenant, v_email, p_role, auth.uid())
  RETURNING token INTO v_token;
  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.team_invite_cancel(p_invite uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.tenant_invites WHERE id = p_invite;
  IF v_tenant IS NULL OR NOT public.team_is_manager(v_tenant) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  UPDATE public.tenant_invites SET status = 'canceled' WHERE id = p_invite AND status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION public.team_remove(p_member uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.tenant_members;
BEGIN
  SELECT * INTO v_row FROM public.tenant_members WHERE id = p_member;
  IF v_row.id IS NULL OR NOT public.team_is_manager(v_row.tenant_id) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF v_row.role = 'owner' THEN RAISE EXCEPTION 'O dono da conta não pode ser removido'; END IF;
  UPDATE public.tenant_members SET is_active = false WHERE id = p_member;
END;
$$;

-- Página do convite (pode ser aberta sem login): mostra só o necessário
CREATE OR REPLACE FUNCTION public.team_invite_info(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
           'tenant_name', t.name, 'logo_url', t.logo_url, 'email', i.email, 'role', i.role,
           'status', CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END,
           'invited_by', coalesce(u.raw_user_meta_data->>'full_name', NULL))
  FROM public.tenant_invites i
  JOIN public.tenants t ON t.id = i.tenant_id
  LEFT JOIN auth.users u ON u.id = i.invited_by
  WHERE i.token = p_token;
$$;

CREATE OR REPLACE FUNCTION public.team_invite_accept(p_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.tenant_invites;
  v_slug text;
  v_used integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Entre na sua conta para aceitar o convite'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT * INTO v_inv FROM public.tenant_invites WHERE token = p_token FOR UPDATE;
  IF v_inv.id IS NULL OR v_inv.status = 'canceled' THEN RAISE EXCEPTION 'Convite não encontrado ou cancelado'; END IF;
  SELECT slug INTO v_slug FROM public.tenants WHERE id = v_inv.tenant_id;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid AND is_active) THEN
    RETURN v_slug;  -- já é da equipe
  END IF;
  IF v_inv.status = 'accepted' THEN RAISE EXCEPTION 'Este convite já foi usado'; END IF;
  IF v_inv.expires_at <= now() THEN RAISE EXCEPTION 'Este convite venceu. Peça um novo link'; END IF;
  IF lower(v_inv.email) <> v_email THEN
    RAISE EXCEPTION 'Este convite é para %. Entre com esse e-mail.', v_inv.email;
  END IF;

  SELECT count(*) INTO v_used FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND is_active;
  IF v_used >= public.tenant_user_limit(v_inv.tenant_id) THEN
    RAISE EXCEPTION 'A equipe deste espaço já está no limite do plano';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid) THEN
    UPDATE public.tenant_members SET is_active = true, role = v_inv.role, joined_at = now()
     WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid;
  ELSE
    INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES (v_inv.tenant_id, v_uid, v_inv.role);
  END IF;
  UPDATE public.tenant_invites SET status = 'accepted', accepted_by = v_uid, accepted_at = now() WHERE id = v_inv.id;
  RETURN v_slug;
END;
$$;

-- Cadastro com confirmação de e-mail vindo de um convite: entra na equipe em vez de criar empresa
CREATE OR REPLACE FUNCTION public.complete_signup(p_company jsonb DEFAULT NULL::jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_company jsonb;
  v_invite text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login para concluir o cadastro'; END IF;
  SELECT coalesce(p_company, raw_user_meta_data->'pending_company'), raw_user_meta_data->>'pending_invite'
    INTO v_company, v_invite FROM auth.users WHERE id = v_uid;
  IF p_company IS NULL AND v_invite IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid AND is_active) THEN
    BEGIN
      RETURN public.team_invite_accept(v_invite);
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
  END IF;
  IF v_company IS NULL AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid) THEN
    RETURN NULL;
  END IF;
  RETURN public.create_tenant_for_user(v_uid, v_company);
END;
$function$;

REVOKE ALL ON FUNCTION public.tenant_user_limit(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_is_manager(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_list(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite(uuid, text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite_cancel(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_remove(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite_accept(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tenant_user_limit(uuid), public.team_is_manager(uuid), public.team_list(uuid),
  public.team_invite(uuid, text, text), public.team_invite_cancel(uuid), public.team_remove(uuid),
  public.team_invite_accept(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.team_invite_info(text) TO anon, authenticated;
