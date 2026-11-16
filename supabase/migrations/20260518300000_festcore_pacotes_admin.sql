-- FestCore — Pacotes de datas (ex.: Réveillon 31/12 + 01/01, Natal 24/12 + 25/12) e avisos do admin no celular.

-- Pacote que contém o dia (em settings.public_site.packages [{id, name, date, days, price, yearly}]).
-- Devolve {name, start, end, days, price} da ocorrência que cobre p_day, ou NULL.
CREATE OR REPLACE FUNCTION public.site_package_at(p_ps jsonb, p_day date)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE pk jsonb; d date; y int; n int; s date;
BEGIN
  IF jsonb_typeof(p_ps->'packages') <> 'array' THEN RETURN NULL; END IF;
  FOR pk IN SELECT * FROM jsonb_array_elements(p_ps->'packages') LOOP
    BEGIN d := (pk->>'date')::date; EXCEPTION WHEN others THEN CONTINUE; END;
    n := LEAST(GREATEST(COALESCE(NULLIF(pk->>'days', '')::int, 2), 1), 7);
    IF COALESCE((pk->>'yearly')::boolean, true) THEN
      -- ocorrência deste ano ou do ano anterior (pacote que vira o ano, ex.: 31/12 → 01/01)
      FOREACH y IN ARRAY ARRAY[extract(year FROM p_day)::int, extract(year FROM p_day)::int - 1] LOOP
        BEGIN s := make_date(y, extract(month FROM d)::int, extract(day FROM d)::int); EXCEPTION WHEN others THEN CONTINUE; END;
        IF p_day BETWEEN s AND s + (n - 1) THEN
          RETURN jsonb_build_object('name', pk->>'name', 'start', s, 'end', s + (n - 1), 'days', n, 'price', NULLIF(pk->>'price', '')::numeric);
        END IF;
      END LOOP;
    ELSIF p_day BETWEEN d AND d + (n - 1) THEN
      RETURN jsonb_build_object('name', pk->>'name', 'start', d, 'end', d + (n - 1), 'days', n, 'price', NULLIF(pk->>'price', '')::numeric);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- Reserva online: pacote reserva todos os dias juntos pelo valor do pacote; diária comum não pode pegar só parte de um pacote
DO $do$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.reserve_event(text,jsonb)'::regprocedure);
  IF position('site_package_at' IN d) = 0 THEN
    d := replace(d, $a$  v_addr text;
$a$, $b$  v_addr text;
  v_pkg jsonb;
  v_pk_day date;
$b$);
    -- logo depois de calcular v_days / v_end
    d := replace(d, $a$  v_end := v_start + (v_days - 1);
$a$, $b$  v_end := v_start + (v_days - 1);
  v_pkg := public.site_package_at(v_ps, v_start);
  IF v_pkg IS NOT NULL THEN
    IF (v_pkg->>'start')::date <> v_start THEN
      RETURN jsonb_build_object('ok', false, 'code', 'package', 'error',
        'Essa data faz parte do pacote ' || (v_pkg->>'name') || '. Reserve a partir de ' || to_char((v_pkg->>'start')::date, 'DD/MM') || '.');
    END IF;
    v_days := (v_pkg->>'days')::int;
    v_end := (v_pkg->>'end')::date;
  ELSE
    FOR v_pk_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
      IF public.site_package_at(v_ps, v_pk_day) IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'package', 'error',
          'O dia ' || to_char(v_pk_day, 'DD/MM') || ' faz parte de um pacote. Escolha menos dias ou reserve o pacote.');
      END IF;
    END LOOP;
  END IF;
