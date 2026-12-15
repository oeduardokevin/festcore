-- FestCore: teste grátis passa de 14 para 30 dias (15/12/2026).
-- 1) padrão da coluna; 2) funções que criam a empresa ou protegem a cobrança;
-- 3) métrica de conversão do admin (empresa só conta depois do fim do teste);
-- 4) quem está no teste agora ganha os 30 dias contados da criação da empresa (nunca encurta).
-- O reembolso continua em 7 dias (não muda). Seguro para rodar mais de uma vez.

ALTER TABLE public.tenants ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '30 days');

DO $$
DECLARE d text; f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['create_tenant_for_user', 'protect_tenant_billing', 'hq_metrics_base'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO d
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = f;
    IF d IS NULL THEN
      RAISE EXCEPTION 'Função % não encontrada', f;
    END IF;
    IF position('interval ''14 days''' IN d) > 0 THEN
      EXECUTE replace(d, 'interval ''14 days''', 'interval ''30 days''');
    ELSIF position('interval ''30 days''' IN d) = 0 THEN
      RAISE EXCEPTION 'Função % sem o prazo de 14 dias para trocar (confira o banco)', f;
    END IF;
  END LOOP;
END $$;

UPDATE public.tenants
   SET trial_ends_at = created_at + interval '30 days'
 WHERE plan_status = 'trial'
   AND trial_ends_at > now()
   AND trial_ends_at < created_at + interval '30 days';
