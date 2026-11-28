// FestCore — importa um contrato JÁ ASSINADO (PDF) para dentro do sistema:
// a IA lê o PDF e devolve os dados do cliente, da data e dos valores para a tela conferir.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FIELDS = {
  nome: { type: "string", description: "Nome completo do cliente/contratante" },
  cpf: { type: "string", description: "CPF do cliente (000.000.000-00)" },
  telefone: { type: "string", description: "Telefone do cliente" },
  endereco: { type: "string", description: "Endereço do cliente" },
  email: { type: "string", description: "E-mail do cliente" },
  dataEvento: { type: "string", description: "Data do evento YYYY-MM-DD" },
  valorTotal: { type: "number", description: "Valor total, sem R$" },
  percentualSinal: { type: "number", description: "Percentual do sinal" },
  valorSinal: { type: "number", description: "Valor do sinal, sem R$" },
  valorRestante: { type: "number", description: "Valor restante, sem R$" },
  tipoEvento: { type: "string", description: "Tipo do evento (ex.: Aniversário, Casamento, Confraternização)" },
  convidados: { type: "number", description: "Número de convidados" },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ success: false, error: "Faça login novamente." }, 401);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ success: false, error: "Faça login novamente." }, 401);

    const body = await req.json().catch(() => ({}));
    const pdfBase64 = typeof body.pdfBase64 === "string" ? body.pdfBase64.replace(/^data:[^,]+,/, "") : "";
    if (!pdfBase64) return json({ success: false, error: "Envie o PDF do contrato." }, 400);
    if (pdfBase64.length > 15 * 1024 * 1024) return json({ success: false, error: "PDF muito grande (máximo 10 MB)." }, 400);

    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ success: false, error: "A IA ainda não está configurada no FestCore." }, 503);

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini",
        temperature: 0,
        messages: [
          { role: "system", content: "Você extrai dados de contratos de locação de espaço para eventos no Brasil. Use só o que está escrito no contrato; campos não encontrados ficam vazios." },
          { role: "user", content: [
            { type: "file", file: { filename: "contrato.pdf", file_data: `data:application/pdf;base64,${pdfBase64}` } },
            { type: "text", text: "Extraia os dados deste contrato usando a função extract_contract_data." },
          ] },
        ],
        tools: [{ type: "function", function: { name: "extract_contract_data", description: "Dados do contrato", parameters: { type: "object", properties: FIELDS, required: ["nome", "dataEvento", "valorTotal"] } } }],
        tool_choice: { type: "function", function: { name: "extract_contract_data" } },
      }),
    });
    if (!res.ok) {
      console.error("openai", res.status, (await res.text()).slice(0, 500));
      if (res.status === 429) return json({ success: false, error: "Muitas leituras ao mesmo tempo. Tente de novo em alguns segundos." }, 429);
      return json({ success: false, error: "A IA não conseguiu ler esse PDF. Tente um PDF com texto (não foto)." }, 502);
    }
    const data = await res.json();
    const call = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!call) return json({ success: false, error: "Não encontramos os dados nesse PDF." }, 422);
    return json({ success: true, data: JSON.parse(call.function.arguments) });
  } catch (e) {
    console.error(e);
    return json({ success: false, error: "Não foi possível ler o contrato agora." }, 500);
  }
});
