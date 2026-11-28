-- Novos valores dos planos (15/11/2026): Essencial 89, Impulso 129, Elite 189. Anual = 10x o mensal (2 meses grátis).
-- Os preços na Stripe são recriados pelo botão "Configurar na Stripe" (Admin → Configurações).
UPDATE public.plans SET price_monthly = 89,  price_yearly = 890  WHERE name = 'essencial';
UPDATE public.plans SET price_monthly = 129, price_yearly = 1290 WHERE name = 'impulso';
UPDATE public.plans SET price_monthly = 189, price_yearly = 1890 WHERE name = 'elite';
