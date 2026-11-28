-- ============================================================================
-- FestCore — Etapa J: como o espaço recebe dos clientes
--  • Mercado Pago do espaço por "Conectar" (OAuth). Os tokens ficam só no servidor:
--    ninguém lê mercado_pago_settings pelo navegador (antes qualquer membro podia ler o token).
--  • Estado do login do Mercado Pago (mp_oauth_states), usado só pela função mp-oauth.
--  • payments_status: o que a tela Recebimentos precisa saber (sem tokens).
--  • mp_disconnect: o dono desliga a conta conectada.
--  • get_payment_options: o que o cliente vê na hora de pagar o sinal (pelo link secreto do contrato).
--  • Escolhas do espaço em tenants.settings.payments:
--      { pix: bool, card: bool, cash: bool,
--        pix_info: { key_type, key, beneficiary, city, bank }, cash_note }
-- ============================================================================

alter table public.mercado_pago_settings
  add column if not exists mp_user_id    text,
  add column if not exists mp_nickname   text,
  add column if not exists mp_email      text,
  add column if not exists refresh_token text,
  add column if not exists expires_at    timestamptz,
  add column if not exists live_mode     boolean,
  add column if not exists connected_via text,
  add column if not exists connected_by  uuid;

create unique index if not exists mercado_pago_settings_tenant_uidx on public.mercado_pago_settings (tenant_id) where tenant_id is not null;

-- Tokens só no servidor
drop policy if exists tenant_members_all on public.mercado_pago_settings;
alter table public.mercado_pago_settings enable row level security;
revoke all on public.mercado_pago_settings from anon, authenticated;

create table if not exists public.mp_oauth_states (
  state      text primary key,
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  user_id    uuid not null,
  return_to  text,
  created_at timestamptz not null default now()
);
alter table public.mp_oauth_states enable row level security;
revoke all on public.mp_oauth_states from anon, authenticated;

