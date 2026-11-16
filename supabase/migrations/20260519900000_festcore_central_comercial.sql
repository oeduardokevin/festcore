-- FestCore — Central do CEO, Etapa 2: prospecção, funil comercial e pesquisas de mercado.
-- Só cria objetos novos (tabelas hq_*, só admin). hq_metrics passa a incluir leads, demonstrações e o funil.

CREATE TABLE IF NOT EXISTS public.hq_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text, neighborhood text, state text NOT NULL DEFAULT 'MG',
  space_type text,                 -- chacara | sitio | salao | gourmet | infantil | casamento | piscina | recepcao | outro
  instagram text, website text, phone text, email text,
  digital_presence text CHECK (digital_presence IN ('forte', 'media', 'limitada', 'nenhuma', 'nao_verificado')),
  online_booking boolean,          -- null = não verificado
  system_found text,               -- nome do sistema, se identificado publicamente
  manual_signals text,             -- sinais de processo manual (ex.: "datas pelo direct", "orçamento por PDF")
  classification text NOT NULL DEFAULT 'nao_verificado' CHECK (classification IN
    ('sistema_identificado', 'sistema_nao_identificado', 'operacao_manual', 'site_sem_reserva', 'presenca_limitada', 'nao_verificado')),
  score int CHECK (score BETWEEN 0 AND 100),
  stage text NOT NULL DEFAULT 'identified' CHECK (stage IN
    ('identified', 'researched', 'qualified', 'contacted', 'waiting', 'demo_scheduled', 'demo_done', 'trial', 'proposal', 'won', 'lost', 'followup')),
  source text,                     -- de onde veio a informação (URL ou descrição)
  researched_at date,
  next_action_at date,
  lost_reason text,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,   -- quando vira cliente
  notes text,
  created_by text NOT NULL DEFAULT 'ceo',   -- ceo | agent:<key>
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_prospects_stage_idx ON public.hq_prospects (stage);
CREATE UNIQUE INDEX IF NOT EXISTS hq_prospects_name_city_uq ON public.hq_prospects (lower(name), lower(coalesce(city, '')));

CREATE TABLE IF NOT EXISTS public.hq_prospect_events (
  id bigserial PRIMARY KEY,
  prospect_id uuid NOT NULL REFERENCES public.hq_prospects(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,              -- stage | note | message_draft | contact
  from_stage text, to_stage text,
  content text,
  actor text NOT NULL DEFAULT 'ceo'
);
CREATE INDEX IF NOT EXISTS hq_prospect_events_idx ON public.hq_prospect_events (prospect_id, at DESC);
CREATE INDEX IF NOT EXISTS hq_prospect_events_at_idx ON public.hq_prospect_events (at);

-- Pesquisas de mercado: todo achado externo com fonte e data.
CREATE TABLE IF NOT EXISTS public.hq_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,             -- concorrente | preco | funcionalidade | tendencia | regiao | estabelecimento | outro
  title text NOT NULL,
  summary text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]',   -- [{url, title}]
  researched_at timestamptz NOT NULL DEFAULT now(),
  agent_key text,
  query text,
  is_active boolean NOT NULL DEFAULT true
);

-- Histórico de etapa automático (o evento de INSERT roda depois, já com o id)
CREATE OR REPLACE FUNCTION public.hq_prospect_track_ins()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.hq_prospect_events (prospect_id, kind, to_stage, actor) VALUES (NEW.id, 'stage', NEW.stage, NEW.created_by);
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.hq_prospect_track()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    INSERT INTO public.hq_prospect_events (prospect_id, kind, from_stage, to_stage, actor)
    VALUES (NEW.id, 'stage', OLD.stage, NEW.stage, COALESCE(NULLIF(current_setting('hq.actor', true), ''), 'ceo'));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hq_prospect_track_trg ON public.hq_prospects;
CREATE TRIGGER hq_prospect_track_trg BEFORE UPDATE ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_prospect_track();
DROP TRIGGER IF EXISTS hq_prospect_track_ins_trg ON public.hq_prospects;
CREATE TRIGGER hq_prospect_track_ins_trg AFTER INSERT ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_prospect_track_ins();
REVOKE EXECUTE ON FUNCTION public.hq_prospect_track() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_prospect_track_ins() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hq_prospects_audit ON public.hq_prospects;
CREATE TRIGGER hq_prospects_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_audit();
DROP TRIGGER IF EXISTS hq_research_audit ON public.hq_research;
CREATE TRIGGER hq_research_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_research FOR EACH ROW EXECUTE FUNCTION public.hq_audit();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_prospects', 'hq_prospect_events', 'hq_research'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin())', t);
  END LOOP;
