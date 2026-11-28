-- FestCore: cadastro em 3 passos com recuperação de quem parou no meio (23/11/2026).
-- 1) signup_leads: nome e WhatsApp ficam guardados quando a pessoa passa do 1º passo
--    (aviso na própria tela). Só administradores da plataforma leem.
-- 2) save_signup_lead: a tela de cadastro grava/atualiza o andamento (anônimo, com limites).
-- 3) landing_metrics: funil com os 3 passos + lista "quem parou" com status calculado.
-- 4) mark_signup_lead: o admin marca "já falei com essa pessoa".

CREATE TABLE IF NOT EXISTS public.signup_leads (
  id uuid PRIMARY KEY,
  visitor_id text,
  name text,
  phone text,
  email text,
  space_name text,
  city text,
  uf text,
  stage text NOT NULL DEFAULT 'etapa-2' CHECK (stage IN ('etapa-2', 'etapa-3', 'enviado', 'conta')),
  attribution jsonb,
  device text,
  contacted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS signup_leads_created_idx ON public.signup_leads (created_at DESC);
CREATE INDEX IF NOT EXISTS signup_leads_visitor_idx ON public.signup_leads (visitor_id, created_at DESC);
ALTER TABLE public.signup_leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS signup_leads_admin ON public.signup_leads;
CREATE POLICY signup_leads_admin ON public.signup_leads FOR SELECT TO authenticated USING (public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.save_signup_lead(
  p_id uuid, p_visitor text, p_stage text, p_name text, p_phone text, p_email text,
  p_space text, p_city text, p_uf text, p_attr jsonb, p_device text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_phone text := left(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 13);
  v_rank int := CASE p_stage WHEN 'etapa-2' THEN 1 WHEN 'etapa-3' THEN 2 WHEN 'enviado' THEN 3 WHEN 'conta' THEN 4 ELSE 0 END;
BEGIN
  IF p_id IS NULL OR v_rank = 0 THEN RETURN false; END IF;
  IF length(v_phone) < 10 OR length(coalesce(trim(p_name), '')) < 2 THEN RETURN false; END IF;
  -- limite simples contra abuso: até 15 cadastros iniciados por visitante por dia
  IF p_visitor IS NOT NULL AND (SELECT count(*) FROM public.signup_leads
      WHERE visitor_id = p_visitor AND created_at > now() - interval '1 day' AND id <> p_id) >= 15 THEN
    RETURN false;
  END IF;
  INSERT INTO public.signup_leads AS l (id, visitor_id, name, phone, email, space_name, city, uf, stage, attribution, device)
  VALUES (p_id, left(p_visitor, 64), left(trim(p_name), 120), v_phone, nullif(left(lower(trim(coalesce(p_email, ''))), 200), ''),
          nullif(left(trim(coalesce(p_space, '')), 120), ''), nullif(left(trim(coalesce(p_city, '')), 80), ''),
          nullif(left(upper(trim(coalesce(p_uf, ''))), 2), ''), p_stage, p_attr, left(p_device, 20))
  ON CONFLICT (id) DO UPDATE SET
    name = excluded.name, phone = excluded.phone,
    email = coalesce(excluded.email, l.email), space_name = coalesce(excluded.space_name, l.space_name),
    city = coalesce(excluded.city, l.city), uf = coalesce(excluded.uf, l.uf),
    -- o andamento só avança
    stage = CASE WHEN (CASE excluded.stage WHEN 'etapa-2' THEN 1 WHEN 'etapa-3' THEN 2 WHEN 'enviado' THEN 3 ELSE 4 END)
                    > (CASE l.stage WHEN 'etapa-2' THEN 1 WHEN 'etapa-3' THEN 2 WHEN 'enviado' THEN 3 ELSE 4 END)
                 THEN excluded.stage ELSE l.stage END,
    updated_at = now();
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.save_signup_lead(uuid, text, text, text, text, text, text, text, text, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION public.save_signup_lead(uuid, text, text, text, text, text, text, text, text, jsonb, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_signup_lead(p_id uuid, p_contacted boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  UPDATE public.signup_leads SET contacted_at = CASE WHEN p_contacted THEN now() ELSE NULL END WHERE id = p_id;
END $$;
REVOKE ALL ON FUNCTION public.mark_signup_lead(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_signup_lead(uuid, boolean) TO authenticated;

-- Métricas: mesma função de antes + 3º passo e a lista de quem parou.
CREATE OR REPLACE FUNCTION public.landing_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v jsonb;
  t0 timestamptz := p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';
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
  ), cad AS (
    SELECT DISTINCT ON (s.id) s.* FROM s JOIN e ON e.session_id = s.id AND e.name = 'cadastro' AND e.step = 'aberto'
  ), l AS (
    SELECT l.*,
      CASE
        WHEN l.stage = 'conta' OR EXISTS (SELECT 1 FROM public.tenants tt WHERE l.email IS NOT NULL AND lower(tt.email) = l.email) THEN 'conta'
        WHEN EXISTS (SELECT 1 FROM auth.users u WHERE l.email IS NOT NULL AND lower(u.email) = l.email AND u.email_confirmed_at IS NULL) THEN 'sem-confirmar'
        ELSE l.stage
      END AS status
    FROM public.signup_leads l WHERE l.created_at >= t0 AND l.created_at < t1
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'visitantes', (SELECT count(DISTINCT visitor_id) FROM s),
      'visitas', (SELECT count(*) FROM s),
      'cliques_teste', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cta_teste'),
      'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'aberto'),
      'cadastro_etapa2', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'etapa-2'),
      'cadastro_etapa3', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'etapa-3'),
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
              FROM cad GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]'),
    'leads_resumo', jsonb_build_object(
      'etapa2', (SELECT count(*) FROM l WHERE status = 'etapa-2'),
      'etapa3', (SELECT count(*) FROM l WHERE status = 'etapa-3'),
      'enviado', (SELECT count(*) FROM l WHERE status IN ('enviado', 'sem-confirmar')),
      'conta', (SELECT count(*) FROM l WHERE status = 'conta')
    ),
    'leads', COALESCE((SELECT jsonb_agg(jsonb_build_object(
              'id', id, 'nome', name, 'whatsapp', phone, 'email', email, 'espaco', space_name,
              'cidade', city, 'uf', uf, 'status', status, 'aparelho', device,
              'origem', COALESCE(NULLIF(concat_ws(' · ', attribution->>'utm_campaign', attribution->>'utm_content'), ''), attribution->>'utm_source', CASE WHEN attribution ? 'fbclid' THEN 'Meta' END),
              'quando', created_at, 'atualizado', updated_at, 'contatado', contacted_at) ORDER BY created_at DESC)
              FROM (SELECT * FROM l ORDER BY created_at DESC LIMIT 100) q), '[]')
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.landing_metrics(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.landing_metrics(date, date) TO authenticated;
