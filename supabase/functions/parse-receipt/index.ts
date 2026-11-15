import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function requireUser(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const user = await requireUser(req);
    if (!user) {
      return json({ error: "Unauthorized" }, 401);
    }

    const body = await req.json();
    const { image_base64, mime_type } = body;

    // Empresa do usuário: precisa estar ativa (teste grátis ou plano pago com o recurso) e dentro do limite diário
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: memberships } = await admin.from("tenant_members")
      .select("tenant_id, tenants(id, access_blocked, plan_status, trial_ends_at, plan_expires_at, plans(feature_ids))")
      .eq("user_id", user.id).eq("is_active", true);
    const wanted = typeof body.tenant_id === "string" ? body.tenant_id : null;
    const list = (memberships ?? []).filter((m: any) => !wanted || m.tenant_id === wanted);
    const now = Date.now();
    const allowed = list.find((m: any) => {
      const t = m.tenants;
      if (!t || t.access_blocked) return false;
      const trial = t.plan_status === "trial" && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now;
      const paid = ["active", "past_due"].includes(t.plan_status) && !(t.plan_expires_at && new Date(t.plan_expires_at).getTime() < now)
        && (t.plans?.feature_ids ?? []).includes("ai_receipts");
      return trial || paid;
    });
    // Administrador da plataforma pode testar (sem contar no limite das empresas)
    const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!allowed && !isAdmin) return json({ error: "Seu plano não inclui a leitura de comprovantes por IA." }, 403);

    const DAILY_LIMIT = Number(Deno.env.get("AI_RECEIPTS_DAILY_LIMIT") || 100);
    const since = new Date(now - 24 * 3600 * 1000).toISOString();
    const { count } = allowed
      ? await admin.from("ai_usage").select("id", { count: "exact", head: true })
          .eq("tenant_id", allowed.tenant_id).eq("kind", "receipt").gte("created_at", since)
      : { count: 0 };
    if ((count ?? 0) >= DAILY_LIMIT) {
      return json({ error: `Limite de ${DAILY_LIMIT} leituras por dia atingido. Tente de novo amanhã ou lance à mão.` }, 429);
    }

    if (!image_base64) {
      return json({ error: "Imagem obrigatória" }, 400);
    }

    if (typeof image_base64 !== "string" || image_base64.length > 10 * 1024 * 1024) {
      return json({ error: "Imagem inválida ou muito grande" }, 400);
    }

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return json({ error: "API key não configurada" }, 500);
    }

    const prompt = `Analise esta imagem de comprovante de pagamento bancário (pode ser PIX, transferência, depósito, etc.) e extraia os seguintes dados:

- "amount": valor da transação (número positivo, sem R$)
- "date": data da transação no formato YYYY-MM-DD
- "time": hora da transação (HH:MM) se disponível, senão null
- "payer_name": nome do pagador/remetente se disponível
- "receiver_name": nome do recebedor/destinatário se disponível
- "bank": nome do banco/instituição (ex: Inter, Nubank, Itaú, etc.) se identificável
- "transaction_type": tipo de transação (pix, transferencia, deposito, boleto, outro)
- "description": descrição ou observação se houver
- "transaction_id": ID/código da transação se visível

Retorne APENAS um JSON com esses campos. Se não conseguir identificar algum campo, use null.
Se a imagem não for um comprovante de pagamento, retorne: {"error": "not_receipt"}`;

    const mediaType = mime_type || "image/jpeg";

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mediaType};base64,${image_base64}`,
                },
              },
            ],
          },
        ],
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("AI API error:", response.status, errText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Muitas requisições. Tente novamente." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "Erro ao processar imagem" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = await response.json();
    const content = result.choices?.[0]?.message?.content || "{}";

    let jsonStr = content.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error("Failed to parse AI response:", jsonStr);
      return new Response(JSON.stringify({ error: "Não foi possível ler o comprovante. Tente uma imagem mais nítida." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (parsed?.error === "not_receipt") {
      return new Response(JSON.stringify({ error: "A imagem não parece ser um comprovante de pagamento." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (allowed) await admin.from("ai_usage").insert({ tenant_id: allowed.tenant_id, user_id: user.id, kind: "receipt" });

    return new Response(JSON.stringify({ receipt: parsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
