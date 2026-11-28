// FestCore — avisos da Stripe (assinou, pagou, trocou, falhou, cancelou).
// Atualiza o plano da empresa no banco. Assinatura do aviso conferida com o segredo do webhook.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const STRIPE_VERSION = "2024-06-20";
const PAST_DUE_GRACE_DAYS = 7;

async function stripeGet(path: string) {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, "Stripe-Version": STRIPE_VERSION },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Stripe ${res.status}`);
  return data;
}

function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function verify(payload: string, header: string | null, secrets: string[]) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=") as [string, string]).filter((p) => p.length === 2));
  const t = parts["t"];
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false; // aviso muito antigo
  for (const secret of secrets) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`)));
    if (sigs.some((s) => safeEqual(s, mac))) return true;
  }
  return false;
}

async function tenantFor(customer?: string | null, metaTenant?: string | null) {
  if (metaTenant) {
    const { data } = await admin.from("tenants").select("*").eq("id", metaTenant).maybeSingle();
    if (data) return data as any;
  }
  if (customer) {
    const { data } = await admin.from("tenants").select("*").eq("stripe_customer_id", customer).maybeSingle();
    if (data) return data as any;
  }
  return null;
}

async function applySubscription(sub: any, tenantHint?: any) {
  const tenant = tenantHint || await tenantFor(sub.customer, sub.metadata?.tenant_id);
  if (!tenant) return null;
  // Assinatura antiga do cartão encerrando depois que a empresa passou a pagar com Pix: não mexe no plano
  if (["canceled", "unpaid", "incomplete_expired"].includes(sub.status) && tenant.billing_method === "pix" &&
      tenant.plan_expires_at && new Date(tenant.plan_expires_at) > new Date()) return tenant;
  const priceId = sub.items?.data?.[0]?.price?.id;
  const { data: plan } = await admin.from("plans").select("id, name")
    .or(`stripe_price_id_monthly.eq.${priceId},stripe_price_id_yearly.eq.${priceId}`).maybeSingle();
  const interval = sub.items?.data?.[0]?.price?.recurring?.interval;
  const periodEnd = sub.current_period_end ? new Date(sub.current_period_end * 1000) : null;

  let status = tenant.plan_status;
  let expires: Date | null = periodEnd;
  switch (sub.status) {
    case "active":
    case "trialing":
      status = "active";
      break;
    case "past_due":
      status = "past_due";
      if (periodEnd) expires = new Date(periodEnd.getTime() + PAST_DUE_GRACE_DAYS * 86400000);
      break;
    case "canceled":
    case "unpaid":
    case "incomplete_expired":
      status = "canceled";
      expires = sub.ended_at ? new Date(sub.ended_at * 1000) : new Date();
      break;
    default:
      return tenant; // incompleta: espera o pagamento
  }

  // Assinatura automática: no cartão ('card') ou no Pix Automático ('pix_auto', o banco debita sozinho)
  let method = "card";
  const pmId = typeof sub.default_payment_method === "string" ? sub.default_payment_method : sub.default_payment_method?.id;
  if (pmId) {
    try { if ((await stripeGet(`/payment_methods/${pmId}`)).type === "pix") method = "pix_auto"; } catch { /* mantém cartão */ }
  }

  const update: Record<string, unknown> = {
    plan_status: status,
    plan_expires_at: expires?.toISOString() ?? null,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    billing_cycle: interval === "year" ? "yearly" : "monthly",
    billing_method: method,
    access_blocked: false,
    access_blocked_reason: null,
  };
  if (plan) { update.plan_id = (plan as any).id; update.plan = (plan as any).name; }
  await admin.from("tenants").update(update).eq("id", tenant.id);
  return tenant;
}

