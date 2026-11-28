// Central do CEO — agentes de IA (CEO Copilot + especialistas).
// * Só administradores da plataforma (platform_admins).
// * Todos os números vêm da função do banco hq_metrics (a mesma do painel): uma única fonte de verdade.
// * Os agentes analisam, planejam, criam tarefas e registram memória. Qualquer ação externa ou com dinheiro
//   vira um pedido na fila de aprovação (hq_action_requests) — nada é executado sem o CEO aprovar.
// * Cada chamada à IA é registrada em hq_ai_usage (agente, tokens, custo) e há limite diário de gasto.
// Resposta em NDJSON: {t:"step"} {t:"delta"} {t:"done", conversation_id} {t:"error"}.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
type Row = Record<string, any>;

const TZ = "America/Sao_Paulo";
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const monthStart = (d = todayIso()) => `${d.slice(0, 7)}-01`;
const addDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const MAX_CHARS = 4000;

// Preço por 1 milhão de tokens (US$). Modelos fora da lista usam HQ_AI_PRICE_IN / HQ_AI_PRICE_OUT.
const PRICES: Record<string, [number, number]> = {
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1-nano": [0.1, 0.4],
  "gpt-4o": [2.5, 10],
  "gpt-4.1": [2, 8],
};
const price = (model: string): [number, number] =>
  PRICES[model] ?? [Number(Deno.env.get("HQ_AI_PRICE_IN") || 1), Number(Deno.env.get("HQ_AI_PRICE_OUT") || 4)];

const SENSITIVE = ["spend", "publish_ad", "send_message", "payment", "delete_data", "financial_change", "other"];

