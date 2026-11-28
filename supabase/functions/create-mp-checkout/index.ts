import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    const body = await req.json();
    const { contract_id, token, custom_amount, custom_description } = body;

    if (!contract_id || !token) {
      return new Response(JSON.stringify({ error: "contract_id e token são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch signature to get user_id
    const { data: sig, error: sigErr } = await supabase
      .from("contract_signatures")
      .select("user_id, client_name, total_value, deposit_percent, contract_id")
      .eq("token", token)
      .maybeSingle();

    if (sigErr || !sig) {
      return new Response(JSON.stringify({ error: "Contrato não encontrado" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch contract details
    const { data: contract, error: contractErr } = await supabase
      .from("contracts")
      .select("id, client_id, tenant_id, event_type, event_date, total_value, deposit_percent, deposit_value, status, mp_preference_id")
      .eq("id", contract_id)
      .maybeSingle();

    if (contractErr || !contract) {
      return new Response(JSON.stringify({ error: "Contrato não encontrado" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (contract.status === "cancelled" || contract.status === "expired") {
      return new Response(JSON.stringify({ error: "Contrato cancelado ou expirado" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Cartão no sinal só no plano Elite (ou no teste grátis)
    if (contract.tenant_id) {
      const { data: cardOk } = await supabase.rpc("tenant_has_feature", { p_tenant_id: contract.tenant_id, p_feature_id: "integration_mercadopago" });
      if (cardOk !== true) {
        return new Response(JSON.stringify({ error: "O pagamento no cartão não está disponível para este espaço. Use o Pix." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Conta Mercado Pago do espaço (conectada em Configurações → Recebimentos); contas antigas por usuário ainda valem
    let { data: mpSettings } = await supabase
      .from("mercado_pago_settings")
      .select("*")
      .eq("tenant_id", contract.tenant_id)
      .eq("is_active", true)
      .maybeSingle();
    if (!mpSettings) {
      ({ data: mpSettings } = await supabase
        .from("mercado_pago_settings")
        .select("*")
        .eq("user_id", sig.user_id)
        .eq("is_active", true)
        .maybeSingle());
    }

    // Renova o acesso quando está perto de vencer (contas conectadas pelo botão "Conectar")
    if (mpSettings?.refresh_token && mpSettings.expires_at && new Date(mpSettings.expires_at).getTime() < Date.now() + 7 * 86400000
        && Deno.env.get("MP_CLIENT_ID") && Deno.env.get("MP_CLIENT_SECRET")) {
      try {
        const r = await fetch("https://api.mercadopago.com/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ client_id: Deno.env.get("MP_CLIENT_ID"), client_secret: Deno.env.get("MP_CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: mpSettings.refresh_token }),
        });
        const tok = await r.json();
        if (r.ok && tok.access_token) {
          const upd = {
            access_token: tok.access_token, refresh_token: tok.refresh_token || mpSettings.refresh_token,
            expires_at: tok.expires_in ? new Date(Date.now() + Number(tok.expires_in) * 1000).toISOString() : null, updated_at: new Date().toISOString(),
          };
          await supabase.from("mercado_pago_settings").update(upd).eq("id", mpSettings.id);
          mpSettings = { ...mpSettings, ...upd };
        }
      } catch (e) { console.error("refresh MP token", e); }
    }

    if (!mpSettings || !mpSettings.access_token) {
      return new Response(JSON.stringify({ error: "O espaço ainda não ligou o pagamento com cartão." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch client name
    const { data: client } = await supabase
      .from("clients")
      .select("name, email, phone")
      .eq("id", contract.client_id)
      .maybeSingle();

    const { data: tenant } = await supabase
      .from("tenants")
      .select("name, slug")
      .eq("id", contract.tenant_id)
      .maybeSingle();

    const depositValue = Number(contract.deposit_value) || (Number(contract.total_value) * Number(contract.deposit_percent)) / 100;
    const checkoutAmount = custom_amount ? Number(custom_amount) : depositValue;
    const tenantName = tenant?.name || "Espaço";
    const checkoutTitle = custom_description || `Sinal - ${contract.event_type} - ${tenantName}`;

    // Build back_urls for payment result pages
    const siteUrl = "https://festcore.com.br";
    const backUrls: Record<string, string> = {
      success: mpSettings.success_url || `${siteUrl}/pagamento/sucesso`,
      failure: mpSettings.failure_url || `${siteUrl}/pagamento/falha`,
      pending: mpSettings.pending_url || `${siteUrl}/pagamento/pendente`,
    };

    // Cria o pagamento pela API de Orders (Checkout Pro). Se a conta recusar, usa a API antiga de preferências.
    const externalReference = contract.id;
    const amountStr = Number(checkoutAmount).toFixed(2);
    const notificationUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/mp-webhook`;
    const orderPayload: Record<string, any> = {
      type: "online",
      processing_mode: "manual",
      total_amount: amountStr,
      external_reference: externalReference,
      description: checkoutTitle.slice(0, 150),
      items: [{ title: checkoutTitle.slice(0, 150), unit_price: amountStr, quantity: 1 }],
      config: {
        notification_url: notificationUrl,
        online: { success_url: backUrls.success, failure_url: backUrls.failure, pending_url: backUrls.pending, auto_return: "approved" },
      },
    };
    if (client?.email) orderPayload.payer = { email: client.email };

    let checkoutUrl: string | null = null;
    let mpRefId: string | null = null;
    const orderRes = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        accept: "application/json",
        Authorization: `Bearer ${mpSettings.access_token}`,
        "X-Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify(orderPayload),
    });
    const orderData = await orderRes.json().catch(() => ({}));
    if (orderRes.ok && orderData?.checkout_url) {
      checkoutUrl = orderData.checkout_url;
      mpRefId = orderData.id;
    } else {
      console.error("MP Orders API error, usando preferências:", orderData?.message || orderData);
      const preferencePayload: Record<string, any> = {
        items: [{
          title: checkoutTitle,
          description: `Pagamento para ${client?.name || sig.client_name} - ${contract.event_type} em ${contract.event_date}`,
          quantity: 1, currency_id: "BRL", unit_price: Number(amountStr),
        }],
        external_reference: externalReference,
        notification_url: notificationUrl,
        auto_return: "approved",
        back_urls: backUrls,
      };
      if (client?.email) preferencePayload.payer = { email: client.email };
      const mpRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${mpSettings.access_token}` },
        body: JSON.stringify(preferencePayload),
      });
      const mpData = await mpRes.json();
      if (!mpRes.ok) {
        console.error("MP API error:", mpData);
        return new Response(JSON.stringify({ error: "Não foi possível abrir o pagamento com cartão agora. Tente de novo ou escolha outra forma." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      checkoutUrl = mpData.init_point;
      mpRefId = mpData.id;
    }

    // Guarda a referência (id da order, começa com ORD, ou da preferência antiga)
    await supabase.from("contracts").update({
      mp_preference_id: mpRefId,
      mp_external_reference: externalReference,
      payment_method_selected: "cartao",
      payment_choice: "pagar_agora",
    }).eq("id", contract.id);

    await supabase.from("mp_payment_logs").insert({
      user_id: sig.user_id,
      contract_id: contract.id,
      mp_payment_id: "",
      status: "checkout_created",
      amount: Number(amountStr),
      raw_payload: { ref: mpRefId, checkout_url: checkoutUrl },
    });

    return new Response(JSON.stringify({ preference_id: mpRefId, init_point: checkoutUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (e) {
    console.error("create-mp-checkout error:", e);
    return new Response(JSON.stringify({ error: "Erro interno ao criar checkout" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
