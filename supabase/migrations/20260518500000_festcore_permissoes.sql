-- FestCore — Etapa P: permissões por tela para cada pessoa da equipe.
-- tenant_members.permissions: lista de telas liberadas (jsonb array). NULL = tudo (compatível com quem já estava na equipe).
-- Dono e administrador sempre veem tudo. Telas: agenda, visitas, clientes, orcamentos, contratos, financeiro,
-- relatorios, site, configuracoes. Sem "financeiro", o servidor também esconde despesas, entradas e equipe.

ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS permissions jsonb;
ALTER TABLE public.tenant_invites ADD COLUMN IF NOT EXISTS permissions jsonb;

CREATE OR REPLACE FUNCTION public.valid_screens(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT p IS NULL OR (jsonb_typeof(p) = 'array' AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(p) x
    WHERE x NOT IN ('agenda','visitas','clientes','orcamentos','contratos','financeiro','relatorios','site','configuracoes')))
$$;

-- A pessoa logada pode ver esta tela nesta empresa?
CREATE OR REPLACE FUNCTION public.member_can(p_tenant uuid, p_screen text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT public.is_platform_admin() OR EXISTS (
    SELECT 1 FROM public.tenant_members m
     WHERE m.tenant_id = p_tenant AND m.user_id = auth.uid() AND m.is_active
       AND (m.role IN ('owner','admin') OR m.permissions IS NULL OR m.permissions ? p_screen))
$$;
REVOKE ALL ON FUNCTION public.member_can(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.member_can(uuid, text) TO authenticated;

-- Dados só do financeiro: quem não tem a tela "financeiro" não lê nem grava
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','manual_entries','employee_payments','employees'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_members_all ON public.%I', t);
    EXECUTE format($p$CREATE POLICY tenant_members_all ON public.%I FOR ALL TO authenticated
      USING (tenant_id IN (SELECT public.current_tenant_ids()) AND public.member_can(tenant_id, 'financeiro'))
      WITH CHECK (tenant_id IN (SELECT public.current_tenant_ids()) AND public.member_can(tenant_id, 'financeiro'))$p$, t);
  END LOOP;
END $$;

-- Lista da equipe com as permissões
CREATE OR REPLACE FUNCTION public.team_list(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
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
               'id', m.id, 'user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at, 'permissions', m.permissions,
               'email', u.email, 'name', coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)))
             ORDER BY (m.role = 'owner') DESC, m.joined_at)
      FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
      WHERE m.tenant_id = p_tenant AND m.is_active), '[]'::jsonb),
    'invites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'token', i.token, 'permissions', i.permissions,
                                          'expires_at', i.expires_at, 'created_at', i.created_at)
             ORDER BY i.created_at DESC)
      FROM public.tenant_invites i
      WHERE i.tenant_id = p_tenant AND i.status = 'pending' AND i.expires_at > now()
        AND public.team_is_manager(p_tenant)), '[]'::jsonb)
  );
END;
$function$;

-- Convite com permissões
DROP FUNCTION IF EXISTS public.team_invite(uuid, text, text);
CREATE OR REPLACE FUNCTION public.team_invite(p_tenant uuid, p_email text, p_role text DEFAULT 'member', p_perms jsonb DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_email text := lower(trim(p_email));
  v_used integer;
  v_token text;
  v_perms jsonb := CASE WHEN p_role = 'admin' THEN NULL ELSE p_perms END;
BEGIN
  IF NOT public.team_is_manager(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode convidar'; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF NOT public.valid_screens(v_perms) THEN RAISE EXCEPTION 'Permissões inválidas'; END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
             WHERE m.tenant_id = p_tenant AND m.is_active AND lower(u.email) = v_email) THEN
    RAISE EXCEPTION 'Essa pessoa já faz parte da equipe';
  END IF;
  SELECT token INTO v_token FROM public.tenant_invites
   WHERE tenant_id = p_tenant AND lower(email) = v_email AND status = 'pending' AND expires_at > now()
   LIMIT 1;
  IF v_token IS NOT NULL THEN
    UPDATE public.tenant_invites SET role = p_role, permissions = v_perms WHERE token = v_token;
    RETURN v_token;
  END IF;
  SELECT (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active)
       + (SELECT count(*) FROM public.tenant_invites WHERE tenant_id = p_tenant AND status = 'pending' AND expires_at > now())
    INTO v_used;
  IF v_used >= public.tenant_user_limit(p_tenant) THEN
    RAISE EXCEPTION 'Limite de usuários do seu plano atingido';
  END IF;
  INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by, permissions)
  VALUES (p_tenant, v_email, p_role, auth.uid(), v_perms)
  RETURNING token INTO v_token;
  RETURN v_token;
END;
$function$;
REVOKE ALL ON FUNCTION public.team_invite(uuid, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_invite(uuid, text, text, jsonb) TO authenticated;

-- Aceitar convite leva as permissões junto
CREATE OR REPLACE FUNCTION public.team_invite_accept(p_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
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
    RETURN v_slug;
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
    UPDATE public.tenant_members SET is_active = true, role = v_inv.role, permissions = v_inv.permissions, joined_at = now()
     WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid;
  ELSE
    INSERT INTO public.tenant_members (tenant_id, user_id, role, permissions) VALUES (v_inv.tenant_id, v_uid, v_inv.role, v_inv.permissions);
  END IF;
  UPDATE public.tenant_invites SET status = 'accepted', accepted_by = v_uid, accepted_at = now() WHERE id = v_inv.id;
  RETURN v_slug;
END;
$function$;

-- Mudar função e telas de alguém da equipe (dono ou administrador)
CREATE OR REPLACE FUNCTION public.team_set_access(p_member uuid, p_role text, p_perms jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_row public.tenant_members;
BEGIN
  SELECT * INTO v_row FROM public.tenant_members WHERE id = p_member AND is_active;
  IF v_row.id IS NULL OR NOT public.team_is_manager(v_row.tenant_id) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF v_row.role = 'owner' THEN RAISE EXCEPTION 'O dono sempre tem acesso a tudo'; END IF;
  IF v_row.user_id = auth.uid() THEN RAISE EXCEPTION 'Você não pode mudar o seu próprio acesso'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF NOT public.valid_screens(p_perms) THEN RAISE EXCEPTION 'Permissões inválidas'; END IF;
  UPDATE public.tenant_members SET role = p_role, permissions = CASE WHEN p_role = 'admin' THEN NULL ELSE p_perms END
   WHERE id = p_member;
END;
$function$;
REVOKE ALL ON FUNCTION public.team_set_access(uuid, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_set_access(uuid, text, jsonb) TO authenticated;
