import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Contas de login do FestCore, para o administrador ver e remover quem ficou
// sem empresa (cadastro abandonado ou empresa já excluída).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Sessão não encontrada" }, 401);

  const body = await req.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "list";

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: "Usuário não autenticado" }, 401);

  const { data: platformAdmin } = await adminClient
    .from("platform_admins").select("id").eq("user_id", user.id).maybeSingle();
  if (!platformAdmin) return json({ error: "Apenas administradores da plataforma" }, 403);

  const { data: memberRows } = await adminClient.from("tenant_members").select("user_id, tenant_id");
  const { data: adminRows } = await adminClient.from("platform_admins").select("user_id");
  const byUser = new Map<string, number>();
  (memberRows ?? []).forEach((m: { user_id: string }) => byUser.set(m.user_id, (byUser.get(m.user_id) ?? 0) + 1));
  const admins = new Set((adminRows ?? []).map((a: { user_id: string }) => a.user_id));

  if (action === "list") {
    const { data, error } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) return json({ error: error.message }, 500);

    // O cadastro guarda empresa, telefone e cidade em pending_company ate a empresa existir.
    type Meta = { full_name?: string; phone?: string; pending_company?: { name?: string; phone?: string; city?: string; state?: string } };

    const orphans = (data?.users ?? [])
      .filter((u) => !byUser.get(u.id) && !admins.has(u.id))
      .map((u) => {
        const meta = (u.user_metadata ?? {}) as Meta;
        const pending = meta.pending_company ?? {};
        return {
          id: u.id,
          email: u.email ?? "",
          name: meta.full_name ?? "",
          phone: pending.phone ?? meta.phone ?? u.phone ?? "",
          company: pending.name ?? "",
          city: pending.city ?? "",
          state: pending.state ?? "",
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at ?? null,
          confirmed: Boolean(u.email_confirmed_at),
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    return json({ orphans, total: data?.users?.length ?? 0 });
  }

  if (action === "delete") {
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId) return json({ error: "userId é obrigatório" }, 400);
    if (userId === user.id) return json({ error: "Você não pode excluir a sua própria conta" }, 400);
    if (admins.has(userId)) return json({ error: "Esta conta é de um administrador da plataforma" }, 400);
    if ((byUser.get(userId) ?? 0) > 0) {
      return json({ error: "Esta conta ainda usa uma empresa. Exclua a empresa primeiro." }, 400);
    }

    // Rastros que ficam presos ao usuário mesmo sem empresa.
    for (const table of ["legal_acceptances", "push_subscriptions", "notification_preferences"]) {
      await adminClient.from(table).delete().eq("user_id", userId);
    }

    const { error } = await adminClient.auth.admin.deleteUser(userId);
    if (error) return json({ error: error.message }, 500);
    return json({ success: true });
  }

  return json({ error: "Ação desconhecida" }, 400);
});
