// Central do CEO — Prospecção pelo Google Maps (Places API "New", Text Search).
// POST (somente administrador da plataforma): { category, region, lat?, lng?, radius_km?, only_contact?, min_rating?, min_reviews?, page_token? }
// A chave fica só no servidor: segredo GOOGLE_PLACES_API_KEY (Supabase → Edge Functions → Secrets). Nada é gravado aqui:
// a tela decide o que vai para o funil. Só devolve dados públicos de empresas (nome, endereço, telefone, site, nota).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
type Row = Record<string, any>;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const KEY = Deno.env.get("GOOGLE_PLACES_API_KEY") || "";
const FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.addressComponents",
  "places.nationalPhoneNumber", "places.internationalPhoneNumber", "places.websiteUri",
  "places.rating", "places.userRatingCount", "places.googleMapsUri", "places.primaryTypeDisplayName",
  "places.businessStatus", "nextPageToken",
].join(",");

const clean = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const comp = (cs: Row[] | undefined, type: string, short = false) => {
  const c = (cs ?? []).find((x) => (x.types ?? []).includes(type));
  return c ? (short ? c.shortText : c.longText) ?? null : null;
};
/** Celular brasileiro: DDD + 9 dígitos começando em 9 (aceita WhatsApp). */
const isMobile = (phone: string | null) => {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^55/, "");
  return d.length === 11 && d[2] === "9";
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  // Quem chama: só administrador da plataforma
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: { user } } = await userDb.auth.getUser();
  if (!user) return json({ error: "Entre novamente." }, 401);
  const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!isAdmin) return json({ error: "Acesso restrito à administração do FestCore." }, 403);

  if (!KEY) return json({ error: "not_configured", message: "Falta a chave do Google: cadastre GOOGLE_PLACES_API_KEY em Supabase → Edge Functions → Secrets." }, 400);

  let b: Row = {};
  try { b = await req.json(); } catch { /* vazio */ }
  const category = clean(b.category, 60) || "espaço de festas";
  const region = clean(b.region, 120);
  const lat = Number(b.lat), lng = Number(b.lng);
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && b.lat != null && b.lng != null;
  if (!region && !hasPoint) return json({ error: "Informe a região (bairro e cidade) ou use a sua localização." }, 400);
  const radius = Math.min(50000, Math.max(1000, Math.round(Number(b.radius_km || 10) * 1000)));

  const body: Row = {
    textQuery: region ? `${category} em ${region}` : category,
    languageCode: "pt-BR", regionCode: "BR", pageSize: 20,
  };
  if (hasPoint) body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius } };
  if (b.page_token) body.pageToken = clean(b.page_token, 2000);

  let res: Response;
  try {
    res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify(body),
    });
  } catch {
    return json({ error: "Não foi possível falar com o Google agora. Tente de novo." }, 502);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data?.error?.message || "");
    const status = String(data?.error?.status || "");
    if (status === "PERMISSION_DENIED" || /API has not been used|not enabled|blocked|API_KEY_SERVICE_BLOCKED/i.test(msg))
      return json({ error: "google_denied", message: "O Google recusou a chave. Ative a \"Places API (New)\" no projeto da chave e confira as restrições dela (não pode ser restrita a sites)." }, 400);
    if (res.status === 429 || status === "RESOURCE_EXHAUSTED") return json({ error: "Limite do Google atingido por agora. Tente de novo em alguns minutos." }, 429);
    if (status === "INVALID_ARGUMENT" && b.page_token) return json({ error: "A lista expirou. Faça a busca de novo." }, 400);
    return json({ error: "O Google não conseguiu fazer essa busca.", detail: msg.slice(0, 200) }, 502);
  }

  const minRating = Number(b.min_rating) || 0;
  const minReviews = Number(b.min_reviews) || 0;
  const onlyContact = b.only_contact !== false;
  const raw: Row[] = data.places ?? [];
  const results = raw
    .filter((p) => (p.businessStatus ?? "OPERATIONAL") === "OPERATIONAL")
    .map((p) => {
      const phone = p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null;
      return {
        place_id: p.id as string,
        name: clean(p.displayName?.text, 140),
        type: p.primaryTypeDisplayName?.text ?? null,
        address: p.formattedAddress ?? null,
        neighborhood: comp(p.addressComponents, "sublocality_level_1") ?? comp(p.addressComponents, "sublocality"),
        city: comp(p.addressComponents, "administrative_area_level_2") ?? comp(p.addressComponents, "locality"),
        state: comp(p.addressComponents, "administrative_area_level_1", true),
        phone,
        mobile: isMobile(phone),
        website: p.websiteUri ?? null,
        rating: p.rating ?? null,
        reviews: p.userRatingCount ?? null,
        maps_url: p.googleMapsUri ?? null,
      };
    })
    .filter((r) => r.place_id && r.name)
    .filter((r) => !onlyContact || r.phone || r.website)
    .filter((r) => !minRating || (r.rating ?? 0) >= minRating)
    .filter((r) => !minReviews || (r.reviews ?? 0) >= minReviews);

  return json({ ok: true, results, fetched: raw.length, next_page_token: data.nextPageToken ?? null });
});