const TOOL_DEFS: Record<string, Row> = {
  metrics: {
    name: "indicadores",
    description: "Indicadores reais do FestCore num período (MRR, ARR, receita recebida, clientes, novos, cancelados, churn, CAC, LTV, custos, margem, caixa, série mensal, funil comercial). Campos nulos têm o motivo em 'missing'.",
    parameters: { type: "object", properties: { de: { type: "string", description: "AAAA-MM-DD" }, ate: { type: "string", description: "AAAA-MM-DD" } }, required: ["de", "ate"] },
  },
  expenses: {
    name: "despesas",
    description: "Lista as despesas lançadas no período (maiores primeiro) e as contas a pagar em aberto.",
    parameters: { type: "object", properties: { de: { type: "string" }, ate: { type: "string" } }, required: ["de", "ate"] },
  },
  goals: {
    name: "metas",
    description: "Metas ativas da empresa (mensais, semanais, marcos de clientes).",
    parameters: { type: "object", properties: {} },
  },
  plan_goal: {
    name: "plano_de_meta",
    description: "Transforma uma meta de novos clientes num funil: quantos testes grátis e visitantes são necessários e quanto investir. Usa as taxas históricas reais; quando não há histórico, usa as hipóteses passadas e marca como hipotético.",
    parameters: {
      type: "object",
      properties: {
        novos_clientes: { type: "number" },
        meses: { type: "number" },
        conversao_teste_hipotese: { type: "number", description: "% de testes que viram pagantes, só se não houver histórico" },
        visitante_cadastro_hipotese: { type: "number", description: "% de visitantes que criam conta, só se não houver histórico" },
        cac_hipotese: { type: "number", description: "R$ por cliente, só se não houver histórico" },
      },
      required: ["novos_clientes"],
    },
  },
  tasks: {
    name: "criar_tarefa",
    description: "Cria uma tarefa interna na central (não envia nada para fora). Use para transformar planos em ações.",
    parameters: {
      type: "object",
      properties: {
        titulo: { type: "string" }, descricao: { type: "string" },
        agente: { type: "string", enum: ["ceo", "cfo", "cmo", "traffic", "content", "sales", "market", "cs", "product"] },
        prioridade: { type: "string", enum: ["P0", "P1", "P2", "P3"] }, prazo: { type: "string", description: "AAAA-MM-DD" },
      },
      required: ["titulo", "prioridade"],
    },
  },
  memory: {
    name: "registrar_memoria",
    description: "Registra na memória da empresa uma decisão, aprendizado, problema ou prioridade que o CEO confirmou.",
    parameters: {
      type: "object",
      properties: { tipo: { type: "string", enum: ["decision", "priority", "learning", "problem", "project", "objective"] }, titulo: { type: "string" }, conteudo: { type: "string" } },
      required: ["tipo", "titulo", "conteudo"],
    },
  },
  request_action: {
    name: "pedir_aprovacao",
    description: "Coloca na fila de aprovação do CEO uma ação externa ou sensível (gasto, anúncio, mensagem, pagamento, exclusão, alteração financeira). NÃO executa nada.",
    parameters: {
      type: "object",
      properties: {
        tipo: { type: "string", enum: SENSITIVE }, titulo: { type: "string" }, detalhes: { type: "string" }, custo_estimado: { type: "number" },
      },
      required: ["tipo", "titulo", "detalhes"],
    },
  },
  marketing: {
    name: "marketing_painel",
    description: "Painel de marketing real do FestCore num período: gasto informado pela Meta, visitantes, contas criadas, pagantes, CAC e MRR novo por campanha (primeiro toque e último toque não direto), alertas de anomalia e as regras de proteção em vigor. Números da Meta e do FestCore são separados de propósito. Use SEMPRE antes de opinar sobre campanhas, gasto ou orçamento.",
    parameters: { type: "object", properties: { de: { type: "string", description: "AAAA-MM-DD" }, ate: { type: "string", description: "AAAA-MM-DD" } }, required: ["de", "ate"] },
  },
  marketing_request: {
    name: "pedir_aprovacao_marketing",
    description: "Prepara um pedido de aprovação de marketing para o CEO (ajuste de orçamento, pausar, retomar, nova campanha, teste A/B). NÃO executa nada na Meta. O banco confere o pedido contra as regras de proteção e marca o que viola. Preencha valor atual × proposto, resultado esperado, riscos e impacto; com dados incompletos ou amostra pequena, diga isso nos riscos.",
    parameters: {
      type: "object",
      properties: {
        tipo: { type: "string", enum: ["ajuste_orcamento", "pausar", "retomar", "nova_campanha", "teste_ab", "outro"] },
        titulo: { type: "string" },
        campanha_id: { type: "string", description: "ID da campanha na Meta, se houver" },
        valor_atual: { type: "string", description: "Ex.: R$ 20/dia" },
        valor_proposto: { type: "string", description: "Ex.: R$ 24/dia" },
        orcamento_diario_atual: { type: "number" },
        orcamento_diario_proposto: { type: "number" },
        justificativa: { type: "string" },
        resultado_esperado: { type: "string", description: "Marque como estimativa/hipótese" },
        riscos: { type: "string" },
        impacto: { type: "string", description: "Impacto no caixa e no CAC" },
        custo_estimado: { type: "number" },
      },
      required: ["tipo", "titulo", "justificativa", "resultado_esperado", "riscos", "impacto"],
    },
  },
  prospects: {
    name: "listar_espacos",
    description: "Lista os espaços de eventos cadastrados na prospecção (funil comercial), com filtros. Use para priorizar e acompanhar.",
    parameters: { type: "object", properties: {
      etapa: { type: "string", enum: ["identified", "researched", "qualified", "contacted", "waiting", "demo_scheduled", "demo_done", "trial", "proposal", "won", "lost", "followup"] },
      cidade: { type: "string" }, pontuacao_minima: { type: "number" }, limite: { type: "number" } } },
  },
  prospect_save: {
    name: "salvar_espaco",
    description: "Cadastra ou atualiza um espaço de eventos na prospecção (só dados PÚBLICOS, com a fonte). Nunca afirme que o espaço não tem sistema: use 'sistema_nao_identificado' quando não houver evidência pública.",
    parameters: { type: "object", properties: {
      nome: { type: "string" }, cidade: { type: "string" }, bairro: { type: "string" },
      tipo: { type: "string", enum: ["chacara", "sitio", "salao", "gourmet", "infantil", "casamento", "piscina", "recepcao", "outro"] },
      instagram: { type: "string" }, site: { type: "string" }, telefone_publico: { type: "string" },
      presenca_digital: { type: "string", enum: ["forte", "media", "limitada", "nenhuma", "nao_verificado"] },
      reserva_online: { type: "boolean" }, sistema_identificado: { type: "string" }, sinais_manuais: { type: "string" },
      classificacao: { type: "string", enum: ["sistema_identificado", "sistema_nao_identificado", "operacao_manual", "site_sem_reserva", "presenca_limitada", "nao_verificado"] },
      pontuacao: { type: "number", description: "0 a 100" }, fonte: { type: "string", description: "URL(s) de onde veio a informação" }, observacoes: { type: "string" } },
      required: ["nome", "cidade", "fonte"] },
  },
  prospect_stage: {
    name: "mover_no_funil",
    description: "Muda a etapa de um espaço no funil e registra uma nota. Não envia nada para fora.",
    parameters: { type: "object", properties: {
      id: { type: "string" }, etapa: { type: "string", enum: ["identified", "researched", "qualified", "contacted", "waiting", "demo_scheduled", "demo_done", "trial", "proposal", "won", "lost", "followup"] },
      nota: { type: "string" }, proxima_acao: { type: "string", description: "AAAA-MM-DD" } }, required: ["id", "etapa"] },
  },
  draft_message: {
    name: "escrever_abordagem",
    description: "Escreve uma mensagem personalizada (WhatsApp ou e-mail) para um espaço e a coloca na fila de aprovação do CEO. NUNCA envia sozinha.",
    parameters: { type: "object", properties: {
      id: { type: "string" }, canal: { type: "string", enum: ["whatsapp", "email"] }, assunto: { type: "string" }, texto: { type: "string" } },
      required: ["id", "canal", "texto"] },
  },
  web_research: {
    name: "pesquisar_internet",
    description: "Pesquisa na internet e devolve um resumo com as fontes (links) e a data da pesquisa. Use para concorrentes, preços, tendências, regiões e para achar espaços de eventos reais.",
    parameters: { type: "object", properties: {
      pergunta: { type: "string" }, tema: { type: "string", enum: ["concorrente", "preco", "funcionalidade", "tendencia", "regiao", "estabelecimento", "outro"] } },
      required: ["pergunta", "tema"] },
  },
  research_list: {
    name: "pesquisas_salvas",
    description: "Lista as pesquisas de mercado já feitas (com fontes e datas), para não repetir trabalho.",
    parameters: { type: "object", properties: { tema: { type: "string" } } },
  },
  marketing_reports: {
    name: "relatorios_marketing",
    description: "Relatórios de marketing já gerados pelas rotinas (diário, semanal, mensal), com números e análise. Use para ver a evolução sem refazer contas.",
    parameters: { type: "object", properties: { tipo: { type: "string", enum: ["daily", "weekly", "monthly"] }, limite: { type: "number" } } },
  },
  customer_health: {
    name: "saude_dos_clientes",
    description: "Situação de cada empresa cliente: dias de conta, fim do teste, última atividade, uso (clientes, orçamentos, contratos...), integrações, onboarding, suporte e risco (baixo/médio/alto) com o MOTIVO. O risco é por regra, não previsão.",
    parameters: { type: "object", properties: {} },
  },
  product_usage: {
    name: "uso_do_produto",
    description: "Uso real do produto num período: empresas por situação, quantas usam cada recurso, onboarding, registros criados, sites dos espaços, suporte, eventos de assinatura e planos.",
    parameters: { type: "object", properties: { de: { type: "string", description: "AAAA-MM-DD" }, ate: { type: "string", description: "AAAA-MM-DD" } } },
  },
  backlog_list: {
    name: "backlog_produto",
    description: "Lista o backlog de melhorias do produto, ordenado pela pontuação. Consulte antes de criar um item para não duplicar.",
    parameters: { type: "object", properties: { status: { type: "string", enum: ["ideia", "priorizado", "em_andamento", "feito", "descartado"] } } },
  },
  backlog_save: {
    name: "salvar_item_backlog",
    description: "Cria um item de melhoria no backlog (interno; não altera o produto). Pontuação = impacto × alcance × confiança ÷ esforço. Use confiança 'alta' só com dado real de mais de uma empresa.",
    parameters: { type: "object", properties: {
      titulo: { type: "string" }, problema: { type: "string" }, evidencia: { type: "string", description: "O dado real que sustenta (de uso_do_produto ou saude_dos_clientes)" },
      impacto: { type: "number", description: "1 a 5" }, alcance: { type: "number", description: "1 a 5" }, esforco: { type: "number", description: "1 a 5" },
      confianca: { type: "string", enum: ["alta", "media", "baixa"] } }, required: ["titulo", "problema", "evidencia", "impacto", "alcance", "esforco", "confianca"] },
  },
  content_list: {
    name: "conteudo_salvo",
    description: "Lista a biblioteca de conteúdo (roteiros, anúncios, posts, ganchos, e-mails, pautas) com status. Consulte antes de criar para não repetir.",
    parameters: { type: "object", properties: { status: { type: "string", enum: ["rascunho", "aprovado", "publicado", "descartado"] }, tipo: { type: "string", enum: ["roteiro_video", "anuncio", "post", "gancho", "email", "pauta"] } } },
  },
  content_save: {
    name: "salvar_conteudo",
    description: "Salva uma peça de conteúdo na biblioteca SEMPRE como rascunho. Não publica nada; o CEO aprova na central.",
    parameters: { type: "object", properties: {
      tipo: { type: "string", enum: ["roteiro_video", "anuncio", "post", "gancho", "email", "pauta"] }, canal: { type: "string", description: "Ex.: Instagram, Reels, Meta Ads, e-mail" },
      titulo: { type: "string" }, gancho: { type: "string" }, texto: { type: "string" }, cta: { type: "string" },
      publico: { type: "string" }, objetivo: { type: "string" }, hipotese: { type: "string", description: "O que se espera testar" },
      campanha: { type: "string", description: "Campanha ou utm_campaign relacionada" }, data_prevista: { type: "string", description: "AAAA-MM-DD" } },
      required: ["tipo", "titulo", "texto", "objetivo", "hipotese"] },
  },
  consult_agent: {
    name: "consultar_especialista",
    description: "Pede a análise de um agente especialista (CFO, CMO, gestor de tráfego, conteúdo, comercial, mercado, customer success, produto). Use para perguntas que envolvem mais de um departamento.",
    parameters: {
      type: "object",
      properties: { agente: { type: "string", enum: ["cfo", "cmo", "traffic", "content", "sales", "market", "cs", "product"] }, pergunta: { type: "string" } },
      required: ["agente", "pergunta"],
    },
  },
};

