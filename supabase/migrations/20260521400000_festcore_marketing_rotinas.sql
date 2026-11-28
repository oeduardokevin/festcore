-- Etapa 3D (parte 2) — rotinas automáticas de marketing (diária, semanal, mensal) e relatórios.
-- Os NÚMEROS do relatório vêm do banco e são escritos sem IA; a IA só interpreta e sugere (e é barrada pelo limite diário de IA).
-- Nada aqui executa nada na Meta: sugestões de verba continuam passando pela fila de aprovação.

-- ── 1. Relatórios ──
CREATE TABLE IF NOT EXISTS public.hq_reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('daily', 'weekly', 'monthly')),
  period_from   date NOT NULL,
  period_to     date NOT NULL,
  title         text NOT NULL,
  body          text NOT NULL DEFAULT '',
  data          jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'skipped', 'error')),
  reason        text,
  source        text NOT NULL DEFAULT 'cron' CHECK (source IN ('cron', 'manual')),
  agent_key     text,
  model         text,
  input_tokens  int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  cost_usd      numeric(12,6) NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_reports_created_idx ON public.hq_reports (created_at DESC);
-- Uma rotina automática por período (se o cron repetir, não duplica). Relatórios manuais não entram na regra.
CREATE UNIQUE INDEX IF NOT EXISTS hq_reports_cron_once ON public.hq_reports (kind, period_from, period_to) WHERE source = 'cron';
ALTER TABLE public.hq_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_reports_admin ON public.hq_reports;
CREATE POLICY hq_reports_admin ON public.hq_reports FOR SELECT TO authenticated USING (public.is_platform_admin());
REVOKE ALL ON public.hq_reports FROM anon;

-- Quais rotinas estão ligadas (o CEO liga e desliga na tela).
INSERT INTO public.hq_settings (key, value, description) VALUES
  ('marketing_routines', '{"daily": true, "weekly": true, "monthly": true}', 'Rotinas automáticas de marketing (relatório diário, semanal e mensal). Cada uma usa IA e conta no limite diário.')
ON CONFLICT (key) DO NOTHING;

-- ── 2. Fotografia dos números para as rotinas (só o servidor chama) ──
-- As funções de marketing exigem um administrador; aqui o servidor assume o primeiro admin SÓ dentro desta chamada.
CREATE OR REPLACE FUNCTION public.hq_routine_snapshot(p_from date, p_to date, p_pfrom date, p_pto date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_admin uuid; m jsonb;
BEGIN
  SELECT user_id INTO v_admin FROM public.platform_admins ORDER BY user_id LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'Sem administrador da plataforma'; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  m := public.hq_metrics(p_from, p_to);
  RETURN jsonb_build_object(
    'periodo', jsonb_build_object('de', p_from, 'ate', p_to, 'anterior_de', p_pfrom, 'anterior_ate', p_pto),
    'marketing', public.hq_marketing(p_from, p_to),
    'marketing_anterior', public.hq_marketing(p_pfrom, p_pto),
    'alertas', public.hq_marketing_alerts(),
    'regras', (SELECT to_jsonb(r) - 'auto_execute' - 'updated_at' - 'id' FROM public.hq_marketing_rules r WHERE r.id = 1),
    'dados_meta_problema', public.hq_meta_data_issue(),
    'financeiro', jsonb_build_object(
      'mrr', m->'revenue'->'mrr', 'ticket_medio', m->'revenue'->'arpu', 'pagantes', m->'customers'->'paying',
      'caixa', m->'cash'->'balance', 'margem_contribuicao', m->'operation'->'contribution_margin', 'ltv', m->'retention'->'ltv')
  );
END $$;
REVOKE ALL ON FUNCTION public.hq_routine_snapshot(date, date, date, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hq_routine_snapshot(date, date, date, date) TO service_role;

-- ── 3. Agendamento (mesmo padrão e mesmo segredo da sincronização da Meta) ──
CREATE OR REPLACE FUNCTION public.hq_routine_cron(p_kind text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v text;
BEGIN
  IF p_kind NOT IN ('daily', 'weekly', 'monthly') THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.hq_ad_accounts WHERE is_active) THEN RETURN; END IF;
  SELECT value INTO v FROM public.platform_settings WHERE key = 'hq_cron_secret';
  IF v IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/hq-routine',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hq-cron', v),
    body := jsonb_build_object('kind', p_kind, 'trigger', 'cron'),
    timeout_milliseconds := 120000
  );
EXCEPTION WHEN others THEN RAISE WARNING 'hq_routine_cron(%): %', p_kind, SQLERRM;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_routine_cron(text) FROM PUBLIC, anon, authenticated;

-- Horários em UTC (Brasília = UTC−3): diária 07:30, semanal segunda 07:45, mensal dia 1 às 08:00.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('festcore-mkt-diaria', 'festcore-mkt-semanal', 'festcore-mkt-mensal');
    PERFORM cron.schedule('festcore-mkt-diaria', '30 10 * * *', $c$SELECT public.hq_routine_cron('daily');$c$);
    PERFORM cron.schedule('festcore-mkt-semanal', '45 10 * * 1', $c$SELECT public.hq_routine_cron('weekly');$c$);
    PERFORM cron.schedule('festcore-mkt-mensal', '0 11 1 * *', $c$SELECT public.hq_routine_cron('monthly');$c$);
  END IF;
END $$;
