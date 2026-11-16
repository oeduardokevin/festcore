// FestCore — cobrança dos planos (Stripe)
// Ações:
//   setup    (admin da plataforma) cria/atualiza produtos, preços, portal e webhook na Stripe
//   checkout (dono da empresa)     abre o pagamento para assinar um plano (mensal/anual)
//   change   (dono da empresa)     troca de plano/ciclo de quem já assina (pelo portal da Stripe)
//   portal   (dono da empresa)     cartão, faturas e cancelamento
//   pix      (dono da empresa)     paga 1 mês (ou 1 ano) do plano com Pix, sem cartão e sem renovação automática
//   refund   (dono da empresa)     reembolso automático em até 7 dias do primeiro pagamento
//   status   (membro da empresa)   resumo da assinatura para a tela de planos
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Apresentação e páginas legais ficam em festcore.com.br; o sistema (retorno da Stripe) em app.festcore.com.br
const SITE_URL = "https://festcore.com.br";
const APP_URL = "https://app.festcore.com.br";
const STRIPE_VERSION = "2024-06-20";
const REFUND_DAYS = 7;

const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
];

// Garante que o webhook já existente também recebe os avisos do Pix (pagamento assíncrono)
async function ensureWebhookEvents() {
  const flag = `stripe_webhook_events_v2_${mode()}`;
  if (await getSetting(flag)) return;
  const webhookUrl = `${SUPABASE_URL}/functions/v1/stripe-webhook`;
  const list = await stripe("GET", "/webhook_endpoints", { limit: 100 });
  const existing = (list.data || []).find((w: any) => w.url === webhookUrl);
  if (!existing) return; // ainda não configurado: o "Configurar na Stripe" do admin cria com tudo
  await stripe("POST", `/webhook_endpoints/${existing.id}`, { enabled_events: WEBHOOK_EVENTS, disabled: false });
  await setSetting(flag, "1");
}

