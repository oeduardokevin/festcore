-- FestCore — Etapa S: plano Grátis, limites por plano e funções de cada plano.
-- Decisões do Eduardo (16/11): Grátis = agenda, clientes, contratos (até 3/mês, com assinatura digital), visitas,
-- financeiro simples, 1 usuário, sem site de reservas. Limites de contratos novos por mês: Essencial 30,
-- Impulso 100, Elite sem limite. Cartão no sinal (Mercado Pago) só no Elite. Teste grátis continua 7 dias.
-- Sem pagar (teste acabou, Pix venceu, cartão cancelado): a empresa cai no Grátis, sem perder dados.

ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS max_contracts_month integer;   -- NULL = sem limite
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true; -- aparece na tela de planos

UPDATE public.plans SET max_contracts_month = 30 WHERE name = 'essencial';
UPDATE public.plans SET max_contracts_month = 100 WHERE name = 'impulso';
UPDATE public.plans SET max_contracts_month = NULL WHERE name = 'elite';
-- Cartão no sinal só no Elite
UPDATE public.plans SET feature_ids = array_remove(feature_ids, 'integration_mercadopago') WHERE name = 'impulso';

INSERT INTO public.plans (name, display_name, price_monthly, price_yearly, feature_ids, max_users_count, max_contracts_month, color, description, sort_order, is_active, is_public)
SELECT 'gratis', 'Grátis', 0, 0,
       ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_agenda','custom_contract','notifications_pwa'],
       1, 3, '#667085', 'Para organizar o básico: agenda, clientes e até 3 contratos por mês. Sem site de reservas.', 0, true, false
WHERE NOT EXISTS (SELECT 1 FROM public.plans WHERE name = 'gratis');

-- Plano que vale agora para a empresa: teste em dia = tudo (Elite); pago em dia = o plano; senão = Grátis.
-- O pago tem 3 dias de tolerância depois do vencimento (igual ao site de reservas).
CREATE OR REPLACE FUNCTION public.effective_plan_id(p_tenant uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN (SELECT id FROM public.plans WHERE name = 'elite')
    WHEN t.plan_status IN ('active','past_due') AND t.plan_id IS NOT NULL
         AND (t.plan_expires_at IS NULL OR t.plan_expires_at > now() - interval '3 days') THEN t.plan_id
    ELSE (SELECT id FROM public.plans WHERE name = 'gratis') END
  FROM public.tenants t WHERE t.id = p_tenant
$$;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN t.id IS NULL OR coalesce(t.access_blocked, false) THEN false
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN true
    ELSE coalesce((SELECT p_feature_id = ANY (p.feature_ids) FROM public.plans p WHERE p.id = public.effective_plan_id(t.id)), false) END
  FROM public.tenants t WHERE t.id = p_tenant_id
$$;

-- Contratos novos no mês (horário de Brasília); importados de fora não contam
CREATE OR REPLACE FUNCTION public.tenant_contracts_this_month(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT count(*)::int FROM public.contracts c
   WHERE c.tenant_id = p_tenant
     AND coalesce(c.source, '') <> 'Importado'
     AND (c.created_at AT TIME ZONE 'America/Sao_Paulo') >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')
$$;

-- Usuários: segue o plano que vale agora
CREATE OR REPLACE FUNCTION public.tenant_user_limit(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce((SELECT max_users_count FROM public.plans WHERE id = public.effective_plan_id(p_tenant)), 1)
$$;

-- Uso do plano (tela de planos, contratos e aviso de limite)
CREATE OR REPLACE FUNCTION public.plan_usage(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE p public.plans;
BEGIN
  IF NOT (p_tenant IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Sem acesso'; END IF;
  SELECT * INTO p FROM public.plans WHERE id = public.effective_plan_id(p_tenant);
  RETURN jsonb_build_object(
    'plan', p.name, 'plan_name', p.display_name,
    'contracts_month', public.tenant_contracts_this_month(p_tenant),
    'contracts_limit', p.max_contracts_month,
    'users', (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active),
    'users_limit', p.max_users_count,
    'site_enabled', coalesce('online_booking' = ANY (p.feature_ids), false)
  );
END $$;
REVOKE ALL ON FUNCTION public.plan_usage(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.plan_usage(uuid) TO authenticated;

-- Trava o limite de contratos novos por mês (vale para o painel e para o site)
CREATE OR REPLACE FUNCTION public.enforce_contract_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_limit integer; v_name text; v_used integer;
BEGIN
  IF NEW.tenant_id IS NULL OR coalesce(NEW.source, '') = 'Importado' THEN RETURN NEW; END IF;
  SELECT max_contracts_month, display_name INTO v_limit, v_name FROM public.plans WHERE id = public.effective_plan_id(NEW.tenant_id);
  IF v_limit IS NULL THEN RETURN NEW; END IF;
  v_used := public.tenant_contracts_this_month(NEW.tenant_id);
  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'Limite do plano: o plano % permite % contratos novos por mês e este mês já foram %. Suba de plano para continuar.', v_name, v_limit, v_used
      USING ERRCODE = 'P0001', HINT = 'plan_limit_contracts';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_contract_limit ON public.contracts;
CREATE TRIGGER trg_contract_limit BEFORE INSERT ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.enforce_contract_limit();

-- Site público: diz se o site de reservas está ligado (só planos pagos em dia ou teste)
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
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
           'booking_ready', coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'site_enabled',  coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'hide_branding', coalesce(public.tenant_has_feature(t.id, 'whitelabel'), false) and t.plan_status in ('active','past_due')
         )) as settings
  from public.tenants t
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;

-- Funções internas: só o servidor chama
REVOKE EXECUTE ON FUNCTION public.effective_plan_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tenant_contracts_this_month(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_contract_limit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.effective_plan_id(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_contracts_this_month(uuid) TO service_role;

-- Reserva pelo site: só com o site incluído no plano; e respeita o limite de contratos do mês
DO $mig$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.reserve_event(text, jsonb)'::regprocedure) INTO d;
  d := replace(d, $a$IF COALESCE(v_t.access_blocked, false)
     OR NOT ((v_t.plan_status = 'trial' AND v_t.trial_ends_at > now())
          OR (v_t.plan_status IN ('active', 'past_due') AND (v_t.plan_expires_at IS NULL OR v_t.plan_expires_at > now() - interval '3 days'))) THEN$a$,
    $b$IF NOT COALESCE(public.tenant_has_feature(v_t.id, 'online_booking'), false) THEN$b$);
  d := replace(d, $a$  SELECT user_id INTO v_owner FROM public.tenant_members$a$,
    $b$  IF (SELECT max_contracts_month FROM public.plans WHERE id = public.effective_plan_id(v_t.id)) <= public.tenant_contracts_this_month(v_t.id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unavailable', 'error', 'A reserva pelo site está pausada no momento. Fale com o espaço pelo WhatsApp.');
  END IF;

  SELECT user_id INTO v_owner FROM public.tenant_members$b$);
  IF position('tenant_has_feature(v_t.id' in d) = 0 OR position('tenant_contracts_this_month(v_t.id)' in d) = 0 THEN
    RAISE EXCEPTION 'reserve_event: trecho não encontrado';
  END IF;
  EXECUTE d;
END $mig$;
