-- FestCore — Central do CEO (Etapa 1: fundamentos).
-- Tudo aqui é da operação interna do FestCore (a empresa), separado dos dados dos espaços clientes.
-- Regras:
--   * Tabelas com prefixo hq_ e RLS: só admin da plataforma (is_platform_admin) lê e escreve.
--   * Uma única fonte de verdade para os indicadores: a função hq_metrics(de, até).
--   * Nada destrutivo: só cria objetos novos + um gatilho em tenants que nunca bloqueia a gravação.
-- Seguro para rodar mais de uma vez.

-- ───────────────────────── 1. Configurações da central ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_settings (key, value, description) VALUES
  ('cash_opening', '{"amount": null, "date": null}', 'Saldo de caixa inicial e a data dele (base do saldo atual).'),
  ('cac_limit', '{"amount": null}', 'CAC máximo aceitável (R$). Usado nos alertas.'),
  ('ai_daily_budget_usd', '{"amount": 2}', 'Limite diário de gasto com IA dos agentes (US$). Ao passar, os agentes param até o dia seguinte.'),
  ('ai_model', '{"model": "gpt-4o-mini"}', 'Modelo de IA usado pelos agentes.'),
  ('usd_brl', '{"rate": 5.5}', 'Cotação usada para mostrar o custo de IA em reais (ajuste quando quiser).')
ON CONFLICT (key) DO NOTHING;

-- ───────────────────────── 2. Financeiro: categorias, fornecedores, lançamentos ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_expense_categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  -- grupo para os indicadores:
  --   direct  = custo direto do serviço (entra na margem bruta)
  --   acquisition = vendas e marketing (entra no CAC)
  --   opex    = despesa operacional
  --   tax     = impostos e taxas sobre a receita (reduz a receita líquida)
  grp text NOT NULL CHECK (grp IN ('direct', 'acquisition', 'opex', 'tax')),
  variable boolean NOT NULL DEFAULT false,      -- custo variável (margem de contribuição); senão é fixo
  sort_order int NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_expense_categories (id, name, grp, variable, sort_order) VALUES
  ('infra',       'Hospedagem e infraestrutura', 'direct',      false, 10),
  ('database',    'Banco de dados',               'direct',      false, 20),
  ('domains',     'Domínios',                     'opex',        false, 30),
  ('apis',        'APIs',                         'direct',      true,  40),
  ('ai',          'Inteligência artificial',      'direct',      true,  50),
  ('dev_tools',   'Ferramentas de desenvolvimento','opex',       false, 60),
  ('mkt_tools',   'Ferramentas de marketing',     'acquisition', false, 70),
  ('paid_traffic','Tráfego pago',                 'acquisition', true,  80),
  ('content',     'Design e produção de conteúdo','acquisition', false, 90),
  ('commissions', 'Comissões comerciais',         'acquisition', true,  100),
  ('support',     'Atendimento e suporte',        'direct',      false, 110),
  ('payroll',     'Salários e prestadores',       'opex',        false, 120),
  ('taxes',       'Impostos',                     'tax',         true,  130),
  ('payment_fees','Taxas de pagamento',           'tax',         true,  140),
  ('accounting',  'Contabilidade',                'opex',        false, 150),
  ('other',       'Outras despesas',              'opex',        false, 160)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.hq_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category_id text REFERENCES public.hq_expense_categories(id),
  website text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Despesas recorrentes (modelo): geram uma despesa por mês/ano automaticamente.
CREATE TABLE IF NOT EXISTS public.hq_recurring_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  category_id text NOT NULL REFERENCES public.hq_expense_categories(id),
  vendor_id uuid REFERENCES public.hq_vendors(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  frequency text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly', 'yearly')),
  due_day int NOT NULL DEFAULT 5 CHECK (due_day BETWEEN 1 AND 28),
  start_date date NOT NULL DEFAULT current_date,
  end_date date,
  channel text,                                   -- canal de aquisição (CAC por canal), quando for marketing
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  category_id text NOT NULL REFERENCES public.hq_expense_categories(id),
  vendor_id uuid REFERENCES public.hq_vendors(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  competence_date date NOT NULL DEFAULT current_date,   -- mês a que a despesa pertence (indicadores)
  due_date date,
  paid_at date,                                          -- vazio = a pagar
  channel text,
  recurring_id uuid REFERENCES public.hq_recurring_expenses(id) ON DELETE SET NULL,
  receipt_path text,                                     -- arquivo no bucket privado hq-receipts
  notes text,
  source text NOT NULL DEFAULT 'manual',                 -- manual | recurring | import
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recurring_id, competence_date)
);
CREATE INDEX IF NOT EXISTS hq_expenses_competence_idx ON public.hq_expenses (competence_date);
CREATE INDEX IF NOT EXISTS hq_expenses_due_idx ON public.hq_expenses (due_date) WHERE paid_at IS NULL;

-- Receitas fora da assinatura (implantação, serviços, outras) e ajustes manuais.
-- As assinaturas vêm sozinhas da Stripe (billing_events) — não lançar aqui para não contar em dobro.
CREATE TABLE IF NOT EXISTS public.hq_revenue_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('setup', 'service', 'subscription_manual', 'other')),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  channel text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  contracted_at date,            -- receita contratada
  invoiced_at date,              -- receita faturada
  received_at date,              -- dinheiro recebido
  expected_at date,              -- previsão de recebimento
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_revenue_received_idx ON public.hq_revenue_entries (received_at);

