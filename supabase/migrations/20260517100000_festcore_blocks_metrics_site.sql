-- ============================================================================
-- FestCore — bloqueio de datas, métricas do site e desenho do site público
--  1) date_blocks: a empresa bloqueia datas (manutenção, reserva própria...). A data some do
--     site público como livre e, se marcado, não aceita visitas.
--  2) site_sessions / site_events: medição própria e anônima do site de cada espaço (e da
--     apresentação do FestCore, com tenant_id nulo). Sem nome, telefone ou e-mail: só um código
--     aleatório do navegador. Grava só pela função track_site; lê pela site_metrics.
--  3) settings.site_design passa a ser entregue pela função pública (modelo, cores, textos e
--     blocos do site montado pela empresa ou pela IA).
--  4) Planos: relatório do contador e métricas do site só no Elite.
-- ============================================================================

-- ─── 1) Bloqueio de datas ───────────────────────────────────────────────────
create table if not exists public.date_blocks (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,
  start_date   date not null,
  end_date     date not null,
  kind         text not null default 'manutencao' check (kind in ('manutencao', 'reserva_propria', 'outro')),
  note         text,
  block_visits boolean not null default true,
  created_at   timestamptz not null default now(),
  check (end_date >= start_date)
);
comment on table public.date_blocks is 'Datas bloqueadas pela empresa (manutenção, uso próprio). Aparecem como ocupadas no site público.';
create index if not exists date_blocks_tenant_dates_idx on public.date_blocks (tenant_id, start_date, end_date);

drop trigger if exists date_blocks_fill on public.date_blocks;
create trigger date_blocks_fill before insert on public.date_blocks
  for each row execute function public.fill_tenant_and_user();

alter table public.date_blocks enable row level security;
drop policy if exists "empresa vê bloqueios" on public.date_blocks;
drop policy if exists "empresa cria bloqueios" on public.date_blocks;
drop policy if exists "empresa altera bloqueios" on public.date_blocks;
drop policy if exists "empresa apaga bloqueios" on public.date_blocks;
create policy "empresa vê bloqueios" on public.date_blocks for select to authenticated
  using (tenant_id in (select public.current_tenant_ids()));
create policy "empresa cria bloqueios" on public.date_blocks for insert to authenticated
  with check (tenant_id in (select public.current_tenant_ids()));
create policy "empresa altera bloqueios" on public.date_blocks for update to authenticated
  using (tenant_id in (select public.current_tenant_ids()))
  with check (tenant_id in (select public.current_tenant_ids()));
create policy "empresa apaga bloqueios" on public.date_blocks for delete to authenticated
  using (tenant_id in (select public.current_tenant_ids()));
grant select, insert, update, delete on public.date_blocks to authenticated;

-- ─── 2) Métricas do site ────────────────────────────────────────────────────
create table if not exists public.site_sessions (
  id          uuid primary key,
  tenant_id   uuid references public.tenants (id) on delete cascade,   -- nulo = apresentação do FestCore
  visitor_id  uuid not null,
  started_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  channel     text not null default 'Direto',
  source      text,
  medium      text,
  campaign    text,
  referrer    text,
  landing     text,
  device      text,
  in_app      text,
  events      integer not null default 0
);
comment on table public.site_sessions is 'Visitas anônimas ao site de cada espaço (tenant_id) ou à apresentação do FestCore (tenant_id nulo).';

create table if not exists public.site_events (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.site_sessions (id) on delete cascade,
  tenant_id   uuid references public.tenants (id) on delete cascade,
  visitor_id  uuid not null,
  created_at  timestamptz not null default now(),
  name        text not null,
  step        text,
  props       jsonb
);
comment on table public.site_events is 'O que aconteceu em cada visita: página, data escolhida, visita agendada, clique no WhatsApp...';

create index if not exists site_sessions_tenant_started_idx on public.site_sessions (tenant_id, started_at);
create index if not exists site_events_tenant_at_idx on public.site_events (tenant_id, created_at);
create index if not exists site_events_session_idx on public.site_events (session_id);

alter table public.site_sessions enable row level security;
alter table public.site_events enable row level security;
revoke all on public.site_sessions, public.site_events from anon, authenticated;