function encode(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item !== null && typeof item === "object") out.push(...encode(item as Record<string, unknown>, `${key}[${i}]`));
        else out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`);
      });
    } else if (typeof v === "object") {
      out.push(...encode(v as Record<string, unknown>, key));
    } else {
      out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  }
  return out;
}

async function stripe(method: string, path: string, params?: Record<string, unknown>, idem?: string) {
  const isGet = method === "GET" || method === "DELETE";
  const qs = params ? encode(params).join("&") : "";
  const res = await fetch(`https://api.stripe.com/v1${path}${isGet && qs ? `?${qs}` : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRIPE_KEY}`,
      "Stripe-Version": STRIPE_VERSION,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idem ? { "Idempotency-Key": idem } : {}),
    },
    body: isGet ? undefined : qs,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Stripe ${res.status}`) as Error & { code?: string; status?: number };
    err.code = data?.error?.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

async function getSetting(key: string) {
  const { data } = await admin.from("platform_settings").select("value").eq("key", key).maybeSingle();
  return (data as any)?.value as string | undefined;
}
async function setSetting(key: string, value: string) {
  await admin.from("platform_settings").upsert({ key, value, updated_at: new Date().toISOString() });
}

const mode = () => (STRIPE_KEY.startsWith("sk_live_") || STRIPE_KEY.startsWith("rk_live_") ? "live" : "test");

// ─────────── setup (admin) ───────────
async function setup() {
  const { data: plans } = await admin.from("plans").select("*").eq("is_active", true).gt("price_monthly", 0).order("sort_order"); // plano Grátis não vai para a Stripe
  const productEntries: { product: string; prices: string[] }[] = [];
  const result: Record<string, unknown>[] = [];

  for (const p of plans || []) {
    const productId = `festcore_${p.name}`;
    const productData = {
      name: `FestCore ${p.display_name}`,
      description: p.description || undefined,
      metadata: { festcore_plan: p.name },
    };
    try {
      await stripe("POST", `/products/${productId}`, productData);
    } catch (e: any) {
      if (e.status !== 404 && e.code !== "resource_missing") throw e;
      await stripe("POST", "/products", { id: productId, ...productData });
    }

    const ids: Record<string, string> = {};
    for (const cycle of ["monthly", "yearly"] as const) {
      const amount = Math.round(Number(cycle === "monthly" ? p.price_monthly : p.price_yearly) * 100);
      const lookup = `festcore_${p.name}_${cycle}`;
      const existing = await stripe("GET", "/prices", { lookup_keys: [lookup], active: true, limit: 1 });
      const found = existing.data?.[0];
      if (found && found.unit_amount === amount && found.currency === "brl" && found.product === productId) {
        ids[cycle] = found.id;
        continue;
      }
      const created = await stripe("POST", "/prices", {
        product: productId,
        currency: "brl",
        unit_amount: amount,
        recurring: { interval: cycle === "monthly" ? "month" : "year" },
        lookup_key: lookup,
        transfer_lookup_key: true,
        nickname: `${p.display_name} ${cycle === "monthly" ? "mensal" : "anual"}`,
        metadata: { festcore_plan: p.name, cycle },
      });
      if (found) await stripe("POST", `/prices/${found.id}`, { active: false });
      ids[cycle] = created.id;
    }
    await admin.from("plans").update({ stripe_price_id_monthly: ids.monthly, stripe_price_id_yearly: ids.yearly }).eq("id", p.id);
    productEntries.push({ product: productId, prices: [ids.monthly, ids.yearly] });
    result.push({ plan: p.name, ...ids });
  }

  // Portal do cliente: cartão, faturas, troca de plano (subir na hora; descer na renovação) e cancelamento
  const portalConfig = {
    business_profile: {
      headline: "FestCore — gerencie sua assinatura",
      privacy_policy_url: `${SITE_URL}/privacidade`,
      terms_of_service_url: `${SITE_URL}/termos`,
    },
    default_return_url: `${APP_URL}/`,
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "name", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "switched_service", "unused", "other"] },
      },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "always_invoice",
        products: productEntries,
        schedule_at_period_end: { conditions: [{ type: "decreasing_item_amount" }, { type: "shortening_interval" }] },
      },
    },
  };
  const portalKey = `stripe_portal_config_${mode()}`;
  const portalId = await getSetting(portalKey);
  let portal;
  if (portalId) {
    try { portal = await stripe("POST", `/billing_portal/configurations/${portalId}`, portalConfig); } catch { portal = null; }
  }
  if (!portal) portal = await stripe("POST", "/billing_portal/configurations", { ...portalConfig, default_return_url: `${APP_URL}/` });
  await setSetting(portalKey, portal.id);

  // Webhook: a Stripe avisa o FestCore quando alguém assina, paga, troca ou cancela
  const webhookUrl = `${SUPABASE_URL}/functions/v1/stripe-webhook`;
  const secretKey = `stripe_webhook_secret_${mode()}`;
  const list = await stripe("GET", "/webhook_endpoints", { limit: 100 });
  const existing = (list.data || []).find((w: any) => w.url === webhookUrl);
  const haveSecret = !!(await getSetting(secretKey));
  if (existing && haveSecret) {
    await stripe("POST", `/webhook_endpoints/${existing.id}`, { enabled_events: WEBHOOK_EVENTS, disabled: false });
  } else {
    if (existing) await stripe("DELETE", `/webhook_endpoints/${existing.id}`);
    const created = await stripe("POST", "/webhook_endpoints", {
      url: webhookUrl,
      enabled_events: WEBHOOK_EVENTS,
      description: "FestCore — assinaturas",
      api_version: STRIPE_VERSION,
    });
    await setSetting(secretKey, created.secret);
  }
  await setSetting("stripe_mode", mode());
  return { mode: mode(), plans: result, portal: portal.id, webhook: webhookUrl };
}

// Página da Stripe (redireciona) ou pagamento embutido no app (devolve client_secret)
function pageMode(embedded: boolean, successUrl: string, cancelUrl: string) {
  return embedded
    ? { ui_mode: "embedded", return_url: successUrl, redirect_on_completion: "if_required" }
    : { success_url: successUrl, cancel_url: cancelUrl };
}

// ─────────── helpers de empresa ───────────
async function loadContext(req: Request, tenantId: string | undefined, needOwner: boolean) {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) throw Object.assign(new Error("Faça login novamente."), { status: 401 });
  if (!tenantId) throw Object.assign(new Error("Empresa não informada."), { status: 400 });
  const { data: member } = await admin.from("tenant_members").select("role")
    .eq("tenant_id", tenantId).eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!member) throw Object.assign(new Error("Você não faz parte desta empresa."), { status: 403 });
  if (needOwner && !["owner", "admin"].includes((member as any).role)) {
    throw Object.assign(new Error("Só o dono da conta pode mexer na assinatura."), { status: 403 });
  }
  const { data: tenant } = await admin.from("tenants").select("*").eq("id", tenantId).single();
  return { user, tenant: tenant as any };
}

async function ensureCustomer(tenant: any, email: string) {
  if (tenant.stripe_customer_id) {
    try {
      const c = await stripe("GET", `/customers/${tenant.stripe_customer_id}`);
      if (!c.deleted) return tenant.stripe_customer_id as string;
    } catch { /* cliente apagado ou de outro modo (teste/real): cria de novo */ }
  }
  const c = await stripe("POST", "/customers", {
    name: tenant.name,
    email: tenant.email || email,
    preferred_locales: ["pt-BR"],
    metadata: { tenant_id: tenant.id, tenant_slug: tenant.slug },
  }, `cust-${tenant.id}-${mode()}`);
  await admin.from("tenants").update({ stripe_customer_id: c.id }).eq("id", tenant.id);
  return c.id as string;
}

async function priceFor(planName: string, cycle: string) {
  const { data: plan } = await admin.from("plans").select("*").eq("name", planName).eq("is_active", true).gt("price_monthly", 0).maybeSingle();
  if (!plan) throw Object.assign(new Error("Plano não encontrado."), { status: 400 });
  const price = cycle === "yearly" ? (plan as any).stripe_price_id_yearly : (plan as any).stripe_price_id_monthly;
  if (!price) throw Object.assign(new Error("A cobrança ainda está sendo configurada. Tente novamente em instantes."), { status: 503 });
  return { plan: plan as any, price: price as string };
}

const hasLiveSubscription = (t: any) =>
  !!t.stripe_subscription_id && ["active", "past_due"].includes(t.plan_status) &&
  (!t.plan_expires_at || new Date(t.plan_expires_at) > new Date());

// ─────────── handler ───────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (!STRIPE_KEY) return json({ error: "A cobrança ainda não foi configurada (falta a chave da Stripe).", code: "not_configured" }, 503);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string;

    if (action === "setup") {
      const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const { data: { user } } = await admin.auth.getUser(token);
      if (!user) return json({ error: "Faça login." }, 401);
      const { data: pa } = await admin.from("platform_admins").select("id").eq("user_id", user.id).maybeSingle();
      if (!pa) return json({ error: "Somente o administrador da plataforma." }, 403);
      return json(await setup());
    }

    const returnBase = (slug: string) => `${APP_URL}/${slug}/settings?tab=plan`;
    // embedded = o pagamento abre dentro do app (Embedded Checkout), sem sair do FestCore
    const embedded = body.embedded === true;

    if (action === "checkout") {
      const { user, tenant } = await loadContext(req, body.tenant_id, true);
      const cycle = body.cycle === "yearly" ? "yearly" : "monthly";
      const { plan, price } = await priceFor(String(body.plan || ""), cycle);

      // Quem já assina troca de plano pelo portal (cobra só a diferença)
      if (hasLiveSubscription(tenant)) {
        return json({ redirect: "change" });
      }

      const customer = await ensureCustomer(tenant, user.email || "");
      // Ainda no teste grátis: a primeira cobrança só acontece quando o teste acabar
      // Quem pagou com Pix e ainda tem dias pagos: o cartão só é cobrado quando eles acabarem
      const prepaid = tenant.billing_method === "pix" && ["active", "past_due"].includes(tenant.plan_status) && tenant.plan_expires_at
        ? Math.floor(new Date(tenant.plan_expires_at).getTime() / 1000) : 0;
      const trialEnd = prepaid || (tenant.plan_status === "trial" && tenant.trial_ends_at ? Math.floor(new Date(tenant.trial_ends_at).getTime() / 1000) : 0);
      const keepTrial = trialEnd > Math.floor(Date.now() / 1000) + 3600 * 2;

      // Pix Automático: o cliente autoriza no app do banco e o Pix é debitado sozinho a cada período.
      // Limite autorizado = valor do plano mais caro no mesmo ciclo (permite subir de plano sem nova autorização).
      const { data: allPlans } = await admin.from("plans").select("price_monthly, price_yearly").eq("is_active", true).gt("price_monthly", 0);
      const maxCents = Math.max(...(allPlans || []).map((p: any) => Math.round(Number(cycle === "yearly" ? p.price_yearly : p.price_monthly) * 100)), 0);
      const pixAuto = maxCents > 0
        ? { payment_method_options: { pix: { mandate_options: { amount: maxCents, amount_type: "maximum", payment_schedule: cycle === "yearly" ? "yearly" : "monthly" } } } }
        : {};
      const sessionParams = {
        mode: "subscription",
        customer,
        client_reference_id: tenant.id,
        line_items: [{ price, quantity: 1 }],
        locale: "pt-BR",
        allow_promotion_codes: true,
        billing_address_collection: "auto",
        customer_update: { name: "auto", address: "auto" },
        payment_method_collection: "always",
        ...pageMode(embedded, `${returnBase(tenant.slug)}&checkout=success&plan=${plan.name}`, `${returnBase(tenant.slug)}&checkout=cancel`),
        metadata: { tenant_id: tenant.id, plan: plan.name, cycle },
        subscription_data: {
          metadata: { tenant_id: tenant.id, plan: plan.name, cycle },
          ...(keepTrial ? { trial_end: trialEnd } : {}),
        },
        custom_text: {
          submit: { message: keepTrial
            ? (prepaid ? "A primeira cobrança só acontece quando acabarem os dias já pagos com Pix. Cancele quando quiser." : "Você só será cobrado quando o teste grátis terminar. Cancele quando quiser.")
            : "Reembolso integral em até 7 dias se não gostar. Cancele quando quiser." },
        },
      };
      let session;
      try {
        session = await stripe("POST", "/checkout/sessions", { ...sessionParams, ...pixAuto });
      } catch (e: any) {
        // Se a Stripe recusar o Pix Automático nesta conta, segue só com cartão
        if (!(pixAuto as any).payment_method_options) throw e;
        console.error("[stripe-billing] pix automático recusado:", e?.message);
        session = await stripe("POST", "/checkout/sessions", sessionParams);
      }
      return json(embedded ? { client_secret: session.client_secret } : { url: session.url });
    }

    if (action === "pix") {
      const { user, tenant } = await loadContext(req, body.tenant_id, true);
      const cycle = body.cycle === "yearly" ? "yearly" : "monthly";
      const { data: plan } = await admin.from("plans").select("*").eq("name", String(body.plan || "")).eq("is_active", true).gt("price_monthly", 0).maybeSingle();
      if (!plan) return json({ error: "Plano não encontrado." }, 400);
      if (hasLiveSubscription(tenant) && tenant.billing_method !== "pix") {
        return json({ error: "Você já tem uma assinatura automática (cartão ou Pix Automático). Para pagar mês a mês com Pix, cancele a renovação em \"Cartão, faturas e cancelamento\" e pague com Pix quando o período terminar." }, 400);
      }
      const amount = Math.round(Number(cycle === "yearly" ? (plan as any).price_yearly : (plan as any).price_monthly) * 100);
      if (!amount) return json({ error: "Valor do plano não configurado." }, 503);
      try { await ensureWebhookEvents(); } catch (e) { console.error("[stripe-billing] webhook events", (e as any)?.message); }
      const customer = await ensureCustomer(tenant, user.email || "");
      const label = cycle === "yearly" ? "1 ano" : "1 mês";
      const meta = { tenant_id: tenant.id, plan: (plan as any).name, cycle, kind: "pix_plan" };
      try {
        const session = await stripe("POST", "/checkout/sessions", {
          mode: "payment",
          customer,
          client_reference_id: tenant.id,
          payment_method_types: ["pix"],
          payment_method_options: { pix: { expires_after_seconds: 3600 } },
          line_items: [{
            quantity: 1,
            price_data: {
              currency: "brl",
              unit_amount: amount,
              product_data: { name: `FestCore ${(plan as any).display_name} — ${label}`, description: "Pagamento com Pix, sem renovação automática." },
            },
          }],
          locale: "pt-BR",
          ...pageMode(embedded, `${returnBase(tenant.slug)}&checkout=success&pix=1&plan=${(plan as any).name}`, `${returnBase(tenant.slug)}&checkout=cancel`),
          metadata: meta,
          payment_intent_data: { metadata: meta, description: `FestCore ${(plan as any).display_name} — ${label} (Pix)` },
          custom_text: { submit: { message: `Libera ${label} do plano ${(plan as any).display_name}. Avisamos antes de vencer para você pagar o próximo.` } },
        });
        return json(embedded ? { client_secret: session.client_secret } : { url: session.url });
      } catch (e: any) {
        if (/pix/i.test(e?.message || "") || e?.code === "payment_method_unactivated") {
          return json({ error: "O pagamento com Pix ainda está sendo ativado. Por enquanto, assine com cartão ou fale com o suporte.", code: "pix_unavailable" }, 503);
        }
        throw e;
      }
    }

    if (action === "change") {
      const { tenant } = await loadContext(req, body.tenant_id, true);
      if (!hasLiveSubscription(tenant)) return json({ error: "Você ainda não tem uma assinatura ativa." }, 400);
      const cycle = body.cycle === "yearly" ? "yearly" : "monthly";
      const { price } = await priceFor(String(body.plan || ""), cycle);
      const sub = await stripe("GET", `/subscriptions/${tenant.stripe_subscription_id}`);
      const item = sub.items?.data?.[0];
      if (item?.price?.id === price) return json({ error: "Esse já é o seu plano atual." }, 400);
      const configuration = await getSetting(`stripe_portal_config_${mode()}`);
      const session = await stripe("POST", "/billing_portal/sessions", {
        customer: tenant.stripe_customer_id,
        return_url: `${returnBase(tenant.slug)}&changed=1`,
        locale: "pt-BR",
        ...(configuration ? { configuration } : {}),
        flow_data: {
          type: "subscription_update_confirm",
          subscription_update_confirm: {
            subscription: sub.id,
            items: [{ id: item.id, price, quantity: 1 }],
          },
          after_completion: { type: "redirect", redirect: { return_url: `${returnBase(tenant.slug)}&changed=1` } },
        },
      });
      return json({ url: session.url });
    }

    if (action === "portal") {
      const { user, tenant } = await loadContext(req, body.tenant_id, true);
      const customer = await ensureCustomer(tenant, user.email || "");
      const configuration = await getSetting(`stripe_portal_config_${mode()}`);
      const session = await stripe("POST", "/billing_portal/sessions", {
        customer,
        return_url: returnBase(tenant.slug),
        locale: "pt-BR",
        ...(configuration ? { configuration } : {}),
      });
      return json({ url: session.url });
    }

    if (action === "status") {
      const { tenant } = await loadContext(req, body.tenant_id, false);
      const { data: refund } = await admin.from("billing_refunds").select("created_at, amount").eq("tenant_id", tenant.id).maybeSingle();
      const firstPaid = tenant.stripe_first_paid_at ? new Date(tenant.stripe_first_paid_at) : null;
      const refundDeadline = firstPaid ? new Date(firstPaid.getTime() + REFUND_DAYS * 86400000) : null;
      let sub: any = null;
      if (tenant.stripe_subscription_id) {
        try {
          sub = await stripe("GET", `/subscriptions/${tenant.stripe_subscription_id}`, { expand: ["default_payment_method"] });
        } catch { sub = null; }
      }
      const pm = sub?.default_payment_method?.card;
      const item = sub?.items?.data?.[0];
      return json({
        mode: mode(),
        subscription: sub ? {
          status: sub.status,
          cancel_at_period_end: sub.cancel_at_period_end,
          current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
          trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
          amount: item?.price?.unit_amount ? item.price.unit_amount / 100 : null,
          interval: item?.price?.recurring?.interval || null,
          card: pm ? { brand: pm.brand, last4: pm.last4 } : null,
        } : null,
        refund: refund || null,
        can_refund: !!firstPaid && !refund && !!refundDeadline && refundDeadline > new Date() && (!!tenant.stripe_subscription_id || !!tenant.stripe_first_payment_intent),
        refund_deadline: refundDeadline?.toISOString() || null,
      });
    }

    if (action === "refund") {
      const { user, tenant } = await loadContext(req, body.tenant_id, true);
      const { data: already } = await admin.from("billing_refunds").select("id").eq("tenant_id", tenant.id).maybeSingle();
      if (already) return json({ error: "O reembolso automático já foi usado por esta empresa." }, 400);
      const firstPaid = tenant.stripe_first_paid_at ? new Date(tenant.stripe_first_paid_at) : null;
      if (!firstPaid || (!tenant.stripe_first_invoice_id && !tenant.stripe_first_payment_intent)) return json({ error: "Ainda não há pagamento para reembolsar." }, 400);
      if (Date.now() - firstPaid.getTime() > REFUND_DAYS * 86400000) {
        return json({ error: "O prazo de 7 dias para reembolso automático já passou." }, 400);
      }
      const invoice = tenant.stripe_first_invoice_id ? await stripe("GET", `/invoices/${tenant.stripe_first_invoice_id}`) : null;
      const paymentIntent = invoice ? invoice.payment_intent : tenant.stripe_first_payment_intent;
      const charge = invoice?.charge;
      if (!paymentIntent && !charge) return json({ error: "Pagamento não encontrado na Stripe." }, 400);
      const refund = await stripe("POST", "/refunds", {
        ...(paymentIntent ? { payment_intent: paymentIntent } : { charge }),
        reason: "requested_by_customer",
        metadata: { tenant_id: tenant.id, motivo: String(body.reason || "").slice(0, 400) },
      }, `refund-${tenant.id}`);
      if (tenant.stripe_subscription_id) {
        try { await stripe("DELETE", `/subscriptions/${tenant.stripe_subscription_id}`, { prorate: false }); } catch { /* já cancelada */ }
      }
      await admin.from("billing_refunds").insert({
        tenant_id: tenant.id,
        requested_by: user.id,
        stripe_refund_id: refund.id,
        stripe_subscription_id: tenant.stripe_subscription_id,
        amount: (refund.amount || 0) / 100,
        reason: String(body.reason || "").slice(0, 400) || null,
      });
      await admin.from("tenants").update({
        plan_status: "canceled",
        plan_expires_at: new Date().toISOString(),
      }).eq("id", tenant.id);
      return json({ ok: true, amount: (refund.amount || 0) / 100 });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (e: any) {
    console.error("[stripe-billing]", e?.message || e);
    return json({ error: e?.message || "Erro inesperado." }, e?.status && e.status < 500 ? e.status : 500);
  }
});