-- ───────────────────────── 3. Eventos de assinatura (base de churn, novos clientes e MRR histórico) ─────────────────────────
-- MRR normalizado de uma empresa num instante (mesma regra do painel: pagante = active/past_due e não vencido).
CREATE OR REPLACE FUNCTION public.hq_tenant_mrr(p_status text, p_plan uuid, p_cycle text, p_expires timestamptz, p_at timestamptz DEFAULT now())
RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_status IN ('active', 'past_due') AND (p_expires IS NULL OR p_expires > p_at) THEN
      COALESCE((SELECT CASE WHEN p_cycle = 'yearly' THEN COALESCE(pl.price_yearly, pl.price_monthly * 10) / 12.0 ELSE pl.price_monthly END
                FROM public.plans pl WHERE pl.id = p_plan), 0)
    ELSE 0 END::numeric(12,2);
$$;

CREATE TABLE IF NOT EXISTS public.hq_subscription_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,            -- signup | activation | expansion | contraction | churn | reactivation | status | reconcile | backfill
  from_status text,
  to_status text,
  plan_id uuid,
  mrr_before numeric(12,2) NOT NULL DEFAULT 0,
  mrr_after numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS hq_sub_events_at_idx ON public.hq_subscription_events (at);
CREATE INDEX IF NOT EXISTS hq_sub_events_tenant_idx ON public.hq_subscription_events (tenant_id, at DESC);

CREATE OR REPLACE FUNCTION public.hq_classify(p_before numeric, p_after numeric, p_ever_paid boolean)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN p_before = 0 AND p_after > 0 THEN CASE WHEN p_ever_paid THEN 'reactivation' ELSE 'activation' END
    WHEN p_before > 0 AND p_after = 0 THEN 'churn'
    WHEN p_after > p_before THEN 'expansion'
    WHEN p_after < p_before THEN 'contraction'
    ELSE 'status' END;
$$;

-- Gatilho em tenants: registra mudanças de plano/situação. Nunca impede a gravação da empresa.
CREATE OR REPLACE FUNCTION public.hq_track_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  b numeric := 0; a numeric;
  ever boolean;
BEGIN
  BEGIN
    a := public.hq_tenant_mrr(NEW.plan_status, NEW.plan_id, NEW.billing_cycle, NEW.plan_expires_at);
    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.hq_subscription_events (tenant_id, kind, to_status, plan_id, mrr_before, mrr_after)
      VALUES (NEW.id, CASE WHEN a > 0 THEN 'activation' ELSE 'signup' END, NEW.plan_status, NEW.plan_id, 0, a);
      RETURN NEW;
    END IF;
    IF NEW.plan_status IS NOT DISTINCT FROM OLD.plan_status AND NEW.plan_id IS NOT DISTINCT FROM OLD.plan_id
       AND NEW.billing_cycle IS NOT DISTINCT FROM OLD.billing_cycle AND NEW.plan_expires_at IS NOT DISTINCT FROM OLD.plan_expires_at THEN
      RETURN NEW;
    END IF;
    -- "antes" = último valor registrado (mais fiel que recalcular com o preço de hoje)
    SELECT e.mrr_after INTO b FROM public.hq_subscription_events e WHERE e.tenant_id = NEW.id ORDER BY e.at DESC, e.id DESC LIMIT 1;
    b := COALESCE(b, public.hq_tenant_mrr(OLD.plan_status, OLD.plan_id, OLD.billing_cycle, OLD.plan_expires_at));
    IF a = b AND NEW.plan_status IS NOT DISTINCT FROM OLD.plan_status THEN RETURN NEW; END IF;
    SELECT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = NEW.id AND e.mrr_after > 0) INTO ever;
    INSERT INTO public.hq_subscription_events (tenant_id, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
    VALUES (NEW.id, public.hq_classify(b, a, ever), OLD.plan_status, NEW.plan_status, NEW.plan_id, b, a);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[hq_track_tenant] %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hq_track_tenant_trg ON public.tenants;
CREATE TRIGGER hq_track_tenant_trg
  AFTER INSERT OR UPDATE OF plan_status, plan_id, billing_cycle, plan_expires_at ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.hq_track_tenant();

-- Vencimentos por tempo (Pix que não foi renovado, cartão sem aviso) não disparam o gatilho.
-- Esta conciliação compara o MRR de hoje com o último registrado e grava a diferença.
CREATE OR REPLACE FUNCTION public.hq_reconcile()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE n int := 0; r record; ever boolean;
BEGIN
  FOR r IN
    SELECT t.id, t.plan_status, t.plan_id,
           CASE WHEN t.is_active THEN public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) ELSE 0 END AS now_mrr,
           (SELECT e.mrr_after FROM public.hq_subscription_events e WHERE e.tenant_id = t.id ORDER BY e.at DESC, e.id DESC LIMIT 1) AS last_mrr,
           (SELECT e.to_status FROM public.hq_subscription_events e WHERE e.tenant_id = t.id ORDER BY e.at DESC, e.id DESC LIMIT 1) AS last_status
    FROM public.tenants t
  LOOP
    IF r.last_mrr IS NULL THEN
      INSERT INTO public.hq_subscription_events (tenant_id, kind, to_status, plan_id, mrr_before, mrr_after)
      VALUES (r.id, 'backfill', r.plan_status, r.plan_id, 0, r.now_mrr);
      n := n + 1;
    ELSIF r.last_mrr <> r.now_mrr THEN
      SELECT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = r.id AND e.mrr_after > 0) INTO ever;
      INSERT INTO public.hq_subscription_events (tenant_id, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
      VALUES (r.id, public.hq_classify(r.last_mrr, r.now_mrr, ever), r.last_status, r.plan_status, r.plan_id, r.last_mrr, r.now_mrr);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END;
$$;

-- Ponto de partida: uma linha por empresa existente (data do cadastro; pagantes ativados no 1º pagamento).
INSERT INTO public.hq_subscription_events (tenant_id, at, kind, to_status, plan_id, mrr_before, mrr_after)
SELECT t.id, t.created_at, 'signup', 'trial', t.plan_id, 0, 0
FROM public.tenants t
WHERE NOT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id);

