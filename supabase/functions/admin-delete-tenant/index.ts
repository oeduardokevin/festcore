import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

function isIgnorableDeleteError(error: { code?: string; message?: string } | null) {
  if (!error) return true;
  return ["PGRST106", "PGRST204", "PGRST205", "42P01", "42703"].includes(error.code ?? "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Método não permitido" }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return json({ error: "Sessão não encontrada" }, 401);
  }

  const body = await req.json().catch(() => ({}));
  const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
  if (!tenantId) {
    return json({ error: "tenantId é obrigatório" }, 400);
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return json({ error: "Usuário não autenticado" }, 401);
  }

  const { data: platformAdmin, error: adminError } = await adminClient
    .from("platform_admins")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (adminError) {
    return json({ error: adminError.message }, 500);
  }

  if (!platformAdmin) {
    return json({ error: "Apenas administradores da plataforma podem excluir empresas" }, 403);
  }

  const { data: tenant, error: tenantError } = await adminClient
    .from("tenants")
    .select("id, name, slug")
    .eq("id", tenantId)
    .maybeSingle();

  if (tenantError) {
    return json({ error: tenantError.message }, 500);
  }

  if (!tenant) {
    return json({ success: true, alreadyDeleted: true });
  }

  const deleteBy = async (table: string, column: string, value: string | string[]) => {
    const query = adminClient.from(table).delete();
    const { error } = Array.isArray(value)
      ? await query.in(column, value)
      : await query.eq(column, value);

    if (error && !isIgnorableDeleteError(error)) {
      throw new Error(`${table}: ${error.message}`);
    }
  };

  try {
    const { data: budgets } = await adminClient
      .from("budgets")
      .select("id")
      .eq("tenant_id", tenantId);
    const budgetIds = (budgets ?? []).map((budget: { id: string }) => budget.id);

    if (budgetIds.length > 0) {
      await deleteBy("budget_items", "budget_id", budgetIds);
      await deleteBy("budget_logs", "budget_id", budgetIds);
    }

    const { data: contracts } = await adminClient
      .from("contracts")
      .select("id")
      .eq("tenant_id", tenantId);
    const contractIds = (contracts ?? []).map((contract: { id: string }) => contract.id);

    if (contractIds.length > 0) {
      await deleteBy("contract_signatures", "contract_id", contractIds);
      await deleteBy("signature_audit_logs", "contract_id", contractIds);
      await deleteBy("event_checkouts", "contract_id", contractIds);
    }

    const tenantScopedTables = [
      "payment_proofs",
      "booking_schedule_settings",
      "budget_items_catalog",
      "budgets",
      "daily_whatsapp_contacts",
      "documents",
      "employee_payments",
      "employees",
      "expenses",
      "manual_entries",
      "payments",
      "pix_settings",
      "visits",
      "contracts",
      "clients",
      "company_settings",
      "tenant_onboarding",
      "tenant_members",
    ];

    for (const table of tenantScopedTables) {
      await deleteBy(table, "tenant_id", tenantId);
    }

    const { error: deleteTenantError } = await adminClient
      .from("tenants")
      .delete()
      .eq("id", tenantId);

    if (deleteTenantError) {
      throw new Error(`tenants: ${deleteTenantError.message}`);
    }

    return json({ success: true, deletedTenant: tenant });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido ao excluir empresa";
    return json({ error: message }, 500);
  }
});