create or replace function public.track_site(p jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sid    uuid;
  v_vid    uuid;
  v_tenant uuid;
  v_slug   text := nullif(left(p->>'slug', 80), '');
  v_meta   jsonb := coalesce(p->'meta', '{}'::jsonb);
  v_evs    jsonb := coalesce(p->'events', '[]'::jsonb);
  v_count  integer;
  v_owner  uuid;
  e        jsonb;
  v_name   text;
  v_props  jsonb;
begin
  begin
    v_sid := (p->>'sid')::uuid;
    v_vid := (p->>'vid')::uuid;
  exception when others then
    return;
  end;
  if v_sid is null or v_vid is null or jsonb_typeof(v_evs) <> 'array' then return; end if;
  if jsonb_array_length(v_evs) = 0 or jsonb_array_length(v_evs) > 30 or length(p::text) > 12000 then return; end if;

  if v_slug is not null then
    select t.id into v_tenant from public.tenants t where t.slug = v_slug and t.is_active = true;
    if v_tenant is null then return; end if;
  end if;

  insert into public.site_sessions as s (id, tenant_id, visitor_id, channel, source, medium, campaign, referrer, landing, device, in_app)
  values (
    v_sid, v_tenant, v_vid,
    coalesce(nullif(left(v_meta->>'channel', 40), ''), 'Direto'),
    nullif(left(v_meta->>'source', 60), ''),
    nullif(left(v_meta->>'medium', 60), ''),
    nullif(left(v_meta->>'campaign', 80), ''),
    nullif(left(v_meta->>'referrer', 120), ''),
    nullif(left(v_meta->>'landing', 120), ''),
    nullif(left(v_meta->>'device', 20), ''),
    nullif(left(v_meta->>'in_app', 20), '')
  )
  on conflict (id) do update set last_seen = now()
  returning s.events, s.tenant_id into v_count, v_owner;

  -- Uma visita pertence a um só site; mais de 600 eventos é robô.
  if v_owner is distinct from v_tenant or v_count > 600 then return; end if;

  for e in select * from jsonb_array_elements(v_evs) loop
    v_name := e->>'n';
    continue when v_name is null or v_name not in (
      'pagina', 'data', 'galeria', 'whatsapp', 'instagram', 'reservar', 'visita_aberta', 'visita_etapa',
      'visita_agendada', 'orcamento_aberto', 'orcamento_aprovado', 'contrato_aberto', 'contrato_assinado',
      'cta_teste', 'cadastro'
    );
    v_props := case when jsonb_typeof(e->'p') = 'object' then e->'p' else '{}'::jsonb end;
    if length(v_props::text) > 600 then v_props := '{}'::jsonb; end if;
    insert into public.site_events (session_id, tenant_id, visitor_id, name, step, props)
    values (v_sid, v_tenant, v_vid, v_name, nullif(left(e->>'s', 40), ''), nullif(v_props, '{}'::jsonb));
  end loop;

  update public.site_sessions set events = events + jsonb_array_length(v_evs), last_seen = now() where id = v_sid;
end;
$$;
revoke all on function public.track_site(jsonb) from public;
grant execute on function public.track_site(jsonb) to anon, authenticated;

-- Leitura para a tela de métricas (membros da empresa; nulo = apresentação, só admin da plataforma)
create or replace function public.site_metrics(p_tenant uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  out jsonb;
begin
  if p_tenant is null then
    if not exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()) then
      raise exception 'sem permissão';
    end if;
  elsif p_tenant not in (select public.current_tenant_ids()) then
    raise exception 'sem permissão';
  end if;

  with
  ev as (
    select e.*, s.channel, s.campaign, s.medium, s.device
    from public.site_events e
    join public.site_sessions s on s.id = e.session_id
    where e.tenant_id is not distinct from p_tenant and e.created_at >= p_from and e.created_at < p_to
  ),
  ses as (
    select distinct on (s.id) s.*
    from public.site_sessions s
    join ev on ev.session_id = s.id
  ),
  k as (
    select
      count(distinct visitor_id)                                                      as visitantes,
      count(distinct session_id)                                                      as visitas,
      count(distinct visitor_id) filter (where name = 'pagina' and step = 'datas')    as viram_datas,
      count(distinct visitor_id) filter (where name = 'data')                         as escolheram_data,
      count(distinct visitor_id) filter (where name = 'galeria')                      as viram_fotos,
      count(distinct visitor_id) filter (where name = 'visita_aberta')                as abriram_visita,
      count(distinct visitor_id) filter (where name = 'visita_agendada')              as agendaram_visita,
      count(*)                   filter (where name = 'whatsapp')                     as cliques_whatsapp,
      count(distinct visitor_id) filter (where name = 'whatsapp')                     as pessoas_whatsapp,
      count(distinct visitor_id) filter (where name = 'reservar')                     as clicaram_reservar,
      count(distinct session_id) filter (where name = 'orcamento_aberto')             as orcamentos_abertos,
      count(distinct session_id) filter (where name = 'contrato_assinado')            as contratos_assinados,
      count(distinct visitor_id) filter (where name = 'cta_teste')                    as clicaram_teste,
      count(distinct visitor_id) filter (where name = 'cadastro')                     as cadastros
    from ev
  )
  select jsonb_build_object(
    'kpis', (select to_jsonb(k) from k),
    'canais', coalesce((
      select jsonb_agg(c order by c.visitas desc)
      from (
        select s.channel as canal, count(*) as visitas, count(distinct s.visitor_id) as visitantes,
               (select count(distinct ev.visitor_id) from ev where ev.channel = s.channel and ev.name in ('visita_agendada', 'whatsapp', 'cadastro')) as contatos,
               coalesce((
                 select jsonb_agg(x order by x.visitas desc)
                 from (
                   select coalesce(s2.campaign, s2.medium) as nome, count(*) as visitas
                   from ses s2
                   where s2.channel = s.channel and coalesce(s2.campaign, s2.medium) is not null
                   group by 1
                 ) x
               ), '[]'::jsonb) as campanhas
        from ses s
        group by s.channel
      ) c
    ), '[]'::jsonb),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'visitantes', v, 'contatos', r) order by dia)
      from (
        select (created_at at time zone 'America/Sao_Paulo')::date as dia,
               count(distinct visitor_id) as v,
               count(distinct visitor_id) filter (where name in ('visita_agendada', 'whatsapp', 'cadastro')) as r
        from ev group by 1
      ) d
    ), '[]'::jsonb),
    'aparelhos', coalesce((
      select jsonb_agg(jsonb_build_object('aparelho', coalesce(device, 'outro'), 'visitas', n) order by n desc)
      from (select device, count(*) as n from ses group by 1) a
    ), '[]'::jsonb),
    'no_app', coalesce((
      select jsonb_agg(jsonb_build_object('app', in_app, 'visitas', n) order by n desc)
      from (select in_app, count(*) as n from ses where in_app is not null group by 1) a
    ), '[]'::jsonb),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object('pagina', step, 'visitantes', n) order by n desc)
      from (select step, count(distinct visitor_id) as n from ev where name = 'pagina' and step is not null group by 1) pg
    ), '[]'::jsonb),
    'datas_procuradas', coalesce((
      select jsonb_agg(jsonb_build_object('mes', mes, 'vezes', n) order by mes)
      from (select props->>'mes' as mes, count(*) as n from ev where name = 'data' and props ? 'mes' group by 1) dp
    ), '[]'::jsonb)
  ) into out;
  return out;
