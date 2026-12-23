-- FestCore — novos limites de contratos novos por mês: Start 15, Impulso 30, Elite sem limite.
UPDATE public.plans SET max_contracts_month = 15   WHERE name = 'essencial';  -- Start
UPDATE public.plans SET max_contracts_month = 30   WHERE name = 'impulso';
UPDATE public.plans SET max_contracts_month = NULL WHERE name = 'elite';

-- Textos das listas de recursos que citam os limites antigos.
UPDATE public.plans
   SET features = replace(features::text, '100 contratos', '30 contratos')::jsonb
 WHERE name = 'impulso' AND features::text LIKE '%100 contratos%';
UPDATE public.plans
   SET features = replace(features::text, '30 contratos', '15 contratos')::jsonb
 WHERE name = 'essencial' AND features::text LIKE '%30 contratos%';

-- Conferência: Start 15, Impulso 30, Elite vazio (sem limite).
SELECT name, display_name, max_contracts_month, features FROM public.plans WHERE is_active ORDER BY sort_order;
