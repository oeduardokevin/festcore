-- FestCore — páginas de SEO (festcore.com.br/<slug>): esses endereços não podem virar nome de espaço.
-- Antes de reservar, confere se algum espaço já usa um deles (deve voltar vazio).
SELECT slug, name FROM public.tenants WHERE lower(slug) IN ('sistema-para-salao-de-festas','sistema-para-espaco-de-eventos','sistema-para-buffet-infantil','sistema-para-chacara-e-sitio-de-eventos','sistema-para-casa-de-festas','sistema-para-espaco-de-casamento','agenda-online-para-salao-de-festas','sistema-de-reservas-para-espaco-de-festas','contrato-de-locacao-de-salao-de-festas','controle-financeiro-para-salao-de-festas','crm-para-salao-de-festas','site-para-salao-de-festas','como-aumentar-as-reservas-do-salao-de-festas');

CREATE OR REPLACE FUNCTION public.is_reserved_slug(p_slug text)
 RETURNS boolean LANGUAGE sql IMMUTABLE AS $function$
  SELECT lower(p_slug) = ANY (ARRAY[
    'app','api','www','admin','auth','login','cadastro','convite','redefinir-senha','termos','privacidade',
    'planos','precos','p','sign','assinar','agendar-visita','datas-eventos','orcamento','pagamento','contrato',
    'termo-chaves','visita','brand','icons','images','assets','static','manifest','sw','suporte','ajuda','blog',
    'site','festcore','dashboard','settings','para','seguranca','demonstracao','contato','sobre',
    'sistema-para-salao-de-festas','sistema-para-espaco-de-eventos','sistema-para-buffet-infantil','sistema-para-chacara-e-sitio-de-eventos','sistema-para-casa-de-festas','sistema-para-espaco-de-casamento','agenda-online-para-salao-de-festas','sistema-de-reservas-para-espaco-de-festas','contrato-de-locacao-de-salao-de-festas','controle-financeiro-para-salao-de-festas','crm-para-salao-de-festas','site-para-salao-de-festas','como-aumentar-as-reservas-do-salao-de-festas'
  ]);
$function$;
