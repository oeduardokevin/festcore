// Extrato do banco por IA (plano Elite): lê um extrato em PDF, foto, OFX ou CSV e devolve
// as movimentações (entradas e saídas) já com categoria sugerida. Nada é gravado aqui: quem
// grava é a tela, depois que o dono do espaço confere a lista.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FEATURE = "ai_bank_statement";
const MAX_B64 = 14 * 1024 * 1024;
const MAX_TEXT = 160_000;

type Tx = { date: string; description: string; amount: number; kind: "income" | "expense"; category: string; skip: boolean; skip_reason: string | null };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Entre de novo para continuar." }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Entre de novo para continuar." }, 401);

    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Empresa: teste grátis valendo ou plano pago em dia com o recurso
    const { data: memberships } = await admin.from("tenant_members")
      .select("tenant_id, tenants(id, name, access_blocked, plan_status, trial_ends_at, plan_expires_at, plans(feature_ids))")
      .eq("user_id", user.id).eq("is_active", true);
    const wanted = typeof body.tenant_id === "string" ? body.tenant_id : null;
    const now = Date.now();
    const allowed = (memberships ?? []).filter((m: any) => !wanted || m.tenant_id === wanted).find((m: any) => {
      const t = m.tenants;
      if (!t || t.access_blocked) return false;
      const trial = t.plan_status === "trial" && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now;
      const graceEnd = t.plan_expires_at ? new Date(t.plan_expires_at).getTime() + 3 * 864e5 : null;
      const paid = ["active", "past_due"].includes(t.plan_status) && (graceEnd === null || graceEnd > now)
        && (t.plans?.feature_ids ?? []).includes(FEATURE);
      return trial || paid;
    }) as any;
    const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!allowed && !isAdmin) return json({ error: "O extrato do banco por IA está no plano Elite." }, 403);

    const DAILY = Number(Deno.env.get("AI_STATEMENT_DAILY_LIMIT") || 20);
    if (allowed) {
      const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true })
        .eq("tenant_id", allowed.tenant_id).eq("kind", "statement").gte("created_at", new Date(now - 864e5).toISOString());
      if ((count ?? 0) >= DAILY) return json({ error: `Limite de ${DAILY} extratos por dia atingido. Tente de novo amanhã.` }, 429);
    }

    const { file_base64, mime_type, file_name, text, income_categories, expense_categories } = body as Record<string, any>;
    const name = String(file_name || "extrato").slice(0, 120);
    const mime = String(mime_type || "");
    if (!file_base64 && !text) return json({ error: "Escolha o arquivo do extrato." }, 400);
    if (file_base64 && (typeof file_base64 !== "string" || file_base64.length > MAX_B64)) return json({ error: "Arquivo grande demais. Envie até 10 MB, ou um mês por vez." }, 400);

    const inc: string[] = Array.isArray(income_categories) ? income_categories.slice(0, 20).map(String) : ["Outros"];
    const exp: string[] = Array.isArray(expense_categories) ? expense_categories.slice(0, 30).map(String) : ["Outros"];
    const spaceName = allowed?.tenants?.name || "";

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) return json({ error: "A leitura por IA não está configurada." }, 500);

    const prompt = `Você lê extratos bancários brasileiros de um espaço de festas${spaceName ? ` chamado "${spaceName}"` : ""}.
Liste TODAS as movimentações do extrato (uma por linha do extrato), na ordem em que aparecem.

Para cada movimentação devolva:
- "date": data no formato AAAA-MM-DD (o extrato costuma vir em dd/mm; deduza o ano pelo cabeçalho ou período do extrato)
- "description": descrição curta e limpa, como aparece no extrato (sem espaços repetidos, sem códigos longos)
- "amount": valor POSITIVO em reais, número com ponto decimal (ex.: 1029.5)
- "kind": "income" para dinheiro que ENTROU (crédito, Pix recebido, depósito, TED recebida) ou "expense" para dinheiro que SAIU (débito, Pix enviado, pagamento, boleto, tarifa, compra no cartão de débito)
- "category": a categoria mais provável. Para "income" use exatamente uma destas: ${inc.join(", ")}. Para "expense" use exatamente uma destas: ${exp.join(", ")}. Na dúvida, "Outros".
- "skip": true quando a linha NÃO é receita nem despesa de verdade do espaço: saldo do dia, saldo anterior/final, aplicação ou resgate automático, rendimento de poupança/CDB, transferência entre contas do próprio titular, estorno que anula outra linha. Senão false.
- "skip_reason": motivo curto quando skip for true (ex.: "Saldo", "Aplicação automática", "Transferência entre contas próprias"); senão null.

Nunca invente linhas. Ignore cabeçalhos, rodapés e totais de página.
Responda só com JSON no formato {"period": "texto curto do período ou null", "bank": "nome do banco ou null", "transactions": [ ... ]}.
Se o arquivo não for um extrato bancário, responda {"error": "not_statement"}. Se não conseguir ler o conteúdo (imagem ilegível), responda {"error": "unreadable"}.`;

    const content: any[] = [{ type: "text", text: prompt }];
    if (text) {
      content.push({ type: "text", text: `Arquivo "${name}":\n\n${String(text).slice(0, MAX_TEXT)}` });
    } else if (mime === "application/pdf" || name.toLowerCase().endsWith(".pdf")) {
      content.push({ type: "file", file: { filename: name.endsWith(".pdf") ? name : `${name}.pdf`, file_data: `data:application/pdf;base64,${file_base64}` } });
    } else if (mime.startsWith("image/")) {
      content.push({ type: "image_url", image_url: { url: `data:${mime};base64,${file_base64}`, detail: "high" } });
    } else {
      return json({ error: "Formato não aceito. Envie PDF, foto, OFX ou CSV." }, 400);
    }

    const ai = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_STATEMENT_MODEL") || Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini",
        messages: [{ role: "user", content }],
        response_format: { type: "json_object" },
        temperature: 0,
      }),
    });
    if (!ai.ok) {
      console.error("openai", ai.status, (await ai.text()).slice(0, 600));
      if (ai.status === 429) return json({ error: "Muitas leituras agora. Tente de novo em alguns segundos." }, 429);
      return json({ error: "Não foi possível ler o extrato. Tente o PDF baixado do app do banco." }, 502);
    }
    const out = await ai.json();
    let parsed: any;
    try { parsed = JSON.parse(out.choices?.[0]?.message?.content || "{}"); } catch { parsed = {}; }
    if (parsed.error === "not_statement") return json({ error: "Esse arquivo não parece ser um extrato bancário." }, 422);
    if (parsed.error === "unreadable") return json({ error: "Não deu para ler o extrato. Envie o PDF do app do banco ou uma foto mais nítida." }, 422);

    const dateOk = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(`${d}T12:00:00`).getTime());
    const transactions: Tx[] = (Array.isArray(parsed.transactions) ? parsed.transactions : [])
      .map((t: any) => {
        const kind = t?.kind === "income" ? "income" : "expense";
        const cats = kind === "income" ? inc : exp;
        const amount = Math.round(Math.abs(Number(String(t?.amount ?? "").toString().replace(",", "."))) * 100) / 100;
        return {
          date: String(t?.date || ""),
          description: String(t?.description || "").replace(/\s+/g, " ").trim().slice(0, 140),
          amount,
          kind,
          category: cats.includes(t?.category) ? t.category : "Outros",
          skip: !!t?.skip,
          skip_reason: t?.skip ? String(t?.skip_reason || "").slice(0, 60) || null : null,
        } as Tx;
      })
      .filter((t: Tx) => dateOk(t.date) && t.amount > 0 && t.description.length > 0)
      .slice(0, 600);

    if (!transactions.length) return json({ error: "Não encontrei movimentações nesse extrato." }, 422);
    if (allowed) await admin.from("ai_usage").insert({ tenant_id: allowed.tenant_id, user_id: user.id, kind: "statement" });

    return json({ period: parsed.period ?? null, bank: parsed.bank ?? null, transactions });
  } catch (e) {
    console.error("parse-bank-statement", e);
    return json({ error: "Erro interno. Tente de novo." }, 500);
  }
});
