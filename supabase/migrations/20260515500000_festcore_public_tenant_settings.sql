-- FestCore: dados públicos do espaço (marca + página pública) lidos sem login.
-- O site público tentava ler a tabela tenants direto, o que a segurança do banco bloqueia
-- para visitantes. Agora a função pública devolve também as configurações públicas
-- (sem nada sensível: só contato, cores, agenda de visitas e página pública).

DROP FUNCTION IF EXISTS public.get_public_tenant_by_slug(text);

CREATE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid, name text, slug text, logo_url text, phone text, email text,
  street text, number text, complement text, neighborhood text, city text, state text, cep text,
  settings jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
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
           'space_rules',   t.settings->'space_rules'
         )) AS settings
  FROM public.tenants t
  WHERE t.slug = p_slug AND t.is_active = true
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;
