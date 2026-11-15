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

  const update: Record<string, unknown> = {
    plan_status: status,
    plan_expires_at: expires?.toISOString() ?? null,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    billing_cycle: interval === "year" ? "yearly" : "monthly",
    access_blocked: false,
    access_blocked_reason: null,
  };
  if (plan) { update.plan_id = (plan as any).id; update.plan = (plan as any).name; }
  await admin.from("tenants").update(update).eq("id", tenant.id);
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
      case "checkout.session.completed": {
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
              body: "Atualize o cartão em Configurações → Plano para não perder o acesso.",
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
