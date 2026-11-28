-- FestCore: teste grátis passa de 7 para 14 dias (22/11/2026).
-- 1) padrão da coluna; 2) funções que criam a empresa ou protegem a cobrança;
-- 3) métrica de conversão do admin (empresa só conta depois do fim do teste);
-- 4) quem está no teste agora ganha os 14 dias contados da criação da empresa.
-- O reembolso continua em 7 dias (não muda).

ALTER TABLE public.tenants ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '14 days');

DO $$
DECLARE d text; f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['create_tenant_for_user', 'protect_tenant_billing', 'hq_metrics_base'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO d
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = f;
    IF d IS NULL OR position('interval ''7 days''' IN d) = 0 THEN
      RAISE EXCEPTION 'Função % não encontrada ou sem o prazo de 7 dias', f;
    END IF;
    EXECUTE replace(d, 'interval ''7 days''', 'interval ''14 days''');
  END LOOP;
END $$;

UPDATE public.tenants
   SET trial_ends_at = created_at + interval '14 days'
 WHERE plan_status = 'trial'
   AND trial_ends_at > now()
   AND trial_ends_at < created_at + interval '14 days';
