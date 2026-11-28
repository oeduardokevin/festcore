-- Agentes completos (Customer Success, Consultor de produto, Diretor de conteúdo, CMO, Gestor de tráfego, Analista de mercado).
-- Tudo aqui é LEITURA de dados reais ou rascunho interno: nenhum agente envia mensagem, publica ou gasta.
-- Só administrador da plataforma lê e escreve (RLS e checagem nas funções).

-- ── 1. Saúde dos clientes (Customer Success) ──
-- Classificação por REGRA (não é previsão): cada motivo aparece no resultado.
CREATE OR REPLACE FUNCTION public.hq_customer_health()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r jsonb;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH t AS (
    SELECT tn.id, tn.name, tn.plan_status, tn.plan, tn.created_at, tn.trial_ends_at, tn.access_blocked, tn.access_blocked_reason,
           tn.mercadopago_enabled, tn.google_calendar_enabled, (tn.meta_pixel_id IS NOT NULL AND tn.meta_pixel_id <> '') AS pixel,
           (SELECT count(*) FROM public.clients c WHERE c.tenant_id = tn.id) AS clientes,
           (SELECT count(*) FROM public.leads l WHERE l.tenant_id = tn.id) AS leads,
           (SELECT count(*) FROM public.contracts c WHERE c.tenant_id = tn.id) AS contratos,
           (SELECT count(*) FROM public.budgets b WHERE b.tenant_id = tn.id) AS orcamentos,
           (SELECT count(*) FROM public.visits v WHERE v.tenant_id = tn.id) AS visitas,
           (SELECT count(*) FROM public.site_sessions s WHERE s.tenant_id = tn.id AND s.started_at >= now() - interval '30 days') AS visitas_site_30d,
           (SELECT count(*) FROM public.tenant_members m WHERE m.tenant_id = tn.id AND m.is_active) AS usuarios,
           (SELECT max(x) FROM (
              SELECT max(created_at) x FROM public.clients WHERE tenant_id = tn.id UNION ALL
              SELECT max(created_at) FROM public.leads WHERE tenant_id = tn.id UNION ALL
              SELECT max(created_at) FROM public.contracts WHERE tenant_id = tn.id UNION ALL
              SELECT max(created_at) FROM public.budgets WHERE tenant_id = tn.id UNION ALL
              SELECT max(created_at) FROM public.visits WHERE tenant_id = tn.id UNION ALL
              SELECT max(created_at) FROM public.ai_usage WHERE tenant_id = tn.id) q) AS ultima_atividade,
           (SELECT count(*) FROM public.support_tickets st WHERE st.tenant_id = tn.id AND st.status <> 'closed') AS chamados_abertos,
           (SELECT min(st.waiting_since) FROM public.support_tickets st WHERE st.tenant_id = tn.id AND st.status <> 'closed' AND st.waiting_since IS NOT NULL) AS chamado_esperando_desde,
           ob.completed AS onboarding_completo, ob.tour_done
    FROM public.tenants tn
    LEFT JOIN public.tenant_onboarding ob ON ob.tenant_id = tn.id
    WHERE tn.is_active IS NOT FALSE
  ), m AS (
    SELECT t.*,
      CASE WHEN ultima_atividade IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - ultima_atividade) / 86400)::int END AS dias_sem_atividade,
      floor(extract(epoch FROM now() - created_at) / 86400)::int AS dias_de_conta,
      CASE WHEN trial_ends_at IS NULL THEN NULL ELSE ceil(extract(epoch FROM trial_ends_at - now()) / 86400)::int END AS dias_ate_fim_teste,
      (clientes + leads + contratos + orcamentos + visitas) AS registros
    FROM t
  ), f AS (
    SELECT m.*,
      array_remove(ARRAY[
        CASE WHEN access_blocked THEN 'Acesso bloqueado' || coalesce(': ' || access_blocked_reason, '') END,
        CASE WHEN chamado_esperando_desde IS NOT NULL AND chamado_esperando_desde < now() - interval '48 hours' THEN 'Chamado de suporte esperando resposta há mais de 48 h' END,
        CASE WHEN plan_status = 'trial' AND dias_ate_fim_teste IS NOT NULL AND dias_ate_fim_teste <= 3 AND registros < 3 THEN 'Teste acabando em ' || greatest(dias_ate_fim_teste, 0) || ' dia(s) com quase nenhum uso (' || registros || ' registros)' END,
        CASE WHEN plan_status NOT IN ('trial') AND dias_sem_atividade IS NOT NULL AND dias_sem_atividade >= 14 THEN 'Cliente pago sem atividade há ' || dias_sem_atividade || ' dias' END,
        CASE WHEN plan_status NOT IN ('trial') AND ultima_atividade IS NULL AND dias_de_conta >= 7 THEN 'Cliente pago que nunca registrou nada' END
      ], NULL) AS motivos_alto,
      array_remove(ARRAY[
        CASE WHEN dias_sem_atividade IS NOT NULL AND dias_sem_atividade BETWEEN 7 AND 13 THEN 'Sem atividade há ' || dias_sem_atividade || ' dias' END,
        CASE WHEN ultima_atividade IS NULL AND dias_de_conta >= 3 THEN 'Conta criada há ' || dias_de_conta || ' dias e ainda sem nenhum registro' END,
        CASE WHEN coalesce(onboarding_completo, false) = false AND dias_de_conta >= 3 THEN 'Onboarding não concluído após ' || dias_de_conta || ' dias' END,
        CASE WHEN plan_status = 'trial' AND dias_ate_fim_teste IS NOT NULL AND dias_ate_fim_teste <= 3 AND registros >= 3 THEN 'Teste acabando em ' || greatest(dias_ate_fim_teste, 0) || ' dia(s): bom momento para falar de plano' END,
        CASE WHEN chamados_abertos > 0 AND chamado_esperando_desde IS NOT NULL AND chamado_esperando_desde >= now() - interval '48 hours' THEN 'Chamado de suporte aguardando resposta' END
      ], NULL) AS motivos_medio
    FROM m
  )
  SELECT jsonb_build_object(
    'gerado_em', now(),
    'aviso', 'Classificação por regra simples (inatividade, teste acabando, onboarding, suporte). Não é previsão de cancelamento. Com poucos clientes, trate como pontos de atenção.',
    'clientes', coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'nome', name, 'situacao', plan_status, 'plano', plan, 'dias_de_conta', dias_de_conta, 'dias_ate_fim_teste', dias_ate_fim_teste,
      'dias_sem_atividade', dias_sem_atividade, 'ultima_atividade', ultima_atividade,
      'uso', jsonb_build_object('clientes', clientes, 'leads', leads, 'contratos', contratos, 'orcamentos', orcamentos, 'visitas_agendadas', visitas, 'visitas_no_site_30d', visitas_site_30d, 'usuarios_ativos', usuarios),
      'integracoes', jsonb_build_object('mercado_pago', coalesce(mercadopago_enabled, false), 'google_agenda', coalesce(google_calendar_enabled, false), 'meta_pixel', pixel),
      'onboarding_completo', coalesce(onboarding_completo, false), 'chamados_abertos', chamados_abertos,
      'risco', CASE WHEN cardinality(motivos_alto) > 0 THEN 'alto' WHEN cardinality(motivos_medio) > 0 THEN 'medio' ELSE 'baixo' END,
      'motivos', motivos_alto || motivos_medio
    ) ORDER BY (cardinality(motivos_alto) > 0) DESC, (cardinality(motivos_medio) > 0) DESC, created_at DESC), '[]'::jsonb))
  INTO r FROM f;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.hq_customer_health() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_customer_health() TO authenticated;

