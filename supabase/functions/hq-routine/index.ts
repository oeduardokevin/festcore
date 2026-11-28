// Rotinas de marketing (Etapa 3D-2): relatório diário, semanal e mensal.
// * Números: saem do banco (hq_routine_snapshot) e são escritos sem IA (report.ts).
// * IA: só a análise, com limite diário de gasto (o mesmo dos agentes) e custo registrado em hq_ai_usage (purpose "report").
// * Não executa nada na Meta. Cron: POST {kind} com o cabeçalho x-hq-cron = platform_settings.hq_cron_secret.
// * Manual: administrador logado (botão "Gerar agora").
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildNumbers, buildPrompt, hasData, KINDS, MAX_TOKENS, periodsFor, type Kind, type Row } from "./report.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-hq-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const PRICES: Record<string, [number, number]> = { "gpt-4o-mini": [0.15, 0.6], "gpt-4.1-mini": [0.4, 1.6], "gpt-4.1-nano": [0.1, 0.4], "gpt-4o": [2.5, 10], "gpt-4.1": [2, 8] };
const price = (model: string): [number, number] => PRICES[model] ?? [Number(Deno.env.get("HQ_AI_PRICE_IN") || 1), Number(Deno.env.get("HQ_AI_PRICE_OUT") || 4)];
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let body: Row = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const kind = String(body.kind || "") as Kind;
  if (!KINDS.includes(kind)) return json({ error: "Tipo de rotina inválido." }, 400);

  // ── Quem chama ──
  const cronHeader = req.headers.get("x-hq-cron");
  let source: "cron" | "manual" = "manual";
  if (cronHeader) {
    const { data: sec } = await admin.from("platform_settings").select("value").eq("key", "hq_cron_secret").maybeSingle();
    if (!sec?.value || sec.value !== cronHeader) return json({ error: "Não autorizado" }, 401);
    source = "cron";
    const { data: st } = await admin.from("hq_settings").select("value").eq("key", "marketing_routines").maybeSingle();
    if (st?.value && st.value[kind] === false) return json({ ok: true, skipped: "Rotina desligada nas configurações." });
  } else {
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userDb.auth.getUser();
    if (!user) return json({ error: "Entre novamente." }, 401);
    const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!isAdmin) return json({ error: "Acesso restrito à administração do FestCore." }, 403);
    const since = new Date(Date.now() - 120000).toISOString();
    const { data: recent } = await admin.from("hq_reports").select("id").eq("kind", kind).eq("source", "manual").gte("created_at", since).limit(1);
    if (recent?.length) return json({ error: "Já foi gerado há pouco. Aguarde 2 minutos para gerar de novo." }, 429);
  }

  const { data: acc } = await admin.from("hq_ad_accounts").select("id").eq("is_active", true).limit(1);
  if (!acc?.length) return json({ ok: true, skipped: "Nenhuma conta de anúncios conectada." });

  const per = periodsFor(kind, todayIso());
  if (source === "cron") {
    const { data: dup } = await admin.from("hq_reports").select("id").eq("kind", kind).eq("period_from", per.from).eq("period_to", per.to).eq("source", "cron").maybeSingle();
    if (dup) return json({ ok: true, duplicate: true });
  }
  const base = { kind, period_from: per.from, period_to: per.to, title: per.title, source };
  const save = async (row: Row) => {
    const { data, error } = await admin.from("hq_reports").insert({ ...base, ...row }).select("id").single();
    if (error) { console.error("[hq-routine] salvar", error.message); return null; }
    return data.id as string;
  };

  // ── Números (sem IA) ──
  const { data: snap, error: snapErr } = await admin.rpc("hq_routine_snapshot", { p_from: per.from, p_to: per.to, p_pfrom: per.pfrom, p_pto: per.pto });
  if (snapErr || !snap) {
    console.error("[hq-routine] snapshot", snapErr?.message);
    await save({ status: "error", reason: "Não consegui ler os números de marketing agora.", body: "" });
    return json({ error: "Não consegui ler os números de marketing agora." }, 500);
  }
  if (!hasData(snap as Row)) {
    const id = await save({ status: "skipped", reason: "Sem gasto e sem visitas no período; nenhuma IA foi usada.", body: "" });
    return json({ ok: true, skipped: "Sem dados no período.", id });
  }
  const numbers = buildNumbers(kind, snap as Row);

  // ── Análise da IA (com limite diário) ──
  let analysis = "", reason: string | null = null, model: string | null = null, tin = 0, tout = 0, cost = 0;
  const agentKey = kind === "monthly" ? "cmo" : "traffic";
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  const { data: sets } = await admin.from("hq_settings").select("key, value").in("key", ["ai_daily_budget_usd", "ai_model"]);
  const st = Object.fromEntries((sets ?? []).map((r: Row) => [r.key, r.value]));
  const budget = Number(st.ai_daily_budget_usd?.amount ?? 2);
  const { data: spentRows } = await admin.from("hq_ai_usage").select("cost_usd").gte("created_at", new Date(Date.now() - 864e5).toISOString());
  const spent = (spentRows ?? []).reduce((s: number, r: Row) => s + Number(r.cost_usd || 0), 0);
  if (!apiKey) reason = "A IA ainda não foi ativada (falta OPENAI_API_KEY); só os números foram salvos.";
  else if (budget > 0 && spent >= budget) reason = `Limite diário de IA atingido (US$ ${spent.toFixed(2)} de US$ ${budget.toFixed(2)}); só os números foram salvos.`;
  else {
    model = String(st.ai_model?.model || Deno.env.get("HQ_AI_MODEL") || "gpt-4o-mini");
    try {
      const { system, user } = buildPrompt(kind, snap as Row);
      const baseUrl = (Deno.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, temperature: 0.2, max_tokens: MAX_TOKENS[kind], messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      });
      if (!res.ok) throw new Error(`IA ${res.status}`);
      const j = await res.json();
      analysis = String(j.choices?.[0]?.message?.content || "").trim();
      tin = Number(j.usage?.prompt_tokens || 0); tout = Number(j.usage?.completion_tokens || 0);
      const [pin, pout] = price(model);
      cost = (tin * pin + tout * pout) / 1e6;
      await admin.from("hq_ai_usage").insert({ agent_key: agentKey, model, input_tokens: tin, output_tokens: tout, cost_usd: cost, purpose: "report" });
    } catch (e) {
      console.error("[hq-routine] IA", e instanceof Error ? e.message : e);
      reason = "A IA não respondeu agora; só os números foram salvos.";
    }
  }
  const text = `${numbers}\n\n${analysis || "_Análise da IA não gerada nesta rotina._"}`;
  const id = await save({ status: "ok", reason, body: text, data: { periodo: (snap as Row).periodo }, agent_key: agentKey, model, input_tokens: tin, output_tokens: tout, cost_usd: cost });
  return json({ ok: true, id, cost_usd: cost, analysis: !!analysis, reason });
});
