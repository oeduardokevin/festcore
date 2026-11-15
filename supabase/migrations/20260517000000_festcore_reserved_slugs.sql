-- FestCore — Endereço público festcore.com.br/nome-do-espaco: nomes reservados não podem virar endereço de espaço.
CREATE OR REPLACE FUNCTION public.is_reserved_slug(p_slug text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(p_slug) = ANY (ARRAY[
    'app','api','www','admin','auth','login','cadastro','convite','redefinir-senha','termos','privacidade',
    'planos','precos','p','sign','assinar','agendar-visita','datas-eventos','orcamento','pagamento','contrato',
    'termo-chaves','visita','brand','icons','images','assets','static','manifest','sw','suporte','ajuda','blog',
    'site','festcore','dashboard','settings'
  ]);
$$;

CREATE OR REPLACE FUNCTION public.unique_tenant_slug(p_name text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_base text := left(coalesce(nullif(public.slugify_public(p_name), ''), 'espaco'), 40);
  v_slug text;
  i int := 2;
BEGIN
  IF public.is_reserved_slug(v_base) THEN v_base := 'espaco-' || v_base; END IF;
  v_slug := v_base;
  WHILE EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) LOOP
    v_slug := v_base || '-' || i;
    i := i + 1;
  END LOOP;
  RETURN v_slug;
END;
$function$;
