-- FestCore — Etapa L: reserva online pelo site do espaço.
-- O cliente escolhe data(s), tipo de festa e adicionais; o servidor confere se a data está livre (com trava),
-- calcula o valor pelas regras do espaço (preço por tipo de dia, datas especiais, várias diárias, adicionais),
-- cria cliente + contrato + link de assinatura e segura a data por X horas até assinar e pagar o sinal.

ALTER TABLE public.contracts           ADD COLUMN IF NOT EXISTS extras jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS extras jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS guest_count integer;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS event_time text;

-- Dias ocupados de um espaço (contratos válidos, incluindo várias diárias, e bloqueios da agenda).
-- Reserva vencida (expired) ou cancelada libera a data; reserva aguardando assinatura dentro do prazo segura a data.
CREATE OR REPLACE FUNCTION public.tenant_busy_days(p_tenant uuid, p_from date, p_to date)
RETURNS TABLE(day date, kind text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT DISTINCT d::date, 'contrato'::text
  FROM public.contracts c
  CROSS JOIN LATERAL generate_series(c.event_date, COALESCE(c.event_date_end, c.event_date), interval '1 day') d
  WHERE c.tenant_id = p_tenant
    AND COALESCE(c.status, '') NOT IN ('cancelled', 'expired')
    AND NOT (c.reserved_until IS NOT NULL AND c.reserved_until < now() AND COALESCE(c.status, '') NOT IN ('signed', 'confirmed'))
    AND c.event_date <= p_to AND COALESCE(c.event_date_end, c.event_date) >= p_from
    AND d::date BETWEEN p_from AND p_to
  UNION
  SELECT DISTINCT d::date, 'bloqueio'::text
  FROM public.date_blocks b
  CROSS JOIN LATERAL generate_series(b.start_date, COALESCE(b.end_date, b.start_date), interval '1 day') d
  WHERE b.tenant_id = p_tenant
    AND b.start_date <= p_to AND COALESCE(b.end_date, b.start_date) >= p_from
    AND d::date BETWEEN p_from AND p_to;
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_busy_days(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- Valor de um dia pelas regras do site: data especial > valor do tipo de dia > "a partir de".
CREATE OR REPLACE FUNCTION public.site_price_for_day(p_ps jsonb, p_day date)
RETURNS numeric
LANGUAGE plpgsql IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_special jsonb;
  v_key text;
  v_val numeric;
BEGIN
  SELECT s INTO v_special FROM jsonb_array_elements(COALESCE(p_ps->'special_dates', '[]'::jsonb)) s
   WHERE s->>'date' = to_char(p_day, 'YYYY-MM-DD') LIMIT 1;
  IF v_special IS NOT NULL AND NULLIF(v_special->>'price', '') IS NOT NULL AND (v_special->>'price')::numeric > 0 THEN
    RETURN (v_special->>'price')::numeric;
  END IF;
  v_key := CASE extract(dow FROM p_day)::int WHEN 0 THEN 'sunday' WHEN 6 THEN 'saturday' WHEN 5 THEN 'friday' ELSE 'weekday' END;
  v_val := NULLIF(p_ps->'day_prices'->>v_key, '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  v_val := NULLIF(p_ps->>'price_from', '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  SELECT min(NULLIF(value, '')::numeric) INTO v_val FROM jsonb_each_text(COALESCE(p_ps->'day_prices', '{}'::jsonb)) WHERE NULLIF(value, '')::numeric > 0;
  RETURN v_val;
END;
$$;

CREATE OR REPLACE FUNCTION public.reserve_event(p_slug text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_t public.tenants%ROWTYPE;
  v_s jsonb;
  v_ps jsonb;
  v_owner uuid;
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_start date;
  v_days int;
  v_max_days int;
  v_end date;
  v_months int;
  v_day date;
  v_price numeric;
  v_base numeric := 0;
  v_breakdown jsonb := '[]'::jsonb;
  v_extras jsonb := '[]'::jsonb;
  v_addon jsonb;
  v_addons_total numeric := 0;
  v_total numeric;
  v_dep_pct numeric;
  v_dep numeric;
  v_hours int;
  v_until timestamptz;
  v_name text := btrim(COALESCE(p->>'name', ''));
  v_phone text := regexp_replace(COALESCE(p->>'phone', ''), '\D', '', 'g');
  v_cpf text := regexp_replace(COALESCE(p->>'cpf', ''), '\D', '', 'g');
  v_email text := lower(btrim(COALESCE(p->>'email', '')));
  v_event_type text := left(btrim(COALESCE(p->>'event_type', '')), 60);
  v_guests int := LEAST(GREATEST(COALESCE(NULLIF(p->>'guests', '')::int, 0), 0), 5000);
  v_time text := left(btrim(COALESCE(p->>'event_time', '')), 40);
  v_client uuid;
  v_contract uuid;
  v_sig uuid;
  v_token text;
  v_slug text;
  v_rental text;
  v_busy date;
  v_addr text;
BEGIN
  -- Espaço ativo e com acesso (teste grátis válido ou plano em dia)
  SELECT * INTO v_t FROM public.tenants WHERE slug = p_slug AND is_active;
  IF v_t.id IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'error', 'Espaço não encontrado.'); END IF;
  IF COALESCE(v_t.access_blocked, false)
     OR NOT ((v_t.plan_status = 'trial' AND v_t.trial_ends_at > now())
          OR (v_t.plan_status IN ('active', 'past_due') AND (v_t.plan_expires_at IS NULL OR v_t.plan_expires_at > now() - interval '3 days'))) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unavailable', 'error', 'A reserva pelo site está pausada. Fale com o espaço pelo WhatsApp.');
  END IF;
  v_s := CASE WHEN jsonb_typeof(v_t.settings) = 'object' THEN v_t.settings ELSE '{}'::jsonb END;
  v_ps := COALESCE(v_s->'public_site', '{}'::jsonb);
  IF COALESCE((v_ps->>'online_booking')::boolean, true) = false THEN
    RETURN jsonb_build_object('ok', false, 'code', 'disabled', 'error', 'Este espaço confirma as reservas pelo WhatsApp.');
  END IF;

  SELECT user_id INTO v_owner FROM public.tenant_members
   WHERE tenant_id = v_t.id AND is_active ORDER BY (role = 'owner') DESC, created_at LIMIT 1;
  IF v_owner IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'not_configured', 'error', 'Espaço sem responsável cadastrado.'); END IF;

  -- Dados do cliente
  IF length(v_name) < 3 OR position(' ' IN v_name) = 0 THEN RETURN jsonb_build_object('ok', false, 'code', 'name', 'error', 'Informe o nome completo.'); END IF;
  IF length(v_phone) NOT BETWEEN 10 AND 13 THEN RETURN jsonb_build_object('ok', false, 'code', 'phone', 'error', 'Informe um WhatsApp com DDD.'); END IF;
  IF length(v_cpf) <> 11 OR v_cpf ~ '^(\d)\1{10}$' THEN RETURN jsonb_build_object('ok', false, 'code', 'cpf', 'error', 'Informe um CPF válido (vai no contrato).'); END IF;
  IF v_email <> '' AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN jsonb_build_object('ok', false, 'code', 'email', 'error', 'E-mail inválido.'); END IF;
  IF v_event_type = '' THEN v_event_type := 'Evento'; END IF;

  -- Datas
  BEGIN v_start := (p->>'date')::date; EXCEPTION WHEN others THEN v_start := NULL; END;
  IF v_start IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'Escolha uma data.'); END IF;
  v_max_days := LEAST(GREATEST(COALESCE(NULLIF(v_ps->>'max_days', '')::int, 1), 1), 7);
  v_days := LEAST(GREATEST(COALESCE(NULLIF(p->>'days', '')::int, 1), 1), v_max_days);
  v_end := v_start + (v_days - 1);
  v_months := LEAST(GREATEST(COALESCE(NULLIF(v_ps->>'booking_months', '')::int, 12), 1), 24);
  IF v_start < v_today THEN RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'Essa data já passou.'); END IF;
  IF v_end > (date_trunc('month', v_today) + make_interval(months => v_months) - interval '1 day')::date THEN
    RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'A agenda ainda não está aberta para essa data.');
  END IF;
  IF jsonb_typeof(v_ps->'event_days') = 'array' AND jsonb_array_length(v_ps->'event_days') > 0
     AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'O espaço não faz eventos nesse dia da semana.');
  END IF;

  -- Trava: duas pessoas reservando a mesma data ao mesmo tempo → só a primeira consegue
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(v_t.id::text || ':' || v_day::text, 0));
  END LOOP;
  SELECT day INTO v_busy FROM public.tenant_busy_days(v_t.id, v_start, v_end) LIMIT 1;
  IF v_busy IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'taken', 'day', v_busy,
      'error', 'Que pena! ' || to_char(v_busy, 'DD/MM') || ' acabou de ser reservada. Escolha outra data.');
  END IF;

  -- Valor calculado aqui (o navegador só mostra)
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    v_price := public.site_price_for_day(v_ps, v_day);
    IF v_price IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'code', 'no_price', 'error', 'O espaço passa o valor dessa data pelo WhatsApp.');
    END IF;
    v_base := v_base + v_price;
    v_breakdown := v_breakdown || jsonb_build_object('date', v_day, 'price', v_price);
  END LOOP;
  FOR v_addon IN
    SELECT a FROM jsonb_array_elements(COALESCE(v_ps->'addons', '[]'::jsonb)) a
     WHERE jsonb_typeof(p->'addons') = 'array' AND (p->'addons') ? (a->>'id')
  LOOP
    v_extras := v_extras || jsonb_build_object('name', left(v_addon->>'name', 60), 'price', GREATEST(COALESCE(NULLIF(v_addon->>'price', '')::numeric, 0), 0));
    v_addons_total := v_addons_total + GREATEST(COALESCE(NULLIF(v_addon->>'price', '')::numeric, 0), 0);
  END LOOP;
  v_total := v_base + v_addons_total;
  v_dep_pct := COALESCE(NULLIF(v_ps->>'deposit_percent', '')::numeric, 30);
  IF v_dep_pct <= 0 OR v_dep_pct > 100 THEN v_dep_pct := 30; END IF;
  v_dep := round(v_total * v_dep_pct / 100, 2);
  v_hours := LEAST(GREATEST(COALESCE(NULLIF(v_s->>'reservation_hours', '')::int, 24), 1), 168);
  v_until := now() + make_interval(hours => v_hours);
  v_rental := CASE WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;

  -- Cliente: reaproveita pelo CPF ou WhatsApp dentro do espaço
  SELECT id INTO v_client FROM public.clients
   WHERE tenant_id = v_t.id
     AND (regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_cpf
          OR right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 11) = right(v_phone, 11))
   ORDER BY (regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_cpf) DESC, created_at DESC LIMIT 1;
  IF v_client IS NULL THEN
    INSERT INTO public.clients (user_id, tenant_id, name, phone, cpf, email, notes,
      address_street, address_number, address_complement, address_neighborhood, address_city, address_state, address_zip,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
    VALUES (v_owner, v_t.id, v_name, COALESCE(p->>'phone', v_phone), v_cpf, v_email, 'Reserva pelo site',
      left(btrim(COALESCE(p->>'street', '')), 120), left(btrim(COALESCE(p->>'number', '')), 20), left(btrim(COALESCE(p->>'complement', '')), 80),
      left(btrim(COALESCE(p->>'district', '')), 80), left(btrim(COALESCE(p->>'city', '')), 80), left(upper(btrim(COALESCE(p->>'state', ''))), 2), left(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g'), 8),
      left(COALESCE(p->>'utm_source', ''), 120), left(COALESCE(p->>'utm_medium', ''), 120), left(COALESCE(p->>'utm_campaign', ''), 200),
      left(COALESCE(p->>'utm_content', ''), 200), left(COALESCE(p->>'utm_term', ''), 200), left(COALESCE(p->>'fbclid', ''), 300))
    RETURNING id INTO v_client;
  ELSE
    UPDATE public.clients SET
      cpf = COALESCE(NULLIF(cpf, ''), v_cpf),
      email = COALESCE(NULLIF(email, ''), v_email),
      address_street = COALESCE(NULLIF(address_street, ''), left(btrim(COALESCE(p->>'street', '')), 120)),
      address_number = COALESCE(NULLIF(address_number, ''), left(btrim(COALESCE(p->>'number', '')), 20)),
      address_complement = COALESCE(NULLIF(address_complement, ''), left(btrim(COALESCE(p->>'complement', '')), 80)),
      address_neighborhood = COALESCE(NULLIF(address_neighborhood, ''), left(btrim(COALESCE(p->>'district', '')), 80)),
      address_city = COALESCE(NULLIF(address_city, ''), left(btrim(COALESCE(p->>'city', '')), 80)),
      address_state = COALESCE(NULLIF(address_state, ''), left(upper(btrim(COALESCE(p->>'state', ''))), 2)),
      address_zip = COALESCE(NULLIF(address_zip, ''), left(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g'), 8))
    WHERE id = v_client;
  END IF;

  INSERT INTO public.contracts (user_id, tenant_id, client_id, event_type, event_date, event_date_end, event_time, guest_count,
    total_value, deposit_percent, deposit_value, remaining_value, status, payment_status, rental_type, source, reserved_until, extras,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
  VALUES (v_owner, v_t.id, v_client, v_event_type, v_start, CASE WHEN v_days > 1 THEN v_end END, v_time, v_guests,
    v_total, v_dep_pct, v_dep, v_total, 'awaiting_signature', 'pending', v_rental, 'Site', v_until, v_extras,
    left(COALESCE(p->>'utm_source', ''), 120), left(COALESCE(p->>'utm_medium', ''), 120), left(COALESCE(p->>'utm_campaign', ''), 200),
    left(COALESCE(p->>'utm_content', ''), 200), left(COALESCE(p->>'utm_term', ''), 200), left(COALESCE(p->>'fbclid', ''), 300))
  RETURNING id INTO v_contract;

  -- Link de assinatura único (nome-do-cliente + 6 caracteres)
  v_addr := concat_ws(', ',
    NULLIF(concat_ws(', ', NULLIF(btrim(COALESCE(p->>'street', '')), ''), NULLIF(btrim(COALESCE(p->>'number', '')), '')), ''),
    NULLIF(btrim(COALESCE(p->>'complement', '')), ''), NULLIF(btrim(COALESCE(p->>'district', '')), ''),
    NULLIF(concat_ws(' - ', NULLIF(btrim(COALESCE(p->>'city', '')), ''), NULLIF(upper(btrim(COALESCE(p->>'state', ''))), '')), ''),
    CASE WHEN length(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g')) = 8 THEN 'CEP ' || (p->>'cep') END);
  v_slug := trim(both '-' FROM regexp_replace(lower(translate(v_name,
      'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(COALESCE(NULLIF(v_slug, ''), 'reserva'), 60) || '-' || substr(md5(v_contract::text || clock_timestamp()::text), 1, 6);

  INSERT INTO public.contract_signatures (contract_id, client_name, client_cpf, client_phone, client_address, event_date, event_type,
    total_value, deposit_percent, rental_type, event_date_end, user_id, tenant_id, slug, extras, guest_count, event_time)
  VALUES (v_contract, v_name, v_cpf, COALESCE(p->>'phone', v_phone), COALESCE(v_addr, ''), v_start::text, v_event_type,
    v_total, v_dep_pct, v_rental, CASE WHEN v_days > 1 THEN v_end::text END, v_owner, v_t.id, v_slug, v_extras, v_guests, v_time)
  RETURNING id, token INTO v_sig, v_token;

  RETURN jsonb_build_object('ok', true, 'contract_id', v_contract, 'slug', v_slug, 'token', v_token, 'tenant_id', v_t.id,
    'tenant_slug', v_t.slug, 'reserved_until', v_until, 'hours', v_hours, 'total', v_total, 'deposit', v_dep, 'deposit_percent', v_dep_pct,
    'days', v_breakdown, 'extras', v_extras, 'start', v_start, 'end', v_end, 'client_name', v_name);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reserve_event(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_event(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_busy_days(uuid, date, date) TO service_role;

-- Datas ocupadas para o site público (sem dizer o motivo): contratos válidos + bloqueios
CREATE OR REPLACE FUNCTION public.get_public_busy_days(p_slug text, p_from date, p_to date)
RETURNS SETOF date
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT DISTINCT b.day FROM public.tenants t
  CROSS JOIN LATERAL public.tenant_busy_days(t.id, p_from, LEAST(p_to, p_from + 800)) b
  WHERE t.slug = p_slug AND t.is_active;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_busy_days(text, date, date) TO anon, authenticated;

-- O site público passa a receber o prazo da reserva e se a reserva online está disponível (plano/teste em dia)
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'reservation_hours', t.settings->'reservation_hours',
           'booking_ready', (not coalesce(t.access_blocked, false)) and (
                              (t.plan_status = 'trial' and t.trial_ends_at > now())
                              or (t.plan_status in ('active','past_due') and (t.plan_expires_at is null or t.plan_expires_at > now() - interval '3 days'))),
           'hide_branding', (t.plan_status in ('active','past_due') and 'whitelabel' = any (coalesce(p.feature_ids, '{}')))
         )) as settings
  from public.tenants t
  left join public.plans p on p.id = t.plan_id
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;