-- ── 2. Uso do produto (Consultor de produto) ──
CREATE OR REPLACE FUNCTION public.hq_product_usage(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r jsonb; n int;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  SELECT count(*) INTO n FROM public.tenants WHERE is_active IS NOT FALSE;
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object('de', p_from, 'ate', p_to),
    'empresas', jsonb_build_object('total', n,
      'por_situacao', coalesce((SELECT jsonb_object_agg(plan_status, c) FROM (SELECT plan_status, count(*) c FROM public.tenants WHERE is_active IS NOT FALSE GROUP BY 1) x), '{}'::jsonb)),
    'adocao', jsonb_build_object(
      'observacao', 'Quantas empresas usam cada recurso (qualquer registro ou integração ligada). Com poucas empresas, cada uma pesa muito.',
      'com_clientes', (SELECT count(DISTINCT tenant_id) FROM public.clients WHERE tenant_id IS NOT NULL),
      'com_leads', (SELECT count(DISTINCT tenant_id) FROM public.leads WHERE tenant_id IS NOT NULL),
      'com_orcamentos', (SELECT count(DISTINCT tenant_id) FROM public.budgets WHERE tenant_id IS NOT NULL),
      'com_contratos', (SELECT count(DISTINCT tenant_id) FROM public.contracts WHERE tenant_id IS NOT NULL),
      'com_visitas_agendadas', (SELECT count(DISTINCT tenant_id) FROM public.visits WHERE tenant_id IS NOT NULL),
      'com_mercado_pago', (SELECT count(*) FROM public.tenants WHERE is_active IS NOT FALSE AND mercadopago_enabled),
      'com_google_agenda', (SELECT count(*) FROM public.tenants WHERE is_active IS NOT FALSE AND google_calendar_enabled),
      'com_meta_pixel', (SELECT count(*) FROM public.tenants WHERE is_active IS NOT FALSE AND meta_pixel_id IS NOT NULL AND meta_pixel_id <> ''),
      'com_whatsapp_conectado', (SELECT count(DISTINCT tenant_id) FROM public.whatsapp_connection WHERE tenant_id IS NOT NULL AND status = 'connected'),
      'com_leitura_por_ia', (SELECT count(DISTINCT tenant_id) FROM public.ai_usage WHERE tenant_id IS NOT NULL)),
    'onboarding', jsonb_build_object(
      'concluido', (SELECT count(*) FROM public.tenant_onboarding WHERE completed),
      'tour_feito', (SELECT count(*) FROM public.tenant_onboarding WHERE tour_done),
      'total', (SELECT count(*) FROM public.tenant_onboarding)),
    'criado_no_periodo', jsonb_build_object(
      'clientes', (SELECT count(*) FROM public.clients WHERE created_at::date BETWEEN p_from AND p_to),
      'leads', (SELECT count(*) FROM public.leads WHERE created_at::date BETWEEN p_from AND p_to),
      'orcamentos', (SELECT count(*) FROM public.budgets WHERE created_at::date BETWEEN p_from AND p_to),
      'contratos', (SELECT count(*) FROM public.contracts WHERE created_at::date BETWEEN p_from AND p_to),
      'visitas_agendadas', (SELECT count(*) FROM public.visits WHERE created_at::date BETWEEN p_from AND p_to)),
    'sites_dos_espacos', jsonb_build_object(
      'sessoes', (SELECT count(*) FROM public.site_sessions WHERE tenant_id IS NOT NULL AND started_at::date BETWEEN p_from AND p_to),
      'sessoes_apresentacao_festcore', (SELECT count(*) FROM public.site_sessions WHERE tenant_id IS NULL AND started_at::date BETWEEN p_from AND p_to)),
    'suporte', jsonb_build_object(
      'chamados_no_periodo', (SELECT count(*) FROM public.support_tickets WHERE created_at::date BETWEEN p_from AND p_to),
      'abertos_agora', (SELECT count(*) FROM public.support_tickets WHERE status <> 'closed'),
      'tempo_medio_primeira_resposta_horas', (SELECT round((avg(extract(epoch FROM first_response_at - created_at)) / 3600)::numeric, 1) FROM public.support_tickets WHERE first_response_at IS NOT NULL AND created_at::date BETWEEN p_from AND p_to)),
    'assinaturas', jsonb_build_object(
      'eventos_no_periodo', coalesce((SELECT jsonb_object_agg(kind, c) FROM (SELECT kind, count(*) c FROM public.hq_subscription_events WHERE at::date BETWEEN p_from AND p_to GROUP BY 1) x), '{}'::jsonb)),
    'planos', coalesce((SELECT jsonb_agg(jsonb_build_object('nome', display_name, 'preco_mensal', price_monthly, 'recursos', coalesce(cardinality(feature_ids), 0)) ORDER BY sort_order) FROM public.plans WHERE is_active), '[]'::jsonb),
    'recursos_do_sistema', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', name, 'categoria', category) ORDER BY sort_order) FROM public.system_features)
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.hq_product_usage(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_product_usage(date, date) TO authenticated;

-- ── 3. Backlog do produto (priorização RICE simplificada) ──
CREATE TABLE IF NOT EXISTS public.hq_product_backlog (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL,
  problem     text,
  evidence    text,
  impact      smallint NOT NULL DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
  reach       smallint NOT NULL DEFAULT 3 CHECK (reach BETWEEN 1 AND 5),
  effort      smallint NOT NULL DEFAULT 3 CHECK (effort BETWEEN 1 AND 5),
  confidence  text NOT NULL DEFAULT 'baixa' CHECK (confidence IN ('alta', 'media', 'baixa')),
  score       numeric GENERATED ALWAYS AS (round((impact * reach * CASE confidence WHEN 'alta' THEN 1.0 WHEN 'media' THEN 0.7 ELSE 0.4 END) / effort, 2)) STORED,
  status      text NOT NULL DEFAULT 'ideia' CHECK (status IN ('ideia', 'priorizado', 'em_andamento', 'feito', 'descartado')),
  agent_key   text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_product_backlog_score_idx ON public.hq_product_backlog (status, score DESC);
ALTER TABLE public.hq_product_backlog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_product_backlog_admin ON public.hq_product_backlog;
CREATE POLICY hq_product_backlog_admin ON public.hq_product_backlog FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
REVOKE ALL ON public.hq_product_backlog FROM anon;

-- ── 4. Biblioteca de conteúdo (Diretor de conteúdo): sempre nasce como rascunho ──
CREATE TABLE IF NOT EXISTS public.hq_content_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('roteiro_video', 'anuncio', 'post', 'gancho', 'email', 'pauta')),
  channel       text,
  title         text NOT NULL,
  hook          text,
  body          text,
  cta           text,
  audience      text,
  objective     text,
  hypothesis    text,
  campaign_ref  text,
  scheduled_for date,
  status        text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'aprovado', 'publicado', 'descartado')),
  agent_key     text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_content_items_idx ON public.hq_content_items (status, scheduled_for);