end;
$$;
revoke all on function public.site_metrics(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.site_metrics(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.site_metrics_cleanup()
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.site_sessions where last_seen < now() - interval '13 months';
$$;
revoke all on function public.site_metrics_cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'festcore-metricas-limpeza';
    perform cron.schedule('festcore-metricas-limpeza', '40 7 * * *', 'select public.site_metrics_cleanup()');
  end if;
end $$;

-- ─── 3) Site público: entrega também o desenho do site (site_design) ─────────
create or replace function public.get_public_tenant_by_slug(p_slug text)
returns table(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text,
              complement text, neighborhood text, city text, state text, cep text, settings jsonb)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'hide_branding', (t.plan_status in ('active','past_due') and 'whitelabel' = any (coalesce(p.feature_ids, '{}')))
         )) as settings
  from public.tenants t
  left join public.plans p on p.id = t.plan_id
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;

-- ─── 4) Planos ───────────────────────────────────────────────────────────────
update public.plans
   set feature_ids = (select array_agg(distinct f) from unnest(feature_ids || array['report_accountant', 'site_metrics']) f)
 where name = 'elite';
update public.plans
   set features = '["Tudo do Impulso", "Relatório para o contador", "Métricas do site", "Consultor financeiro com IA", "Domínio próprio no site de reservas", "Suporte prioritário", "15 usuários"]'::jsonb
 where name = 'elite';
update public.plans
   set features = '["Tudo do Essencial", "Relatórios em PDF: financeiro do mês e locações futuras", "Orçamentos", "Site sem a marca FestCore", "Cartão de crédito no sinal", "5 usuários"]'::jsonb
 where name = 'impulso';

-- ─── 5) Datas bloqueadas para o site público (sem expor o motivo) ─────────────
create or replace function public.get_public_blocked_dates(p_slug text, p_from date, p_to date)
returns table(day date, block_visits boolean)
language sql stable security definer set search_path = public, pg_temp
as $$
  select d::date as day, bool_or(b.block_visits) as block_visits
  from public.tenants t
  join public.date_blocks b on b.tenant_id = t.id
  cross join lateral generate_series(greatest(b.start_date, p_from), least(b.end_date, p_to), interval '1 day') d
  where t.slug = p_slug and t.is_active = true and b.end_date >= p_from and b.start_date <= p_to
    and p_to - p_from <= 400
  group by 1;
$$;
revoke all on function public.get_public_blocked_dates(text, date, date) from public;
grant execute on function public.get_public_blocked_dates(text, date, date) to anon, authenticated;