-- ─── Estado para a tela Recebimentos ───
create or replace function public.payments_status(p_tenant uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_mp record;
  v_settings jsonb;
  v_pix text;
begin
  if p_tenant not in (select public.current_tenant_ids())
     and not exists (select 1 from public.platform_admins where user_id = auth.uid()) then
    raise exception 'sem permissão';
  end if;
  select s.mp_nickname, s.mp_email, s.live_mode, s.updated_at, s.connected_via, (s.access_token is not null and s.access_token <> '') as has_token
    into v_mp
    from public.mercado_pago_settings s where s.tenant_id = p_tenant and s.is_active limit 1;
  select coalesce(t.settings, '{}'::jsonb) into v_settings from public.tenants t where t.id = p_tenant;
  -- chave Pix antiga (guardada por usuário) para quem ainda não salvou em Recebimentos
  select ps.pix_key into v_pix from public.pix_settings ps
   where ps.tenant_id = p_tenant or ps.user_id in (select tm.user_id from public.tenant_members tm where tm.tenant_id = p_tenant and tm.role in ('owner', 'admin'))
   order by (ps.tenant_id = p_tenant) desc nulls last, ps.updated_at desc nulls last limit 1;
  return jsonb_build_object(
    'mp', jsonb_build_object(
      'connected', coalesce(v_mp.has_token, false),
      'nickname', v_mp.mp_nickname, 'email', v_mp.mp_email, 'live_mode', v_mp.live_mode,
      'connected_at', v_mp.updated_at, 'via', v_mp.connected_via
    ),
    'legacy_pix_key', v_pix,
    'oauth_ready', true
  );
end;
$$;
revoke all on function public.payments_status(uuid) from public, anon;
grant execute on function public.payments_status(uuid) to authenticated;

create or replace function public.mp_disconnect(p_tenant uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.tenant_members tm where tm.tenant_id = p_tenant and tm.user_id = auth.uid() and tm.is_active and tm.role in ('owner', 'admin')) then
    raise exception 'Só o dono da conta pode desconectar o Mercado Pago.';
  end if;
  update public.mercado_pago_settings
     set is_active = false, access_token = null, refresh_token = null, public_key = null, updated_at = now()
   where tenant_id = p_tenant;
end;
$$;
revoke all on function public.mp_disconnect(uuid) from public, anon;
grant execute on function public.mp_disconnect(uuid) to authenticated;

-- ─── O que o cliente vê para pagar (pelo link secreto do contrato) ───
create or replace function public.get_payment_options(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_tenant uuid;
  v_user uuid;
  t record;
  pay jsonb;
  info jsonb;
  v_key text; v_bank text; v_name text;
  v_card boolean;
  v_mp boolean;
  v_plan_card boolean;
  v_whats text;
begin
  if coalesce(length(p_token), 0) < 8 then return null; end if;
  select c.tenant_id, cs.user_id into v_tenant, v_user
    from public.contract_signatures cs
    left join public.contracts c on c.id = cs.contract_id
   where cs.token = p_token limit 1;
  if v_tenant is null and v_user is not null then
    select tm.tenant_id into v_tenant from public.tenant_members tm where tm.user_id = v_user and tm.is_active limit 1;
  end if;
  if v_tenant is null then return null; end if;

  select tt.name, tt.city, tt.phone, coalesce(tt.settings, '{}'::jsonb) as settings, tt.plan_status, tt.trial_ends_at, tt.plan_expires_at, p.feature_ids
    into t
    from public.tenants tt left join public.plans p on p.id = tt.plan_id
   where tt.id = v_tenant;
  pay := coalesce(t.settings->'payments', '{}'::jsonb);
  info := coalesce(pay->'pix_info', '{}'::jsonb);

  v_key := nullif(trim(info->>'key'), '');
  v_bank := nullif(trim(info->>'bank'), '');
  v_name := nullif(trim(info->>'beneficiary'), '');
  if v_key is null then
    select ps.pix_key, ps.bank, ps.beneficiary_name into v_key, v_bank, v_name
      from public.pix_settings ps
     where (ps.tenant_id = v_tenant or ps.user_id = v_user
            or ps.user_id in (select tm.user_id from public.tenant_members tm where tm.tenant_id = v_tenant and tm.role in ('owner', 'admin')))
       and coalesce(ps.pix_key, '') <> ''
     order by (ps.tenant_id = v_tenant) desc nulls last, (ps.user_id = v_user) desc limit 1;
  end if;

  select exists (select 1 from public.mercado_pago_settings s where s.tenant_id = v_tenant and s.is_active and coalesce(s.access_token, '') <> '') into v_mp;
  v_plan_card := (t.plan_status = 'trial' and t.trial_ends_at > now())
              or (t.plan_status in ('active', 'past_due') and (t.plan_expires_at is null or t.plan_expires_at > now()) and 'integration_mercadopago' = any (coalesce(t.feature_ids, '{}')));
  v_card := v_mp and v_plan_card and coalesce((pay->>'card')::boolean, true);
  v_whats := regexp_replace(coalesce(t.settings->>'whatsapp', t.phone, ''), '\D', '', 'g');

  return jsonb_build_object(
    'pix', jsonb_build_object(
      'enabled', v_key is not null and coalesce((pay->>'pix')::boolean, true),
      'key', v_key, 'bank', v_bank, 'beneficiary', coalesce(v_name, t.name), 'city', coalesce(nullif(info->>'city', ''), t.city)
    ),
    'card', jsonb_build_object('enabled', v_card),
    'cash', jsonb_build_object('enabled', coalesce((pay->>'cash')::boolean, false) and v_whats <> '', 'note', pay->>'cash_note'),
    'whatsapp', nullif(v_whats, ''),
    'company', t.name
  );
end;
$$;
revoke all on function public.get_payment_options(text) from public;
grant execute on function public.get_payment_options(text) to anon, authenticated;