ALTER TABLE public.hq_content_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_content_items_admin ON public.hq_content_items;
CREATE POLICY hq_content_items_admin ON public.hq_content_items FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
REVOKE ALL ON public.hq_content_items FROM anon;

-- ── 5. Os 6 agentes ──
-- Nada de ferramenta que envie, publique ou gaste: só leitura, rascunho interno, tarefa, memória e pedido de aprovação.
UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['metrics','goals','plan_goal','tasks','memory','request_action','prospects','marketing','marketing_request','marketing_reports','web_research','research_list','content_list','consult_agent'],
  can_do = ARRAY['planejar campanhas e fases (validação, conversão, escala)','ler o painel de marketing e os relatórios das rotinas','pesquisar concorrentes e mercado com fonte','montar briefings para criativos','preparar pedidos de aprovação de verba'],
  instructions = 'Você coordena marketing: leia SEMPRE o painel (marketing_painel) e os relatórios salvos (relatorios_marketing) antes de opinar. Otimize pelo custo por cliente PAGANTE, não por lead barato. Diga em que fase o FestCore está (validação, conversão ou escala) e só recomende mudar de fase com dados. Para pedir criativos, descreva o briefing e crie tarefa para o Diretor de conteúdo. Para mudança de verba use pedir_aprovacao_marketing.'