INSERT INTO public.hq_subscription_events (tenant_id, at, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
SELECT t.id, COALESCE(t.stripe_first_paid_at, t.updated_at, now()), 'activation', 'trial', t.plan_status, t.plan_id, 0,
       public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at)
FROM public.tenants t
WHERE public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) > 0
  AND NOT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id AND e.mrr_after > 0);

-- MRR num instante passado, reconstruído pelos eventos (último valor de cada empresa até aquele instante).
CREATE OR REPLACE FUNCTION public.hq_mrr_at(p_at timestamptz)
RETURNS TABLE (mrr numeric, paying int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  WITH last AS (
    SELECT DISTINCT ON (e.tenant_id) e.tenant_id, e.mrr_after
    FROM public.hq_subscription_events e
    WHERE e.at <= p_at
    ORDER BY e.tenant_id, e.at DESC, e.id DESC
  )
  SELECT COALESCE(sum(mrr_after), 0)::numeric(12,2), count(*) FILTER (WHERE mrr_after > 0)::int FROM last;
$$;

-- ───────────────────────── 4. Metas ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric text NOT NULL CHECK (metric IN (
    'new_paying', 'active_customers', 'mrr', 'revenue_received', 'signups', 'landing_visitors',
    'leads', 'demos', 'trial_conversion', 'churn_rate', 'operating_result', 'cac', 'custom')),
  period_type text NOT NULL CHECK (period_type IN ('week', 'month', 'quarter', 'year', 'milestone')),
  period_start date,                 -- vazio em marcos (milestone)
  target numeric(14,2) NOT NULL,
  label text,
  channel text,                      -- meta de aquisição por canal (opcional)
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Marcos de referência pedidos pelo CEO (ticket médio HIPOTÉTICO de R$ 129). Editáveis.
INSERT INTO public.hq_goals (metric, period_type, target, label, notes)
SELECT 'active_customers', 'milestone', x.n, x.n || ' clientes ativos', 'Referência: MRR estimado de R$ ' || to_char(x.n * 129, 'FM999G999') || ' com ticket médio hipotético de R$ 129.'
FROM (VALUES (10), (25), (50), (100), (150), (300), (500), (1000)) AS x(n)
WHERE NOT EXISTS (SELECT 1 FROM public.hq_goals WHERE period_type = 'milestone');

-- ───────────────────────── 5. Agentes, conversas, memória, tarefas, aprovações, custo de IA ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_agents (
  key text PRIMARY KEY,
  name text NOT NULL,
  department text NOT NULL,
  role text NOT NULL,
  objective text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  tools text[] NOT NULL DEFAULT '{}',
  -- o que o agente pode fazer sozinho (sempre interno) e o que precisa de aprovação (externo/sensível)
  can_do text[] NOT NULL DEFAULT '{}',
  needs_approval text[] NOT NULL DEFAULT '{}',
  stage int NOT NULL DEFAULT 1,              -- etapa do roteiro em que o agente fica completo
  color text NOT NULL DEFAULT '#5B50F0',
  enabled boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 100,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_agents (key, name, department, role, objective, tools, can_do, needs_approval, stage, color, sort_order) VALUES
 ('ceo', 'CEO Copilot', 'Diretoria', 'Assistente estratégico principal do CEO. Conhece indicadores, metas, decisões e encaminha perguntas aos especialistas.',
  'Ajudar o CEO a decidir com base nos dados reais e transformar metas em planos de execução.',
  ARRAY['metrics','goals','plan_goal','tasks','memory','consult_agent','request_action'], ARRAY['analisar','planejar','criar tarefas','registrar decisões'], ARRAY['gastos','mensagens externas','alterações financeiras'], 1, '#5B50F0', 10),
 ('cfo', 'CFO — Diretor financeiro', 'Financeiro', 'Responsável por receitas, custos, fluxo de caixa, lucro, projeções, CAC, LTV e saúde financeira.',
  'Mostrar quanto entra, quanto sai, quanto sobra e o que fazer com isso.',
  ARRAY['metrics','expenses','plan_goal','tasks','memory','request_action'], ARRAY['analisar','projetar','apontar anomalias'], ARRAY['lançar ou apagar valores','pagamentos'], 1, '#039855', 20),
 ('cmo', 'CMO — Diretor de marketing', 'Marketing', 'Responsável por posicionamento, campanhas, estratégia e crescimento.',
  'Trazer clientes com CAC saudável e mensagem certa para espaços de eventos.',
  ARRAY['metrics','goals','tasks','memory','request_action'], ARRAY['planejar campanhas','briefings'], ARRAY['publicar anúncios','gastar verba'], 4, '#DD2590', 30),
 ('traffic', 'Gestor de tráfego', 'Marketing', 'Responsável por Meta Ads, Google Ads, métricas e otimização.',
  'Reduzir CPL e CAC e escalar o que funciona.',
  ARRAY['metrics','tasks','memory','request_action'], ARRAY['analisar campanhas','sugerir testes'], ARRAY['alterar orçamento','publicar ou pausar anúncios'], 3, '#EF6820', 40),
 ('content', 'Diretor de conteúdo', 'Conteúdo', 'Responsável por Reels, posts, stories, roteiros, criativos e calendário editorial.',
  'Produzir conteúdo com capturas reais do produto e dores reais dos proprietários.',
  ARRAY['tasks','memory','request_action'], ARRAY['roteiros','ganchos','calendário'], ARRAY['publicar em redes'], 3, '#7A5AF8', 50),
 ('sales', 'Diretor comercial', 'Comercial', 'Responsável por prospecção, leads, funil, abordagens, demonstrações e conversões.',
  'Converter espaços de eventos em assinantes, começando por Minas Gerais.',
  ARRAY['metrics','goals','plan_goal','tasks','memory','request_action'], ARRAY['priorizar leads','escrever abordagens'], ARRAY['enviar mensagens a prospects'], 2, '#2E90FA', 60),
 ('market', 'Analista de mercado', 'Inteligência', 'Responsável por concorrentes, pesquisa, oportunidades e expansão.',
  'Acompanhar mercado e concorrência sempre com fonte e data.',
  ARRAY['tasks','memory'], ARRAY['pesquisar','comparar'], ARRAY[]::text[], 4, '#0E9384', 70),
 ('cs', 'Customer Success', 'Relacionamento', 'Responsável por ativação, uso, satisfação, retenção e prevenção de churn.',
  'Fazer cada espaço usar o FestCore no dia a dia e não cancelar.',
  ARRAY['metrics','tasks','memory','request_action'], ARRAY['apontar clientes em risco','sugerir intervenções'], ARRAY['enviar mensagens a clientes'], 4, '#F79009', 80),
 ('product', 'Consultor de produto', 'Produto', 'Responsável por problemas do SaaS, prioridades de melhoria e necessidades dos clientes.',
  'Priorizar o que aumenta ativação, retenção e conversão.',
  ARRAY['metrics','tasks','memory'], ARRAY['priorizar melhorias'], ARRAY[]::text[], 4, '#475467', 90)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.hq_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text NOT NULL REFERENCES public.hq_agents(key),
  title text NOT NULL DEFAULT 'Nova conversa',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_conv_updated_idx ON public.hq_conversations (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.hq_messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.hq_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  agent_key text,
  content text NOT NULL,
  steps jsonb NOT NULL DEFAULT '[]',      -- o que o agente consultou (transparência)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_messages_conv_idx ON public.hq_messages (conversation_id, id);

-- Memória empresarial: objetivos, decisões, aprendizados, problemas, prioridades...
CREATE TABLE IF NOT EXISTS public.hq_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('objective', 'decision', 'priority', 'learning', 'problem', 'project', 'campaign', 'competitor', 'fact')),
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'ceo',      -- ceo | agent:<key> | system
  is_active boolean NOT NULL DEFAULT true,
  decided_at date,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_memory (kind, title, content, source)
SELECT * FROM (VALUES
  ('objective', 'Foco comercial inicial', 'Somente empresas que alugam espaços para eventos (chácaras, sítios, salões de festas, espaços gourmet, festas infantis, casamentos, espaços com piscina e churrasqueira, casas de recepção). Buffets, decoradores, cerimonialistas e produtores ficam para expansão futura.', 'ceo'),
  ('decision', 'Planos e preços', 'Essencial R$ 89, Impulso R$ 129, Elite R$ 189 por mês. Anual com 2 meses grátis. Teste grátis de 7 dias sem cartão.', 'ceo'),
  ('decision', 'Autonomia controlada da IA', 'Agentes podem pesquisar, analisar, planejar, preparar e recomendar. Gastos, publicação de anúncios, envio de mensagens, pagamentos, exclusão de dados e alterações importantes exigem aprovação explícita do CEO.', 'ceo'),
  ('fact', 'Mercado (estimativa preliminar, não validada)', 'Pesquisa preliminar: ~29.556 estabelecimentos com CNAE principal 8230-0/02; ~89.279 com a atividade secundária (pode haver sobreposição); ~5.406 aberturas em 12 meses; MG ~3.576; BH ~573. Validar com dados oficiais atualizados antes de usar como fato.', 'ceo'),
  ('competitor', 'Concorrentes mapeados', 'LocaFesta, Servibox, Reservei, Atomatiza, Oni Plataforma, Trevena, MeEventos, Festero e CelebraApp. Festero é o concorrente direto mais próximo (buffets/casas de festa). Diferencial do FestCore: o cliente reserva sozinho pelo site do espaço, com contrato e Pix do sinal.', 'ceo'),
  ('priority', 'Primeira missão comercial', 'Pesquisar 100 espaços reais em Minas Gerais (BH e região metropolitana primeiro) e montar o funil de prospecção.', 'ceo')
) AS v(kind, title, content, source)
WHERE NOT EXISTS (SELECT 1 FROM public.hq_memory);

CREATE TABLE IF NOT EXISTS public.hq_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  agent_key text REFERENCES public.hq_agents(key),
  priority text NOT NULL DEFAULT 'P1' CHECK (priority IN ('P0', 'P1', 'P2', 'P3')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done', 'canceled')),
  due_date date,
  goal_id uuid REFERENCES public.hq_goals(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'ceo',
  result text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);

-- Fila de aprovação: tudo o que um agente quer fazer fora do sistema ou que mexe em dinheiro.
CREATE TABLE IF NOT EXISTS public.hq_action_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text REFERENCES public.hq_agents(key),
  action_type text NOT NULL,          -- spend | publish_ad | send_message | payment | delete_data | financial_change | other
  title text NOT NULL,
  details text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}',
  estimated_cost numeric(12,2),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed', 'canceled')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  conversation_id uuid REFERENCES public.hq_conversations(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_ai_usage (
  id bigserial PRIMARY KEY,
  agent_key text,
  conversation_id uuid,
  model text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  purpose text NOT NULL DEFAULT 'chat',   -- chat | delegation | report | image | video
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_ai_usage_at_idx ON public.hq_ai_usage (created_at);

-- ───────────────────────── 6. Auditoria ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid DEFAULT auth.uid(),
  actor_kind text NOT NULL DEFAULT 'user',
  table_name text NOT NULL,
  action text NOT NULL,
  row_id text,
  before jsonb,
  after jsonb
);
CREATE INDEX IF NOT EXISTS hq_audit_at_idx ON public.hq_audit_log (at DESC);

CREATE OR REPLACE FUNCTION public.hq_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  BEGIN
    INSERT INTO public.hq_audit_log (actor, actor_kind, table_name, action, row_id, before, after)
    VALUES (auth.uid(), CASE WHEN auth.uid() IS NULL THEN 'system' ELSE 'user' END, TG_TABLE_NAME, TG_OP,
            COALESCE((to_jsonb(NEW) ->> 'id'), (to_jsonb(OLD) ->> 'id'), (to_jsonb(NEW) ->> 'key'), (to_jsonb(OLD) ->> 'key')),
            CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
            CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END);
  EXCEPTION WHEN OTHERS THEN RAISE WARNING '[hq_audit] %', SQLERRM;
  END;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.hq_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expense_categories','hq_vendors','hq_recurring_expenses','hq_expenses','hq_revenue_entries',
                           'hq_goals','hq_agents','hq_memory','hq_tasks','hq_action_requests'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.hq_audit()', t || '_audit', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expenses','hq_revenue_entries','hq_goals','hq_agents','hq_memory','hq_tasks','hq_conversations'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.hq_touch()', t || '_touch', t);
  END LOOP;
END $$;

-- ───────────────────────── 7. Segurança (RLS): só admin da plataforma ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expense_categories','hq_vendors','hq_recurring_expenses','hq_expenses','hq_revenue_entries',
                           'hq_subscription_events','hq_goals','hq_agents','hq_conversations','hq_messages','hq_memory','hq_tasks',
                           'hq_action_requests','hq_ai_usage','hq_audit_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_all ON public.%I', t);
    IF t IN ('hq_subscription_events', 'hq_audit_log', 'hq_ai_usage') THEN
      -- somente leitura para o admin (escrita só pelo servidor/gatilhos)
      EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin())', t);
    ELSE
      EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin())', t);
    END IF;
  END LOOP;
