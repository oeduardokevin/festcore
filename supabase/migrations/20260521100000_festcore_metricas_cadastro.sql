-- Métricas do site: filtro "Hoje" no fuso de Brasília e medição da tela de cadastro
-- (app.festcore.com.br/cadastro), para onde os anúncios podem levar direto.
-- Eventos novos (já aceitos por track_site): 'cadastro' com etapa 'aberto' | 'etapa-2' | 'enviado'.
CREATE OR REPLACE FUNCTION public.landing_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v jsonb;
  t0 timestamptz := p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';        -- 00:00 de Brasília
  t1 timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH s AS (
    SELECT *, (started_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM public.site_sessions
    WHERE tenant_id IS NULL AND started_at >= t0 AND started_at < t1
  ), e AS (
    SELECT * FROM public.site_events
    WHERE tenant_id IS NULL AND created_at >= t0 AND created_at < t1
  ), t AS (
    SELECT *, (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM public.tenants
    WHERE created_at >= t0 AND created_at < t1
  ), cad AS (   -- visitas em que a pessoa abriu a tela de cadastro
    SELECT DISTINCT ON (s.id) s.* FROM s JOIN e ON e.session_id = s.id AND e.name = 'cadastro' AND e.step = 'aberto'
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'visitantes', (SELECT count(DISTINCT visitor_id) FROM s),
      'visitas', (SELECT count(*) FROM s),
      'cliques_teste', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cta_teste'),
      'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'aberto'),
      'cadastro_etapa2', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'etapa-2'),
      'cadastro_enviado', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'enviado'),
      'cadastro_direto', (SELECT count(DISTINCT visitor_id) FROM cad WHERE NOT coalesce(referrer ~* '(^|\.)festcore\.com\.br$', false)),
      'cadastro_do_site', (SELECT count(DISTINCT visitor_id) FROM cad WHERE coalesce(referrer ~* '(^|\.)festcore\.com\.br$', false)),
      'cadastros', (SELECT count(*) FROM t),
      'pagantes', (SELECT count(*) FROM t WHERE stripe_first_paid_at IS NOT NULL)
    ),
    'dias', COALESCE((SELECT jsonb_agg(jsonb_build_object('dia', d::date,
                'visitantes', (SELECT count(DISTINCT visitor_id) FROM s WHERE s.dia = d::date),
                'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM cad WHERE cad.dia = d::date),
                'cadastros', (SELECT count(*) FROM t WHERE t.dia = d::date)) ORDER BY d)
              FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'canais', COALESCE((SELECT jsonb_agg(x ORDER BY (x->>'visitantes')::int DESC) FROM (
              SELECT jsonb_build_object('canal', COALESCE(channel, 'Direto'), 'visitantes', count(DISTINCT visitor_id)) x FROM s GROUP BY COALESCE(channel, 'Direto')) q), '[]'),
    'aparelhos', COALESCE((SELECT jsonb_agg(jsonb_build_object('aparelho', COALESCE(device, 'outro'), 'visitas', n)) FROM (
              SELECT device, count(*) n FROM s GROUP BY 1 ORDER BY 2 DESC) q), '[]'),
    'cta_locais', COALESCE((SELECT jsonb_agg(jsonb_build_object('local', COALESCE(step, 'sem local'), 'cliques', n)) FROM (
              SELECT step, count(*) n FROM e WHERE name = 'cta_teste' GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]'),
    'campanhas', COALESCE((SELECT jsonb_agg(jsonb_build_object('campanha', campaign, 'fonte', source, 'visitantes', n)) FROM (
              SELECT campaign, source, count(DISTINCT visitor_id) n FROM s WHERE campaign IS NOT NULL AND campaign <> '' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8) q), '[]'),
    'cadastro_origens', COALESCE((SELECT jsonb_agg(jsonb_build_object('origem', origem, 'pessoas', n)) FROM (
              SELECT COALESCE(NULLIF(campaign, '') || ' · ' || COALESCE(channel, 'Direto'), channel, 'Direto') origem, count(DISTINCT visitor_id) n
              FROM cad GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]')
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.landing_metrics(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.landing_metrics(date, date) TO authenticated;
