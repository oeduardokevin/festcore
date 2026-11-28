-- Etapa 3D (parte 1) — regras de proteção, alertas de anomalia e aprovações de marketing.
-- Nada aqui gasta, publica ou altera anúncio: a execução automática fica TRAVADA em "desligada" (CHECK no banco).
-- Os agentes só preparam pedidos; as regras marcam o que viola limites; quem decide é o CEO.

-- ── 1. Pedido de aprovação de marketing: campos próprios ──
ALTER TABLE public.hq_action_requests
  ADD COLUMN IF NOT EXISTS kind text,             -- ajuste_orcamento | pausar | retomar | nova_campanha | teste_ab | outro
  ADD COLUMN IF NOT EXISTS campaign_ref text,     -- id da campanha da Meta (ou nome do link) a que o pedido se refere
  ADD COLUMN IF NOT EXISTS current_value text,
  ADD COLUMN IF NOT EXISTS proposed_value text,
  ADD COLUMN IF NOT EXISTS expected_result text,
  ADD COLUMN IF NOT EXISTS risks text,
  ADD COLUMN IF NOT EXISTS impact text,
  ADD COLUMN IF NOT EXISTS rule_flags jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ── 2. Regras de proteção (uma linha só) ──
CREATE TABLE IF NOT EXISTS public.hq_marketing_rules (
  id                     int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  daily_budget_max       numeric(12,2) CHECK (daily_budget_max IS NULL OR daily_budget_max >= 0),
  monthly_budget_max     numeric(12,2) CHECK (monthly_budget_max IS NULL OR monthly_budget_max >= 0),
  per_campaign_daily_max numeric(12,2) CHECK (per_campaign_daily_max IS NULL OR per_campaign_daily_max >= 0),
  cac_max                numeric(12,2) CHECK (cac_max IS NULL OR cac_max >= 0),
  cpl_max                numeric(12,2) CHECK (cpl_max IS NULL OR cpl_max >= 0),
  max_increase_pct       numeric(6,2) NOT NULL DEFAULT 20 CHECK (max_increase_pct BETWEEN 0 AND 100),
  restrict_campaigns     boolean NOT NULL DEFAULT false,
  allowed_campaign_ids   text[] NOT NULL DEFAULT '{}',
  change_from_hour       int CHECK (change_from_hour IS NULL OR change_from_hour BETWEEN 0 AND 23),
  change_to_hour         int CHECK (change_to_hour IS NULL OR change_to_hour BETWEEN 1 AND 24),
  -- Trava: nesta etapa nada é executado sozinho. Para ligar no futuro, é preciso uma migration explícita.
  auto_execute           boolean NOT NULL DEFAULT false CHECK (auto_execute = false),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.hq_marketing_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.hq_marketing_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_marketing_rules_admin ON public.hq_marketing_rules;
CREATE POLICY hq_marketing_rules_admin ON public.hq_marketing_rules FOR SELECT TO authenticated USING (public.is_platform_admin());
DROP TRIGGER IF EXISTS hq_marketing_rules_audit ON public.hq_marketing_rules;
CREATE TRIGGER hq_marketing_rules_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_marketing_rules FOR EACH ROW EXECUTE FUNCTION public.hq_audit();

CREATE OR REPLACE FUNCTION public.hq_set_marketing_rules(p jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE ids text[];
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF jsonb_typeof(p->'allowed_campaign_ids') = 'array' THEN
    SELECT coalesce(array_agg(x), '{}') INTO ids FROM jsonb_array_elements_text(p->'allowed_campaign_ids') x WHERE x ~ '^[0-9]{5,25}$';
  END IF;
  UPDATE public.hq_marketing_rules SET
    daily_budget_max       = nullif(p->>'daily_budget_max', '')::numeric,
    monthly_budget_max     = nullif(p->>'monthly_budget_max', '')::numeric,
    per_campaign_daily_max = nullif(p->>'per_campaign_daily_max', '')::numeric,
    cac_max                = nullif(p->>'cac_max', '')::numeric,
    cpl_max                = nullif(p->>'cpl_max', '')::numeric,
    max_increase_pct       = coalesce(nullif(p->>'max_increase_pct', '')::numeric, 20),
    restrict_campaigns     = coalesce((p->>'restrict_campaigns')::boolean, false),
    allowed_campaign_ids   = coalesce(ids, allowed_campaign_ids),
    change_from_hour       = nullif(p->>'change_from_hour', '')::int,
    change_to_hour         = nullif(p->>'change_to_hour', '')::int,
    updated_at             = now()
  WHERE id = 1;
END $$;
REVOKE ALL ON FUNCTION public.hq_set_marketing_rules(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_set_marketing_rules(jsonb) TO authenticated;

-- ── 3. Situação de dados da Meta (usada por alertas e por pedidos) ──
CREATE OR REPLACE FUNCTION public.hq_meta_data_issue()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM public.hq_ad_accounts WHERE is_active) THEN 'Nenhuma conta de anúncios conectada.'
    WHEN EXISTS (SELECT 1 FROM public.hq_ad_accounts WHERE is_active AND (last_success_at IS NULL OR last_success_at < now() - interval '6 hours' OR sync_status = 'error'))
      THEN 'A última sincronização com a Meta falhou ou tem mais de 6 horas.'
    ELSE NULL END;
$$;
REVOKE ALL ON FUNCTION public.hq_meta_data_issue() FROM public, anon;

-- ── 4. Marca no pedido o que viola as regras (não bloqueia: a decisão é do CEO) ──
CREATE OR REPLACE FUNCTION public.hq_marketing_flags() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  r public.hq_marketing_rules%ROWTYPE;
  flags jsonb := '[]'::jsonb;
  cur numeric; prop numeric; issue text;
  d_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  m0 date := date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;
  left_days int := ((date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo')) + interval '1 month')::date - d_today);
  sp_month numeric; payers int; hr int := extract(hour FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::int;
BEGIN
  IF NEW.kind IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO r FROM public.hq_marketing_rules WHERE id = 1;
  BEGIN cur := nullif(NEW.payload->>'daily_current', '')::numeric; EXCEPTION WHEN others THEN cur := NULL; END;
  BEGIN prop := nullif(NEW.payload->>'daily_proposed', '')::numeric; EXCEPTION WHEN others THEN prop := NULL; END;
  SELECT coalesce(sum(i.spend), 0) INTO sp_month FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active
    WHERE i.level = 'campaign' AND i.date >= m0;
  SELECT count(*) INTO payers FROM public.tenants WHERE stripe_first_paid_at >= (m0::timestamp AT TIME ZONE 'America/Sao_Paulo');

  issue := public.hq_meta_data_issue();
  IF issue IS NOT NULL AND NEW.kind <> 'teste_ab' THEN
    flags := flags || to_jsonb('Dados incompletos: ' || issue || ' Sem decisão automática com dados incompletos.'::text);
  END IF;
  IF prop IS NOT NULL AND r.daily_budget_max IS NOT NULL AND prop > r.daily_budget_max THEN
    flags := flags || to_jsonb(format('Orçamento diário proposto (R$ %s) passa do máximo diário (R$ %s).', prop, trim_scale(r.daily_budget_max)));
  END IF;
  IF prop IS NOT NULL AND r.per_campaign_daily_max IS NOT NULL AND prop > r.per_campaign_daily_max THEN
    flags := flags || to_jsonb(format('Orçamento diário proposto (R$ %s) passa do limite por campanha (R$ %s).', prop, trim_scale(r.per_campaign_daily_max)));
  END IF;
  IF prop IS NOT NULL AND cur IS NOT NULL AND cur > 0 AND prop > cur * (1 + r.max_increase_pct / 100) THEN
    flags := flags || to_jsonb(format('Aumento de %s%% passa do limite de %s%% por mudança.', round((prop / cur - 1) * 100), trim_scale(r.max_increase_pct)));
  END IF;
  IF prop IS NOT NULL AND r.monthly_budget_max IS NOT NULL AND sp_month + prop * left_days > r.monthly_budget_max THEN
    flags := flags || to_jsonb(format('No ritmo proposto o mês chegaria a ~R$ %s (já gasto R$ %s), acima do máximo mensal de R$ %s.', round(sp_month + prop * left_days), round(sp_month), trim_scale(r.monthly_budget_max)));
  END IF;
  IF r.restrict_campaigns AND NEW.kind IN ('ajuste_orcamento', 'retomar', 'nova_campanha') AND (NEW.campaign_ref IS NULL OR NOT NEW.campaign_ref = ANY (r.allowed_campaign_ids)) THEN
    flags := flags || to_jsonb('Campanha fora da lista de campanhas autorizadas.'::text);
  END IF;
  IF r.cac_max IS NOT NULL AND NEW.kind IN ('ajuste_orcamento', 'retomar', 'nova_campanha') AND sp_month > 0
     AND ((payers = 0 AND sp_month >= r.cac_max) OR (payers > 0 AND sp_month / payers > r.cac_max)) THEN
    flags := flags || to_jsonb(format('CAC do mês (R$ %s%s) acima do máximo de R$ %s; mais gasto agora aumenta o risco.', round(sp_month / greatest(payers, 1)), CASE WHEN payers = 0 THEN ', sem nenhum pagante' ELSE '' END, trim_scale(r.cac_max)));
  END IF;
  IF r.change_from_hour IS NOT NULL AND r.change_to_hour IS NOT NULL AND (hr < r.change_from_hour OR hr >= r.change_to_hour) THEN
    flags := flags || to_jsonb(format('Fora do horário permitido para alterações (%sh às %sh).', r.change_from_hour, r.change_to_hour));
  END IF;
  NEW.rule_flags := flags;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.hq_marketing_flags() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS hq_marketing_flags_trg ON public.hq_action_requests;
CREATE TRIGGER hq_marketing_flags_trg BEFORE INSERT ON public.hq_action_requests FOR EACH ROW EXECUTE FUNCTION public.hq_marketing_flags();

-- ── 5. Alertas de anomalia (calculados na hora, sem IA e sem custo) ──
CREATE OR REPLACE FUNCTION public.hq_marketing_alerts()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  out jsonb := '[]'::jsonb;
  r public.hq_marketing_rules%ROWTYPE;
  d_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  m0 date := date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;
  sp_today numeric; clk_today numeric; avg7 numeric; days7 int; sp_month numeric; payers int; issue text;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  SELECT * INTO r FROM public.hq_marketing_rules WHERE id = 1;
  issue := public.hq_meta_data_issue();
  IF issue IS NOT NULL THEN
    out := out || jsonb_build_array(jsonb_build_object('tone', 'bad', 'code', 'sync', 'title', 'Dados da Meta podem estar desatualizados', 'text', issue || ' Até normalizar, nenhuma decisão de verba deve se basear nestes números.'));
  END IF;

  SELECT coalesce(sum(i.spend), 0), coalesce(sum(i.link_clicks), 0) INTO sp_today, clk_today
    FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active WHERE i.level = 'campaign' AND i.date = d_today;
  SELECT coalesce(sum(s), 0) / greatest(count(*), 1), count(*)::int INTO avg7, days7 FROM (
    SELECT i.date, sum(i.spend) AS s FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active
    WHERE i.level = 'campaign' AND i.date BETWEEN d_today - 7 AND d_today - 1 GROUP BY i.date HAVING sum(i.spend) > 0) q;
  SELECT coalesce(sum(i.spend), 0) INTO sp_month FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active
    WHERE i.level = 'campaign' AND i.date >= m0;
  SELECT count(*) INTO payers FROM public.tenants WHERE stripe_first_paid_at >= (m0::timestamp AT TIME ZONE 'America/Sao_Paulo');

  IF days7 >= 3 AND sp_today >= 20 AND sp_today > 2 * avg7 THEN
    out := out || jsonb_build_array(jsonb_build_object('tone', 'warn', 'code', 'spike', 'title', 'Gasto de hoje bem acima do normal',
      'text', format('Hoje já são R$ %s; a média dos últimos dias com gasto é R$ %s. Veja se alguma campanha ganhou orçamento sem você saber.', round(sp_today, 2), round(avg7, 2))));
  END IF;
  IF sp_today >= 20 AND clk_today = 0 THEN
    out := out || jsonb_build_array(jsonb_build_object('tone', 'bad', 'code', 'no_clicks', 'title', 'Gasto hoje sem nenhum clique no link',
      'text', format('R$ %s gastos e 0 cliques. Pode ser atraso da Meta nos números de hoje ou anúncio com problema; confira no Gerenciador.', round(sp_today, 2))));
  END IF;
  IF r.daily_budget_max IS NOT NULL AND sp_today > r.daily_budget_max THEN
    out := out || jsonb_build_array(jsonb_build_object('tone', 'bad', 'code', 'daily_max', 'title', 'Gasto de hoje passou do máximo diário',
      'text', format('R$ %s contra o limite de R$ %s por dia.', round(sp_today, 2), trim_scale(r.daily_budget_max))));
  END IF;
  IF r.monthly_budget_max IS NOT NULL AND r.monthly_budget_max > 0 THEN
    IF sp_month > r.monthly_budget_max THEN
      out := out || jsonb_build_array(jsonb_build_object('tone', 'bad', 'code', 'monthly_max', 'title', 'Gasto do mês passou do máximo mensal', 'text', format('R$ %s contra o limite de R$ %s.', round(sp_month, 2), trim_scale(r.monthly_budget_max))));
    ELSIF sp_month >= r.monthly_budget_max * 0.8 THEN
      out := out || jsonb_build_array(jsonb_build_object('tone', 'warn', 'code', 'monthly_80', 'title', 'Gasto do mês passou de 80% do máximo', 'text', format('R$ %s de R$ %s.', round(sp_month, 2), trim_scale(r.monthly_budget_max))));
    END IF;
  END IF;
  IF r.cac_max IS NOT NULL AND sp_month > 0 AND ((payers = 0 AND sp_month >= r.cac_max) OR (payers > 0 AND sp_month / payers > r.cac_max)) THEN
    out := out || jsonb_build_array(jsonb_build_object('tone', 'warn', 'code', 'cac', 'title', 'CAC do mês acima do máximo',
      'text', format('R$ %s gastos no mês para %s pagante(s); o máximo definido é R$ %s por cliente.', round(sp_month, 2), payers, trim_scale(r.cac_max))));
  END IF;
  RETURN out;
END $$;
REVOKE ALL ON FUNCTION public.hq_marketing_alerts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_marketing_alerts() TO authenticated;

-- ── 6. Ferramentas de marketing para os agentes que já existem ──
UPDATE public.hq_agents SET tools = tools || ARRAY['marketing']
  WHERE key IN ('ceo', 'cfo', 'cmo', 'traffic', 'content') AND NOT ('marketing' = ANY (tools));
UPDATE public.hq_agents SET tools = tools || ARRAY['marketing_request']
  WHERE key IN ('cmo', 'traffic', 'content') AND NOT ('marketing_request' = ANY (tools));
