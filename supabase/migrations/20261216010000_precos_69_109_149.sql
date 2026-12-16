-- Novos preços dos planos (16/12/2026): Essencial 69, Impulso 109, Elite 149; anual = 10x o mensal (2 meses grátis).
-- Depois de aplicar, rode "Configurar Stripe" no admin (Configurações > Stripe e plataforma) para criar os preços novos na Stripe.
-- Assinaturas já ativas mantêm o preço antigo.
update public.plans set price_monthly = 69,  price_yearly = 690  where name = 'essencial';
update public.plans set price_monthly = 109, price_yearly = 1090 where name = 'impulso';
update public.plans set price_monthly = 149, price_yearly = 1490 where name = 'elite';
select name, price_monthly, price_yearly from public.plans order by sort_order;