function compactMetrics(m: Row) {
  if (!m) return null;
  const { series, ...rest } = m;
  return { ...rest, series: Array.isArray(series) ? series.slice(-6) : series };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // Verificação pública mínima: só diz se a IA está configurada (nunca a chave).
  if (req.method === "GET") return json({ ok: true, ai_configured: !!Deno.env.get("OPENAI_API_KEY") });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const auth = req.headers.get("Authorization") || "";
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: { user } } = await userDb.auth.getUser();
  if (!user) return json({ error: "Entre novamente." }, 401);
  const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!isAdmin) return json({ error: "Acesso restrito à administração do FestCore." }, 403);

  let body: Row = {};
  try { body = await req.json(); } catch { return json({ error: "Pedido inválido" }, 400); }
  const agentKey = typeof body.agent === "string" ? body.agent : "ceo";
  const question = String(body.message || "").trim().slice(0, MAX_CHARS);
  if (!question) return json({ error: "Escreva uma pergunta." }, 400);

  const { data: agents } = await admin.from("hq_agents").select("*").eq("enabled", true).order("sort_order");
  const agent = (agents ?? []).find((a: Row) => a.key === agentKey);
  if (!agent) return json({ error: "Agente não encontrado ou desligado." }, 404);

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return json({ error: "not_configured", message: "A IA dos agentes ainda não foi ativada: falta o segredo OPENAI_API_KEY no Supabase (Edge Functions → Secrets)." }, 503);
  const baseUrl = (Deno.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");

  const { data: settingsRows } = await admin.from("hq_settings").select("key, value").in("key", ["ai_daily_budget_usd", "ai_model"]);
  const st = Object.fromEntries((settingsRows ?? []).map((r: Row) => [r.key, r.value]));
  const model = String(st.ai_model?.model || Deno.env.get("HQ_AI_MODEL") || "gpt-4o-mini");
  const budget = Number(st.ai_daily_budget_usd?.amount ?? 2);
  const since = new Date(Date.now() - 864e5).toISOString();
  const { data: spentRows } = await admin.from("hq_ai_usage").select("cost_usd").gte("created_at", since);
  const spent = (spentRows ?? []).reduce((s: number, r: Row) => s + Number(r.cost_usd || 0), 0);
  if (budget > 0 && spent >= budget) {
    return json({ error: `Limite diário de IA atingido (US$ ${spent.toFixed(2)} de US$ ${budget.toFixed(2)} nas últimas 24 h). Ajuste em Agentes → Custos.` }, 429);
  }

  // Conversa
  let conversationId: string | null = typeof body.conversation_id === "string" ? body.conversation_id : null;
  let history: Row[] = [];
  if (conversationId) {
    const { data: msgs } = await userDb.from("hq_messages").select("role, content").eq("conversation_id", conversationId).order("id", { ascending: false }).limit(16);
    history = (msgs ?? []).reverse().map((m: Row) => ({ role: m.role, content: String(m.content).slice(0, MAX_CHARS) }));
  } else {
    const { data: conv, error } = await userDb.from("hq_conversations").insert({ agent_key: agentKey, title: question.slice(0, 80) }).select("id").single();
    if (error) return json({ error: "Não consegui abrir a conversa." }, 500);
    conversationId = conv.id;
  }
  await userDb.from("hq_messages").insert({ conversation_id: conversationId, role: "user", content: question });

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (e: Row) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      const steps: string[] = [];
      const step = (text: string) => { steps.push(text); send({ t: "step", text }); };

      const logUsage = async (usage: Row | undefined, who: string, purpose: string) => {
        const [pin, pout] = price(model);
        const i = Number(usage?.prompt_tokens || 0), o = Number(usage?.completion_tokens || 0);
        await admin.from("hq_ai_usage").insert({ agent_key: who, conversation_id: conversationId, model, input_tokens: i, output_tokens: o, cost_usd: (i * pin + o * pout) / 1e6, purpose });
      };

      try {
        step(`${agent.name} recebeu a pergunta`);
        const today = todayIso();
        // Contexto compartilhado por todos os agentes (evita respostas contraditórias)
        const [{ data: metricsMonth, error: mErr }, { data: memory }, { data: goals }, { data: openTasks }, { data: pending }] = await Promise.all([
          userDb.rpc("hq_metrics", { p_from: monthStart(today), p_to: today }),
          userDb.from("hq_memory").select("kind, title, content, decided_at").eq("is_active", true).order("created_at", { ascending: false }).limit(40),
          userDb.from("hq_goals").select("metric, period_type, period_start, target, label, channel").eq("is_active", true).limit(40),
          userDb.from("hq_tasks").select("title, agent_key, priority, status, due_date").in("status", ["todo", "doing"]).order("priority").limit(30),
          userDb.from("hq_action_requests").select("title, action_type, status").eq("status", "pending").limit(20),
        ]);
        if (mErr) console.error("[hq-copilot] metrics", mErr.message);
        step("Leu os indicadores do mês, metas, tarefas e a memória da empresa");

        const shared = `Hoje é ${today} (fuso de São Paulo).
INDICADORES DO MÊS ATUAL (fonte única: hq_metrics; null = não calculável, motivo em "missing"):
${JSON.stringify(compactMetrics(metricsMonth as Row))}
MEMÓRIA DA EMPRESA (decisões e fatos; estimativas marcadas como tal):
${(memory ?? []).map((m: Row) => `- [${m.kind}] ${m.title}: ${m.content}`).join("\n") || "- (vazia)"}
METAS ATIVAS: ${JSON.stringify(goals ?? [])}
TAREFAS ABERTAS: ${JSON.stringify(openTasks ?? [])}
AGUARDANDO APROVAÇÃO DO CEO: ${JSON.stringify(pending ?? [])}`;

        const rules = `Regras de todos os agentes do FestCore:
- Você trabalha para Eduardo, CEO do FestCore (SaaS para espaços que alugam locais para eventos: chácaras, sítios, salões, espaços gourmet, festas infantis, casamentos). Ele toma as decisões finais.
- Português do Brasil, direto, sem jargão desnecessário. Valores em R$ (R$ 1.234,56).
- NUNCA invente números. Use só as ferramentas e o contexto. Se um dado não existe, diga que ainda não pode ser calculado e o que precisa ser registrado (ex.: lançar despesas, ligar a integração X).
- Estimativas de mercado e hipóteses devem ser marcadas como "estimativa" ou "hipótese". Não apresente estimativa como fato.
- Explique os cálculos quando der um indicador (fórmula + números usados).
- Você pode analisar, planejar, criar tarefas internas e registrar memória quando o CEO confirmar uma decisão.
- Gastos, publicação de anúncios, mensagens para clientes/prospects, pagamentos, exclusões e alterações financeiras: NUNCA execute. Use "pedir_aprovacao" e avise que ficou aguardando o CEO.
- Marketing: consulte "marketing_painel" antes de opinar. Com menos de 30 visitantes ou sem pagantes, diga que ainda é cedo para concluir (não declare campanha vencedora nem perdedora). Nunca decida com dados da Meta atrasados (veja os alertas). Mudança de verba, pausa, retomada, nova campanha ou teste A/B: use "pedir_aprovacao_marketing" com atual × proposto, resultado esperado, riscos e impacto. Você não executa nada na Meta (a integração é somente leitura e a execução automática está desligada).
- Integrações ainda não conectadas (Google Ads, GA4, Search Console, geração de imagem/vídeo): não prometa resultado delas; diga que dependem de conexão. A Meta Ads está conectada somente para leitura.
- Informação externa (concorrentes, preços, espaços, mercado) SEMPRE com a fonte (link) e a data da pesquisa. Sem fonte, diga que não verificou.
- Retenção e produto: o risco dos clientes (saude_dos_clientes) é por regra, não previsão; cite o motivo. Backlog e conteúdo são internos: conteúdo nasce como rascunho e só o CEO aprova; nunca invente pedido de cliente nem resultado de criativo.
- Prospecção: só dados públicos de empresas. Não afirme que um espaço "não tem sistema" — no máximo "não identificado publicamente".
- Termine com próximos passos práticos quando fizer sentido. Use **negrito** só no essencial.`;

        const sysFor = (a: Row) => `Você é "${a.name}" (${a.department}) da central de comando do FestCore.
Papel: ${a.role}
Objetivo: ${a.objective}
${a.instructions || ""}
Pode fazer sozinho: ${(a.can_do || []).join(", ") || "analisar"}. Precisa de aprovação: ${(a.needs_approval || []).join(", ") || "nada além das regras gerais"}.
${rules}
${shared}`;

        const toolsFor = (a: Row, allowConsult: boolean) =>
          (a.tools as string[]).filter((k) => TOOL_DEFS[k] && (allowConsult || k !== "consult_agent")).map((k) => ({ type: "function", function: TOOL_DEFS[k] }));

        const callAI = async (messages: Row[], tools: Row[], who: string, purpose: string, forceText = false) => {
          const res = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ model, temperature: 0.3, messages, ...(tools.length ? { tools, tool_choice: forceText ? "none" : "auto" } : {}) }),
          });
          if (!res.ok) {
            console.error("[hq-copilot] IA", res.status, await res.text().catch(() => ""));
            throw new Error(res.status === 429 ? "A IA está sobrecarregada agora. Tente de novo em instantes." : "Não consegui falar com a IA agora.");
          }
          const j = await res.json();
          await logUsage(j.usage, who, purpose);
          return j.choices?.[0]?.message as Row;
        };

        const runTool = async (name: string, args: Row, who: string): Promise<unknown> => {
          switch (name) {
            case "indicadores": {
              const de = String(args.de || monthStart(today)), ate = String(args.ate || today);
              step(`Consultou os indicadores de ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`);
              const { data, error } = await userDb.rpc("hq_metrics", { p_from: de, p_to: ate });
              return error ? { erro: error.message } : compactMetrics(data as Row);
            }
            case "despesas": {
              const de = String(args.de || monthStart(today)), ate = String(args.ate || today);
              step("Conferiu as despesas lançadas");
              const [{ data: list }, { data: open }] = await Promise.all([
                userDb.from("hq_expenses").select("description, category_id, amount, competence_date, due_date, paid_at, channel").gte("competence_date", de).lte("competence_date", ate).order("amount", { ascending: false }).limit(60),
                userDb.from("hq_expenses").select("description, amount, due_date").is("paid_at", null).order("due_date").limit(30),
              ]);
              return { despesas: list ?? [], a_pagar: open ?? [] };
            }
            case "metas": {
              step("Conferiu as metas");
              const { data } = await userDb.from("hq_goals").select("*").eq("is_active", true);
              return data ?? [];
            }
            case "plano_de_meta": {
              step("Calculou o funil necessário para a meta");
              const n = Math.max(1, Number(args.novos_clientes) || 1);
              const months = Math.max(1, Number(args.meses) || 1);
              const { data: hist } = await userDb.rpc("hq_metrics", { p_from: addDays(today, -180), p_to: today });
              const h = (hist ?? {}) as Row;
              const conv = h.acquisition?.trial_conversion;
              const v2s = h.acquisition?.visitor_to_signup;
              const cac = h.acquisition?.cac;
              const useConv = conv ?? (args.conversao_teste_hipotese ?? null);
              const useV2s = v2s ?? (args.visitante_cadastro_hipotese ?? null);
              const useCac = cac ?? (args.cac_hipotese ?? null);
              const trials = useConv ? Math.ceil(n / (useConv / 100)) : null;
              const visitors = trials && useV2s ? Math.ceil(trials / (useV2s / 100)) : null;
              return {
                meta: { novos_clientes: n, meses: months, por_mes: Math.ceil(n / months) },
                taxas: {
                  conversao_teste: { valor: useConv, origem: conv != null ? "histórico real (180 dias)" : useConv != null ? "HIPÓTESE informada" : "sem dado" },
                  visitante_para_cadastro: { valor: useV2s, origem: v2s != null ? "histórico real (180 dias)" : useV2s != null ? "HIPÓTESE informada" : "sem dado" },
                  cac: { valor: useCac, origem: cac != null ? "histórico real (180 dias)" : useCac != null ? "HIPÓTESE informada" : "sem dado" },
                },
                necessario: {
                  testes_gratis: trials, visitantes_no_site: visitors,
                  investimento_estimado: useCac ? Math.round(useCac * n) : null,
                  mrr_adicional_estimado: h.revenue?.arpu ? Math.round(h.revenue.arpu * n) : null,
                },
                obs: "Use o funil comercial (listar_espacos) para contatos e demonstrações. Se alguma taxa for hipótese, apresente como cenário.",
              };
            }
            case "criar_tarefa": {
              const { data, error } = await userDb.from("hq_tasks").insert({
                title: String(args.titulo).slice(0, 200), description: String(args.descricao || "").slice(0, 2000),
                agent_key: args.agente || who, priority: args.prioridade || "P1", due_date: args.prazo || null, source: `agent:${who}`,
              }).select("id").single();
              step(`Criou a tarefa "${String(args.titulo).slice(0, 60)}"`);
              return error ? { erro: error.message } : { ok: true, id: data.id };
            }
            case "registrar_memoria": {
              const { error } = await userDb.from("hq_memory").insert({
                kind: args.tipo, title: String(args.titulo).slice(0, 200), content: String(args.conteudo).slice(0, 4000), source: `agent:${who}`, decided_at: args.tipo === "decision" ? today : null,
              });
              step(`Registrou na memória: ${String(args.titulo).slice(0, 60)}`);
              return error ? { erro: error.message } : { ok: true };
            }
            case "marketing_painel": {
              const de = String(args.de || monthStart(today)), ate = String(args.ate || today);
              step(`Consultou o marketing de ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`);
              const [mk, al, rl] = await Promise.all([
                userDb.rpc("hq_marketing", { p_from: de, p_to: ate }),
                userDb.rpc("hq_marketing_alerts"),
                userDb.from("hq_marketing_rules").select("*").eq("id", 1).maybeSingle(),
              ]);
              if (mk.error) return { erro: mk.error.message };
              const m = mk.data as Row;
              return {
                periodo: m.periodo, gasto: m.gasto, metricas: m.metricas,
                campanhas: (m.campanhas ?? []).slice(0, 12).map(({ k: _k, ...c }: Row) => c),
                alertas: al.data ?? [], regras_de_protecao: rl.data ?? null,
                aviso: "Gasto/cliques/leads = informado pela Meta (janela da Meta). Visitantes, contas e pagantes = medição do FestCore. Com menos de 30 visitantes ou nenhum pagante, CAC/ROAS não permitem conclusão.",
              };
            }
            case "pedir_aprovacao_marketing": {
              const kinds = ["ajuste_orcamento", "pausar", "retomar", "nova_campanha", "teste_ab", "outro"];
              const kind = kinds.includes(args.tipo) ? args.tipo : "outro";
              const num = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : null);
              const camp = typeof args.campanha_id === "string" && /^[0-9]{5,25}$/.test(args.campanha_id) ? args.campanha_id : null;
              const { data, error } = await userDb.from("hq_action_requests").insert({
                agent_key: who, action_type: kind === "pausar" || kind === "teste_ab" ? "publish_ad" : "spend", kind, campaign_ref: camp,
                title: String(args.titulo).slice(0, 200), details: String(args.justificativa || "").slice(0, 4000),
                current_value: args.valor_atual ? String(args.valor_atual).slice(0, 120) : null, proposed_value: args.valor_proposto ? String(args.valor_proposto).slice(0, 120) : null,
                expected_result: String(args.resultado_esperado || "").slice(0, 1500), risks: String(args.riscos || "").slice(0, 1500), impact: String(args.impacto || "").slice(0, 1500),
                estimated_cost: num(args.custo_estimado), conversation_id: conversationId,
                payload: { daily_current: num(args.orcamento_diario_atual), daily_proposed: num(args.orcamento_diario_proposto) },
              }).select("rule_flags").single();
              step(`Preparou pedido de marketing: ${String(args.titulo).slice(0, 60)}`);
              if (error) return { erro: error.message };
              const flags = (data?.rule_flags ?? []) as string[];
              return { ok: true, status: "aguardando aprovação do CEO (nada foi executado na Meta)", viola_regras: flags.length ? flags : "nenhuma regra violada" };
            }
            case "pedir_aprovacao": {
              const { error } = await userDb.from("hq_action_requests").insert({
                agent_key: who, action_type: SENSITIVE.includes(args.tipo) ? args.tipo : "other", title: String(args.titulo).slice(0, 200),
                details: String(args.detalhes || "").slice(0, 4000), estimated_cost: args.custo_estimado ?? null, conversation_id: conversationId,
              });
              step(`Pediu sua aprovação: ${String(args.titulo).slice(0, 60)}`);
              return error ? { erro: error.message } : { ok: true, status: "aguardando aprovação do CEO" };
            }
            case "listar_espacos": {
              step("Consultou o funil de prospecção");
              let q = userDb.from("hq_prospects").select("id, name, city, neighborhood, space_type, instagram, website, phone, classification, score, stage, next_action_at, source, notes").order("score", { ascending: false, nullsFirst: false }).limit(Math.min(100, Number(args.limite) || 40));
              if (args.etapa) q = q.eq("stage", args.etapa);
              if (args.cidade) q = q.ilike("city", `%${String(args.cidade)}%`);
              if (args.pontuacao_minima) q = q.gte("score", Number(args.pontuacao_minima));
              const { data, error } = await q;
              return error ? { erro: error.message } : data ?? [];
            }
            case "salvar_espaco": {
              const row: Row = {
                name: String(args.nome).slice(0, 160), city: args.cidade ?? null, neighborhood: args.bairro ?? null, space_type: args.tipo ?? null,
                instagram: args.instagram ?? null, website: args.site ?? null, phone: args.telefone_publico ?? null,
                digital_presence: args.presenca_digital ?? null, online_booking: typeof args.reserva_online === "boolean" ? args.reserva_online : null,
                system_found: args.sistema_identificado ?? null, manual_signals: args.sinais_manuais ?? null,
                classification: args.classificacao ?? "nao_verificado", score: args.pontuacao != null ? Math.max(0, Math.min(100, Math.round(Number(args.pontuacao)))) : null,
                source: String(args.fonte || "").slice(0, 1000), researched_at: today, notes: args.observacoes ?? null,
              };
              const { data: found } = await userDb.from("hq_prospects").select("id").ilike("name", row.name).ilike("city", row.city ?? "").maybeSingle();
              const res = found
                ? await userDb.from("hq_prospects").update(Object.fromEntries(Object.entries(row).filter(([, v]) => v != null))).eq("id", found.id).select("id").single()
                : await userDb.from("hq_prospects").insert({ ...row, stage: "researched", created_by: `agent:${who}` }).select("id").single();
              step(`${found ? "Atualizou" : "Cadastrou"} ${row.name}${row.city ? ` (${row.city})` : ""}`);
              return res.error ? { erro: res.error.message } : { ok: true, id: res.data.id };
            }
            case "mover_no_funil": {
              const { data: p, error } = await userDb.from("hq_prospects").update({ stage: args.etapa, next_action_at: args.proxima_acao ?? undefined }).eq("id", args.id).select("name").single();
              if (error) return { erro: error.message };
              if (args.nota) await userDb.from("hq_prospect_events").insert({ prospect_id: args.id, kind: "note", content: String(args.nota).slice(0, 2000), actor: `agent:${who}` });
              step(`Moveu ${p.name} no funil`);
              return { ok: true };
            }
            case "escrever_abordagem": {
              const { data: p } = await userDb.from("hq_prospects").select("id, name, phone, email, city").eq("id", args.id).maybeSingle();
              if (!p) return { erro: "espaço não encontrado" };
              const text = String(args.texto).slice(0, 3000);
              await userDb.from("hq_prospect_events").insert({ prospect_id: p.id, kind: "message_draft", content: text, actor: `agent:${who}` });
              await userDb.from("hq_action_requests").insert({
                agent_key: who, action_type: "send_message", title: `${args.canal === "email" ? "E-mail" : "WhatsApp"} para ${p.name}`,
                details: text, conversation_id: conversationId,
                payload: { prospect_id: p.id, channel: args.canal, to: args.canal === "email" ? p.email : p.phone, subject: args.assunto ?? null, text },
              });
              step(`Escreveu a abordagem para ${p.name} (aguardando sua aprovação)`);
              return { ok: true, status: "na fila de aprovação; nada foi enviado" };
            }
            case "pesquisar_internet": {
              step(`Pesquisou na internet: ${String(args.pergunta).slice(0, 70)}`);
              const ask = async (tool: string) => fetch(`${baseUrl}/responses`, {
                method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
                body: JSON.stringify({ model, tools: [{ type: tool, user_location: { type: "approximate", country: "BR", region: "Minas Gerais" } }],
                  input: `Pesquise e responda em português do Brasil, com fatos verificáveis e citando as fontes. Data de hoje: ${today}. Pergunta: ${String(args.pergunta).slice(0, 1500)}` }),
              });
              let res = await ask("web_search");
              if (res.status === 400) res = await ask("web_search_preview");
              if (!res.ok) { console.error("[hq-copilot] pesquisa", res.status, await res.text().catch(() => "")); return { erro: "A pesquisa na internet não está disponível agora." }; }
              const j = await res.json();
              const [pin, pout] = price(model);
              const i = Number(j.usage?.input_tokens || 0), o = Number(j.usage?.output_tokens || 0);
              await admin.from("hq_ai_usage").insert({ agent_key: who, conversation_id: conversationId, model, input_tokens: i, output_tokens: o, cost_usd: (i * pin + o * pout) / 1e6 + Number(Deno.env.get("HQ_WEB_SEARCH_USD") || 0.025), purpose: "research" });
              const parts = (j.output ?? []).filter((x: Row) => x.type === "message").flatMap((x: Row) => x.content ?? []);
              const text = parts.map((c: Row) => c.text || "").join("\n").trim();
              const sources = [...new Map(parts.flatMap((c: Row) => c.annotations ?? []).filter((a: Row) => a.url).map((a: Row) => [a.url, { url: a.url, title: a.title || a.url }])).values()].slice(0, 12);
              if (text) await userDb.from("hq_research").insert({ topic: args.tema || "outro", title: String(args.pergunta).slice(0, 200), summary: text.slice(0, 8000), sources, agent_key: who, query: String(args.pergunta).slice(0, 1000) });
              return { data_da_pesquisa: today, resumo: text.slice(0, 6000), fontes: sources };
            }
            case "pesquisas_salvas": {
              step("Conferiu as pesquisas já feitas");
              let q = userDb.from("hq_research").select("topic, title, summary, sources, researched_at").eq("is_active", true).order("researched_at", { ascending: false }).limit(15);
              if (args.tema) q = q.eq("topic", args.tema);
              const { data } = await q;
              return (data ?? []).map((r: Row) => ({ ...r, summary: String(r.summary).slice(0, 800) }));
            }
            case "relatorios_marketing": {
              step("Leu os relatórios de marketing salvos");
              let q = userDb.from("hq_reports").select("kind, title, period_from, period_to, body, status, created_at").eq("status", "ok").order("created_at", { ascending: false }).limit(Math.min(6, Number(args.limite) || 3));
              if (args.tipo) q = q.eq("kind", args.tipo);
              const { data, error } = await q;
              if (error) return { erro: error.message };
              return (data ?? []).map((r: Row) => ({ ...r, body: String(r.body).slice(0, 3500) }));
            }
            case "saude_dos_clientes": {
              step("Conferiu a saúde dos clientes");
              const { data, error } = await userDb.rpc("hq_customer_health");
              return error ? { erro: error.message } : data;
            }
            case "uso_do_produto": {
              const de = String(args.de || addDays(today, -30)), ate = String(args.ate || today);
              step("Consultou o uso real do produto");
              const { data, error } = await userDb.rpc("hq_product_usage", { p_from: de, p_to: ate });
              return error ? { erro: error.message } : data;
            }
            case "backlog_produto": {
              step("Consultou o backlog do produto");
              let q = userDb.from("hq_product_backlog").select("id, title, problem, evidence, impact, reach, effort, confidence, score, status").order("score", { ascending: false }).limit(40);
              if (args.status) q = q.eq("status", args.status);
              const { data, error } = await q;
              return error ? { erro: error.message } : data ?? [];
            }
            case "salvar_item_backlog": {
              const clamp = (v: unknown) => Math.min(5, Math.max(1, Math.round(Number(v) || 3)));
              const { data, error } = await userDb.from("hq_product_backlog").insert({
                title: String(args.titulo).slice(0, 200), problem: String(args.problema || "").slice(0, 1500), evidence: String(args.evidencia || "").slice(0, 1500),
                impact: clamp(args.impacto), reach: clamp(args.alcance), effort: clamp(args.esforco),
                confidence: ["alta", "media", "baixa"].includes(args.confianca) ? args.confianca : "baixa", agent_key: who,
              }).select("id, score").single();
              step(`Registrou no backlog: ${String(args.titulo).slice(0, 60)}`);
              return error ? { erro: error.message } : { ok: true, id: data.id, pontuacao: data.score };
            }
            case "conteudo_salvo": {
              step("Consultou a biblioteca de conteúdo");
              let q = userDb.from("hq_content_items").select("id, kind, channel, title, hook, objective, hypothesis, campaign_ref, scheduled_for, status").order("created_at", { ascending: false }).limit(40);
              if (args.status) q = q.eq("status", args.status);
              if (args.tipo) q = q.eq("kind", args.tipo);
              const { data, error } = await q;
              return error ? { erro: error.message } : data ?? [];
            }
            case "salvar_conteudo": {
              const { data, error } = await userDb.from("hq_content_items").insert({
                kind: args.tipo, channel: args.canal ?? null, title: String(args.titulo).slice(0, 200), hook: args.gancho ?? null,
                body: String(args.texto || "").slice(0, 6000), cta: args.cta ?? null, audience: args.publico ?? null, objective: args.objetivo ?? null,
                hypothesis: args.hipotese ?? null, campaign_ref: args.campanha ?? null, scheduled_for: args.data_prevista || null,
                status: "rascunho", agent_key: who,
              }).select("id").single();
              step(`Salvou rascunho de conteúdo: ${String(args.titulo).slice(0, 60)}`);
              return error ? { erro: error.message } : { ok: true, id: data.id, status: "rascunho (o CEO aprova na central)" };
            }
            case "consultar_especialista": {
              const spec = (agents ?? []).find((a: Row) => a.key === args.agente);
              if (!spec) return { erro: "especialista indisponível" };
              step(`Consultou ${spec.name}`);
              const msgs: Row[] = [{ role: "system", content: sysFor(spec) }, { role: "user", content: `Pergunta encaminhada pelo CEO Copilot: ${String(args.pergunta).slice(0, 2000)}\nResponda em até 200 palavras, com números e premissas.` }];
              const tools = toolsFor(spec, false);
              for (let r = 0; r < 3; r++) {
                const msg = await callAI(msgs, tools, spec.key, "delegation", r === 2);
                if (!msg?.tool_calls?.length) return { especialista: spec.name, resposta: msg?.content || "" };
                msgs.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
                for (const c of msg.tool_calls) {
                  let a: Row = {}; try { a = JSON.parse(c.function.arguments || "{}"); } catch { a = {}; }
                  const out = await runTool(c.function.name, a, spec.key);
                  msgs.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out).slice(0, 12000) });
                }
              }
              return { especialista: spec.name, resposta: "" };
            }
          }
          return { erro: "ferramenta desconhecida" };
        };

        const messages: Row[] = [{ role: "system", content: sysFor(agent) }, ...history, { role: "user", content: question }];
        const tools = toolsFor(agent, agent.key === "ceo");
        let answer = "";
        for (let round = 0; round < 6; round++) {
          const msg = await callAI(messages, tools, agent.key, "chat", round === 5);
          if (!msg?.tool_calls?.length) { answer = msg?.content || ""; break; }
          messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
          for (const c of msg.tool_calls) {
            let a: Row = {}; try { a = JSON.parse(c.function.arguments || "{}"); } catch { a = {}; }
            const out = await runTool(c.function.name, a, agent.key);
            messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out).slice(0, 12000) });
          }
        }
        if (!answer) answer = "Não consegui fechar a resposta. Tente perguntar de outro jeito.";
        send({ t: "delta", text: answer });
        await userDb.from("hq_messages").insert({ conversation_id: conversationId, role: "assistant", agent_key: agent.key, content: answer, steps });
        await userDb.from("hq_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
        send({ t: "done", conversation_id: conversationId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Algo deu errado.";
        console.error("[hq-copilot]", msg);
        send({ t: "error", text: msg });
        send({ t: "done", conversation_id: conversationId });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { ...cors, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
});