$b$);
    -- valor: pacote usa o preço do pacote no lugar da soma das diárias
    d := replace(d, $a$  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    v_price := public.site_price_for_day(v_ps, v_day);$a$, $b$  IF v_pkg IS NOT NULL AND NULLIF(v_pkg->>'price', '')::numeric > 0 THEN
    v_base := (v_pkg->>'price')::numeric;
    v_breakdown := jsonb_build_array(jsonb_build_object('date', v_start, 'price', v_base, 'package', v_pkg->>'name'));
  END IF;
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    EXIT WHEN v_pkg IS NOT NULL AND NULLIF(v_pkg->>'price', '')::numeric > 0;
    v_price := public.site_price_for_day(v_ps, v_day);$b$);
    d := replace(d, $a$  v_rental := CASE WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;$a$,
                    $b$  v_rental := CASE WHEN v_pkg IS NOT NULL THEN 'Pacote ' || (v_pkg->>'name') || ' (' || v_days || ' dias)'
                    WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;$b$);
    d := replace(d, $a$     AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true)$a$, $b$     AND v_pkg IS NULL AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true)$b$);
    IF position('AND v_pkg IS NULL AND NOT' IN d) = 0 THEN RAISE EXCEPTION 'reserve_event: dia da semana não encontrado'; END IF;
    IF position('EXIT WHEN v_pkg' IN d) = 0 OR position('Reserve a partir de' IN d) = 0 OR position('''Pacote '' ||' IN d) = 0 THEN
      RAISE EXCEPTION 'reserve_event: trecho não encontrado';
    END IF;
    EXECUTE d;
  END IF;
END $do$;

-- ── Avisos do administrador no celular (nova empresa, pagamento de assinatura) ──
INSERT INTO public.platform_settings (key, value)
SELECT 'admin_notify_secret', encode(gen_random_bytes(24), 'hex')
WHERE NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'admin_notify_secret');

CREATE OR REPLACE FUNCTION public.admin_push(p_title text, p_body text, p_url text, p_tag text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_secret text;
BEGIN
  SELECT value INTO v_secret FROM public.platform_settings WHERE key = 'admin_notify_secret';
  IF v_secret IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/manage-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('action', 'admin-notify', 'secret', v_secret, 'title', p_title, 'body', p_body, 'url', p_url, 'tag', p_tag)
  );
EXCEPTION WHEN others THEN
  RAISE WARNING 'admin_push: %', SQLERRM; -- aviso nunca atrapalha o cadastro ou o pagamento
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_push(text, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_admin_new_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  PERFORM public.admin_push('🎉 Nova empresa cadastrada', COALESCE(NEW.name, 'Sem nome') || COALESCE(' · ' || NULLIF(NEW.city, ''), '') || ' começou o teste grátis.',
                            '/admin?tab=companies', 'admin-tenant-' || NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admin_new_tenant ON public.tenants;
CREATE TRIGGER admin_new_tenant AFTER INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.trg_admin_new_tenant();

CREATE OR REPLACE FUNCTION public.trg_admin_billing_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_name text; v_amount numeric;
BEGIN
  IF NEW.type <> 'invoice.paid' THEN RETURN NEW; END IF;
  v_amount := NULLIF(NEW.summary->>'amount', '')::numeric / 100;
  IF v_amount IS NULL OR v_amount <= 0 THEN RETURN NEW; END IF;
  SELECT name INTO v_name FROM public.tenants WHERE id = NEW.tenant_id;
  PERFORM public.admin_push('💰 Pagamento de assinatura', COALESCE(v_name, 'Empresa') || ' pagou ' ||
                            'R$ ' || replace(to_char(v_amount, 'FM999G999D00'), ',', '.') || CASE WHEN NEW.livemode THEN '' ELSE ' (teste)' END || '.',
                            '/admin?tab=payments', 'admin-pay-' || NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admin_billing_event ON public.billing_events;
CREATE TRIGGER admin_billing_event AFTER INSERT ON public.billing_events FOR EACH ROW EXECUTE FUNCTION public.trg_admin_billing_event();

-- ── Métricas da apresentação do FestCore (tenant nulo) para o painel admin ──
CREATE OR REPLACE FUNCTION public.landing_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH s AS (
    SELECT * FROM public.site_sessions WHERE tenant_id IS NULL AND started_at >= p_from AND started_at < p_to + 1
  ), e AS (
    SELECT * FROM public.site_events WHERE tenant_id IS NULL AND created_at >= p_from AND created_at < p_to + 1
  ), t AS (
    SELECT * FROM public.tenants WHERE created_at >= p_from AND created_at < p_to + 1
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'visitantes', (SELECT count(DISTINCT visitor_id) FROM s),
      'visitas', (SELECT count(*) FROM s),
      'cliques_teste', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cta_teste'),
      'cadastros', (SELECT count(*) FROM t),
      'pagantes', (SELECT count(*) FROM t WHERE stripe_first_paid_at IS NOT NULL)
    ),
    'dias', COALESCE((SELECT jsonb_agg(jsonb_build_object('dia', d::date, 'visitantes',
                (SELECT count(DISTINCT visitor_id) FROM s WHERE started_at::date = d::date),
                'cadastros', (SELECT count(*) FROM t WHERE created_at::date = d::date)) ORDER BY d)
              FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'canais', COALESCE((SELECT jsonb_agg(x ORDER BY (x->>'visitantes')::int DESC) FROM (
              SELECT jsonb_build_object('canal', COALESCE(channel, 'Direto'), 'visitantes', count(DISTINCT visitor_id)) x FROM s GROUP BY COALESCE(channel, 'Direto')) q), '[]'),
    'aparelhos', COALESCE((SELECT jsonb_agg(jsonb_build_object('aparelho', COALESCE(device, 'outro'), 'visitas', n)) FROM (
              SELECT device, count(*) n FROM s GROUP BY 1 ORDER BY 2 DESC) q), '[]'),
    'cta_locais', COALESCE((SELECT jsonb_agg(jsonb_build_object('local', COALESCE(step, 'sem local'), 'cliques', n)) FROM (
              SELECT step, count(*) n FROM e WHERE name = 'cta_teste' GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]'),
    'campanhas', COALESCE((SELECT jsonb_agg(jsonb_build_object('campanha', campaign, 'fonte', source, 'visitantes', n)) FROM (
              SELECT campaign, source, count(DISTINCT visitor_id) n FROM s WHERE campaign IS NOT NULL AND campaign <> '' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8) q), '[]')
  ) INTO v;
  RETURN v;
END $$;
GRANT EXECUTE ON FUNCTION public.landing_metrics(date, date) TO authenticated;
