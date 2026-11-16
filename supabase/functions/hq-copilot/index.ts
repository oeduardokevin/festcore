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
    description: "Indicadores reais do FestCore num período (MRR, ARR, receita recebida, clientes, novos, cancelados, churn, CAC, LTV, custos, margem, caixa, série mensal). Campos nulos têm o motivo em 'missing'.",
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
- Integrações ainda não conectadas (Meta Ads, Google Ads, GA4, Search Console, geração de imagem/vídeo): não prometa resultado delas; diga que dependem de conexão.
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
                obs: "Demonstrações e leads qualificados entram com o funil comercial (Etapa 2). Se alguma taxa for hipótese, apresente como cenário.",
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
            case "pedir_aprovacao": {
              const { error } = await userDb.from("hq_action_requests").insert({
                agent_key: who, action_type: SENSITIVE.includes(args.tipo) ? args.tipo : "other", title: String(args.titulo).slice(0, 200),
                details: String(args.detalhes || "").slice(0, 4000), estimated_cost: args.custo_estimado ?? null, conversation_id: conversationId,
              });
              step(`Pediu sua aprovação: ${String(args.titulo).slice(0, 60)}`);
              return error ? { erro: error.message } : { ok: true, status: "aguardando aprovação do CEO" };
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
        for (let round = 0; round < 5; round++) {
          const msg = await callAI(messages, tools, agent.key, "chat", round === 4);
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
