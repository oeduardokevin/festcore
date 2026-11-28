-- FestCore — Etapa M: feriados (nacionais calculados + locais do espaço em settings.public_site.holidays).
-- Feriado cobra o valor de "domingo e feriados" e conta como dia aberto para festa (o espaço pode desligar).

CREATE OR REPLACE FUNCTION public.br_easter(p_year int)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mo int; dy int;
BEGIN
  a := p_year % 19; b := p_year / 100; c := p_year % 100; d := b / 4; e := b % 4;
  f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  mo := (h + l - 7 * m + 114) / 31; dy := ((h + l - 7 * m + 114) % 31) + 1;
  RETURN make_date(p_year, mo, dy);
END $$;

-- Nome do feriado no dia (nacional ou local do espaço), ou NULL
CREATE OR REPLACE FUNCTION public.br_holiday_name(p_ps jsonb, p_day date)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE y int := extract(year FROM p_day)::int; md text := to_char(p_day, 'MM-DD'); e date; v text;
BEGIN
  v := CASE md WHEN '01-01' THEN 'Ano Novo' WHEN '04-21' THEN 'Tiradentes' WHEN '05-01' THEN 'Dia do Trabalho'
    WHEN '09-07' THEN 'Independência' WHEN '10-12' THEN 'Nossa Senhora Aparecida' WHEN '11-02' THEN 'Finados'
    WHEN '11-15' THEN 'Proclamação da República' WHEN '11-20' THEN 'Consciência Negra' WHEN '12-25' THEN 'Natal' END;
  IF v IS NOT NULL THEN RETURN v; END IF;
  e := public.br_easter(y);
  IF p_day IN (e - 48, e - 47) THEN RETURN 'Carnaval'; END IF;
  IF p_day = e - 2 THEN RETURN 'Sexta-feira Santa'; END IF;
  IF p_day = e + 60 THEN RETURN 'Corpus Christi'; END IF;
  SELECT h->>'name' INTO v FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_ps->'holidays') = 'array' THEN p_ps->'holidays' ELSE '[]'::jsonb END) h
   WHERE (h->>'date') = to_char(p_day, 'YYYY-MM-DD')
      OR (COALESCE((h->>'yearly')::boolean, true) AND right(h->>'date', 5) = md)
   LIMIT 1;
  RETURN v;
END $$;

-- Preço do dia: data especial > feriado (valor de domingo) > tipo de dia > "a partir de"
CREATE OR REPLACE FUNCTION public.site_price_for_day(p_ps jsonb, p_day date)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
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
  IF COALESCE((p_ps->>'holiday_as_sunday')::boolean, true) AND public.br_holiday_name(p_ps, p_day) IS NOT NULL
     AND NULLIF(p_ps->'day_prices'->>'sunday', '')::numeric > 0 THEN
    v_key := 'sunday';
  END IF;
  v_val := NULLIF(p_ps->'day_prices'->>v_key, '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  v_val := NULLIF(p_ps->>'price_from', '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  SELECT min(NULLIF(value, '')::numeric) INTO v_val FROM jsonb_each_text(COALESCE(p_ps->'day_prices', '{}'::jsonb)) WHERE NULLIF(value, '')::numeric > 0;
  RETURN v_val;
END;
$$;

-- Reserva online: feriado conta como dia aberto (a menos que o espaço desligue "holidays_open")
DO $do$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.reserve_event(text,jsonb)'::regprocedure);
  IF position('holidays_open' IN d) = 0 THEN
    d := replace(d, $a$AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int)) THEN$a$,
                    $b$AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int))
     AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true) AND public.br_holiday_name(v_ps, v_start) IS NOT NULL) THEN$b$);
    IF position('holidays_open' IN d) = 0 THEN RAISE EXCEPTION 'reserve_event: trecho não encontrado'; END IF;
    EXECUTE d;
  END IF;
END $do$;
