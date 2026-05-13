import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const requireUser = async (req: Request) => {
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
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const user = await requireUser(req);
    if (!user) {
      return json({ success: false, error: "Unauthorized" }, 401);
    }

    let pdfBase64 = "";
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (file instanceof File) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        pdfBase64 = btoa(binary);
      }
    } else {
      const body = await req.json();
      pdfBase64 = body.pdfBase64;
    }

    if (!pdfBase64) {
      return json({ success: false, error: "PDF base64 is required" }, 400);
    }

    if (typeof pdfBase64 !== "string" || pdfBase64.length > 15 * 1024 * 1024) {
      return json({ success: false, error: "PDF inválido ou muito grande" }, 400);
    }

    const openaiApiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiApiKey) {
      return json({ success: false, error: "AI not configured" }, 500);
    }

    const systemPrompt = `Você é um assistente especializado em extrair dados de contratos de locação de espaço para eventos (festas, casamentos, confraternizações).

Extraia os seguintes dados do contrato PDF fornecido. Retorne APENAS os dados encontrados. Se um campo não for encontrado, use null.

Os campos a extrair são:
- nome: Nome completo do cliente/contratante
- cpf: CPF do cliente (formato: 000.000.000-00)
- telefone: Telefone do cliente
- endereco: Endereço do cliente
- email: E-mail do cliente
- dataEvento: Data do evento (formato: YYYY-MM-DD)
- valorTotal: Valor total do contrato (número, sem R$)
- percentualSinal: Percentual do sinal/entrada (número)
- valorSinal: Valor do sinal/entrada (número, sem R$)
- valorRestante: Valor restante (número, sem R$)
- tipoEvento: Tipo do evento (Aniversário 15 anos, Aniversário Adulto, Aniversário Infantil, Casamento, Chá de bebê, Chá de fraldas, Chá de panela, Chá de revelação, Confraternização, Evento Corporativo, Recepção de casamento)
- convidados: Número de convidados`;

    const response = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Extraia os dados deste contrato PDF. Retorne os dados usando a função extract_contract_data.",
                },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:application/pdf;base64,${pdfBase64}`,
                  },
                },
              ],
            },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "extract_contract_data",
                description: "Extrai dados estruturados do contrato",
                parameters: {
                  type: "object",
                  properties: {
                    nome: { type: "string", description: "Nome do cliente" },
                    cpf: { type: "string", description: "CPF do cliente" },
                    telefone: { type: "string", description: "Telefone" },
                    endereco: { type: "string", description: "Endereço" },
                    email: { type: "string", description: "E-mail" },
                    dataEvento: { type: "string", description: "Data do evento YYYY-MM-DD" },
                    valorTotal: { type: "number", description: "Valor total" },
                    percentualSinal: { type: "number", description: "Percentual do sinal" },
                    valorSinal: { type: "number", description: "Valor do sinal" },
                    valorRestante: { type: "number", description: "Valor restante" },
                    tipoEvento: { type: "string", description: "Tipo do evento" },
                    convidados: { type: "number", description: "Número de convidados" },
                  },
                  required: ["nome", "dataEvento", "valorTotal"],
                  additionalProperties: false,
                },
              },
            },
          ],
          tool_choice: {
            type: "function",
            function: { name: "extract_contract_data" },
          },
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return json({ success: false, error: "Limite de requisições excedido. Tente novamente em alguns segundos." }, 429);
      }
      if (response.status === 402) {
        return json({ success: false, error: "Créditos insuficientes para processamento de IA." }, 402);
      }
      const text = await response.text();
      console.error("AI error:", response.status, text);
      return json({ success: false, error: "Erro ao processar PDF com IA" }, 500);
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall) {
      return json({ success: false, error: "IA não conseguiu extrair dados do PDF" }, 422);
    }

    const extracted = JSON.parse(toolCall.function.arguments);

    return json({ success: true, data: extracted });
  } catch (error) {
    console.error("Error:", error);
    return json({
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    }, 500);
  }
});
