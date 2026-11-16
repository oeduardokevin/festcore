-- FestCore — Etapa N: clientes sem duplicar (CPF e WhatsApp únicos por espaço) e backup automático diário.

-- ── Clientes sem duplicar ──
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS cpf_key text
  GENERATED ALWAYS AS (NULLIF(regexp_replace(COALESCE(cpf, ''), '\D', '', 'g'), '')) STORED;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS phone_key text
  GENERATED ALWAYS AS (CASE WHEN length(regexp_replace(COALESCE(phone, ''), '\D', '', 'g')) >= 10
                            THEN right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 11) END) STORED;
CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_cpf_uniq   ON public.clients (tenant_id, cpf_key)   WHERE cpf_key IS NOT NULL AND length(cpf_key) = 11;
CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_phone_uniq ON public.clients (tenant_id, phone_key) WHERE phone_key IS NOT NULL;

-- Cliente já cadastrado com o mesmo CPF ou WhatsApp (para o aviso antes de salvar)
CREATE OR REPLACE FUNCTION public.find_client_match(p_tenant uuid, p_cpf text, p_phone text, p_except uuid DEFAULT NULL)
RETURNS TABLE(id uuid, name text, match text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT c.id, c.name,
         CASE WHEN c.cpf_key = NULLIF(regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g'), '') THEN 'cpf' ELSE 'telefone' END
  FROM public.clients c
  WHERE c.tenant_id = p_tenant
    AND p_tenant IN (SELECT public.current_tenant_ids())
    AND (p_except IS NULL OR c.id <> p_except)
    AND ((length(regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g')) = 11 AND c.cpf_key = regexp_replace(p_cpf, '\D', '', 'g'))
      OR (length(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g')) >= 10 AND c.phone_key = right(regexp_replace(p_phone, '\D', '', 'g'), 11)))
  ORDER BY 3 LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.find_client_match(uuid, text, text, uuid) TO authenticated;

-- Possíveis repetidos já cadastrados: mesmo nome (sem acento/maiúsculas) dentro do espaço
CREATE OR REPLACE FUNCTION public.client_duplicates(p_tenant uuid)
RETURNS TABLE(keep_id uuid, keep_name text, drop_id uuid, drop_name text, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH c AS (
    SELECT id, name, created_at,
           lower(regexp_replace(translate(btrim(name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'), '\s+', ' ', 'g')) AS k,
           (SELECT count(*) FROM public.contracts x WHERE x.client_id = clients.id) AS n
    FROM public.clients
    WHERE tenant_id = p_tenant AND p_tenant IN (SELECT public.current_tenant_ids()) AND length(btrim(name)) >= 3
  )
  SELECT a.id, a.name, b.id, b.name, 'Mesmo nome'
  FROM c a JOIN c b ON a.k = b.k AND (a.n > b.n OR (a.n = b.n AND a.created_at < b.created_at) OR (a.n = b.n AND a.created_at = b.created_at AND a.id < b.id))
  LIMIT 50;
$$;
GRANT EXECUTE ON FUNCTION public.client_duplicates(uuid) TO authenticated;

-- Juntar dois cadastros: contratos, visitas e orçamentos passam para o que fica; dados vazios são completados
CREATE OR REPLACE FUNCTION public.merge_clients(p_keep uuid, p_drop uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE k public.clients%ROWTYPE; d public.clients%ROWTYPE; n_c int; n_v int; n_b int;
BEGIN
  SELECT * INTO k FROM public.clients WHERE id = p_keep;
  SELECT * INTO d FROM public.clients WHERE id = p_drop;
  IF k.id IS NULL OR d.id IS NULL OR k.id = d.id THEN RAISE EXCEPTION 'Clientes inválidos'; END IF;
  IF k.tenant_id IS DISTINCT FROM d.tenant_id OR k.tenant_id NOT IN (SELECT public.current_tenant_ids()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = k.tenant_id AND user_id = auth.uid() AND is_active AND role IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'Só o dono ou um administrador pode juntar clientes';
  END IF;
  UPDATE public.contracts SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_c = ROW_COUNT;
  UPDATE public.visits    SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_v = ROW_COUNT;
  UPDATE public.budgets   SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_b = ROW_COUNT;
  DELETE FROM public.clients WHERE id = d.id;
  UPDATE public.clients SET
    cpf = COALESCE(NULLIF(cpf, ''), d.cpf, ''),
    phone = COALESCE(NULLIF(phone, ''), d.phone, ''),
    email = COALESCE(NULLIF(email, ''), d.email, ''),
    address = COALESCE(NULLIF(address, ''), d.address),
    address_street = COALESCE(NULLIF(address_street, ''), d.address_street),
    address_number = COALESCE(NULLIF(address_number, ''), d.address_number),
    address_complement = COALESCE(NULLIF(address_complement, ''), d.address_complement),
    address_neighborhood = COALESCE(NULLIF(address_neighborhood, ''), d.address_neighborhood),
    address_city = COALESCE(NULLIF(address_city, ''), d.address_city),
    address_state = COALESCE(NULLIF(address_state, ''), d.address_state),
    address_zip = COALESCE(NULLIF(address_zip, ''), d.address_zip),
    notes = CASE WHEN COALESCE(d.notes, '') = '' OR d.notes = notes THEN notes ELSE btrim(COALESCE(notes, '') || E'\n' || d.notes) END
  WHERE id = k.id;
  RETURN jsonb_build_object('contracts', n_c, 'visits', n_v, 'budgets', n_b);
END $$;
GRANT EXECUTE ON FUNCTION public.merge_clients(uuid, uuid) TO authenticated;

-- ── Backup automático ──
CREATE TABLE IF NOT EXISTS public.tenant_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto', 'manual')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  size_bytes integer NOT NULL DEFAULT 0,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS tenant_backups_tenant_idx ON public.tenant_backups (tenant_id, created_at DESC);
ALTER TABLE public.tenant_backups ENABLE ROW LEVEL SECURITY;
-- Ninguém lê direto: lista e download só pelas funções abaixo (dono/admin)
REVOKE ALL ON public.tenant_backups FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.tenant_snapshot(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT jsonb_build_object(
    'versao', 1,
    'gerado_em', now(),
    'espaco', (SELECT to_jsonb(t) - 'mercadopago_access_token' - 'google_calendar_token' - 'stripe_customer_id' - 'stripe_subscription_id' FROM public.tenants t WHERE t.id = p_tenant),
    'clientes', COALESCE((SELECT jsonb_agg(to_jsonb(x) - 'cpf_key' - 'phone_key' ORDER BY x.created_at) FROM public.clients x WHERE x.tenant_id = p_tenant), '[]'),
    'contratos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.event_date) FROM public.contracts x WHERE x.tenant_id = p_tenant), '[]'),
    'assinaturas', COALESCE((SELECT jsonb_agg(to_jsonb(x) - 'token' ORDER BY x.created_at) FROM public.contract_signatures x WHERE x.tenant_id = p_tenant), '[]'),
    'pagamentos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.payments x WHERE x.tenant_id = p_tenant), '[]'),
    'entradas_avulsas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.manual_entries x WHERE x.tenant_id = p_tenant), '[]'),
    'despesas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.expenses x WHERE x.tenant_id = p_tenant), '[]'),
    'visitas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.visit_date) FROM public.visits x WHERE x.tenant_id = p_tenant), '[]'),
    'orcamentos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM public.budgets x WHERE x.tenant_id = p_tenant), '[]'),
    'itens_orcamento', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM public.budget_items i JOIN public.budgets b ON b.id = i.budget_id WHERE b.tenant_id = p_tenant), '[]'),
    'bloqueios', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.start_date) FROM public.date_blocks x WHERE x.tenant_id = p_tenant), '[]'),
    'documentos', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM public.documents x WHERE x.tenant_id = p_tenant), '[]'),
    'funcionarios', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM public.employees x WHERE x.tenant_id = p_tenant), '[]')
  );
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_snapshot(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tenant_backup_save(p_tenant uuid, p_kind text, p_user uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v jsonb; v_id uuid;
BEGIN
  v := public.tenant_snapshot(p_tenant);
  INSERT INTO public.tenant_backups (tenant_id, kind, created_by, data, size_bytes, counts)
  VALUES (p_tenant, p_kind, p_user, v, octet_length(v::text), jsonb_build_object(
    'clientes', jsonb_array_length(v->'clientes'), 'contratos', jsonb_array_length(v->'contratos'),
    'pagamentos', jsonb_array_length(v->'pagamentos'), 'visitas', jsonb_array_length(v->'visitas'),
    'despesas', jsonb_array_length(v->'despesas'), 'orcamentos', jsonb_array_length(v->'orcamentos')))
  RETURNING id INTO v_id;
  -- Guarda 30 dias de cópias automáticas (sempre ao menos as 7 mais novas) e as 10 manuais mais novas
  DELETE FROM public.tenant_backups b WHERE b.tenant_id = p_tenant AND b.kind = 'auto' AND b.created_at < now() - interval '30 days'
    AND b.id NOT IN (SELECT id FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'auto' ORDER BY created_at DESC LIMIT 7);
  DELETE FROM public.tenant_backups b WHERE b.tenant_id = p_tenant AND b.kind = 'manual'
    AND b.id NOT IN (SELECT id FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'manual' ORDER BY created_at DESC LIMIT 10);
  RETURN v_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.tenant_backup_save(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- Cópia diária de todos os espaços com acesso (teste grátis válido ou plano em dia)
CREATE OR REPLACE FUNCTION public.run_daily_backups()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE t record; n int := 0;
BEGIN
  FOR t IN SELECT id FROM public.tenants WHERE is_active AND NOT COALESCE(access_blocked, false)
           AND ((plan_status = 'trial' AND trial_ends_at > now() - interval '30 days') OR plan_status IN ('active', 'past_due'))
  LOOP
    BEGIN
      PERFORM public.tenant_backup_save(t.id, 'auto', NULL);
      n := n + 1;
    EXCEPTION WHEN others THEN
      RAISE WARNING 'backup % falhou: %', t.id, SQLERRM;
    END;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.run_daily_backups() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = p_tenant AND user_id = auth.uid() AND is_active AND role IN ('owner', 'admin'));
$$;

CREATE OR REPLACE FUNCTION public.backups_list(p_tenant uuid)
RETURNS TABLE(id uuid, kind text, created_at timestamptz, counts jsonb, size_bytes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT b.id, b.kind, b.created_at, b.counts, b.size_bytes FROM public.tenant_backups b
  WHERE b.tenant_id = p_tenant AND public.is_tenant_admin(p_tenant)
  ORDER BY b.created_at DESC LIMIT 60;
$$;

CREATE OR REPLACE FUNCTION public.backup_download(p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT b.data FROM public.tenant_backups b WHERE b.id = p_id AND public.is_tenant_admin(b.tenant_id);
$$;

CREATE OR REPLACE FUNCTION public.backup_now(p_tenant uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NOT public.is_tenant_admin(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode fazer backup'; END IF;
  IF (SELECT count(*) FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'manual' AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'Limite de 5 cópias manuais por dia. As automáticas continuam todo dia.';
  END IF;
  RETURN public.tenant_backup_save(p_tenant, 'manual', auth.uid());
END $$;

GRANT EXECUTE ON FUNCTION public.is_tenant_admin(uuid), public.backups_list(uuid), public.backup_download(uuid), public.backup_now(uuid) TO authenticated;

DO $$ BEGIN PERFORM cron.unschedule('festcore-backup-diario'); EXCEPTION WHEN others THEN NULL; END $$;
SELECT cron.schedule('festcore-backup-diario', '15 6 * * *', 'SELECT public.run_daily_backups();');
