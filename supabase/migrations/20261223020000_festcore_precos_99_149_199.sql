-- Novos planos (23/12/2026):
--   Essencial R$ 99  · você + 1 colaborador   (2 usuários no total)
--   Impulso   R$ 149 · você + 5 colaboradores  (6 usuários no total)
--   Elite     R$ 199 · você + 10 colaboradores (11 usuários no total)
-- Anual = 10x o mensal (2 meses grátis). O limite de usuários conta o dono.
-- Depois de rodar: Admin → Configurações → Stripe e plataforma → "Configurar Stripe" para criar os preços novos.
-- Quem já assina mantém o preço que contratou. Quem já tem mais usuários que o novo limite não perde ninguém;
-- só não consegue convidar mais até ficar abaixo do limite.

UPDATE public.plans SET price_monthly = 99,  price_yearly = 990,  max_users_count = 2  WHERE name = 'essencial';
UPDATE public.plans SET price_monthly = 149, price_yearly = 1490, max_users_count = 6  WHERE name = 'impulso';
UPDATE public.plans SET price_monthly = 199, price_yearly = 1990, max_users_count = 11 WHERE name = 'elite';

SELECT name, price_monthly, price_yearly, max_users_count FROM public.plans ORDER BY sort_order;