// Plano pago com Pix (pagamento avulso): libera 1 mês/1 ano a partir do fim do período já pago
async function applyPix(session: any, livemode: boolean) {
  const guardId = `pix_${session.id}`;
  const { data: done } = await admin.from("billing_events").select("id").eq("id", guardId).maybeSingle();
  const tenant = await tenantFor(session.customer, session.metadata?.tenant_id || session.client_reference_id);
  if (done || !tenant) return tenant;
  const { data: plan } = await admin.from("plans").select("id, name").eq("name", session.metadata?.plan).maybeSingle();
  const yearly = session.metadata?.cycle === "yearly";
  const now = new Date();
  let base = now;
  const exp = tenant.plan_expires_at ? new Date(tenant.plan_expires_at) : null;
  if (["active", "past_due"].includes(tenant.plan_status) && exp && exp > base) base = exp;
  if (tenant.plan_status === "trial" && tenant.trial_ends_at && new Date(tenant.trial_ends_at) > base) base = new Date(tenant.trial_ends_at);
  const until = new Date(base);
  if (yearly) until.setFullYear(until.getFullYear() + 1); else until.setMonth(until.getMonth() + 1);

  const update: Record<string, unknown> = {
    plan_status: "active",
    plan_expires_at: until.toISOString(),
    billing_cycle: yearly ? "yearly" : "monthly",
    billing_method: "pix",
    stripe_subscription_id: null, // Pix não tem assinatura com renovação; a do cartão (se houve) já tinha terminado
    stripe_customer_id: session.customer || tenant.stripe_customer_id,
    access_blocked: false,
    access_blocked_reason: null,
  };
  if (plan) { update.plan_id = (plan as any).id; update.plan = (plan as any).name; }
  if (!tenant.stripe_first_paid_at) {
    update.stripe_first_paid_at = now.toISOString();
    update.stripe_first_payment_intent = session.payment_intent || null;
  }
  await admin.from("tenants").update(update).eq("id", tenant.id);
  // Registro do pagamento (conta em "recebido no mês" e avisa o admin no celular)
  await admin.from("billing_events").insert({
    id: guardId,
    type: "invoice.paid",
    tenant_id: tenant.id,
    livemode,
    summary: { object: "pix", id: session.payment_intent || session.id, status: "paid", amount: session.amount_total ?? null, plan: session.metadata?.plan, cycle: session.metadata?.cycle, until: until.toISOString() },
  });
  await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/manage-push`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({
      action: "send-notification", tenant_id: tenant.id,
      title: "Pix recebido ✅",
      body: `Plano liberado até ${until.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Obrigado!`,
      url: "/settings?tab=plan", tag: "fc-billing",
    }),
  }).catch(() => undefined);
  return tenant;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const payload = await req.text();

  const { data: rows } = await admin.from("platform_settings").select("value").in("key", ["stripe_webhook_secret_test", "stripe_webhook_secret_live"]);
  const secrets = (rows || []).map((r: any) => r.value).filter(Boolean);
  if (!secrets.length || !(await verify(payload, req.headers.get("stripe-signature"), secrets))) {
    return new Response("assinatura inválida", { status: 400 });
  }

  const event = JSON.parse(payload);
  // Já processado? (a Stripe pode reenviar o mesmo aviso)
  const { data: seen } = await admin.from("billing_events").select("id").eq("id", event.id).maybeSingle();
  if (seen) return new Response("ok");

  const obj = event.data?.object || {};
  let tenant: any = null;
  try {
    switch (event.type) {
      case "checkout.session.async_payment_succeeded":
        if (obj.metadata?.kind === "pix_plan") tenant = await applyPix(obj, !!event.livemode);
        else if (obj.subscription) { // assinatura com Pix Automático: o primeiro Pix caiu
          tenant = await tenantFor(obj.customer, obj.client_reference_id || obj.metadata?.tenant_id);
          if (tenant) await applySubscription(await stripeGet(`/subscriptions/${obj.subscription}`), tenant);
        }
        break;
      case "checkout.session.async_payment_failed":
        tenant = await tenantFor(obj.customer, obj.metadata?.tenant_id || obj.client_reference_id);
        break;
      case "checkout.session.completed": {
        if (obj.metadata?.kind === "pix_plan") {
          tenant = obj.payment_status === "paid"
            ? await applyPix(obj, !!event.livemode)
            : await tenantFor(obj.customer, obj.metadata?.tenant_id || obj.client_reference_id);
          break;
        }
        tenant = await tenantFor(obj.customer, obj.client_reference_id || obj.metadata?.tenant_id);
        if (tenant && obj.subscription) {
          const sub = await stripeGet(`/subscriptions/${obj.subscription}`);
          await applySubscription(sub, tenant);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        tenant = await applySubscription(obj);
        break;
      case "invoice.paid": {
        tenant = await tenantFor(obj.customer, obj.subscription_details?.metadata?.tenant_id);
        if (tenant && obj.amount_paid > 0 && !tenant.stripe_first_paid_at) {
          await admin.from("tenants").update({
            stripe_first_paid_at: new Date((obj.status_transitions?.paid_at || obj.created) * 1000).toISOString(),
            stripe_first_invoice_id: obj.id,
          }).eq("id", tenant.id);
        }
        if (tenant && obj.subscription) {
          const sub = await stripeGet(`/subscriptions/${obj.subscription}`);
          await applySubscription(sub, tenant);
        }
        break;
      }
      case "invoice.payment_failed": {
        tenant = await tenantFor(obj.customer, obj.subscription_details?.metadata?.tenant_id);
        if (tenant && obj.subscription) {
          const sub = await stripeGet(`/subscriptions/${obj.subscription}`);
          await applySubscription(sub, tenant);
          // Avisa a equipe no celular
          await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/manage-push`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
            body: JSON.stringify({
              action: "send-notification",
              tenant_id: tenant.id,
              title: "Pagamento da assinatura não aprovado",
              body: "Confira a forma de pagamento em Configurações → Plano para não voltar ao plano Grátis.",
              url: "/settings?tab=plan",
              tag: "fc-billing",
            }),
          }).catch(() => undefined);
        }
        break;
      }
    }
  } catch (e) {
    console.error("[stripe-webhook]", event.type, e);
    return new Response("erro", { status: 500 }); // a Stripe tenta de novo
  }

  await admin.from("billing_events").insert({
    id: event.id,
    type: event.type,
    tenant_id: tenant?.id ?? null,
    livemode: !!event.livemode,
    summary: { object: obj.object, id: obj.id, status: obj.status ?? null, amount: obj.amount_paid ?? obj.amount_total ?? null },
  });
  return new Response("ok");
});
