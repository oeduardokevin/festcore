-- Novos preços dos planos (promoção de Black Friday). Depois de aplicar, rode "Configurar Stripe" no admin
-- (Configurações > Stripe e plataforma) para criar os preços novos na Stripe. Assinaturas já ativas mantêm o preço antigo.
update public.plans set price_monthly = 59,  price_yearly = 590  where name = 'essencial';
update public.plans set price_monthly = 89,  price_yearly = 890  where name = 'impulso';
update public.plans set price_monthly = 119, price_yearly = 1190 where name = 'elite';