WHERE key = 'cmo';

UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['metrics','goals','tasks','memory','request_action','marketing','marketing_request','marketing_reports'],
  can_do = ARRAY['analisar campanhas, conjuntos e anúncios com dados reais','ler alertas e relatórios das rotinas','sugerir testes A/B e ajustes (só como pedido de aprovação)','diagnosticar o funil'],
  instructions = 'Você cuida da performance paga. Consulte marketing_painel e relatorios_marketing. Nunca conclua com menos de 30 visitantes ou sem pagantes; nunca recomende mexer em verba com dados da Meta atrasados. Toda sugestão de mudança vira pedir_aprovacao_marketing com atual × proposto, resultado esperado (estimativa), riscos e impacto no caixa/CAC.'
WHERE key = 'traffic';

UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['tasks','memory','request_action','marketing','marketing_reports','web_research','research_list','content_list','content_save'],
  can_do = ARRAY['escrever roteiros, ganchos, textos de anúncio e pautas (sempre como rascunho)','manter a biblioteca de conteúdo','analisar quais ganchos e formatos aparecem nos resultados reais','pesquisar referências e concorrentes com fonte'],
  needs_approval = ARRAY['publicar em redes','publicar anúncios'],
  instructions = 'Você produz conteúdo: tudo o que escrever vai para a biblioteca (salvar_conteudo) como RASCUNHO; só o CEO aprova. Cada peça traz público, objetivo e hipótese (o que se espera testar). Antes de sugerir ângulos, olhe marketing_painel (o que já rodou) e conteudo_salvo (não repetir). Não afirme que um criativo "funciona" sem dados com amostra suficiente. Não gere imagem nem vídeo: entregue roteiro e briefing. Publicação é sempre do CEO.'
