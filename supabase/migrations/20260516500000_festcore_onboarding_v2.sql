-- Etapa F: onboarding novo, tour e conquistas de plano.
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS skipped_steps text[] DEFAULT '{}';
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS current_step text;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS tour_done boolean DEFAULT false;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS celebrated_plan text;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS checklist_dismissed boolean DEFAULT false;

-- Empresas que já tinham concluído o onboarding antigo não veem o tour de novo
UPDATE public.tenant_onboarding SET tour_done = true WHERE completed = true AND tour_done IS DISTINCT FROM true;

-- Plano já ativo hoje conta como comemorado (a comemoração é só para ativações/subidas daqui em diante)
UPDATE public.tenant_onboarding o
   SET celebrated_plan = p.name
  FROM public.tenants t JOIN public.plans p ON p.id = t.plan_id
 WHERE o.tenant_id = t.id AND t.plan_status IN ('active','past_due') AND o.celebrated_plan IS NULL;

-- Contagens para a lista "Primeiros passos" (uma chamada só, respeitando a empresa do usuário)
CREATE OR REPLACE FUNCTION public.get_getting_started(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb;
BEGIN
  IF NOT (p_tenant_id = ANY (public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'sem acesso';
  END IF;
  SELECT jsonb_build_object(
    'clients',   (SELECT count(*) FROM public.clients   WHERE tenant_id = p_tenant_id),
    'contracts', (SELECT count(*) FROM public.contracts WHERE tenant_id = p_tenant_id),
    'payments',  (SELECT count(*) FROM public.payments  WHERE tenant_id = p_tenant_id),
    'visits',    (SELECT count(*) FROM public.visits    WHERE tenant_id = p_tenant_id)
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.get_getting_started(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_getting_started(uuid) TO authenticated;
