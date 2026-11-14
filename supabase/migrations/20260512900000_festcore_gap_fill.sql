-- FestCore: objetos que eram usados pelo app/migrations mas nunca foram criados por migration.
-- Seguro para rodar mais de uma vez.

-- 1) Função de admin da plataforma (dono do FestCore)
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;

-- 2) Promover um usuário a admin da plataforma pelo e-mail (só via SQL/service_role)
CREATE OR REPLACE FUNCTION public.add_platform_admin_by_email(p_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid;
BEGIN
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_email)) LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário % não encontrado. Crie a conta no app primeiro.', p_email;
  END IF;
  INSERT INTO public.platform_admins(user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  RETURN v_user;
END;
$$;

-- 3) Comprovantes de pagamento de plano (Pix manual do FestCore)
CREATE TABLE IF NOT EXISTS public.payment_proofs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id     uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  amount      numeric(10,2) NOT NULL DEFAULT 0,
  proof_url   text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_proofs_tenant ON public.payment_proofs(tenant_id);
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.payment_proofs TO authenticated;
GRANT ALL ON public.payment_proofs TO service_role;

-- 4) Buckets de arquivos usados pelo app
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-assets', 'tenant-assets', true),
       ('payment-proofs', 'payment-proofs', true)
ON CONFLICT (id) DO NOTHING;

-- 5) A tela de cadastro envia "plan: 'free'" ao criar a empresa; sem esta coluna o cadastro falha.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS plan text DEFAULT 'free';

-- 6) public_book_visit ordena os membros por created_at, que não existia (dava erro ao agendar visita)
ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
