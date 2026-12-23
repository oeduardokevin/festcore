-- FestCore — o plano Essencial passa a se chamar Start (só o nome que aparece; o código interno continua 'essencial').
UPDATE public.plans SET display_name = 'Start' WHERE name = 'essencial';

-- Textos das listas de recursos que citam o nome antigo (ex.: "Tudo do Essencial").
UPDATE public.plans
   SET features = replace(features::text, 'Essencial', 'Start')::jsonb
 WHERE features::text LIKE '%Essencial%';

-- Conferência: deve mostrar Start, Impulso e Elite.
SELECT name, display_name, price_monthly, features FROM public.plans WHERE is_active ORDER BY sort_order;
