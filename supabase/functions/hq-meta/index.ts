// Central do CEO — Meta Ads (Etapa 3B, somente leitura).
// Ações (POST, admin da plataforma): status, oauth_start, use_system_token, list_accounts, select_accounts, sync, disconnect.
// GET ?code=&state=  → retorno do login oficial da Meta (troca o código por token de longa duração).
// Cron: POST {action:'sync'} com cabeçalho x-hq-cron = platform_settings.hq_cron_secret.
// O token nunca sai do servidor. Nada é criado, pausado ou alterado na Meta (só leitura: ads_read).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
type Row = Record<string, any>;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const V = Deno.env.get("META_GRAPH_VERSION") || "v25.0";
const GRAPH = `https://graph.facebook.com/${V}`;
const APP_ID = Deno.env.get("META_APP_ID") || "";
const APP_SECRET = Deno.env.get("META_APP_SECRET") || "";
const LOGIN_CONFIG_ID = Deno.env.get("META_LOGIN_CONFIG_ID") || "";   // Facebook Login for Business (opcional)
const SYSTEM_TOKEN = Deno.env.get("META_SYSTEM_TOKEN") || "";         // token de usuário do sistema (opcional)
const APP_URL = (Deno.env.get("HQ_APP_URL") || "https://app.festcore.com.br").replace(/\/$/, "");
const FN_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/hq-meta`;
const TZ = "America/Sao_Paulo";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

class MetaError extends Error {
  constructor(msg: string, public code?: number, public sub?: number, public kind: "token" | "permission" | "rate" | "other" = "other") { super(msg); }
}
let lastUsage: Row | null = null;

async function graph(path: string, token: string, params: Record<string, string> = {}, attempt = 0): Promise<Row> {
  const u = new URL(path.startsWith("http") ? path : `${GRAPH}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (!path.startsWith("http") && token) u.searchParams.set("access_token", token);
  const res = await fetch(u);
  const usage = res.headers.get("x-business-use-case-usage") || res.headers.get("x-ad-account-usage") || res.headers.get("x-app-usage");
  if (usage) { try { lastUsage = JSON.parse(usage); } catch { /* ignora */ } }
  const body = await res.json().catch(() => ({}));
  if (res.ok && !body.error) return body;
  const e = body.error || {};
  const code = Number(e.code), sub = Number(e.error_subcode);
  if (code === 190 || code === 102) throw new MetaError("O acesso à Meta expirou ou foi revogado. Conecte de novo.", code, sub, "token");
  if ([10, 200, 294, 3].includes(code) || (code >= 200 && code < 300)) throw new MetaError(`Permissão insuficiente na Meta (${e.message || code}).`, code, sub, "permission");
  const retriable = res.status >= 500 || [1, 2, 4, 17, 32, 613, 80000, 80003, 80004].includes(code);
  if (retriable && attempt < 3) {
    await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
    return graph(path, token, params, attempt + 1);
  }
  throw new MetaError(e.message || `Erro ${res.status} na Meta`, code, sub, [4, 17, 32, 613, 80000, 80003, 80004].includes(code) ? "rate" : "other");
}
async function graphAll(path: string, token: string, params: Record<string, string>, max = 20): Promise<Row[]> {
  const out: Row[] = [];
  let page = await graph(path, token, params);
  for (let i = 0; i < max; i++) {
    out.push(...(page.data ?? []));
    const next = page.paging?.next;
    if (!next) break;
    page = await graph(next, token);
  }
  return out;
}

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const sumActions = (actions: Row[] | undefined, types: string[]) =>
  (actions ?? []).filter((a) => types.includes(a.action_type)).reduce((s, a) => s + Number(a.value || 0), 0);
const LEAD = ["lead", "offsite_conversion.fb_pixel_lead", "onsite_conversion.lead_grouped"];
const REG = ["complete_registration", "offsite_conversion.fb_pixel_complete_registration"];
const TRIAL = ["start_trial", "offsite_conversion.fb_pixel_start_trial", "omni_start_trial"];
const PURCH = ["purchase", "offsite_conversion.fb_pixel_purchase", "subscribe", "offsite_conversion.fb_pixel_subscribe", "omni_purchase"];
// A Meta pode repetir o mesmo evento em vários tipos (ex.: start_trial e offsite_conversion...): usa o maior, nunca a soma.
const pick = (actions: Row[] | undefined, types: string[]) => Math.max(0, ...types.map((t) => sumActions(actions, [t])));

