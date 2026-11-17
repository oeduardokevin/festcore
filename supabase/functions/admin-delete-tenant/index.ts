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

/** Tabela que não existe (ou coluna que não existe) não é problema: segue a limpeza. */
function isMissingTable(error: { code?: string; message?: string } | null) {
  if (!error) return true;
  return ["PGRST106", "PGRST204", "PGRST205", "42P01", "42703"].includes(error.code ?? "");
}

// Todas as tabelas com tenant_id. Tabela nova do sistema precisa entrar aqui
// para que a exclusão da empresa continue limpando tudo.
const TENANT_TABLES = [
  "ai_usage", "billing_events", "billing_refunds", "booking_schedule_settings",
  "budget_items", "budget_logs", "budget_items_catalog", "budgets",
  "cash_balance_adjustments", "clients", "company_settings", "contract_signatures",
  "contracts", "daily_whatsapp_contacts", "date_blocks", "documents",
  "employee_payments", "employees", "event_checkouts", "expenses",
  "google_settings", "google_sync_logs", "hq_prospects", "hq_revenue_entries",
  "hq_subscription_events", "key_delivery_terms", "lead_status_history", "leads",
  "legal_acceptances", "manual_entries", "mercado_pago_settings", "meta_event_logs",
  "meta_pixel_settings", "mp_oauth_states", "mp_payment_logs", "notification_preferences",
  "payment_proofs", "payments", "pipeline_stages", "pix_settings", "push_subscriptions",
  "signature_audit_logs", "site_events", "site_sessions", "stage_automation_rules",
  "support_messages", "support_tickets", "tenant_backups", "tenant_invites",
  "tenant_onboarding", "visits", "whatsapp_connection", "whatsapp_logs",
  "whatsapp_messages", "whatsapp_templates",
  // por último: outras tabelas apontam para estes registros
  "tenant_members",
];

const STORAGE_BUCKETS = ["tenant-assets", "documents", "site-media", "payment-proofs", "support"];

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
  // Por padrão a conta de login de quem só usava esta empresa também sai,
  // para o e-mail voltar a ficar livre para um novo cadastro.
  const keepLogins = body.keepLogins === true;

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

  if (adminError) return json({ error: adminError.message }, 500);
  if (!platformAdmin) {
    return json({ error: "Apenas administradores da plataforma podem excluir empresas" }, 403);
  }

  const { data: tenant, error: tenantError } = await adminClient
    .from("tenants")
    .select("id, name, slug")
    .eq("id", tenantId)
    .maybeSingle();

  if (tenantError) return json({ error: tenantError.message }, 500);
  if (!tenant) return json({ success: true, alreadyDeleted: true });

  try {
    // Quem usava a empresa, antes de apagar os vínculos.
    const { data: members } = await adminClient
      .from("tenant_members")
      .select("user_id")
      .eq("tenant_id", tenantId);
    const memberIds = [...new Set((members ?? []).map((m: { user_id: string }) => m.user_id).filter(Boolean))];

    // Limpa tabela por tabela. Quem falhar por depender de outra volta na rodada seguinte.
    let pending = [...TENANT_TABLES];
    let lastError = "";
    for (let round = 0; round < 4 && pending.length > 0; round++) {
      const failed: string[] = [];
      for (const table of pending) {
        const { error } = await adminClient.from(table).delete().eq("tenant_id", tenantId);
        if (error && !isMissingTable(error)) {
          failed.push(table);
          lastError = `${table}: ${error.message}`;
        }
      }
      pending = failed;
    }
    if (pending.length > 0) {
      throw new Error(`Não deu para limpar ${pending.join(", ")}. ${lastError}`);
    }

    // Arquivos da empresa (logo, fotos do site, documentos, comprovantes).
    let filesRemoved = 0;
    for (const bucket of STORAGE_BUCKETS) {
      const { data: files } = await adminClient.storage.from(bucket).list(tenantId, { limit: 1000 });
      const paths = (files ?? []).map((f: { name: string }) => `${tenantId}/${f.name}`);
      if (paths.length > 0) {
        const { error } = await adminClient.storage.from(bucket).remove(paths);
        if (!error) filesRemoved += paths.length;
      }
    }

    const { error: deleteTenantError } = await adminClient.from("tenants").delete().eq("id", tenantId);
    if (deleteTenantError) throw new Error(`tenants: ${deleteTenantError.message}`);

    // Contas de login: só saem se não usavam nenhuma outra empresa e não são admin da plataforma.
    const deletedLogins: string[] = [];
    const keptLogins: string[] = [];
    if (!keepLogins) {
      for (const userId of memberIds) {
        const { count: otherTenants } = await adminClient
          .from("tenant_members")
          .select("tenant_id", { count: "exact", head: true })
          .eq("user_id", userId);
        const { data: isAdmin } = await adminClient
          .from("platform_admins")
          .select("id")
          .eq("user_id", userId)
          .maybeSingle();

        if ((otherTenants ?? 0) > 0 || isAdmin || userId === user.id) {
          keptLogins.push(userId);
          continue;
        }
        const { error } = await adminClient.auth.admin.deleteUser(userId);
        if (error) keptLogins.push(userId);
        else deletedLogins.push(userId);
      }
    }

    return json({
      success: true,
      deletedTenant: tenant,
      deletedLogins: deletedLogins.length,
      keptLogins: keptLogins.length,
      filesRemoved,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido ao excluir empresa";
    return json({ error: message }, 500);
  }
});