END $$;

-- Comprovantes das despesas: bucket privado, só admin.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('hq-receipts', 'hq-receipts', false, 10485760)
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS hq_receipts_admin ON storage.objects;
CREATE POLICY hq_receipts_admin ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'hq-receipts' AND public.is_platform_admin())
  WITH CHECK (bucket_id = 'hq-receipts' AND public.is_platform_admin());

-- ───────────────────────── 8. Despesas recorrentes → lançamentos do mês ─────────────────────────
CREATE OR REPLACE FUNCTION public.hq_generate_recurring(p_until date DEFAULT (date_trunc('month', current_date) + interval '1 month - 1 day')::date)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE n int := 0; r record; m date; d date; k int;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  FOR r IN SELECT * FROM public.hq_recurring_expenses WHERE is_active LOOP
    m := date_trunc('month', r.start_date)::date;
    k := 0;
    WHILE m <= p_until AND (r.end_date IS NULL OR m <= r.end_date) AND k < 240 LOOP
      IF r.frequency = 'monthly' OR (r.frequency = 'yearly' AND extract(month FROM m) = extract(month FROM r.start_date)) THEN
        d := m + (r.due_day - 1);
        INSERT INTO public.hq_expenses (description, category_id, vendor_id, amount, competence_date, due_date, channel, recurring_id, source, notes, created_by)
        VALUES (r.description, r.category_id, r.vendor_id, r.amount, m, d, r.channel, r.id, 'recurring', r.notes, NULL)
        ON CONFLICT (recurring_id, competence_date) DO NOTHING;
        IF FOUND THEN n := n + 1; END IF;
      END IF;
      m := (m + interval '1 month')::date;
      k := k + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END;
