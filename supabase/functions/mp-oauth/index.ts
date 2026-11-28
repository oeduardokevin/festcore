// FestCore — "Conectar Mercado Pago" (OAuth). O espaço entra na conta dele no Mercado Pago, autoriza
// o FestCore e volta conectado. O dinheiro cai direto na conta do espaço; os tokens ficam só no servidor.
//   POST { action: "start", tenant_id, return_to }  → { url } para abrir o login do Mercado Pago
//   GET  ?code&state                                 → retorno do Mercado Pago (troca o código e volta ao app)
//   POST { action: "test", tenant_id }               → link de um pagamento de teste de R$ 1,00
// Segredos necessários: MP_CLIENT_ID e MP_CLIENT_SECRET (aplicação do FestCore no Mercado Pago Developers).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const CLIENT_ID = Deno.env.get("MP_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("MP_CLIENT_SECRET") || "";
const APP_URL = "https://app.festcore.com.br";
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/mp-oauth`;
const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function safeReturn(url?: string | null) {
  try {
    const u = new URL(String(url || ""));
    const ok = ["app.festcore.com.br", "festcore.com.br", "www.festcore.com.br", "localhost", "127.0.0.1"].includes(u.hostname) || u.hostname.endsWith(".vercel.app");
    return ok ? u.toString() : null;
  } catch { return null; }
}
const back = (base: string, result: string) => {
  const u = new URL(base);
  u.searchParams.set("mp", result);
  return Response.redirect(u.toString(), 302);
};

async function owner(req: Request, tenantId: string) {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) throw Object.assign(new Error("Faça login novamente."), { status: 401 });
  const { data: m } = await admin.from("tenant_members").select("role").eq("tenant_id", tenantId).eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!m || !["owner", "admin"].includes((m as any).role)) throw Object.assign(new Error("Só o dono da conta pode conectar o Mercado Pago."), { status: 403 });
  return user;
}

function b64url(bytes: Uint8Array) {
  let bin = ""; bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);

  // ── Retorno do Mercado Pago ──
  if (req.method === "GET") {
    const state = url.searchParams.get("state") || "";
    const code = url.searchParams.get("code") || "";
    const { data: st } = await admin.from("mp_oauth_states").select("*").eq("state", state).maybeSingle();
    if (st) await admin.from("mp_oauth_states").delete().eq("state", state);
    const { data: t } = st ? await admin.from("tenants").select("slug").eq("id", st.tenant_id).maybeSingle() : { data: null };
    const base = safeReturn(st?.return_to) || `${APP_URL}/${t?.slug || ""}/settings?tab=recebimentos`;
    if (!st || Date.now() - new Date(st.created_at).getTime() > 30 * 60_000) return back(base, "expirado");
    if (!code) {
      console.error("[mp-oauth] retorno sem code", url.searchParams.get("error"), url.searchParams.get("error_description"));
      return back(base, url.searchParams.get("error") === "access_denied" ? "cancelado" : "erro");
    }
    try {
      const res = await fetch("https://api.mercadopago.com/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, ...(st.code_verifier ? { code_verifier: st.code_verifier } : {}) }),
      });
      const tok = await res.json();
      if (!res.ok || !tok.access_token) { console.error("[mp-oauth] token", tok?.message || tok); return back(base, "erro"); }
      let nickname: string | null = null; let email: string | null = null;
      try {
        const me = await (await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${tok.access_token}` } })).json();
        nickname = me?.nickname || [me?.first_name, me?.last_name].filter(Boolean).join(" ") || null;
        email = me?.email || null;
      } catch { /* sem perfil: segue conectado */ }
      const row = {
        tenant_id: st.tenant_id, user_id: st.user_id, connected_by: st.user_id, is_active: true, connected_via: "oauth",
        access_token: tok.access_token, refresh_token: tok.refresh_token || null, public_key: tok.public_key || null,
        mp_user_id: tok.user_id ? String(tok.user_id) : null, mp_nickname: nickname, mp_email: email, live_mode: tok.live_mode ?? null,
        expires_at: tok.expires_in ? new Date(Date.now() + Number(tok.expires_in) * 1000).toISOString() : null,
        webhook_url: `${SUPABASE_URL}/functions/v1/mp-webhook`, updated_at: new Date().toISOString(),
      };
      const { data: existing } = await admin.from("mercado_pago_settings").select("id").eq("tenant_id", st.tenant_id).maybeSingle();
      const { error } = existing
        ? await admin.from("mercado_pago_settings").update(row).eq("id", existing.id)
        : await admin.from("mercado_pago_settings").insert(row);
      if (error) { console.error("[mp-oauth] save", error.message); return back(base, "erro"); }
      // Liga o cartão nas escolhas do espaço
      const { data: tt } = await admin.from("tenants").select("settings").eq("id", st.tenant_id).single();
      const s = (tt?.settings as any) || {};
      await admin.from("tenants").update({ settings: { ...s, payments: { ...(s.payments || {}), card: true } } }).eq("id", st.tenant_id);
      return back(base, "conectado");
    } catch (e) {
      console.error("[mp-oauth]", (e as Error)?.message);
      return back(base, "erro");
    }
  }

  try {
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenant_id || "");
    if (body.action === "start") {
      if (!CLIENT_ID || !CLIENT_SECRET) return json({ error: "A conexão com o Mercado Pago ainda está sendo ativada no FestCore.", code: "not_configured" }, 503);
      const user = await owner(req, tenantId);
      const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      await admin.from("mp_oauth_states").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
      // PKCE (S256): o Mercado Pago exige quando a aplicação está com "código de autorização com PKCE" ligado
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
      const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      await admin.from("mp_oauth_states").insert({ state, tenant_id: tenantId, user_id: user.id, return_to: safeReturn(body.return_to), code_verifier: verifier });
      const auth = new URL("https://auth.mercadopago.com/authorization");
      auth.searchParams.set("client_id", CLIENT_ID);
      auth.searchParams.set("response_type", "code");
      auth.searchParams.set("platform_id", "mp");
      auth.searchParams.set("state", state);
      auth.searchParams.set("redirect_uri", REDIRECT_URI);
      auth.searchParams.set("code_challenge", challenge);
      auth.searchParams.set("code_challenge_method", "S256");
      return json({ url: auth.toString() });
    }
    if (body.action === "test") {
      await owner(req, tenantId);
      const { data: mp } = await admin.from("mercado_pago_settings").select("access_token").eq("tenant_id", tenantId).eq("is_active", true).maybeSingle();
      if (!mp?.access_token) return json({ error: "Conecte o Mercado Pago primeiro." }, 400);
      const auth = { "Content-Type": "application/json", accept: "application/json", Authorization: `Bearer ${mp.access_token}` };
      const ord = await fetch("https://api.mercadopago.com/v1/orders", {
        method: "POST",
        headers: { ...auth, "X-Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          type: "online", processing_mode: "manual", total_amount: "1.00", external_reference: `teste-${tenantId}`,
          items: [{ title: "Teste de pagamento - FestCore", unit_price: "1.00", quantity: 1 }],
        }),
      });
      const od = await ord.json().catch(() => ({}));
      if (ord.ok && od?.checkout_url) return json({ url: od.checkout_url, api: "orders" });
      console.error("[mp-oauth] teste orders", od?.message || od);
      const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
        method: "POST", headers: auth,
        body: JSON.stringify({ items: [{ title: "Teste de pagamento - FestCore", quantity: 1, currency_id: "BRL", unit_price: 1 }], external_reference: `teste-${tenantId}` }),
      });
      const data = await res.json();
      if (!res.ok) return json({ error: "O Mercado Pago recusou o teste. Desconecte e conecte de novo." }, 502);
      return json({ url: data.init_point, api: "preferences" });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Erro inesperado." }, e?.status || 500);
  }
});
