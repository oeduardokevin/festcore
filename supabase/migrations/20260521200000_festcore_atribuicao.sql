-- Etapa 3C — rastreio e atribuição (base).
-- 1) A medição própria passa a guardar utm_content/term, fbclid/gclid e ids de campanha/conjunto/anúncio da Meta.
-- 2) Cada visita (site_sessions) já é um "toque"; o histórico de toques é o conjunto de visitas do mesmo visitante.
-- 3) Ao criar a empresa, liga o visitante anônimo à empresa (hq_acquisition): primeiro toque e último toque não direto.
-- 4) hq_utm_map liga o nome da campanha no link (utm_campaign) à campanha da Meta.
-- Nada aqui guarda nome, e-mail ou telefone do visitante: só o código aleatório do navegador.

-- ── 1. Colunas novas ──
ALTER TABLE public.site_sessions
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS term text,
  ADD COLUMN IF NOT EXISTS fbclid text,
  ADD COLUMN IF NOT EXISTS gclid text,
  ADD COLUMN IF NOT EXISTS meta_campaign_id text,
  ADD COLUMN IF NOT EXISTS meta_adset_id text,
  ADD COLUMN IF NOT EXISTS meta_ad_id text;
CREATE INDEX IF NOT EXISTS site_sessions_visitor_idx ON public.site_sessions (visitor_id, started_at);

