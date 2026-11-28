-- FestCore — Etapa U: endereços das páginas novas do site (segmentos e segurança) não podem virar nome de espaço.
CREATE OR REPLACE FUNCTION public.is_reserved_slug(p_slug text)
 RETURNS boolean LANGUAGE sql IMMUTABLE AS $function$
  SELECT lower(p_slug) = ANY (ARRAY[
    'app','api','www','admin','auth','login','cadastro','convite','redefinir-senha','termos','privacidade',
    'planos','precos','p','sign','assinar','agendar-visita','datas-eventos','orcamento','pagamento','contrato',
    'termo-chaves','visita','brand','icons','images','assets','static','manifest','sw','suporte','ajuda','blog',
    'site','festcore','dashboard','settings','para','seguranca','demonstracao','contato','sobre'
  ]);
$function$;
