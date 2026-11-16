// FestCore — lê o contrato do espaço com IA.
// Entrada: PDF do contrato (base64) OU o texto do modelo atual.
// Saída: o modelo pronto (com os campos {{...}} no lugar dos dados do cliente),
// os destaques "como funciona o espaço", as regras para o cliente marcar "Li e concordo"
// e as informações importantes. Nada é salvo aqui: o dono confere e salva na tela.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const MODEL = Deno.env.get("OPENAI_CONTRACT_MODEL") || Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini";
const DAILY_LIMIT = Number(Deno.env.get("AI_CONTRACT_DAILY_LIMIT") || 10);
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const ICONS = ["users", "clock", "sparkles", "volume", "car", "paw", "cigarette", "palette", "calendar", "shield", "music", "baby", "utensils", "flame", "info"];

const SYSTEM = `Você ajuda espaços de festas brasileiros a organizar o contrato de locação. Leia o contrato enviado e responda SOMENTE com JSON:
{
 "template": o texto completo do contrato, fiel ao original, trocando os dados que mudam a cada cliente por estes campos (use só os que existirem no texto):
   {{client_name}} {{client_cpf}} {{client_address}} {{client_phone}} {{client_email}} {{event_date}} {{event_date_clause}} {{event_time}} {{event_type}} {{guest_count}}
   {{total_value}} {{deposit_percent}} {{deposit_value}} {{remaining_percent}} {{remaining_value}} {{signature_date}} {{city_state}}
   e os dados do espaço por {{tenant_name}} (nome do espaço/locador). Mantenha cláusulas, numeração e quebras de linha. Não resuma. Se o texto não for um contrato, devolva "".
 "highlights": até 3 avisos curtos que o cliente precisa ver antes de tudo (o que mais gera problema), cada um {"title": até 50 caracteres, "description": até 220, "tone": "info" ou "warning"} — use "warning" para proibições/multas;
 "rules": de 4 a 12 regras de uso do espaço tiradas do contrato, cada uma {"title": até 40 caracteres, "description": até 320, em linguagem simples e direta, mantendo valores, prazos e multas exatamente como estão no contrato, "icon": um de ${JSON.stringify(ICONS)}};
 "notes": de 2 a 5 frases curtas de "informações importantes" (sinal, cancelamento, danos, taxas), com os números exatos do contrato.
REGRAS: use só o que está escrito no contrato; nunca invente valores, prazos, multas ou regras. Não inclua nomes, CPF, endereço ou telefone de clientes nas regras, avisos ou informações. Português do Brasil.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Faça login novamente." }, 401);
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenant_id || "");
    const pdf = typeof body.pdf_base64 === "string" ? body.pdf_base64.replace(/^data:[^,]+,/, "") : "";
    const text = typeof body.text === "string" ? body.text.slice(0, 60000) : "";
    if (!pdf && text.trim().length < 80) return json({ error: "Envie o PDF do contrato ou escreva o modelo primeiro." }, 400);
    if (pdf.length > 14 * 1024 * 1024) return json({ error: "O PDF é muito grande (máximo 10 MB)." }, 400);

    const { data: member } = await admin.from("tenant_members").select("role").eq("tenant_id", tenantId).eq("user_id", user.id).eq("is_active", true).maybeSingle();
    if (!member) return json({ error: "Você não faz parte desta empresa." }, 403);
    const { data: t } = await admin.from("tenants").select("id, plan_status, trial_ends_at, plan_expires_at, access_blocked").eq("id", tenantId).single();
    if (!t) return json({ error: "Empresa não encontrada." }, 404);
    const now = Date.now();
    const trial = t.plan_status === "trial" && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now;
    const paid = ["active", "past_due"].includes(t.plan_status) && !(t.plan_expires_at && new Date(t.plan_expires_at).getTime() < now);
    if (t.access_blocked || (!trial && !paid)) return json({ error: "Ative um plano para usar a leitura com IA.", code: "plan" }, 403);
    if (!OPENAI_KEY) return json({ error: "A IA ainda não está configurada no FestCore.", code: "not_configured" }, 503);

    const since = new Date(now - 86400000).toISOString();
    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("kind", "contract").gte("created_at", since);
    if ((count || 0) >= DAILY_LIMIT) return json({ error: `Você já usou as ${DAILY_LIMIT} leituras de contrato de hoje. Amanhã libera de novo.`, code: "limit" }, 429);

    const userContent: unknown[] = pdf
      ? [
          { type: "file", file: { filename: "contrato.pdf", file_data: `data:application/pdf;base64,${pdf}` } },
          { type: "text", text: "Este é o contrato do espaço. Organize conforme as instruções." },
        ]
      : [{ type: "text", text: `Este é o modelo de contrato do espaço:\n\n${text}` }];

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, temperature: 0.2, response_format: { type: "json_object" }, max_tokens: 12000,
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: userContent }],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("openai", res.status, JSON.stringify(data).slice(0, 500));
      return json({ error: "A IA não conseguiu ler esse arquivo. Tente um PDF com texto (não foto) ou cole o texto no modelo." }, 502);
    }
    let out: any = {};
    try { out = JSON.parse(data.choices?.[0]?.message?.content || "{}"); } catch { out = {}; }
    await admin.from("ai_usage").insert({ tenant_id: tenantId, user_id: user.id, kind: "contract" });

    const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const rules = (Array.isArray(out.rules) ? out.rules : []).slice(0, 12)
      .map((r: any, i: number) => ({ id: `rule-${Date.now()}-${i}`, title: str(r?.title, 60), description: str(r?.description, 500), icon: ICONS.includes(r?.icon) ? r.icon : undefined }))
      .filter((r: any) => r.title && r.description);
    const highlights = (Array.isArray(out.highlights) ? out.highlights : []).slice(0, 3)
      .map((h: any, i: number) => ({ id: `hl-${Date.now()}-${i}`, title: str(h?.title, 70), description: str(h?.description, 320), tone: h?.tone === "warning" ? "warning" : "info" }))
      .filter((h: any) => h.title && h.description);
    const notes = (Array.isArray(out.notes) ? out.notes : []).map((n: unknown) => str(n, 220)).filter(Boolean).slice(0, 5);
    const template = pdf ? str(out.template, 60000) : "";

    if (!rules.length && !template) return json({ error: "Não encontramos regras nesse arquivo. Confira se é o contrato do espaço." }, 422);
    return json({ ok: true, template, rules, highlights, notes });
  } catch (e) {
    console.error(e);
    return json({ error: "Não foi possível ler o contrato agora." }, 500);
  }
});