CREATE OR REPLACE FUNCTION public.track_site(p jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
declare
  v_sid    uuid;
  v_vid    uuid;
  v_tenant uuid;
  v_slug   text := nullif(left(p->>'slug', 80), '');
  v_meta   jsonb := coalesce(p->'meta', '{}'::jsonb);
  v_evs    jsonb := coalesce(p->'events', '[]'::jsonb);
  v_count  integer;
  v_owner  uuid;
  e        jsonb;
  v_name   text;
  v_props  jsonb;
begin
  begin
    v_sid := (p->>'sid')::uuid;
    v_vid := (p->>'vid')::uuid;
  exception when others then
    return;
  end;
  if v_sid is null or v_vid is null or jsonb_typeof(v_evs) <> 'array' then return; end if;
  if jsonb_array_length(v_evs) = 0 or jsonb_array_length(v_evs) > 30 or length(p::text) > 12000 then return; end if;

  if v_slug is not null then
    select t.id into v_tenant from public.tenants t where t.slug = v_slug and t.is_active = true;
    if v_tenant is null then return; end if;
  end if;

  insert into public.site_sessions as s (id, tenant_id, visitor_id, channel, source, medium, campaign, referrer, landing, device, in_app,
                                          content, term, fbclid, gclid, meta_campaign_id, meta_adset_id, meta_ad_id)
  values (
    v_sid, v_tenant, v_vid,
    coalesce(nullif(left(v_meta->>'channel', 40), ''), 'Direto'),
    nullif(left(v_meta->>'source', 60), ''),
    nullif(left(v_meta->>'medium', 60), ''),
    nullif(left(v_meta->>'campaign', 80), ''),
    nullif(left(v_meta->>'referrer', 120), ''),
    nullif(left(v_meta->>'landing', 120), ''),
    nullif(left(v_meta->>'device', 20), ''),
    nullif(left(v_meta->>'in_app', 20), ''),
    nullif(left(v_meta->>'content', 80), ''),
    nullif(left(v_meta->>'term', 80), ''),
    nullif(left(v_meta->>'fbclid', 200), ''),
    nullif(left(v_meta->>'gclid', 200), ''),
    CASE WHEN v_meta->>'campaign_id' ~ '^[0-9]{5,25}$' THEN v_meta->>'campaign_id' END,
    CASE WHEN v_meta->>'adset_id'    ~ '^[0-9]{5,25}$' THEN v_meta->>'adset_id' END,
    CASE WHEN v_meta->>'ad_id'       ~ '^[0-9]{5,25}$' THEN v_meta->>'ad_id' END
  )
  on conflict (id) do update set last_seen = now()
  returning s.events, s.tenant_id into v_count, v_owner;

  if v_owner is distinct from v_tenant or v_count > 600 then return; end if;

  for e in select * from jsonb_array_elements(v_evs) loop
    v_name := e->>'n';
    continue when v_name is null or v_name not in (
      'pagina', 'data', 'galeria', 'whatsapp', 'instagram', 'reservar', 'visita_aberta', 'visita_etapa',
      'visita_agendada', 'orcamento_aberto', 'orcamento_aprovado', 'contrato_aberto', 'contrato_assinado',
      'cta_teste', 'cadastro'
    );
    v_props := case when jsonb_typeof(e->'p') = 'object' then e->'p' else '{}'::jsonb end;
    if length(v_props::text) > 600 then v_props := '{}'::jsonb; end if;
    insert into public.site_events (session_id, tenant_id, visitor_id, name, step, props)
    values (v_sid, v_tenant, v_vid, v_name, nullif(left(e->>'s', 40), ''), nullif(v_props, '{}'::jsonb));
  end loop;

  update public.site_sessions set events = events + jsonb_array_length(v_evs), last_seen = now() where id = v_sid;
end;
$$;
REVOKE ALL ON FUNCTION public.track_site(jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.track_site(jsonb) TO anon, authenticated;

-- ── 2. Mapa: campanha do link (utm_campaign) → campanha da Meta ──
CREATE TABLE IF NOT EXISTS public.hq_utm_map (
  utm_campaign     text PRIMARY KEY,
  meta_campaign_id text,
  note             text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_utm_map ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_utm_map_admin ON public.hq_utm_map;
CREATE POLICY hq_utm_map_admin ON public.hq_utm_map FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

DROP TRIGGER IF EXISTS hq_utm_map_audit ON public.hq_utm_map;
CREATE TRIGGER hq_utm_map_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_utm_map FOR EACH ROW EXECUTE FUNCTION public.hq_audit();

-- Campanha atual de testes: o link usa utm_campaign=teste7d_nov26.
INSERT INTO public.hq_utm_map (utm_campaign, meta_campaign_id, note)
SELECT 'teste7d_nov26', c.id, 'Ligação inicial (19/11/2026): campanha "Teste grátis 7 dias"'
FROM public.hq_ad_campaigns c WHERE c.name ILIKE '%teste grátis 7 dias%' ORDER BY c.created_time DESC NULLS LAST LIMIT 1
ON CONFLICT (utm_campaign) DO NOTHING;

-- Chave de agrupamento: campanha da Meta (pelo id do anúncio ou pelo mapa) ou o próprio nome do link.
CREATE OR REPLACE FUNCTION public.hq_attr_key(p_campaign text, p_ad text DEFAULT NULL, p_campaign_id text DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce(
    p_campaign_id,
    (SELECT h.campaign_id FROM public.hq_ads h WHERE h.id = p_ad),
    (SELECT m.meta_campaign_id FROM public.hq_utm_map m WHERE m.utm_campaign = p_campaign AND m.meta_campaign_id IS NOT NULL),
    CASE WHEN nullif(p_campaign, '') IS NOT NULL THEN 'utm:' || p_campaign END
  );
$$;

-- ── 3. Aquisição por empresa ──
CREATE TABLE IF NOT EXISTS public.hq_acquisition (
  tenant_id     uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  visitor_id    uuid,
  linked_by     text NOT NULL DEFAULT 'none' CHECK (linked_by IN ('visitor', 'signup_attribution', 'none')),
  touches       integer NOT NULL DEFAULT 0,
  first_at      timestamptz, first_channel text, first_source text, first_medium text, first_campaign text, first_content text, first_term text, first_ad_id text, first_campaign_id text,
  last_at       timestamptz, last_channel  text, last_source  text, last_medium  text, last_campaign  text, last_content  text, last_term  text, last_ad_id  text, last_campaign_id  text,
  fbclid        text,
  linked_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_acquisition ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_acquisition_admin ON public.hq_acquisition;
CREATE POLICY hq_acquisition_admin ON public.hq_acquisition FOR SELECT TO authenticated USING (public.is_platform_admin());
REVOKE ALL ON public.hq_acquisition FROM anon;

-- Liga uma empresa ao visitante que a criou. Pode ser chamada de novo (idempotente).
CREATE OR REPLACE FUNCTION public.hq_link_acquisition(p_tenant uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_user uuid; v_meta jsonb; v_vid uuid; v_created timestamptz;
  f public.site_sessions%ROWTYPE; l public.site_sessions%ROWTYPE; n int := 0; v_attr jsonb; v_by text := 'none';
BEGIN
  SELECT created_at INTO v_created FROM public.tenants WHERE id = p_tenant;
  IF v_created IS NULL THEN RETURN; END IF;
  SELECT m.user_id INTO v_user FROM public.tenant_members m WHERE m.tenant_id = p_tenant AND m.role = 'owner' ORDER BY m.created_at LIMIT 1;
  IF v_user IS NOT NULL THEN
    SELECT raw_user_meta_data INTO v_meta FROM auth.users WHERE id = v_user;
    BEGIN v_vid := (v_meta->>'signup_visitor')::uuid; EXCEPTION WHEN others THEN v_vid := NULL; END;
    v_attr := CASE WHEN jsonb_typeof(v_meta->'signup_attribution') = 'object' THEN v_meta->'signup_attribution' END;
  END IF;

  IF v_vid IS NOT NULL THEN
    SELECT count(*) INTO n FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created;
    SELECT * INTO f FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created ORDER BY s.started_at ASC LIMIT 1;
    -- Último toque não direto: ignora visitas diretas e as que vieram do próprio site (o clique em "Testar grátis").
    SELECT * INTO l FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created
      AND s.channel NOT IN ('Direto', 'Site FestCore') ORDER BY s.started_at DESC LIMIT 1;
    IF f.id IS NOT NULL THEN v_by := 'visitor'; END IF;
  END IF;

  IF v_by = 'none' AND v_attr IS NOT NULL AND coalesce(v_attr->>'utm_source', v_attr->>'utm_campaign', v_attr->>'fbclid', v_attr->>'gclid') IS NOT NULL THEN
    v_by := 'signup_attribution';
  END IF;

  INSERT INTO public.hq_acquisition AS a (tenant_id, visitor_id, linked_by, touches,
      first_at, first_channel, first_source, first_medium, first_campaign, first_content, first_term, first_ad_id, first_campaign_id,
      last_at, last_channel, last_source, last_medium, last_campaign, last_content, last_term, last_ad_id, last_campaign_id, fbclid, linked_at)
  VALUES (p_tenant, v_vid, v_by, n,
      CASE WHEN v_by = 'visitor' THEN f.started_at WHEN v_by = 'signup_attribution' THEN nullif(v_attr->>'captured_at', '')::timestamptz END,
      CASE WHEN v_by = 'visitor' THEN f.channel WHEN v_by = 'signup_attribution' THEN public.hq_channel_of(v_attr->>'utm_source', v_attr->>'fbclid', v_attr->>'gclid') END,
      CASE WHEN v_by = 'visitor' THEN f.source ELSE left(v_attr->>'utm_source', 60) END,
      CASE WHEN v_by = 'visitor' THEN f.medium ELSE left(v_attr->>'utm_medium', 60) END,
      CASE WHEN v_by = 'visitor' THEN f.campaign ELSE left(v_attr->>'utm_campaign', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.content ELSE left(v_attr->>'utm_content', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.term ELSE left(v_attr->>'utm_term', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.meta_ad_id END,
      CASE WHEN v_by = 'visitor' THEN f.meta_campaign_id END,
      CASE WHEN l.id IS NOT NULL THEN l.started_at WHEN v_by = 'signup_attribution' THEN nullif(v_attr->>'captured_at', '')::timestamptz END,
      CASE WHEN l.id IS NOT NULL THEN l.channel WHEN v_by = 'signup_attribution' THEN public.hq_channel_of(v_attr->>'utm_source', v_attr->>'fbclid', v_attr->>'gclid') END,
      CASE WHEN l.id IS NOT NULL THEN l.source WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_source', 60) END,
      CASE WHEN l.id IS NOT NULL THEN l.medium WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_medium', 60) END,
      CASE WHEN l.id IS NOT NULL THEN l.campaign WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_campaign', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.content WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_content', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.term WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_term', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.meta_ad_id END,
      CASE WHEN l.id IS NOT NULL THEN l.meta_campaign_id END,
      CASE WHEN v_by = 'visitor' THEN coalesce(l.fbclid, f.fbclid) WHEN v_by = 'signup_attribution' THEN left(v_attr->>'fbclid', 200) END,
      now())
  ON CONFLICT (tenant_id) DO UPDATE SET
      visitor_id = EXCLUDED.visitor_id, linked_by = EXCLUDED.linked_by, touches = EXCLUDED.touches,
      first_at = EXCLUDED.first_at, first_channel = EXCLUDED.first_channel, first_source = EXCLUDED.first_source, first_medium = EXCLUDED.first_medium,
      first_campaign = EXCLUDED.first_campaign, first_content = EXCLUDED.first_content, first_term = EXCLUDED.first_term, first_ad_id = EXCLUDED.first_ad_id, first_campaign_id = EXCLUDED.first_campaign_id,
      last_at = EXCLUDED.last_at, last_channel = EXCLUDED.last_channel, last_source = EXCLUDED.last_source, last_medium = EXCLUDED.last_medium,
      last_campaign = EXCLUDED.last_campaign, last_content = EXCLUDED.last_content, last_term = EXCLUDED.last_term, last_ad_id = EXCLUDED.last_ad_id, last_campaign_id = EXCLUDED.last_campaign_id,
      fbclid = EXCLUDED.fbclid, linked_at = now();
END $$;
REVOKE ALL ON FUNCTION public.hq_link_acquisition(uuid) FROM public, anon, authenticated;

-- Canal a partir de utm_source/fbclid/gclid (mesma regra do navegador, para o caso sem visitante).
CREATE OR REPLACE FUNCTION public.hq_channel_of(p_source text, p_fbclid text, p_gclid text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN lower(coalesce(p_source, '')) ~ 'insta|(^|[^a-z])ig([^a-z]|$)' THEN 'Instagram'
    WHEN lower(coalesce(p_source, '')) ~ 'facebook|(^|[^a-z])fb([^a-z]|$)|meta' THEN 'Facebook'
    WHEN lower(coalesce(p_source, '')) ~ 'google' OR p_gclid IS NOT NULL THEN 'Google'
    WHEN lower(coalesce(p_source, '')) ~ 'tiktok' THEN 'TikTok'
    WHEN lower(coalesce(p_source, '')) ~ 'whats' THEN 'WhatsApp'
    WHEN p_fbclid IS NOT NULL THEN 'Facebook'
    WHEN nullif(p_source, '') IS NOT NULL THEN left(p_source, 40)
    ELSE 'Direto' END;
$$;

CREATE OR REPLACE FUNCTION public.hq_acquisition_trg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NEW.role = 'owner' THEN
    BEGIN PERFORM public.hq_link_acquisition(NEW.tenant_id);
    EXCEPTION WHEN others THEN RAISE WARNING 'hq_link_acquisition falhou para %: %', NEW.tenant_id, SQLERRM; END;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.hq_acquisition_trg() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS hq_acquisition_on_member ON public.tenant_members;
CREATE TRIGGER hq_acquisition_on_member AFTER INSERT ON public.tenant_members FOR EACH ROW EXECUTE FUNCTION public.hq_acquisition_trg();

-- Empresas que já existiam: liga o que for possível (sem visitante, só a origem guardada no cadastro, se houver).
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT id FROM public.tenants LOOP
    BEGIN PERFORM public.hq_link_acquisition(r.id); EXCEPTION WHEN others THEN RAISE WARNING 'backfill % falhou: %', r.id, SQLERRM; END;
  END LOOP;
END $$;

-- ── 4. Painel de marketing (fonte única para a tela) ──
-- Gasto vem do que a Meta informa (hq_ad_insights_daily). Cadastros: empresas criadas no período.
-- Pagantes: empresas cujo primeiro pagamento caiu no período. Atribuição: primeiro toque e último toque não direto.
CREATE OR REPLACE FUNCTION public.hq_marketing(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v jsonb;
  t0 timestamptz := p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';
  t1 timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  d_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH ins AS (
    SELECT i.object_id AS campaign_id, i.date, i.spend, i.impressions, i.link_clicks, i.landing_page_views, i.leads, i.registrations, i.trials, i.purchases
    FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active
    WHERE i.level = 'campaign'
  ), ins_p AS (SELECT * FROM ins WHERE date BETWEEN p_from AND p_to),
  s AS (
    SELECT s.*, public.hq_attr_key(s.campaign, s.meta_ad_id, s.meta_campaign_id) AS k FROM public.site_sessions s
    WHERE s.tenant_id IS NULL AND s.started_at >= t0 AND s.started_at < t1
  ), e AS (
    SELECT * FROM public.site_events WHERE tenant_id IS NULL AND created_at >= t0 AND created_at < t1
  ), tn AS (
    SELECT t.id, t.created_at, t.stripe_first_paid_at,
           CASE WHEN t.is_active THEN public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) ELSE 0 END AS mrr,
           a.linked_by,
           public.hq_attr_key(a.first_campaign, a.first_ad_id, a.first_campaign_id) AS kf,
           public.hq_attr_key(a.last_campaign, a.last_ad_id, a.last_campaign_id) AS kl
    FROM public.tenants t LEFT JOIN public.hq_acquisition a ON a.tenant_id = t.id
  ), cad AS (SELECT * FROM tn WHERE created_at >= t0 AND created_at < t1),
  pag AS (SELECT * FROM tn WHERE stripe_first_paid_at >= t0 AND stripe_first_paid_at < t1),
  own AS (
    SELECT k, count(DISTINCT visitor_id) AS visitantes,
           count(DISTINCT visitor_id) FILTER (WHERE EXISTS (SELECT 1 FROM e WHERE e.session_id = s.id AND e.name = 'cadastro' AND e.step = 'aberto')) AS abriram_cadastro
    FROM s WHERE k IS NOT NULL GROUP BY k
  ), keys AS (
    SELECT campaign_id AS k FROM ins_p GROUP BY 1 HAVING sum(spend) > 0
    UNION SELECT k FROM own UNION SELECT kf FROM cad WHERE kf IS NOT NULL UNION SELECT kl FROM cad WHERE kl IS NOT NULL
    UNION SELECT kf FROM pag WHERE kf IS NOT NULL UNION SELECT kl FROM pag WHERE kl IS NOT NULL
  ), rows_ AS (
    SELECT k.k,
      CASE WHEN k.k LIKE 'utm:%' THEN substr(k.k, 5) ELSE coalesce((SELECT c.name FROM public.hq_ad_campaigns c WHERE c.id = k.k), k.k) END AS nome,
      (k.k NOT LIKE 'utm:%') AS na_meta,
      (SELECT c.effective_status FROM public.hq_ad_campaigns c WHERE c.id = k.k) AS status,
      (SELECT string_agg(m.utm_campaign, ', ') FROM public.hq_utm_map m WHERE m.meta_campaign_id = k.k) AS links,
      coalesce((SELECT sum(spend) FROM ins_p WHERE campaign_id = k.k), 0) AS gasto,
      coalesce((SELECT sum(impressions) FROM ins_p WHERE campaign_id = k.k), 0) AS impressoes,
      coalesce((SELECT sum(link_clicks) FROM ins_p WHERE campaign_id = k.k), 0) AS cliques,
      coalesce((SELECT sum(landing_page_views) FROM ins_p WHERE campaign_id = k.k), 0) AS lpv,
      coalesce((SELECT sum(leads) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_leads,
      coalesce((SELECT sum(registrations) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_cadastros,
      coalesce((SELECT sum(trials) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_testes,
      coalesce((SELECT sum(purchases) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_compras,
      coalesce((SELECT visitantes FROM own WHERE own.k = k.k), 0) AS visitantes,
      coalesce((SELECT abriram_cadastro FROM own WHERE own.k = k.k), 0) AS abriram_cadastro,
      (SELECT count(*) FROM cad WHERE kf = k.k) AS cad_primeiro,
      (SELECT count(*) FROM cad WHERE kl = k.k) AS cad_ultimo,
      (SELECT count(*) FROM pag WHERE kf = k.k) AS pag_primeiro,
      (SELECT count(*) FROM pag WHERE kl = k.k) AS pag_ultimo,
      coalesce((SELECT sum(mrr) FROM pag WHERE kf = k.k), 0) AS mrr_primeiro,
      coalesce((SELECT sum(mrr) FROM pag WHERE kl = k.k), 0) AS mrr_ultimo
    FROM keys k
  )
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object('de', p_from, 'ate', p_to),
    'gasto', jsonb_build_object(
      'hoje', coalesce((SELECT sum(spend) FROM ins WHERE date = d_today), 0),
      'ult7', coalesce((SELECT sum(spend) FROM ins WHERE date > d_today - 7), 0),
      'mes', coalesce((SELECT sum(spend) FROM ins WHERE date >= date_trunc('month', d_today)::date), 0),
      'acumulado', coalesce((SELECT sum(spend) FROM ins), 0),
      'periodo', coalesce((SELECT sum(spend) FROM ins_p), 0),
      'primeiro_dia', (SELECT min(date) FROM ins),
      'ultimo_dia', (SELECT max(date) FROM ins)
    ),
    'metricas', jsonb_build_object(
      'impressoes', coalesce((SELECT sum(impressions) FROM ins_p), 0),
      'cliques', coalesce((SELECT sum(link_clicks) FROM ins_p), 0),
      'visualizacoes_pagina_meta', coalesce((SELECT sum(landing_page_views) FROM ins_p), 0),
      'visitantes_site', (SELECT count(DISTINCT visitor_id) FROM s),
      'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'aberto'),
      'enviaram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'enviado'),
      'cadastros', (SELECT count(*) FROM cad),
      'pagantes', (SELECT count(*) FROM pag),
      'mrr_novo', coalesce((SELECT sum(mrr) FROM pag), 0),
      'cadastros_sem_origem', (SELECT count(*) FROM cad WHERE kf IS NULL),
      'cadastros_com_origem', (SELECT count(*) FROM cad WHERE kf IS NOT NULL)
    ),
    'dias', coalesce((SELECT jsonb_agg(jsonb_build_object('dia', d::date,
        'gasto', coalesce((SELECT sum(spend) FROM ins_p WHERE ins_p.date = d::date), 0),
        'cadastros', (SELECT count(*) FROM cad WHERE (cad.created_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date)) ORDER BY d)
      FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'campanhas', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.gasto DESC, r.cad_primeiro DESC) FROM rows_ r), '[]'),
    'mapa', coalesce((SELECT jsonb_agg(jsonb_build_object('utm_campaign', m.utm_campaign, 'meta_campaign_id', m.meta_campaign_id, 'note', m.note)) FROM public.hq_utm_map m), '[]'),
    'campanhas_meta', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.created_time DESC NULLS LAST) FROM public.hq_ad_campaigns c), '[]')
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.hq_marketing(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_marketing(date, date) TO authenticated;

-- Ligar um nome de campanha do link a uma campanha da Meta (só admin da plataforma).
CREATE OR REPLACE FUNCTION public.hq_set_utm_map(p_utm text, p_meta text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF nullif(btrim(p_utm), '') IS NULL THEN RAISE EXCEPTION 'Informe o nome da campanha do link'; END IF;
  IF p_meta IS NULL THEN DELETE FROM public.hq_utm_map WHERE utm_campaign = p_utm;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.hq_ad_campaigns WHERE id = p_meta) THEN RAISE EXCEPTION 'Campanha da Meta não encontrada'; END IF;
    INSERT INTO public.hq_utm_map (utm_campaign, meta_campaign_id) VALUES (p_utm, p_meta)
    ON CONFLICT (utm_campaign) DO UPDATE SET meta_campaign_id = EXCLUDED.meta_campaign_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.hq_set_utm_map(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_set_utm_map(text, text) TO authenticated;
