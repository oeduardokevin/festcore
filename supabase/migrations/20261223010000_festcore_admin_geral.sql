-- FestCore: tornar o dono de uma empresa "administrador geral" (mesmos acessos do painel admin).
-- Admin geral = linha em public.platform_admins (todas as telas, funções e regras do banco já usam essa tabela).
-- Só quem já é admin geral pode dar ou tirar. Ninguém tira o próprio acesso e nunca fica zero admins.
-- Cada mudança fica registrada em public.platform_admin_audit. Seguro para rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS public.platform_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL,
  target_email text,
  tenant_id uuid,
  action text NOT NULL CHECK (action IN ('grant', 'revoke')),
  done_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_admin_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_admin_audit_select" ON public.platform_admin_audit;
CREATE POLICY "platform_admin_audit_select" ON public.platform_admin_audit
  FOR SELECT TO authenticated USING (public.is_platform_admin());

-- Dono de cada empresa e se ele já é admin geral (só para admins)
CREATE OR REPLACE FUNCTION public.admin_tenant_owners()
RETURNS TABLE (tenant_id uuid, user_id uuid, email text, is_admin boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT DISTINCT ON (tm.tenant_id) tm.tenant_id, tm.user_id, u.email::text,
         EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = tm.user_id)
    FROM public.tenant_members tm
    JOIN auth.users u ON u.id = tm.user_id
   WHERE tm.is_active IS DISTINCT FROM false
   ORDER BY tm.tenant_id, (tm.role = 'owner') DESC, tm.joined_at;
END $$;

-- Dar ou tirar o acesso de admin geral do dono da empresa
CREATE OR REPLACE FUNCTION public.admin_set_platform_admin(p_tenant_id uuid, p_make_admin boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid; v_email text;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501';
  END IF;

  SELECT tm.user_id, u.email INTO v_user, v_email
    FROM public.tenant_members tm JOIN auth.users u ON u.id = tm.user_id
   WHERE tm.tenant_id = p_tenant_id AND tm.is_active IS DISTINCT FROM false
   ORDER BY (tm.role = 'owner') DESC, tm.joined_at
   LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Esta empresa não tem um dono com login';
  END IF;

  IF p_make_admin THEN
    INSERT INTO public.platform_admins (user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
    IF FOUND THEN
      INSERT INTO public.platform_admin_audit (target_user_id, target_email, tenant_id, action, done_by)
      VALUES (v_user, v_email, p_tenant_id, 'grant', auth.uid());
    END IF;
  ELSE
    IF v_user = auth.uid() THEN
      RAISE EXCEPTION 'Você não pode tirar o seu próprio acesso de administrador';
    END IF;
    IF (SELECT count(*) FROM public.platform_admins) <= 1 THEN
      RAISE EXCEPTION 'A plataforma precisa ter pelo menos um administrador';
    END IF;
    DELETE FROM public.platform_admins WHERE user_id = v_user;
    IF FOUND THEN
      INSERT INTO public.platform_admin_audit (target_user_id, target_email, tenant_id, action, done_by)
      VALUES (v_user, v_email, p_tenant_id, 'revoke', auth.uid());
    END IF;
  END IF;
  RETURN p_make_admin;
END $$;

REVOKE ALL ON FUNCTION public.admin_tenant_owners() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_platform_admin(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_tenant_owners() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_platform_admin(uuid, boolean) TO authenticated;
