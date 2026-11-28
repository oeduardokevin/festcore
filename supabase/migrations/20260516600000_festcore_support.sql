-- Etapa G: suporte dentro do sistema (empresa ↔ administrador da plataforma)

-- Correção da Etapa F: current_tenant_ids() devolve um conjunto (não uma lista)
CREATE OR REPLACE FUNCTION public.get_getting_started(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb;
BEGIN
  IF NOT (p_tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'sem acesso';
  END IF;
  SELECT jsonb_build_object(
    'clients',   (SELECT count(*) FROM public.clients   WHERE tenant_id = p_tenant_id),
    'contracts', (SELECT count(*) FROM public.contracts WHERE tenant_id = p_tenant_id),
    'payments',  (SELECT count(*) FROM public.payments  WHERE tenant_id = p_tenant_id),
    'visits',    (SELECT count(*) FROM public.visits    WHERE tenant_id = p_tenant_id)
  ) INTO r;
  RETURN r;
END $$;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  subject text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_sender text CHECK (last_sender IN ('tenant','admin','system')),
  last_preview text,
  waiting_since timestamptz,              -- desde quando a empresa espera resposta (null = respondido)
  first_response_at timestamptz,
  unread_tenant int NOT NULL DEFAULT 0,
  unread_admin int NOT NULL DEFAULT 0,
  closed_at timestamptz,
  closed_by text CHECK (closed_by IN ('tenant','admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_tickets_tenant_idx ON public.support_tickets (tenant_id, status, last_message_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets (status, last_message_at DESC);
-- No máximo um atendimento aberto por empresa
CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_one_open ON public.support_tickets (tenant_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('tenant','admin','system')),
  sender_name text,
  body text NOT NULL DEFAULT '',
  attachment_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON public.support_messages (ticket_id, created_at);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

-- Leitura: equipe da empresa ou administrador. Escrita só pelas funções abaixo.
DROP POLICY IF EXISTS support_tickets_read ON public.support_tickets;
CREATE POLICY support_tickets_read ON public.support_tickets FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());
DROP POLICY IF EXISTS support_messages_read ON public.support_messages;
CREATE POLICY support_messages_read ON public.support_messages FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());

-- Enviar mensagem (abre atendimento novo se a empresa não tiver um aberto)
CREATE OR REPLACE FUNCTION public.support_send(
  p_tenant_id uuid, p_body text, p_attachment text DEFAULT NULL, p_ticket_id uuid DEFAULT NULL, p_as_admin boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_ticket public.support_tickets;
  v_body text := left(coalesce(trim(p_body), ''), 4000);
  v_name text;
  v_msg uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'sem sessão'; END IF;
  IF v_body = '' AND p_attachment IS NULL THEN RAISE EXCEPTION 'mensagem vazia'; END IF;

  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'admin';
    SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
    IF v_ticket.id IS NULL THEN RAISE EXCEPTION 'atendimento não encontrado'; END IF;
    IF v_ticket.status <> 'open' THEN RAISE EXCEPTION 'atendimento encerrado'; END IF;
    v_name := 'Suporte FestCore';
  ELSE
    IF NOT (p_tenant_id IN (SELECT public.current_tenant_ids())) THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'tenant';
    SELECT * INTO v_ticket FROM public.support_tickets WHERE tenant_id = p_tenant_id AND status = 'open' LIMIT 1;
    IF v_ticket.id IS NULL THEN
      INSERT INTO public.support_tickets (tenant_id, created_by, subject, waiting_since)
      VALUES (p_tenant_id, v_uid, left(v_body, 80), now())
      RETURNING * INTO v_ticket;
    END IF;
    SELECT coalesce(raw_user_meta_data->>'full_name', email) INTO v_name FROM auth.users WHERE id = v_uid;
  END IF;

  -- Anexo só dentro da pasta da própria empresa
  IF p_attachment IS NOT NULL AND split_part(p_attachment, '/', 1) <> v_ticket.tenant_id::text THEN
    RAISE EXCEPTION 'anexo inválido';
  END IF;

  INSERT INTO public.support_messages (ticket_id, tenant_id, sender_id, sender_role, sender_name, body, attachment_path)
  VALUES (v_ticket.id, v_ticket.tenant_id, v_uid, v_role, v_name, v_body, p_attachment)
  RETURNING id INTO v_msg;

  UPDATE public.support_tickets SET
    last_message_at = now(),
    last_sender = v_role,
    last_preview = CASE WHEN v_body = '' THEN '📷 Imagem' ELSE left(v_body, 140) END,
    unread_admin = CASE WHEN v_role = 'tenant' THEN unread_admin + 1 ELSE unread_admin END,
    unread_tenant = CASE WHEN v_role = 'admin' THEN unread_tenant + 1 ELSE unread_tenant END,
    waiting_since = CASE WHEN v_role = 'tenant' THEN coalesce(waiting_since, now()) ELSE NULL END,
    first_response_at = CASE WHEN v_role = 'admin' THEN coalesce(first_response_at, now()) ELSE first_response_at END,
    updated_at = now()
  WHERE id = v_ticket.id;

  RETURN jsonb_build_object('ticket_id', v_ticket.id, 'message_id', v_msg);
END $$;

-- Marcar como lido
CREATE OR REPLACE FUNCTION public.support_mark_read(p_ticket_id uuid, p_as_admin boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    UPDATE public.support_tickets SET unread_admin = 0 WHERE id = p_ticket_id;
  ELSE
    UPDATE public.support_tickets SET unread_tenant = 0
     WHERE id = p_ticket_id AND tenant_id IN (SELECT public.current_tenant_ids());
  END IF;
END $$;

-- Encerrar atendimento
CREATE OR REPLACE FUNCTION public.support_close(p_ticket_id uuid, p_as_admin boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_ticket public.support_tickets; v_role text;
BEGIN
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
  IF v_ticket.id IS NULL OR v_ticket.status <> 'open' THEN RETURN; END IF;
  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'admin';
  ELSE
    IF NOT (v_ticket.tenant_id IN (SELECT public.current_tenant_ids())) THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'tenant';
  END IF;
  INSERT INTO public.support_messages (ticket_id, tenant_id, sender_role, sender_name, body)
  VALUES (v_ticket.id, v_ticket.tenant_id, 'system', 'FestCore',
          CASE WHEN v_role = 'admin' THEN 'Atendimento encerrado pelo suporte.' ELSE 'Atendimento encerrado por você.' END);
  UPDATE public.support_tickets SET status = 'closed', closed_at = now(), closed_by = v_role, waiting_since = NULL,
         last_sender = 'system', last_message_at = now(), updated_at = now()
   WHERE id = v_ticket.id;
END $$;

REVOKE ALL ON FUNCTION public.support_send(uuid, text, text, uuid, boolean) FROM public, anon;
REVOKE ALL ON FUNCTION public.support_mark_read(uuid, boolean) FROM public, anon;
REVOKE ALL ON FUNCTION public.support_close(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.support_send(uuid, text, text, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_mark_read(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_close(uuid, boolean) TO authenticated;

-- Conversa em tempo real
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- Anexos (imagens) em pasta privada por empresa: <tenant_id>/<arquivo>
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support', 'support', false, 8388608, ARRAY['image/png','image/jpeg','image/webp','image/gif','image/heic'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS support_files_read ON storage.objects;
CREATE POLICY support_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'support' AND (
    (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t) OR public.is_platform_admin()));
DROP POLICY IF EXISTS support_files_insert ON storage.objects;
CREATE POLICY support_files_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support' AND (
    (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t) OR public.is_platform_admin()));
