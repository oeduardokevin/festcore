// FestCore — monta o site público do espaço com IA.
// Lê os dados reais do espaço (nome, cidade, o que está incluso, valores, capacidade, dias de festa,
// descrição, regras) e até 4 fotos, e devolve textos e escolhas visuais para o editor aplicar.
// Nada é publicado aqui: o dono vê na prévia ao vivo e decide se publica.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const MODEL = Deno.env.get("OPENAI_SITE_MODEL") || "gpt-4o-mini";
const DAILY_LIMIT = Number(Deno.env.get("AI_SITE_DAILY_LIMIT") || 15);
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const TEMPLATES = ["celebracao", "jardim", "gala", "classico", "minimal", "infantil"];
const FONTS = ["moderna", "elegante", "natural", "divertida", "limpa"];
const DAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const brl = (v: unknown) => (typeof v === "number" && v > 0 ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Faça login novamente." }, 401);
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenant_id || "");
    const wish = String(body.wish || "").slice(0, 400);
    const logoColors: string[] = Array.isArray(body.logo_colors) ? body.logo_colors.filter((c: unknown) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c as string)).slice(0, 3) : [];

    const { data: member } = await admin.from("tenant_members").select("role").eq("tenant_id", tenantId).eq("user_id", user.id).eq("is_active", true).maybeSingle();
    if (!member) return json({ error: "Você não faz parte desta empresa." }, 403);
    const { data: t } = await admin.from("tenants").select("id, name, city, state, settings, logo_url, plan_status, trial_ends_at, plan_expires_at, access_blocked").eq("id", tenantId).single();
    if (!t) return json({ error: "Empresa não encontrada." }, 404);
    const now = Date.now();
    const trial = t.plan_status === "trial" && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now;
    const paid = ["active", "past_due"].includes(t.plan_status) && !(t.plan_expires_at && new Date(t.plan_expires_at).getTime() < now);
    if (t.access_blocked || (!trial && !paid)) return json({ error: "Ative um plano para usar a montagem com IA.", code: "plan" }, 403);

    if (!OPENAI_KEY) return json({ error: "A IA ainda não está configurada no FestCore.", code: "not_configured" }, 503);

    const since = new Date(now - 86400000).toISOString();
    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("kind", "site").gte("created_at", since);
    if ((count || 0) >= DAILY_LIMIT) return json({ error: `Você já usou as ${DAILY_LIMIT} montagens com IA de hoje. Amanhã libera de novo.`, code: "limit" }, 429);

    const s = (typeof t.settings === "string" ? JSON.parse(t.settings) : t.settings) || {};
    const ps = s.public_site || {};
    const photos: string[] = (Array.isArray(ps.gallery) ? ps.gallery : []).filter((g: any) => g?.type === "image" && typeof g.url === "string").map((g: any) => g.url).slice(0, 4);
    const facts = {
      nome: t.name,
      cidade: [t.city, t.state].filter(Boolean).join(" - ") || null,
      descricao_do_dono: s.description || null,
      slogan: s.slogan || null,
      instagram: s.instagram || null,
      capacidade_pessoas: ps.capacity || null,
      a_partir_de: brl(ps.price_from),
      valores_por_dia: Object.fromEntries(Object.entries(ps.day_prices || {}).map(([k, v]) => [k, brl(v)]).filter(([, v]) => v)),
      dias_de_festa: Array.isArray(ps.event_days) ? ps.event_days.map((d: number) => DAYS[d]).filter(Boolean) : null,
      horarios: ps.event_hours || null,
      duracao_horas: ps.duration_hours || null,
      o_que_esta_incluso: ps.amenities || [],
      regras_do_espaco: s.space_rules || null,
      cores_da_logo: logoColors,
      pedido_do_dono: wish || null,
    };

    const system = `Você monta o site de reservas de um espaço de festas brasileiro. Escreva em português do Brasil, tom acolhedor e direto, frases curtas.
REGRAS: use SOMENTE os fatos fornecidos e o que dá para ver nas fotos. Nunca invente números, avaliações, depoimentos, prêmios, anos de experiência, quantidade de festas, endereço ou itens que não estão nos fatos/fotos. Se faltar informação, escreva de forma genérica sem afirmar coisas específicas.
Responda só com JSON neste formato:
{"template": um de ${JSON.stringify(TEMPLATES)}, "font": um de ${JSON.stringify(FONTS)},
 "colors": {"primary": "#RRGGBB", "accent": "#RRGGBB", "bg": "#RRGGBB", "text": "#RRGGBB"},
 "hero": {"style": "cover"|"split"|"card", "title": até 60 caracteres, "subtitle": até 160, "cta": até 24},
 "about": 2 a 4 frases sobre o espaço,
 "highlights": 3 a 6 itens curtos (até 60 caracteres) do porquê escolher o espaço, baseados no que está incluso e nas fotos,
 "faq": 3 a 5 perguntas e respostas curtas que clientes fazem, respondidas só com os fatos (ex.: capacidade, dias, o que inclui, como reservar pelo site, visita),
 "photo_notes": 1 frase dizendo o que as fotos mostram}
Escolha o modelo pelo estilo do espaço (fotos e descrição). Se houver cores da logo, use a principal como "primary" e ajuste para dar contraste com texto branco; "bg" deve ser bem claro (ou escuro só no modelo gala). Prefira "cover" quando houver fotos boas.`;

    const content: any[] = [{ type: "text", text: `Fatos do espaço:\n${JSON.stringify(facts, null, 2)}` }];
    for (const url of photos) content.push({ type: "image_url", image_url: { url, detail: "low" } });

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, temperature: 0.7, response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content }],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error("[site-ai]", data?.error?.message);
      return json({ error: "A IA não respondeu agora. Tente de novo em instantes." }, 502);
    }
    let out: any = {};
    try { out = JSON.parse(data.choices?.[0]?.message?.content || "{}"); } catch { out = {}; }
    await admin.from("ai_usage").insert({ tenant_id: tenantId, user_id: user.id, kind: "site" });
    return json({ design: out, photos_read: photos.length, remaining: Math.max(0, DAILY_LIMIT - (count || 0) - 1) });
  } catch (e: any) {
    console.error("[site-ai]", e?.message || e);
    return json({ error: "Erro inesperado. Tente de novo." }, 500);
  }
});