$$;

-- ───────────────────────── 9. Indicadores: fonte única de verdade ─────────────────────────
-- Devolve todos os números da central para o período [p_from, p_to] (datas no fuso de Brasília).
-- Cada indicador que não pode ser calculado volta como null e com o motivo em "missing".
CREATE OR REPLACE FUNCTION public.hq_metrics(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  tz constant text := 'America/Sao_Paulo';
  t0 timestamptz := (p_from::timestamp AT TIME ZONE tz);
  t1 timestamptz := ((p_to + 1)::timestamp AT TIME ZONE tz);
  days int := (p_to - p_from) + 1;
  prev_from date := p_from - ((p_to - p_from) + 1);
  prev_to date := p_from - 1;
  -- receita
  mrr_now numeric; paying_now int; trials_now int; past_due_now int; expired_now int;
  mrr_start numeric; paying_start int;
  sub_received numeric := 0; other_received numeric := 0; refunds numeric := 0;
  contracted numeric := 0; invoiced numeric := 0; pending_entries numeric := 0;
  new_mrr numeric := 0; lost_mrr numeric := 0; contraction_mrr numeric := 0; expansion_mrr numeric := 0;
  new_paying int := 0; churned int := 0; reactivated int := 0;
  signups int := 0; visitors int := 0;
  -- custos
  exp_total numeric := 0; exp_direct numeric := 0; exp_acq numeric := 0; exp_opex numeric := 0; exp_tax numeric := 0;
  exp_variable numeric := 0; exp_fixed numeric := 0; exp_paid_in_period numeric := 0;
  exp_infra numeric := 0; exp_ai numeric := 0; exp_support numeric := 0; exp_mkt numeric := 0;
  ai_agents_usd numeric := 0;
  -- derivados
  gross_rev numeric; net_rev numeric; arpu numeric; churn_rate numeric; rev_churn numeric;
  gross_margin numeric; contrib_margin numeric; op_result numeric; cac numeric; lifetime numeric;
  ltv_simple numeric; ltv_churn numeric; payback numeric; breakeven numeric; trial_conv numeric;
  cohort_n int; cohort_paid int;
  missing jsonb := '{}'::jsonb;
  by_plan jsonb; by_channel jsonb; at_risk jsonb; series jsonb; exp_by_cat jsonb; settings jsonb;
  cash_open jsonb; cash_now numeric; payables numeric; receivables numeric;
  usd_brl numeric;
BEGIN
  IF NOT (public.is_platform_admin() OR auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Acesso restrito à administração do FestCore';
  END IF;
  IF p_to < p_from THEN RAISE EXCEPTION 'Período inválido'; END IF;

  PERFORM public.hq_reconcile();
  PERFORM public.hq_generate_recurring();

  -- Base de clientes agora
  SELECT COALESCE(sum(public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at)), 0),
         count(*) FILTER (WHERE public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at) > 0),
         count(*) FILTER (WHERE plan_status = 'trial' AND trial_ends_at > now()),
         count(*) FILTER (WHERE plan_status = 'past_due' AND (plan_expires_at IS NULL OR plan_expires_at > now())),
         count(*) FILTER (WHERE public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at) = 0 AND NOT (plan_status = 'trial' AND trial_ends_at > now()))
    INTO mrr_now, paying_now, trials_now, past_due_now, expired_now
  FROM public.tenants WHERE is_active;

  SELECT m.mrr, m.paying INTO mrr_start, paying_start FROM public.hq_mrr_at(t0) m;

  -- Movimento de MRR no período
  SELECT COALESCE(sum(mrr_after) FILTER (WHERE kind = 'activation'), 0),
         COALESCE(sum(mrr_before - mrr_after) FILTER (WHERE kind = 'churn'), 0),
         COALESCE(sum(mrr_before - mrr_after) FILTER (WHERE kind = 'contraction'), 0),
         COALESCE(sum(mrr_after - mrr_before) FILTER (WHERE kind IN ('expansion', 'reactivation')), 0),
         count(*) FILTER (WHERE kind = 'activation'),
         count(*) FILTER (WHERE kind = 'churn'),
         count(*) FILTER (WHERE kind = 'reactivation')
    INTO new_mrr, lost_mrr, contraction_mrr, expansion_mrr, new_paying, churned, reactivated
  FROM public.hq_subscription_events WHERE at >= t0 AND at < t1;

  -- Dinheiro recebido (Stripe, só modo real) e reembolsos
  SELECT COALESCE(sum((summary ->> 'amount')::numeric) / 100, 0) INTO sub_received
  FROM public.billing_events WHERE type = 'invoice.paid' AND livemode AND created_at >= t0 AND created_at < t1;
  SELECT COALESCE(sum(amount) / 100, 0) INTO refunds FROM public.billing_refunds WHERE created_at >= t0 AND created_at < t1;
  SELECT COALESCE(sum(amount) FILTER (WHERE received_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE contracted_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE invoiced_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE received_at IS NULL), 0)
    INTO other_received, contracted, invoiced, pending_entries
  FROM public.hq_revenue_entries;

  -- Aquisição
  SELECT count(*) INTO signups FROM public.tenants WHERE created_at >= t0 AND created_at < t1;
  SELECT count(DISTINCT visitor_id) INTO visitors FROM public.site_sessions WHERE tenant_id IS NULL AND started_at >= t0 AND started_at < t1;
  -- Conversão do teste: empresas cadastradas no período (com 7+ dias) que já pagaram alguma vez
  SELECT count(*), count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id AND e.mrr_after > 0))
    INTO cohort_n, cohort_paid
  FROM public.tenants t WHERE t.created_at >= t0 AND t.created_at < t1 AND t.created_at < now() - interval '7 days';

  -- Custos (competência)
  SELECT COALESCE(sum(e.amount), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'direct'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'acquisition'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'opex'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'tax'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.variable), 0),
         COALESCE(sum(e.amount) FILTER (WHERE NOT c.variable AND c.grp <> 'tax'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id IN ('infra', 'database', 'domains', 'apis')), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id = 'ai'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id = 'support'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id IN ('paid_traffic', 'mkt_tools', 'content')), 0)
    INTO exp_total, exp_direct, exp_acq, exp_opex, exp_tax, exp_variable, exp_fixed, exp_infra, exp_ai, exp_support, exp_mkt
  FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
  WHERE e.competence_date BETWEEN p_from AND p_to;
  SELECT COALESCE(sum(amount), 0) INTO exp_paid_in_period FROM public.hq_expenses WHERE paid_at BETWEEN p_from AND p_to;
  SELECT COALESCE(sum(cost_usd), 0) INTO ai_agents_usd FROM public.hq_ai_usage WHERE created_at >= t0 AND created_at < t1;
  SELECT COALESCE((value ->> 'rate')::numeric, 5.5) INTO usd_brl FROM public.hq_settings WHERE key = 'usd_brl';

  -- Derivados
  gross_rev := sub_received + other_received;
  net_rev := gross_rev - refunds - exp_tax;
  arpu := CASE WHEN paying_now > 0 THEN round(mrr_now / paying_now, 2) END;
  IF arpu IS NULL THEN missing := missing || '{"arpu": "Ainda não há clientes pagantes."}'; END IF;

  churn_rate := CASE WHEN paying_start > 0 THEN round(churned::numeric / paying_start * 100, 2) END;
  IF churn_rate IS NULL THEN missing := missing || '{"churn_rate": "Não havia clientes pagantes no início do período."}'; END IF;
  rev_churn := CASE WHEN mrr_start > 0 THEN round((lost_mrr + contraction_mrr) / mrr_start * 100, 2) END;
  IF rev_churn IS NULL THEN missing := missing || '{"revenue_churn": "Não havia MRR no início do período."}'; END IF;

  gross_margin := CASE WHEN net_rev > 0 THEN round((net_rev - exp_direct) / net_rev * 100, 2) END;
  contrib_margin := CASE WHEN net_rev > 0 THEN round((net_rev - (exp_variable - exp_tax)) / net_rev * 100, 2) END;
  IF net_rev <= 0 THEN missing := missing || '{"gross_margin": "Sem receita líquida no período.", "contribution_margin": "Sem receita líquida no período."}'; END IF;
  op_result := gross_rev - refunds - exp_total;

  cac := CASE WHEN new_paying > 0 THEN round(exp_acq / new_paying, 2) END;
  IF cac IS NULL THEN missing := missing || jsonb_build_object('cac', CASE WHEN exp_acq > 0 THEN 'Houve investimento em aquisição, mas nenhum cliente novo pagante no período.' ELSE 'Sem clientes novos pagantes e sem custos de aquisição lançados no período.' END); END IF;

  -- Tempo de permanência: 1 / churn mensal (churn do período convertido para 30 dias)
  IF churn_rate IS NOT NULL AND churn_rate > 0 THEN
    lifetime := round(1 / ((churn_rate / 100) * 30.0 / days), 1);
  ELSE
    missing := missing || jsonb_build_object('lifetime', CASE WHEN churn_rate = 0 THEN 'Churn zero no período: o tempo de permanência não pode ser estimado por 1/churn (seria infinito).' ELSE 'Sem base de clientes no início do período.' END);
  END IF;
  IF arpu IS NOT NULL AND gross_margin IS NOT NULL AND lifetime IS NOT NULL THEN
    ltv_simple := round(arpu * (gross_margin / 100) * lifetime, 2);
    ltv_churn := round(arpu * (gross_margin / 100) / ((churn_rate / 100) * 30.0 / days), 2);
  ELSE
    missing := missing || '{"ltv": "Precisa de ARPU, margem bruta e churn maior que zero."}';
  END IF;
  IF cac IS NOT NULL AND arpu IS NOT NULL AND gross_margin IS NOT NULL AND arpu * gross_margin > 0 THEN
    payback := round(cac / (arpu * gross_margin / 100), 1);
  ELSE
    missing := missing || '{"payback": "Precisa de CAC, ARPU e margem bruta."}';
  END IF;
  IF contrib_margin IS NOT NULL AND contrib_margin > 0 THEN
    breakeven := round(exp_fixed / (contrib_margin / 100), 2);
  ELSE
    missing := missing || '{"breakeven": "Precisa de margem de contribuição positiva."}';
  END IF;
  trial_conv := CASE WHEN cohort_n > 0 THEN round(cohort_paid::numeric / cohort_n * 100, 1) END;
  IF trial_conv IS NULL THEN missing := missing || '{"trial_conversion": "Nenhuma empresa com 7+ dias cadastrada no período."}'; END IF;
  missing := missing || '{"leads": "Leads qualificados entram com o módulo de prospecção (Etapa 2).", "demos": "Demonstrações entram com o funil comercial (Etapa 2)."}';

  -- Receita por plano (MRR atual)
  SELECT COALESCE(jsonb_agg(x ORDER BY x.sort), '[]') INTO by_plan FROM (
    SELECT pl.name AS plan, pl.display_name AS label, pl.color, pl.sort_order AS sort,
           count(t.id) FILTER (WHERE public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) > 0) AS customers,
           COALESCE(sum(public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at)), 0) AS mrr,
           count(t.id) FILTER (WHERE t.plan_status = 'trial' AND t.trial_ends_at > now()) AS trials
    FROM public.plans pl LEFT JOIN public.tenants t ON t.plan_id = pl.id AND t.is_active
    WHERE pl.is_active GROUP BY pl.id
  ) x;

  -- Investimento em aquisição por canal
  SELECT COALESCE(jsonb_agg(x ORDER BY x.amount DESC), '[]') INTO by_channel FROM (
    SELECT COALESCE(NULLIF(e.channel, ''), 'Sem canal') AS channel, sum(e.amount) AS amount
    FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
    WHERE c.grp = 'acquisition' AND e.competence_date BETWEEN p_from AND p_to GROUP BY 1
  ) x;

  SELECT COALESCE(jsonb_agg(x ORDER BY x.amount DESC), '[]') INTO exp_by_cat FROM (
    SELECT c.id, c.name, c.grp, sum(e.amount) AS amount
    FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
    WHERE e.competence_date BETWEEN p_from AND p_to GROUP BY c.id
  ) x;

  -- Em risco: inadimplentes, Pix vencendo em 5 dias, testes acabando em 3 dias
  SELECT COALESCE(jsonb_agg(x ORDER BY x.at), '[]') INTO at_risk FROM (
    SELECT t.id, t.name, t.phone, 'past_due' AS reason, COALESCE(t.plan_expires_at, now()) AS at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'past_due'
    UNION ALL
    SELECT t.id, t.name, t.phone, 'pix_due', t.plan_expires_at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'active' AND t.billing_method = 'pix' AND t.plan_expires_at BETWEEN now() AND now() + interval '5 days'
    UNION ALL
    SELECT t.id, t.name, t.phone, 'trial_ending', t.trial_ends_at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'trial' AND t.trial_ends_at BETWEEN now() AND now() + interval '3 days'
  ) x;

  -- Série mensal (últimos 12 meses): MRR no fim do mês, recebido, despesas, novos e cancelados
  SELECT COALESCE(jsonb_agg(s ORDER BY s.month), '[]') INTO series FROM (
    SELECT to_char(m, 'YYYY-MM') AS month,
           (SELECT mm.mrr FROM public.hq_mrr_at(LEAST(((m + interval '1 month')::timestamp AT TIME ZONE tz), now())) mm) AS mrr,
           (SELECT COALESCE(sum((b.summary ->> 'amount')::numeric) / 100, 0) FROM public.billing_events b
             WHERE b.type = 'invoice.paid' AND b.livemode AND b.created_at >= (m::timestamp AT TIME ZONE tz) AND b.created_at < ((m + interval '1 month')::timestamp AT TIME ZONE tz))
           + (SELECT COALESCE(sum(r.amount), 0) FROM public.hq_revenue_entries r WHERE r.received_at >= m::date AND r.received_at < (m + interval '1 month')::date) AS received,
           (SELECT COALESCE(sum(e.amount), 0) FROM public.hq_expenses e WHERE e.competence_date >= m::date AND e.competence_date < (m + interval '1 month')::date) AS expenses,
           (SELECT count(*) FROM public.hq_subscription_events e WHERE e.kind = 'activation' AND e.at >= (m::timestamp AT TIME ZONE tz) AND e.at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS new_paying,
           (SELECT count(*) FROM public.hq_subscription_events e WHERE e.kind = 'churn' AND e.at >= (m::timestamp AT TIME ZONE tz) AND e.at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS churned,
           (SELECT count(*) FROM public.tenants t WHERE t.created_at >= (m::timestamp AT TIME ZONE tz) AND t.created_at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS signups
    FROM generate_series(date_trunc('month', (now() AT TIME ZONE tz)) - interval '11 months', date_trunc('month', (now() AT TIME ZONE tz)), interval '1 month') AS m
  ) s;

  -- Caixa
  SELECT value INTO cash_open FROM public.hq_settings WHERE key = 'cash_opening';
  IF cash_open IS NOT NULL AND (cash_open ->> 'amount') IS NOT NULL AND (cash_open ->> 'date') IS NOT NULL THEN
    cash_now := (cash_open ->> 'amount')::numeric
      + (SELECT COALESCE(sum((b.summary ->> 'amount')::numeric) / 100, 0) FROM public.billing_events b WHERE b.type = 'invoice.paid' AND b.livemode AND (b.created_at AT TIME ZONE tz)::date >= (cash_open ->> 'date')::date)
      + (SELECT COALESCE(sum(r.amount), 0) FROM public.hq_revenue_entries r WHERE r.received_at >= (cash_open ->> 'date')::date)
      - (SELECT COALESCE(sum(f.amount) / 100, 0) FROM public.billing_refunds f WHERE (f.created_at AT TIME ZONE tz)::date >= (cash_open ->> 'date')::date)
      - (SELECT COALESCE(sum(e.amount), 0) FROM public.hq_expenses e WHERE e.paid_at >= (cash_open ->> 'date')::date);
  ELSE
    missing := missing || '{"cash": "Informe o saldo inicial do caixa em Financeiro → Fluxo de caixa."}';
  END IF;
  SELECT COALESCE(sum(amount), 0) INTO payables FROM public.hq_expenses WHERE paid_at IS NULL;
  receivables := pending_entries;

  SELECT jsonb_object_agg(key, value) INTO settings FROM public.hq_settings WHERE key IN ('cac_limit', 'cash_opening', 'ai_daily_budget_usd', 'usd_brl');

  RETURN jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to, 'days', days, 'prev_from', prev_from, 'prev_to', prev_to),
    'generated_at', now(),
    'revenue', jsonb_build_object(
      'mrr', mrr_now, 'arr', mrr_now * 12, 'mrr_start', mrr_start, 'arpu', arpu,
      'received', gross_rev, 'received_subscriptions', sub_received, 'received_other', other_received,
      'refunds', refunds, 'net', net_rev, 'contracted', contracted, 'invoiced', invoiced,
      'forecast_month', mrr_now + pending_entries,
      'new_mrr', new_mrr, 'expansion_mrr', expansion_mrr, 'contraction_mrr', contraction_mrr, 'lost_mrr', lost_mrr,
      'net_new_mrr', new_mrr + expansion_mrr - contraction_mrr - lost_mrr,
      'by_plan', by_plan),
    'customers', jsonb_build_object(
      'paying', paying_now, 'paying_start', paying_start, 'trials', trials_now, 'past_due', past_due_now, 'inactive', expired_now,
      'new_paying', new_paying, 'churned', churned, 'reactivated', reactivated, 'net_growth', new_paying + reactivated - churned),
    'acquisition', jsonb_build_object(
      'visitors', visitors, 'signups', signups, 'trials_started', signups, 'new_paying', new_paying,
      'trial_conversion', trial_conv, 'trial_cohort', cohort_n,
      'visitor_to_signup', CASE WHEN visitors > 0 THEN round(signups::numeric / visitors * 100, 1) END,
      'leads', NULL, 'qualified_leads', NULL, 'demos', NULL,
      'marketing_spend', exp_acq, 'cac', cac, 'by_channel', by_channel),
    'retention', jsonb_build_object(
      'churn_rate', churn_rate, 'revenue_churn', rev_churn, 'lifetime_months', lifetime,
      'ltv', ltv_simple, 'ltv_churn', ltv_churn, 'at_risk', at_risk),
    'operation', jsonb_build_object(
      'expenses', exp_total, 'expenses_paid', exp_paid_in_period, 'direct', exp_direct, 'acquisition', exp_acq, 'opex', exp_opex, 'tax', exp_tax,
      'variable', exp_variable, 'fixed', exp_fixed,
      'infra', exp_infra, 'ai', exp_ai, 'support', exp_support, 'marketing', exp_mkt,
      'ai_agents_usd', ai_agents_usd, 'ai_agents_brl', round(ai_agents_usd * usd_brl, 2),
      'operating_result', op_result, 'gross_margin', gross_margin, 'contribution_margin', contrib_margin,
      'breakeven_revenue', breakeven, 'payback_months', payback, 'by_category', exp_by_cat),
    'cash', jsonb_build_object('balance', cash_now, 'payables', payables, 'receivables', receivables),
    'series', series,
    'settings', settings,
    'missing', missing
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_metrics(date, date) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.hq_reconcile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_generate_recurring(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_generate_recurring(date) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hq_mrr_at(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_tenant_mrr(text, uuid, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

-- Conciliação diária (vencimentos por tempo) + despesas recorrentes do mês. 04:20 no horário de Brasília.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'festcore-central-diaria';
    PERFORM cron.schedule('festcore-central-diaria', '20 7 * * *', 'SELECT public.hq_reconcile(); SELECT public.hq_generate_recurring();');
  END IF;
END $$;

-- Funções de gatilho não são chamáveis pela API.
REVOKE EXECUTE ON FUNCTION public.hq_audit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_track_tenant() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_touch() FROM PUBLIC, anon, authenticated;
