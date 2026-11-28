-- Assinatura do contrato: o site público passa a receber o modelo de contrato, as regras,
-- os destaques e as informações importantes do espaço (antes a página só via as regras padrão).
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
           'reservation_hours', t.settings->'reservation_hours',
           'contract_template',   t.settings->'contract_template',
           'contract_footer',     t.settings->'contract_footer',
           'contract_rules',      t.settings->'contract_rules',
           'contract_highlights', t.settings->'contract_highlights',
           'contract_notes',      t.settings->'contract_notes',
           'contract_event_times', t.settings->'contract_event_times',
           'booking_ready', coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'site_enabled',  coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'hide_branding', coalesce(public.tenant_has_feature(t.id, 'whitelabel'), false) and t.plan_status in ('active','past_due')
         )) as settings
  from public.tenants t
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;
