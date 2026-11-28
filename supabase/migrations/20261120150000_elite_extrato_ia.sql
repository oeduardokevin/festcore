-- Plano Elite: entra o extrato do banco por IA; saem domínio próprio e cartão pelo Mercado Pago.
insert into system_features (id, name, description, category, sort_order)
values ('ai_bank_statement', 'Extrato do banco por IA', 'Lê o extrato do banco e lança entradas e saídas', 'advanced', 22)
on conflict (id) do nothing;
update plans set feature_ids = (
  select array_agg(distinct f order by f) from unnest(array_append(feature_ids, 'ai_bank_statement')) f
  where f not in ('custom_domain', 'integration_mercadopago')
) where name = 'elite';
