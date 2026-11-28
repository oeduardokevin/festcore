-- Public booking fallback used by the frontend when Edge Function CORS is unavailable.
-- Keeps RLS enabled and exposes only narrow SECURITY DEFINER RPCs.

DROP FUNCTION IF EXISTS public.get_public_tenant_by_slug(text);
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  logo_url text,
  phone text,
  email text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  cep text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.slug,
    t.logo_url,
    t.phone,
    t.email,
    t.street,
    t.number,
    t.complement,
    t.neighborhood,
    t.city,
    t.state,
    t.cep
  FROM public.tenants t
  WHERE t.slug = p_slug
    AND t.is_active = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.slugify_public(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(both '-' from regexp_replace(
    regexp_replace(
      lower(translate(
        coalesce(value, ''),
        'áàãâäéèêëíìîïóòõôöúùûüçñÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇÑ',
        'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
      )),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-+',
    '-',
    'g'
  ));
$$;

CREATE OR REPLACE FUNCTION public.public_book_visit(
  p_tenant_slug text,
  p_client_name text,
  p_client_phone text,
  p_interest_event_date date,
  p_guest_count integer,
  p_visit_date date,
  p_visit_time text,
  p_notes text DEFAULT '',
  p_event_type_desired text DEFAULT '',
  p_utm jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_tenant tenants%ROWTYPE;
  v_owner_user_id uuid;
  v_booking jsonb;
  v_allowed_days int[];
  v_available_hours text[];
  v_visit_hour text;
  v_client_id uuid;
  v_visit visits%ROWTYPE;
  v_slug text;
BEGIN
  IF p_client_name IS NULL OR length(trim(p_client_name)) = 0
    OR p_client_phone IS NULL OR length(trim(p_client_phone)) = 0
    OR p_visit_date IS NULL OR p_visit_time IS NULL THEN
    RAISE EXCEPTION 'Campos obrigatórios não preenchidos';
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = p_tenant_slug
    AND is_active = true
  LIMIT 1;

  IF v_tenant.id IS NULL THEN
    RAISE EXCEPTION 'Empresa não encontrada';
  END IF;

  SELECT tm.user_id INTO v_owner_user_id
  FROM public.tenant_members tm
  WHERE tm.tenant_id = v_tenant.id
    AND tm.is_active = true
  ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.created_at
  LIMIT 1;

  IF v_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Sistema não configurado';
  END IF;

  v_booking := coalesce(v_tenant.settings->'booking', '{}'::jsonb);
  SELECT array_agg(value::int)
    INTO v_allowed_days
  FROM jsonb_array_elements_text(coalesce(v_booking->'allowed_days', '[2,4]'::jsonb));

  IF NOT extract(dow FROM p_visit_date)::int = ANY(coalesce(v_allowed_days, ARRAY[2,4])) THEN
    RAISE EXCEPTION 'Este dia da semana não está disponível para visitas';
  END IF;

  IF p_visit_date < current_date THEN
    RAISE EXCEPTION 'Não é possível agendar em datas passadas';
  END IF;

  SELECT array_agg(left(value, 5) ORDER BY left(value, 5))
    INTO v_available_hours
  FROM jsonb_array_elements_text(coalesce(v_booking->'available_hours', '["09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00"]'::jsonb));

  v_visit_hour := left(p_visit_time, 5);
  IF NOT v_visit_hour = ANY(coalesce(v_available_hours, ARRAY['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00'])) THEN
    RAISE EXCEPTION 'Horário fora do permitido';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.visits v
    WHERE v.tenant_id = v_tenant.id
      AND v.visit_date = p_visit_date
      AND left(v.visit_time::text, 5) = v_visit_hour
      AND v.status <> 'Cancelada'
  ) THEN
    RAISE EXCEPTION 'Este horário acabou de ficar indisponível. Por favor, escolha outro.';
  END IF;

  SELECT c.id INTO v_client_id
  FROM public.clients c
  WHERE c.tenant_id = v_tenant.id
    AND regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = regexp_replace(p_client_phone, '\D', '', 'g')
  LIMIT 1;

  IF v_client_id IS NULL THEN
    INSERT INTO public.clients (
      tenant_id, user_id, name, phone, notes,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term,
      fbclid, meta_campaign_id, meta_adset_id, meta_ad_id
    )
    VALUES (
      v_tenant.id, v_owner_user_id, trim(p_client_name), trim(p_client_phone), coalesce(p_notes, ''),
      coalesce(p_utm->>'utm_source', ''), coalesce(p_utm->>'utm_medium', ''), coalesce(p_utm->>'utm_campaign', ''),
      coalesce(p_utm->>'utm_content', ''), coalesce(p_utm->>'utm_term', ''), coalesce(p_utm->>'fbclid', ''),
      coalesce(p_utm->>'meta_campaign_id', ''), coalesce(p_utm->>'meta_adset_id', ''), coalesce(p_utm->>'meta_ad_id', '')
    )
    RETURNING id INTO v_client_id;
  END IF;

  INSERT INTO public.visits (
    tenant_id, user_id, client_id, client_name, client_phone,
    interest_event_date, guest_count, visit_date, visit_time, notes,
    lead_source, status, event_type_desired,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    fbclid, meta_campaign_id, meta_adset_id, meta_ad_id
  )
  VALUES (
    v_tenant.id, v_owner_user_id, v_client_id, trim(p_client_name), trim(p_client_phone),
    p_interest_event_date, coalesce(p_guest_count, 0), p_visit_date, (v_visit_hour || ':00')::time, coalesce(p_notes, ''),
    'Orgânico', 'Agendada', coalesce(p_event_type_desired, ''),
    coalesce(p_utm->>'utm_source', ''), coalesce(p_utm->>'utm_medium', ''), coalesce(p_utm->>'utm_campaign', ''),
    coalesce(p_utm->>'utm_content', ''), coalesce(p_utm->>'utm_term', ''), coalesce(p_utm->>'fbclid', ''),
    coalesce(p_utm->>'meta_campaign_id', ''), coalesce(p_utm->>'meta_adset_id', ''), coalesce(p_utm->>'meta_ad_id', '')
  )
  RETURNING * INTO v_visit;

  v_slug := coalesce(nullif(public.slugify_public(p_client_name), ''), 'visita') || '-' || left(v_visit.id::text, 6);

  UPDATE public.visits
  SET confirmation_slug = v_slug
  WHERE id = v_visit.id
  RETURNING * INTO v_visit;

  RETURN jsonb_build_object(
    'success', true,
    'visit', jsonb_build_object(
      'id', v_visit.id,
      'clientName', v_visit.client_name,
      'visitDate', v_visit.visit_date,
      'visitTime', left(v_visit.visit_time::text, 5),
      'confirmationSlug', v_visit.confirmation_slug
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_confirm_visit(
  p_confirmation_slug text,
  p_confirmation_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit visits%ROWTYPE;
BEGIN
  UPDATE public.visits
  SET status = 'Confirmada',
      confirmed_at = now()
  WHERE confirmation_slug = p_confirmation_slug
    AND (p_confirmation_token IS NULL OR confirmation_token = p_confirmation_token)
  RETURNING * INTO v_visit;

  IF v_visit.id IS NULL THEN
    RAISE EXCEPTION 'Visita não encontrada';
  END IF;

  RETURN jsonb_build_object('ok', true, 'confirmed_at', v_visit.confirmed_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.public_reschedule_visit(
  p_visit_id uuid,
  p_confirmation_token text,
  p_new_date date,
  p_new_time text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit visits%ROWTYPE;
  v_tenant tenants%ROWTYPE;
  v_booking jsonb;
  v_allowed_days int[];
  v_available_hours text[];
  v_new_hour text := left(p_new_time, 5);
BEGIN
  SELECT * INTO v_visit
  FROM public.visits
  WHERE id = p_visit_id
    AND confirmation_token = p_confirmation_token
  LIMIT 1;

  IF v_visit.id IS NULL THEN
    RAISE EXCEPTION 'Visita não encontrada ou token inválido';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_visit.tenant_id LIMIT 1;
  v_booking := coalesce(v_tenant.settings->'booking', '{}'::jsonb);

  SELECT array_agg(value::int) INTO v_allowed_days
  FROM jsonb_array_elements_text(coalesce(v_booking->'allowed_days', '[2,4]'::jsonb));

  IF NOT extract(dow FROM p_new_date)::int = ANY(coalesce(v_allowed_days, ARRAY[2,4])) THEN
    RAISE EXCEPTION 'Este dia da semana não está disponível para visitas';
  END IF;

  SELECT array_agg(left(value, 5) ORDER BY left(value, 5)) INTO v_available_hours
  FROM jsonb_array_elements_text(coalesce(v_booking->'available_hours', '["09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00"]'::jsonb));

  IF NOT v_new_hour = ANY(coalesce(v_available_hours, ARRAY['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00'])) THEN
    RAISE EXCEPTION 'Horário indisponível';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.visits other
    WHERE other.tenant_id = v_visit.tenant_id
      AND other.id <> v_visit.id
      AND other.visit_date = p_new_date
      AND left(other.visit_time::text, 5) = v_new_hour
      AND other.status <> 'Cancelada'
  ) THEN
    RAISE EXCEPTION 'Este horário acabou de ficar indisponível.';
  END IF;

  UPDATE public.visits
  SET visit_date = p_new_date,
      visit_time = (v_new_hour || ':00')::time,
      status = 'Agendada',
      confirmed_at = NULL
  WHERE id = v_visit.id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_book_visit(text, text, text, date, integer, date, text, text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_confirm_visit(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_reschedule_visit(uuid, text, date, text) TO anon, authenticated;

DROP POLICY IF EXISTS "visits_public_slug" ON public.visits;
CREATE POLICY "visits_public_slug" ON public.visits
  FOR SELECT TO anon, authenticated
  USING (confirmation_slug IS NOT NULL);

DROP POLICY IF EXISTS "visits_public_confirm" ON public.visits;
CREATE POLICY "visits_public_confirm" ON public.visits
  FOR UPDATE TO anon, authenticated
  USING (confirmation_token IS NOT NULL)
  WITH CHECK (confirmation_token IS NOT NULL);