END $$;

-- Agentes: Diretor comercial e Analista de mercado completos nesta etapa.
UPDATE public.hq_agents SET stage = 2,
  tools = ARRAY['metrics','goals','plan_goal','prospects','prospect_save','prospect_stage','draft_message','web_research','tasks','memory','request_action'],
  can_do = ARRAY['pesquisar e cadastrar espaços','classificar e pontuar','priorizar','escrever abordagens','mover no funil']
  WHERE key = 'sales';
UPDATE public.hq_agents SET stage = 2,
  tools = ARRAY['web_research','research_list','prospects','prospect_save','tasks','memory'],
  can_do = ARRAY['pesquisar na internet com fonte e data','acompanhar concorrentes','sugerir regiões']
  WHERE key = 'market';
UPDATE public.hq_agents SET tools = array_append(tools, 'prospects') WHERE key IN ('ceo', 'cmo', 'cfo') AND NOT ('prospects' = ANY(tools));

-- Indicadores: hq_metrics passa a completar leads, demonstrações e o funil (mesma fonte única).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'hq_metrics_base') THEN
    ALTER FUNCTION public.hq_metrics(date, date) RENAME TO hq_metrics_base;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics_base(date, date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.hq_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  tz constant text := 'America/Sao_Paulo';
  t0 timestamptz := (p_from::timestamp AT TIME ZONE tz);
  t1 timestamptz := ((p_to + 1)::timestamp AT TIME ZONE tz);
  m jsonb; leads int; qualified int; contacted int; demos int; demos_sched int; won int; funnel jsonb; by_city jsonb; by_type jsonb; total int;
BEGIN
  m := public.hq_metrics_base(p_from, p_to);   -- confere permissão lá dentro
  SELECT count(*) INTO total FROM public.hq_prospects;
  SELECT count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'identified'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'qualified'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'contacted'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'demo_scheduled'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'demo_done'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'won')
    INTO leads, qualified, contacted, demos_sched, demos, won
  FROM public.hq_prospect_events WHERE kind = 'stage' AND at >= t0 AND at < t1;
  SELECT COALESCE(jsonb_object_agg(stage, n), '{}') INTO funnel FROM (SELECT stage, count(*) n FROM public.hq_prospects GROUP BY stage) x;
  SELECT COALESCE(jsonb_object_agg(k, n), '{}') INTO by_city FROM (SELECT COALESCE(city, 'Sem cidade') k, count(*) n FROM public.hq_prospects GROUP BY 1) x;
  SELECT COALESCE(jsonb_object_agg(k, n), '{}') INTO by_type FROM (SELECT COALESCE(space_type, 'outro') k, count(*) n FROM public.hq_prospects GROUP BY 1) x;

  m := jsonb_set(m, '{acquisition,leads}', to_jsonb(leads));
  m := jsonb_set(m, '{acquisition,qualified_leads}', to_jsonb(qualified));
  m := jsonb_set(m, '{acquisition,demos}', to_jsonb(demos));
  m := m || jsonb_build_object('sales', jsonb_build_object(
    'total', total, 'new_in_period', leads, 'qualified', qualified, 'contacted', contacted,
    'demos_scheduled', demos_sched, 'demos_done', demos, 'won', won,
    'high_potential', (SELECT count(*) FROM public.hq_prospects WHERE score >= 70 AND stage NOT IN ('won', 'lost')),
    'to_research', (SELECT count(*) FROM public.hq_prospects WHERE stage = 'identified'),
    'followups_due', (SELECT count(*) FROM public.hq_prospects WHERE next_action_at <= current_date AND stage NOT IN ('won', 'lost')),
    'contact_to_demo', CASE WHEN contacted > 0 THEN round(demos_sched::numeric / contacted * 100, 1) END,
    'demo_to_won', CASE WHEN demos > 0 THEN round(won::numeric / demos * 100, 1) END,
    'funnel', funnel, 'by_city', by_city, 'by_type', by_type));
  m := jsonb_set(m, '{missing}', (m -> 'missing') - 'leads' - 'demos');
  RETURN m;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_metrics(date, date) TO authenticated, service_role;

ALTER TABLE public.hq_goals DROP CONSTRAINT IF EXISTS hq_goals_metric_check;
ALTER TABLE public.hq_goals ADD CONSTRAINT hq_goals_metric_check CHECK (metric IN (
  'new_paying', 'active_customers', 'mrr', 'revenue_received', 'signups', 'landing_visitors',
  'leads', 'demos', 'trial_conversion', 'churn_rate', 'operating_result', 'cac', 'custom', 'qualified_leads', 'contacts'));
