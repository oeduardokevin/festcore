-- FestCore — Etapa 3B: contas de anúncios e sincronização do Meta Ads (somente leitura).
-- Tokens só no servidor (tabela sem nenhuma política: o navegador não lê). Dados de anúncios: só admin.
-- Gasto informado pela Meta vai para hq_expenses sem duplicar (external_ref único).

-- Conexões (tokens): só o servidor lê.
CREATE TABLE IF NOT EXISTS public.hq_ad_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL DEFAULT 'meta',
  auth_kind text NOT NULL CHECK (auth_kind IN ('oauth', 'system_token')),
  access_token text NOT NULL,
  expires_at timestamptz,               -- null = não expira (usuário do sistema)
  scopes text[],
  fb_user_id text, fb_user_name text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_ad_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hq_ad_tokens FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.hq_ad_oauth_states (
  state text PRIMARY KEY,
  user_id uuid NOT NULL,
  return_to text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_ad_oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hq_ad_oauth_states FROM anon, authenticated;

-- Contas de anúncios (admin lê; o servidor grava)
CREATE TABLE IF NOT EXISTS public.hq_ad_accounts (
  id text PRIMARY KEY,                  -- act_123
  platform text NOT NULL DEFAULT 'meta',
  token_id uuid REFERENCES public.hq_ad_tokens(id) ON DELETE SET NULL,
  name text, currency text, timezone text, account_status int,
  spend_cap numeric, amount_spent numeric,  -- na moeda da conta (a Meta manda em centavos; convertido)
  business_id text, business_name text,
  is_active boolean NOT NULL DEFAULT false, -- escolhida para sincronizar
  sync_status text NOT NULL DEFAULT 'idle' CHECK (sync_status IN ('idle', 'syncing', 'ok', 'error', 'token_expired', 'permission')),
  last_sync_at timestamptz, last_success_at timestamptz, last_error text,
  first_sync_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_ad_campaigns (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  name text, objective text, status text, effective_status text,
  daily_budget numeric, lifetime_budget numeric, buying_type text,
  created_time timestamptz, updated_time timestamptz, synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.hq_ad_sets (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  campaign_id text, name text, status text, effective_status text,
  optimization_goal text, billing_event text, bid_strategy text,
  daily_budget numeric, lifetime_budget numeric,
  targeting jsonb, audience_summary text, placements text,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.hq_ads (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  campaign_id text, adset_id text, name text, status text, effective_status text,
  creative_id text, format text, title text, body text, cta text, link_url text, thumbnail_url text,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_ad_sets_campaign_idx ON public.hq_ad_sets (campaign_id);
CREATE INDEX IF NOT EXISTS hq_ads_adset_idx ON public.hq_ads (adset_id);

-- Métricas diárias por nível (campanha, conjunto, anúncio), como a Meta informa.
CREATE TABLE IF NOT EXISTS public.hq_ad_insights_daily (
  level text NOT NULL CHECK (level IN ('campaign', 'adset', 'ad')),
  object_id text NOT NULL,
  date date NOT NULL,
  account_id text NOT NULL,
  campaign_id text, adset_id text,
  spend numeric NOT NULL DEFAULT 0,
  impressions bigint NOT NULL DEFAULT 0,
  reach bigint, frequency numeric,
  clicks bigint NOT NULL DEFAULT 0,
  link_clicks bigint NOT NULL DEFAULT 0,
  landing_page_views bigint NOT NULL DEFAULT 0,
  leads int NOT NULL DEFAULT 0,
  registrations int NOT NULL DEFAULT 0,
  trials int NOT NULL DEFAULT 0,
  purchases int NOT NULL DEFAULT 0,
  actions jsonb NOT NULL DEFAULT '[]',
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (level, object_id, date)
);
CREATE INDEX IF NOT EXISTS hq_ad_insights_date_idx ON public.hq_ad_insights_daily (date);
CREATE INDEX IF NOT EXISTS hq_ad_insights_campaign_idx ON public.hq_ad_insights_daily (campaign_id, date);

CREATE TABLE IF NOT EXISTS public.hq_ad_sync_runs (
  id bigserial PRIMARY KEY,
  account_id text, trigger text NOT NULL DEFAULT 'manual',
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  status text NOT NULL DEFAULT 'running', since date, until date,
  counts jsonb NOT NULL DEFAULT '{}', error text, api_usage jsonb
);
CREATE INDEX IF NOT EXISTS hq_ad_sync_runs_idx ON public.hq_ad_sync_runs (started_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_ad_accounts', 'hq_ad_campaigns', 'hq_ad_sets', 'hq_ads', 'hq_ad_insights_daily', 'hq_ad_sync_runs'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_read ON public.%I', t);
    EXECUTE format('CREATE POLICY hq_admin_read ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin())', t);
  END LOOP;
END $$;

-- ── Financeiro: categoria "Marketing — Tráfego Pago" por plataforma + origem do lançamento ──
INSERT INTO public.hq_expense_categories (id, name, grp, variable, sort_order) VALUES
  ('meta_ads', 'Marketing — Tráfego Pago (Meta Ads)', 'acquisition', true, 78),
  ('google_ads', 'Marketing — Tráfego Pago (Google Ads)', 'acquisition', true, 79)
ON CONFLICT (id) DO NOTHING;
UPDATE public.hq_expense_categories SET name = 'Marketing — Tráfego Pago (outras plataformas)' WHERE id = 'paid_traffic';

ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS external_ref text;
ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS spend_basis text CHECK (spend_basis IN ('reported', 'billed'));
ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS meta jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS hq_expenses_external_ref_uq ON public.hq_expenses (external_ref) WHERE external_ref IS NOT NULL;

-- Gasto diário por campanha (informado pela Meta) → despesa. Só muda quando o valor muda (sem poluir a auditoria).
CREATE OR REPLACE FUNCTION public.hq_ad_spend_to_expenses(p_account text, p_since date, p_until date)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE n int := 0; r record; acc record;
BEGIN
  SELECT * INTO acc FROM public.hq_ad_accounts WHERE id = p_account;
  FOR r IN
    SELECT i.object_id AS campaign_id, i.date, i.spend, c.name AS campaign_name
    FROM public.hq_ad_insights_daily i LEFT JOIN public.hq_ad_campaigns c ON c.id = i.object_id
    WHERE i.level = 'campaign' AND i.account_id = p_account AND i.date BETWEEN p_since AND p_until
  LOOP
    IF r.spend > 0 THEN
      INSERT INTO public.hq_expenses (description, category_id, amount, competence_date, due_date, paid_at, channel, source, external_ref, spend_basis, notes, meta, created_by)
      VALUES ('Meta Ads · ' || COALESCE(r.campaign_name, r.campaign_id), 'meta_ads', round(r.spend, 2), r.date, r.date, r.date, 'Meta Ads', 'meta_sync',
              'meta:' || r.campaign_id || ':' || r.date, 'reported',
              'Valor informado pela Meta (gasto da campanha no dia). A cobrança no cartão pode acontecer em outra data e agrupar dias.',
              jsonb_build_object('platform', 'meta', 'account_id', p_account, 'account_name', acc.name, 'campaign_id', r.campaign_id, 'currency', acc.currency), NULL)
      ON CONFLICT (external_ref) WHERE external_ref IS NOT NULL DO UPDATE
        SET amount = EXCLUDED.amount, description = EXCLUDED.description
        WHERE public.hq_expenses.amount IS DISTINCT FROM EXCLUDED.amount OR public.hq_expenses.description IS DISTINCT FROM EXCLUDED.description;
      IF FOUND THEN n := n + 1; END IF;
    ELSE
      DELETE FROM public.hq_expenses WHERE external_ref = 'meta:' || r.campaign_id || ':' || r.date AND amount > 0 AND source = 'meta_sync';
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_ad_spend_to_expenses(text, date, date) FROM PUBLIC, anon, authenticated;

-- ── Sincronização automática a cada 2 horas (chama a função hq-meta com segredo próprio) ──
INSERT INTO public.platform_settings (key, value)
SELECT 'hq_cron_secret', encode(gen_random_bytes(24), 'hex')
WHERE NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'hq_cron_secret');

CREATE OR REPLACE FUNCTION public.hq_meta_sync_cron()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.hq_ad_accounts WHERE is_active) THEN RETURN; END IF;
  SELECT value INTO v FROM public.platform_settings WHERE key = 'hq_cron_secret';
  PERFORM net.http_post(
    url := 'https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/hq-meta',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hq-cron', v),
    body := jsonb_build_object('action', 'sync', 'trigger', 'cron'),
    timeout_milliseconds := 120000
  );
EXCEPTION WHEN others THEN RAISE WARNING 'hq_meta_sync_cron: %', SQLERRM;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_meta_sync_cron() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'festcore-meta-sync';
    PERFORM cron.schedule('festcore-meta-sync', '7 */2 * * *', 'SELECT public.hq_meta_sync_cron();');
  END IF;
END $$;