WHERE key = 'content';

UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['metrics','customer_health','product_usage','tasks','memory','request_action'],
  can_do = ARRAY['listar clientes em risco com o motivo de cada um','apontar quem está sem uso, com teste acabando ou com suporte parado','sugerir intervenções e preparar mensagens como pedido de aprovação'],
  needs_approval = ARRAY['enviar mensagens a clientes'],
  instructions = 'Você cuida da retenção. Use saude_dos_clientes: o risco é por REGRA (inatividade, teste acabando, onboarding, suporte), não previsão; cite o motivo de cada cliente. Com poucos clientes, fale de pontos de atenção, não de taxas. Para falar com o cliente, escreva a mensagem e registre com pedir_aprovacao (tipo send_message): você nunca envia. Sugira a ação mais simples primeiro (ex.: ajudar a concluir o onboarding).'
WHERE key = 'cs';

UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['metrics','product_usage','customer_health','backlog_list','backlog_save','web_research','research_list','tasks','memory'],
  can_do = ARRAY['ler o uso real do produto (adoção por recurso, onboarding, suporte)','manter o backlog priorizado (impacto × alcance × confiança ÷ esforço)','comparar com concorrentes usando pesquisa com fonte'],
  instructions = 'Você prioriza melhorias do produto. Base: uso_do_produto e saude_dos_clientes (dados reais). Cada item do backlog traz problema, evidência (o dado que o sustenta) e notas de impacto, alcance e esforço de 1 a 5; confiança "alta" só com dado real de mais de uma empresa, senão "baixa". Com poucas empresas, diga que a evidência é fraca. Nunca invente pedidos de clientes. Consulte backlog_produto antes de criar itens para não duplicar.'
WHERE key = 'product';

UPDATE public.hq_agents SET stage = 2, updated_at = now(),
  tools = ARRAY['web_research','research_list','prospects','prospect_save','tasks','memory','marketing_reports'],
  instructions = 'Você pesquisa mercado com fonte e data. Consulte pesquisas_salvas antes de repetir uma pesquisa. Marque estimativas como estimativas. Dados de concorrentes e preços sempre com link.'
WHERE key = 'market';