async function getToken(): Promise<{ id: string; token: string; expires_at: string | null; kind: string } | null> {
  const { data } = await admin.from("hq_ad_tokens").select("id, access_token, expires_at, auth_kind").eq("platform", "meta").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return data ? { id: data.id, token: data.access_token, expires_at: data.expires_at, kind: data.auth_kind } : null;
}

async function setAccount(id: string, patch: Row) {
  await admin.from("hq_ad_accounts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
}

function audienceSummary(t: Row | undefined): string {
  if (!t) return "";
  const parts: string[] = [];
  const geo = t.geo_locations;
  if (geo?.countries?.length) parts.push(geo.countries.join(", "));
  if (geo?.regions?.length) parts.push(geo.regions.map((r: Row) => r.name).join(", "));
  if (geo?.cities?.length) parts.push(geo.cities.slice(0, 5).map((c: Row) => c.name).join(", "));
  if (t.age_min || t.age_max) parts.push(`${t.age_min ?? 18}–${t.age_max ?? "65+"} anos`);
  const interests = (t.flexible_spec ?? []).flatMap((f: Row) => [...(f.interests ?? []), ...(f.behaviors ?? [])]).map((i: Row) => i.name);
  if (interests.length) parts.push(`interesses: ${interests.slice(0, 6).join(", ")}`);
  if (t.custom_audiences?.length) parts.push(`${t.custom_audiences.length} público(s) personalizado(s)`);
  if (t.targeting_automation?.advantage_audience) parts.push("Público Advantage+");
  return parts.join(" · ");
}
function placementsSummary(t: Row | undefined): string {
  if (!t) return "";
  if (!t.publisher_platforms) return "Advantage+ (automático)";
  return [...(t.publisher_platforms ?? []), ...(t.facebook_positions ?? []), ...(t.instagram_positions ?? [])].join(", ");
}

async function syncAccount(accountId: string, token: string, trigger: string) {
  const { data: acc } = await admin.from("hq_ad_accounts").select("*").eq("id", accountId).maybeSingle();
  if (!acc) throw new Error("Conta não encontrada");
  const until = today();
  const since = acc.first_sync_done ? addDays(until, -3) : addDays(until, -89);   // inicial: 90 dias; depois: últimos 4 dias (a Meta ajusta conversões)
  const { data: run } = await admin.from("hq_ad_sync_runs").insert({ account_id: accountId, trigger, since, until }).select("id").single();
  await setAccount(accountId, { sync_status: "syncing", last_sync_at: new Date().toISOString() });
  const counts: Row = {};
  try {
    // O campo "business" exige business_management; com só ads_read, lemos sem ele.
    const baseFields = "name,currency,timezone_name,account_status,amount_spent,spend_cap";
    const info = await graph(accountId, token, { fields: `${baseFields},business{id,name}` })
      .catch(() => graph(accountId, token, { fields: baseFields }));
    await setAccount(accountId, {
      name: info.name, currency: info.currency, timezone: info.timezone_name, account_status: info.account_status,
      amount_spent: num(info.amount_spent) != null ? Number(info.amount_spent) / 100 : null,
      spend_cap: num(info.spend_cap) ? Number(info.spend_cap) / 100 : null,
      business_id: info.business?.id ?? null, business_name: info.business?.name ?? null,
    });

    const camps = await graphAll(`${accountId}/campaigns`, token, { fields: "id,name,objective,status,effective_status,daily_budget,lifetime_budget,buying_type,created_time,updated_time", limit: "200" });
    if (camps.length) {
      await admin.from("hq_ad_campaigns").upsert(camps.map((c) => ({
        id: c.id, account_id: accountId, name: c.name, objective: c.objective, status: c.status, effective_status: c.effective_status,
        daily_budget: num(c.daily_budget) != null ? Number(c.daily_budget) / 100 : null, lifetime_budget: num(c.lifetime_budget) != null ? Number(c.lifetime_budget) / 100 : null,
        buying_type: c.buying_type, created_time: c.created_time, updated_time: c.updated_time, synced_at: new Date().toISOString(),
      })));
    }
    counts.campaigns = camps.length;

    const sets = await graphAll(`${accountId}/adsets`, token, { fields: "id,name,campaign_id,status,effective_status,optimization_goal,billing_event,bid_strategy,daily_budget,lifetime_budget,targeting", limit: "200" });
    if (sets.length) {
      await admin.from("hq_ad_sets").upsert(sets.map((s) => ({
        id: s.id, account_id: accountId, campaign_id: s.campaign_id, name: s.name, status: s.status, effective_status: s.effective_status,
        optimization_goal: s.optimization_goal, billing_event: s.billing_event, bid_strategy: s.bid_strategy,
        daily_budget: num(s.daily_budget) != null ? Number(s.daily_budget) / 100 : null, lifetime_budget: num(s.lifetime_budget) != null ? Number(s.lifetime_budget) / 100 : null,
        targeting: s.targeting ?? null, audience_summary: audienceSummary(s.targeting), placements: placementsSummary(s.targeting), synced_at: new Date().toISOString(),
      })));
    }
    counts.adsets = sets.length;

    const ads = await graphAll(`${accountId}/ads`, token, { fields: "id,name,campaign_id,adset_id,status,effective_status,creative{id,title,body,call_to_action_type,object_type,thumbnail_url,image_url,link_url,object_story_spec}", limit: "200" });
    if (ads.length) {
      await admin.from("hq_ads").upsert(ads.map((a) => {
        const cr = a.creative ?? {};
        const link = cr.object_story_spec?.link_data ?? {};
        const video = cr.object_story_spec?.video_data ?? {};
        return {
          id: a.id, account_id: accountId, campaign_id: a.campaign_id, adset_id: a.adset_id, name: a.name, status: a.status, effective_status: a.effective_status,
          creative_id: cr.id ?? null, format: cr.object_type ?? (video.video_id ? "VIDEO" : link.child_attachments ? "CAROUSEL" : null),
          title: cr.title ?? link.name ?? video.title ?? null, body: cr.body ?? link.message ?? video.message ?? null,
          cta: cr.call_to_action_type ?? link.call_to_action?.type ?? video.call_to_action?.type ?? null,
          link_url: cr.link_url ?? link.link ?? video.call_to_action?.value?.link ?? null, thumbnail_url: cr.thumbnail_url ?? cr.image_url ?? null,
          synced_at: new Date().toISOString(),
        };
      }));
    }
    counts.ads = ads.length;

    for (const level of ["campaign", "adset", "ad"] as const) {
      const rows = await graphAll(`${accountId}/insights`, token, {
        level, time_increment: "1", time_range: JSON.stringify({ since, until }), limit: "500",
        fields: "campaign_id,adset_id,ad_id,date_start,spend,impressions,reach,frequency,clicks,inline_link_clicks,actions",
      }, 40);
      if (rows.length) {
        const mapped = rows.map((r) => ({
          level, object_id: level === "campaign" ? r.campaign_id : level === "adset" ? r.adset_id : r.ad_id, date: r.date_start, account_id: accountId,
          campaign_id: r.campaign_id ?? null, adset_id: r.adset_id ?? null,
          spend: Number(r.spend || 0), impressions: Number(r.impressions || 0), reach: num(r.reach), frequency: num(r.frequency),
          clicks: Number(r.clicks || 0), link_clicks: Number(r.inline_link_clicks || 0), landing_page_views: sumActions(r.actions, ["landing_page_view"]),
          leads: pick(r.actions, LEAD), registrations: pick(r.actions, REG), trials: pick(r.actions, TRIAL), purchases: pick(r.actions, PURCH),
          actions: r.actions ?? [], synced_at: new Date().toISOString(),
        }));
        for (let i = 0; i < mapped.length; i += 500) await admin.from("hq_ad_insights_daily").upsert(mapped.slice(i, i + 500));
      }
      counts[`insights_${level}`] = rows.length;
    }

    const { data: spent } = await admin.rpc("hq_ad_spend_to_expenses", { p_account: accountId, p_since: since, p_until: until });
    counts.expenses_changed = spent ?? 0;
    await setAccount(accountId, { sync_status: "ok", last_success_at: new Date().toISOString(), last_error: null, first_sync_done: true });
    await admin.from("hq_ad_sync_runs").update({ status: "ok", finished_at: new Date().toISOString(), counts, api_usage: lastUsage }).eq("id", run.id);
    return { ok: true, counts };
  } catch (err) {
    const e = err as MetaError;
    const status = e.kind === "token" ? "token_expired" : e.kind === "permission" ? "permission" : "error";
    await setAccount(accountId, { sync_status: status, last_error: e.message?.slice(0, 500) });
    await admin.from("hq_ad_sync_runs").update({ status: "error", finished_at: new Date().toISOString(), counts, error: e.message?.slice(0, 1000), api_usage: lastUsage }).eq("id", run.id);
    return { ok: false, status, error: e.message };
  }
}

async function saveToken(token: string, kind: "oauth" | "system_token", expiresIn: number | null, userId: string | null) {
  let me: Row = {};
  try { me = await graph("me", token, { fields: "id,name" }); } catch { /* segue */ }
  let scopes: string[] | null = null;
  if (APP_ID && APP_SECRET) {
    try {
      const dbg = await graph("debug_token", `${APP_ID}|${APP_SECRET}`, { input_token: token });
      scopes = dbg.data?.scopes ?? null;
      if (!expiresIn && dbg.data?.expires_at) expiresIn = Math.max(0, dbg.data.expires_at - Math.floor(Date.now() / 1000)) || null;
    } catch { /* segue */ }
  }
  await admin.from("hq_ad_tokens").delete().eq("platform", "meta");
  const { data } = await admin.from("hq_ad_tokens").insert({
    platform: "meta", auth_kind: kind, access_token: token, expires_at: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
    scopes, fb_user_id: me.id ?? null, fb_user_name: me.name ?? null, created_by: userId,
  }).select("id").single();
  await admin.from("hq_ad_accounts").update({ token_id: data?.id }).eq("platform", "meta");
  return data?.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // ── Retorno do login da Meta ──
  if (req.method === "GET") {
    const u = new URL(req.url);
    const state = u.searchParams.get("state");
    const back = (q: string) => Response.redirect(`${APP_URL}/admin?tab=marketing&meta=${q}`, 302);
    if (!state) return json({ ok: true, configured: { app: !!(APP_ID && APP_SECRET), system_token: !!SYSTEM_TOKEN }, version: V });
    const { data: st } = await admin.from("hq_ad_oauth_states").select("*").eq("state", state).maybeSingle();
    await admin.from("hq_ad_oauth_states").delete().eq("state", state);
    if (!st || Date.now() - Date.parse(st.created_at) > 15 * 60_000) return back("expired");
    if (u.searchParams.get("error")) return back("denied");
    const code = u.searchParams.get("code");
    if (!code) return back("error");
    try {
      const short = await graph("oauth/access_token", "", { client_id: APP_ID, client_secret: APP_SECRET, redirect_uri: FN_URL, code });
      let token = short.access_token as string;
      let expires = Number(short.expires_in) || null;
      try {
        const long = await graph("oauth/access_token", "", { grant_type: "fb_exchange_token", client_id: APP_ID, client_secret: APP_SECRET, fb_exchange_token: token });
        if (long.access_token) { token = long.access_token; expires = Number(long.expires_in) || null; }
      } catch { /* fica com o curto */ }
      await saveToken(token, "oauth", expires, st.user_id);
      return back("connected");
    } catch (e) {
      console.error("[hq-meta] callback", (e as Error).message);
      return back("error");
    }
  }

  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  let body: Row = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const action = String(body.action || "status");

  // ── Cron ──
  const cronHeader = req.headers.get("x-hq-cron");
  let userId: string | null = null;
  if (cronHeader) {
    const { data: sec } = await admin.from("platform_settings").select("value").eq("key", "hq_cron_secret").maybeSingle();
    if (!sec?.value || sec.value !== cronHeader || action !== "sync") return json({ error: "Não autorizado" }, 401);
  } else {
    const userDb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userDb.auth.getUser();
    if (!user) return json({ error: "Entre novamente." }, 401);
    const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!isAdmin) return json({ error: "Acesso restrito à administração do FestCore." }, 403);
    userId = user.id;
  }

  try {
    if (action === "status") {
      const tk = await getToken();
      const { data: accounts } = await admin.from("hq_ad_accounts").select("*").eq("platform", "meta").order("is_active", { ascending: false });
      const { data: runs } = await admin.from("hq_ad_sync_runs").select("*").order("started_at", { ascending: false }).limit(10);
      const { data: tok } = tk ? await admin.from("hq_ad_tokens").select("auth_kind, expires_at, scopes, fb_user_name, updated_at").eq("id", tk.id).maybeSingle() : { data: null };
      const expired = tok?.expires_at && Date.parse(tok.expires_at) < Date.now();
      return json({
        configured: { app: !!(APP_ID && APP_SECRET), system_token: !!SYSTEM_TOKEN, login_config: !!LOGIN_CONFIG_ID },
        connection: tok ? { ...tok, state: expired ? "token_expired" : "connected" } : { state: "not_connected" },
        accounts: accounts ?? [], runs: runs ?? [], version: V,
      });
    }

    if (action === "oauth_start") {
      if (!APP_ID || !APP_SECRET) return json({ error: "not_configured", message: "Falta o app da Meta: cadastre META_APP_ID e META_APP_SECRET nos segredos do Supabase." }, 400);
      const state = crypto.randomUUID().replace(/-/g, "");
      await admin.from("hq_ad_oauth_states").insert({ state, user_id: userId });
      const u = new URL(`https://www.facebook.com/${V}/dialog/oauth`);
      u.searchParams.set("client_id", APP_ID);
      u.searchParams.set("redirect_uri", FN_URL);
      u.searchParams.set("state", state);
      if (LOGIN_CONFIG_ID) u.searchParams.set("config_id", LOGIN_CONFIG_ID);
      else u.searchParams.set("scope", "ads_read,business_management");
      return json({ url: u.toString() });
    }

    if (action === "use_system_token") {
      if (!SYSTEM_TOKEN) return json({ error: "not_configured", message: "Cadastre o segredo META_SYSTEM_TOKEN no Supabase (token de usuário do sistema com ads_read)." }, 400);
      await saveToken(SYSTEM_TOKEN, "system_token", null, userId);
      return json({ ok: true });
    }

    if (action === "list_accounts") {
      const tk = await getToken();
      if (!tk) return json({ error: "Conecte a Meta primeiro." }, 400);
      // O campo "business" exige business_management; sem essa permissão, lista sem ele.
      const accFields = "id,name,currency,timezone_name,account_status,amount_spent";
      const accounts = await graphAll("me/adaccounts", tk.token, { fields: `${accFields},business{id,name}`, limit: "100" }, 5)
        .catch(() => graphAll("me/adaccounts", tk.token, { fields: accFields, limit: "100" }, 5));
      return json({ accounts: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, timezone: a.timezone_name, account_status: a.account_status, amount_spent: num(a.amount_spent) != null ? Number(a.amount_spent) / 100 : null, business_id: a.business?.id ?? null, business_name: a.business?.name ?? "Sem portfólio" })) });
    }

    if (action === "select_accounts") {
      const tk = await getToken();
      if (!tk) return json({ error: "Conecte a Meta primeiro." }, 400);
      const list: Row[] = Array.isArray(body.accounts) ? body.accounts.slice(0, 20) : [];
      const ids = list.map((a) => String(a.id)).filter((id) => /^act_\d+$/.test(id));
      await admin.from("hq_ad_accounts").update({ is_active: false }).eq("platform", "meta");
      for (const a of list.filter((x) => ids.includes(String(x.id)))) {
        await admin.from("hq_ad_accounts").upsert({ id: a.id, platform: "meta", token_id: tk.id, name: a.name ?? null, currency: a.currency ?? null, timezone: a.timezone ?? null, business_id: a.business_id ?? null, business_name: a.business_name ?? null, is_active: true });
      }
      return json({ ok: true, selected: ids.length });
    }

    if (action === "sync") {
      const tk = await getToken();
      if (!tk) return json({ error: "Conecte a Meta primeiro." }, 400);
      if (tk.expires_at && Date.parse(tk.expires_at) < Date.now()) {
        await admin.from("hq_ad_accounts").update({ sync_status: "token_expired", last_error: "O acesso à Meta expirou. Conecte de novo." }).eq("is_active", true);
        return json({ ok: false, status: "token_expired" });
      }
      const q = admin.from("hq_ad_accounts").select("id").eq("is_active", true);
      const { data: accs } = body.account_id ? await q.eq("id", body.account_id) : await q;
      const results: Row = {};
      for (const a of accs ?? []) results[a.id] = await syncAccount(a.id, tk.token, cronHeader ? "cron" : "manual");
      return json({ ok: true, results });
    }

    if (action === "disconnect") {
      await admin.from("hq_ad_tokens").delete().eq("platform", "meta");
      await admin.from("hq_ad_accounts").update({ is_active: false, sync_status: "idle", token_id: null }).eq("platform", "meta");
      return json({ ok: true });
    }

    return json({ error: "Ação desconhecida" }, 400);
  } catch (err) {
    const e = err as MetaError;
    console.error("[hq-meta]", action, e.message);
    return json({ error: e.message, kind: e.kind ?? "other" }, e.kind === "token" ? 401 : 500);
  }
});
