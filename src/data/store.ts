import { supabase, getSafeSession } from "@/integrations/supabase/client";
import { getUtmForDb } from "@/lib/utmTracker";
import { todayLocalStr } from "@/lib/dateUtils";

// Helper to get current user id and tenant id — returns null instead of throwing
export const getAuthContext = async (): Promise<{ userId: string; tenantId: string | null } | null> => {
  const { data: { session } } = await getSafeSession();
  const user = session?.user;
  if (!user) return null;
  const { data: memberships, error } = await (supabase as any)
    .from('tenant_members')
    .select('tenant_id')
    .eq('user_id', user.id)
    .eq('is_active', true);
  if (error) {
    console.error('[store] getAuthContext membership error:', error);
    return { userId: user.id, tenantId: null };
  }

  const tenantIds = [...new Set((memberships || []).map((row: { tenant_id: string }) => row.tenant_id).filter(Boolean))];
  if (tenantIds.length === 0) return { userId: user.id, tenantId: null };
  if (tenantIds.length === 1) return { userId: user.id, tenantId: tenantIds[0] };

  // Resolve the active company from the CRM route when the user belongs to multiple companies.
  const pathSegments = window.location.pathname.split('/').filter(Boolean);
  const storedSlug = localStorage.getItem('tenant_slug');
  const { data: tenants, error: tenantsError } = await (supabase as any)
    .from('tenants')
    .select('id, slug')
    .in('id', tenantIds);
  if (tenantsError) {
    console.error('[store] getAuthContext tenant lookup error:', tenantsError);
    return { userId: user.id, tenantId: null };
  }
  const selected = (tenants || []).find((tenant: { id: string; slug: string }) => pathSegments.includes(tenant.slug))
    || (tenants || []).find((tenant: { id: string; slug: string }) => tenant.slug === storedSlug);
  return { userId: user.id, tenantId: selected?.id ?? null };
};

// CLIENTS
export const getClients = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("clients").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) { console.error('[store] getClients error:', error); return []; }
  return (data || []).map(mapClient);
};

// Cliente repetido (mesmo CPF ou WhatsApp no espaço): o banco não deixa duplicar, a tela mostra quem já existe
export class DuplicateClientError extends Error {
  constructor(public existingId: string, public existingName: string, public match: 'cpf' | 'telefone') {
    super(`Já existe um cliente com esse ${match === 'cpf' ? 'CPF' : 'WhatsApp'}: ${existingName}.`);
    this.name = 'DuplicateClientError';
  }
}
export const findClientMatch = async (tenantId: string, cpf?: string, phone?: string, exceptId?: string) => {
  const { data } = await (supabase as any).rpc('find_client_match', { p_tenant: tenantId, p_cpf: cpf || '', p_phone: phone || '', p_except: exceptId || null });
  const row = Array.isArray(data) ? data[0] : null;
  return row ? { id: row.id as string, name: row.name as string, match: row.match as 'cpf' | 'telefone' } : null;
};
const friendlyClientError = (error: { code?: string; message: string }) =>
  error.code === '23505' ? new Error(/cpf/i.test(error.message) ? 'Já existe um cliente com esse CPF.' : 'Já existe um cliente com esse WhatsApp.') : new Error(error.message);

export const addClient = async (c: { name: string; cpf: string; phone: string; email?: string; notes: string; address?: string; address_street?: string; address_number?: string; address_complement?: string; address_neighborhood?: string; address_city?: string; address_state?: string; address_zip?: string; utm_source?: string }) => {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error("Usuário não autenticado. Faça login novamente.");
  if (!ctx.tenantId) throw new Error("Usuário sem empresa (tenant) vinculada. Entre em contato com o suporte.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const utm = getUtmForDb();
  const dup = await findClientMatch(tenantId, c.cpf, c.phone);
  if (dup) throw new DuplicateClientError(dup.id, dup.name, dup.match);
  const { data, error } = await supabase.from("clients").insert({ ...utm, ...c, user_id: userId, tenant_id: tenantId } as any).select().single();
  if (error) {
    console.error('[store] addClient error:', error);
    throw friendlyClientError(error);
  }
  return mapClient(data);
};

export const updateClient = async (id: string, data: Record<string, any>) => {
  const { error } = await supabase.from("clients").update(data as any).eq("id", id);
  if (error) throw friendlyClientError(error);
};

export const deleteClient = async (id: string) => {
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw error;
};

// CONTRACTS
export const getContracts = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("contracts").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapContract);
};

export const addContract = async (c: {
  clientId: string; eventType: string; eventDate: string; eventDateEnd?: string;
  rentalType?: string; eventTime: string;
  guestCount: number; totalValue: number; depositPercent: number;
  status: string; paymentStatus: string;
  visitId?: string; source?: string;
}) => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const depositValue = (c.totalValue * c.depositPercent) / 100;
  const utm = getUtmForDb();

  // Auto-copy origin: source param > client.utm_source > visit.lead_source > "Orgânico"
  let source = c.source || "";
  if (!source && c.clientId) {
    try {
      const { data: clientData } = await supabase.from("clients").select("utm_source").eq("id", c.clientId).single();
      if (clientData?.utm_source) source = clientData.utm_source;
    } catch {}
  }
  if (!source && c.visitId) {
    try {
      const { data: visitData } = await supabase.from("visits" as any).select("lead_source").eq("id", c.visitId).single() as any;
      if (visitData?.lead_source) source = visitData.lead_source;
    } catch {}
  }
  if (!source) source = "Orgânico";

  // Set reserved_until to 24h from now
  let reservationHours = 24;
  try {
    const { data: tenantData } = await supabase.from("tenants").select("settings").eq("id", tenantId).single();
    if (tenantData?.settings) {
      const sett = typeof tenantData.settings === "string" 
        ? JSON.parse(tenantData.settings) 
        : tenantData.settings;
        
      if (sett && sett.reservation_hours) {
        reservationHours = parseInt(sett.reservation_hours, 10) || 24;
      }
    }
  } catch (e) {}
  const reservedUntil = new Date(Date.now() + reservationHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase.from("contracts").insert({
    user_id: userId,
    tenant_id: tenantId,
    client_id: c.clientId,
    event_type: c.eventType,
    event_date: c.eventDate,
    event_date_end: c.eventDateEnd || null,
    rental_type: c.rentalType || "Locação (1 dia)",
    event_time: c.eventTime,
    guest_count: c.guestCount,
    total_value: c.totalValue,
    deposit_percent: c.depositPercent,
    deposit_value: depositValue,
    remaining_value: c.totalValue,
    status: c.status,
    payment_status: c.paymentStatus,
    visit_id: c.visitId || null,
    source: source,
    reserved_until: reservedUntil,
    ...utm,
  } as any).select().single();
  if (error) throw error;

  return mapContract(data);
};

export const deleteContract = async (id: string) => {
  // With CASCADE DELETE configured, this removes all related records automatically
  const { error } = await supabase.from("contracts").delete().eq("id", id);
  if (error) throw error;
};

export const getContractsByClient = async (clientId: string) => {
  const { data, error } = await supabase.from("contracts").select("id, status").eq("client_id", clientId);
  if (error) throw error;
  return data || [];
};

export const updateContract = async (id: string, updates: Record<string, any>) => {
  // Map camelCase to snake_case
  const mapped: Record<string, any> = {};
  const keyMap: Record<string, string> = {
    clientId: "client_id", eventType: "event_type", eventDate: "event_date",
    eventDateEnd: "event_date_end", rentalType: "rental_type",
    eventTime: "event_time", guestCount: "guest_count", totalValue: "total_value",
    depositPercent: "deposit_percent", depositValue: "deposit_value",
    remainingValue: "remaining_value", paymentStatus: "payment_status",
    cancelledAt: "cancelled_at", cancelledBy: "cancelled_by",
    visitId: "visit_id", source: "source",
    reservedUntil: "reserved_until",
  };
  const dateFields = new Set(["event_date", "event_date_end", "cancelled_at", "reserved_until"]);
  for (const [k, v] of Object.entries(updates)) {
    const dbKey = keyMap[k] || k;
    // Convert empty strings to null for date/timestamp columns to avoid Postgres errors
    if (dateFields.has(dbKey) && (v === "" || v === undefined)) {
      mapped[dbKey] = null;
    } else {
      mapped[dbKey] = v;
    }
  }

  // Handle cancellation — remove associated payments
  if (updates.status === "cancelled") {
    await supabase.from("payments").delete().eq("contract_id", id);
    mapped.payment_status = "pending";
    mapped.remaining_value = 0;
  }

  // Payment status changed — preserve existing payments, only add the difference
  if (updates.paymentStatus !== undefined && updates.status !== "cancelled") {
    const ctx = await getAuthContext();
    if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
    const userId = ctx.userId;
    const tenantId = ctx.tenantId!;

    const contractRes = await supabase.from("contracts").select("*").eq("id", id).single();
    if (contractRes.data) {
      const contract = mapContract(contractRes.data);

      // Get current total paid (preserve historical payments)
      const { data: existingPayments } = await supabase.from("payments").select("amount").eq("contract_id", id);
      const currentPaid = (existingPayments || []).reduce((s, p) => s + Number(p.amount || 0), 0);

      if (updates.paymentStatus === "deposit_paid") {
        const depositValue = (contract.totalValue * contract.depositPercent) / 100;
        const diff = depositValue - currentPaid;
        if (diff > 0.009) {
          await supabase.from("payments").insert({
            user_id: userId, tenant_id: tenantId, contract_id: id, amount: diff,
            date: todayLocalStr(),
            description: currentPaid > 0 ? "Complemento do sinal" : "Sinal pago automaticamente",
          });
        }
        // If currentPaid already >= depositValue, do not delete or alter history
        const newTotal = Math.max(currentPaid, depositValue);
        mapped.remaining_value = Math.max(0, contract.totalValue - newTotal);

      } else if (updates.paymentStatus === "paid_full") {
        const diff = contract.totalValue - currentPaid;
        if (diff > 0.009) {
          await supabase.from("payments").insert({
            user_id: userId, tenant_id: tenantId, contract_id: id, amount: diff,
            date: todayLocalStr(),
            description: currentPaid > 0 ? "Pagamento do valor restante" : "Pagamento total registrado automaticamente",
          });
        }
        mapped.remaining_value = 0;
      } else if (updates.paymentStatus === "pending") {
        // Reverting to pending clears history
        await supabase.from("payments").delete().eq("contract_id", id);
        mapped.remaining_value = contract.totalValue;
      }
    }
  }

  const { error } = await supabase.from("contracts").update(mapped as any).eq("id", id);
  if (error) throw error;
};

// PAYMENTS
export const getPayments = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("payments").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapPayment);
};

export const addPayment = async (p: { contractId: string; amount: number; date: string; description: string }) => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const { data, error } = await supabase.from("payments").insert({
    user_id: userId,
    tenant_id: tenantId,
    contract_id: p.contractId,
    amount: p.amount,
    date: p.date,
    description: p.description,
  }).select().single();
  if (error) throw error;

  // Update contract remaining value and payment status
  const allPayments = await supabase.from("payments").select("amount").eq("contract_id", p.contractId);
  const contractRes = await supabase.from("contracts").select("total_value").eq("id", p.contractId).single();
  
  if (allPayments.data && contractRes.data) {
    const totalPaid = allPayments.data.reduce((s, pay) => s + Number(pay.amount), 0);
    const remaining = Math.max(0, Number(contractRes.data.total_value) - totalPaid);
    let paymentStatus = "pending";
    if (remaining <= 0) paymentStatus = "paid_full";
    else if (totalPaid > 0) paymentStatus = "deposit_paid";
    await supabase.from("contracts").update({ remaining_value: remaining, payment_status: paymentStatus }).eq("id", p.contractId);
  }

  return mapPayment(data);
};

// DOCUMENTS
export const getDocuments = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("documents").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapDocument);
};

export const addDocumentFromBlob = async (d: { contractId: string; name: string; type: string; file: File }) => {
  return addDocument(d);
};

export const addDocument = async (d: { contractId: string; name: string; type: string; file: File }) => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const fileExt = d.file.name.split(".").pop();
  const filePath = `${userId}/${d.contractId}/${Date.now()}.${fileExt}`;

  // Upload file to storage
  const { error: uploadError } = await supabase.storage
    .from("documents")
    .upload(filePath, d.file);
  if (uploadError) throw uploadError;

  // Save document record
  const { data, error } = await supabase.from("documents").insert({
    user_id: userId,
    tenant_id: tenantId,
    contract_id: d.contractId,
    name: d.name,
    type: d.type,
    file_name: filePath,
  }).select().single();
  if (error) throw error;
  return mapDocument(data);
};

export const getDocumentSignedUrl = async (filePath: string) => {
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(filePath, 3600);
  if (error) throw error;
  return data.signedUrl;
};

export const deleteDocument = async (id: string, filePath: string) => {
  await supabase.storage.from("documents").remove([filePath]);
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) throw error;
};

// EXPENSES
export const getExpenses = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("expenses").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapExpense);
};

export const addExpense = async (e: { description: string; category: string; amount: number; date: string }) => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const { data, error } = await supabase.from("expenses").insert({ ...e, user_id: userId, tenant_id: tenantId }).select().single();
  if (error) throw error;
  return mapExpense(data);
};

export const deleteExpense = async (id: string) => {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw error;
};

export const updateExpense = async (
  id: string,
  updates: Partial<{
    description: string;
    category: string;
    amount: number;
    date: string;
    due_date: string | null;
    paid: boolean;
    paid_date: string | null;
    employee_id: string | null;
    subcategory: string;
    parent_expense_id: string | null;
  }>
) => {
  const { error } = await supabase.from("expenses").update(updates as any).eq("id", id);
  if (error) throw error;
};

export const markExpensePaid = async (id: string, paidDate: string) => {
  const { error } = await supabase.from("expenses").update({ paid: true, paid_date: paidDate } as any).eq("id", id);
  if (error) throw error;
};

export const markExpensesPaidBulk = async (ids: string[], paidDate: string) => {
  if (!ids.length) return;
  const { error } = await supabase.from("expenses").update({ paid: true, paid_date: paidDate } as any).in("id", ids);
  if (error) throw error;
};

export const markExpenseUnpaid = async (id: string) => {
  const { error } = await supabase.from("expenses").update({ paid: false, paid_date: null } as any).eq("id", id);
  if (error) throw error;
};

// MANUAL ENTRIES
export const getManualEntries = async () => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) return [];
  const { data, error } = await supabase.from("manual_entries").select("*").eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapManualEntry);
};

export const addManualEntry = async (e: {
  description: string; category: string; amount: number; date: string;
  paymentMethod: string; notes: string;
}) => {
  const ctx = await getAuthContext();
  if (!ctx?.tenantId) throw new Error("Sessão expirada. Faça login novamente.");
  const userId = ctx.userId;
  const tenantId = ctx.tenantId!;
  const { data, error } = await supabase.from("manual_entries").insert({
    user_id: userId,
    tenant_id: tenantId,
    description: e.description,
    category: e.category,
    amount: e.amount,
    date: e.date,
    payment_method: e.paymentMethod,
    notes: e.notes,
  }).select().single();
  if (error) throw error;
  return mapManualEntry(data);
};

export const deleteManualEntry = async (id: string) => {
  const { error } = await supabase.from("manual_entries").delete().eq("id", id);
  if (error) throw error;
};

// FINANCIAL HELPERS — exclude payments from cancelled contracts
export const getActivePayments = async () => {
  const [payments, contracts] = await Promise.all([getPayments(), getContracts()]);
  const cancelledIds = new Set(contracts.filter(c => c.status === "cancelled").map(c => c.id));
  return payments.filter(p => !cancelledIds.has(p.contractId));
};

export const getTotalEntries = async (): Promise<number> => {
  const activePayments = await getActivePayments();
  const manual = await getManualEntries();
  return activePayments.reduce((s, p) => s + p.amount, 0) + manual.reduce((s, e) => s + e.amount, 0);
};

export const getTotalExpenses = async (): Promise<number> => {
  const expenses = await getExpenses();
  return expenses.reduce((s, e) => s + e.amount, 0);
};

export const getBalance = async (): Promise<number> => {
  const totalIn = await getTotalEntries();
  const totalOut = await getTotalExpenses();
  return totalIn - totalOut;
};

// Mappers: snake_case DB rows → camelCase app types
function mapClient(row: any) {
  return {
    id: row.id,
    name: row.name,
    cpf: row.cpf || "",
    phone: row.phone || "",
    email: row.email || "",
    address: row.address || "",
    addressStreet: row.address_street || "",
    addressNumber: row.address_number || "",
    addressComplement: row.address_complement || "",
    addressNeighborhood: row.address_neighborhood || "",
    addressCity: row.address_city || "",
    addressState: row.address_state || "",
    addressZip: row.address_zip || "",
    notes: row.notes || "",
    createdAt: row.created_at,
    utmSource: row.utm_source || "",
  };
}

function mapContract(row: any) {
  return {
    id: row.id,
    clientId: row.client_id,
    eventType: row.event_type,
    eventDate: row.event_date,
    eventDateEnd: row.event_date_end || undefined,
    rentalType: row.rental_type || "Locação (1 dia)",
    eventTime: row.event_time || "",
    guestCount: Number(row.guest_count),
    totalValue: Number(row.total_value),
    depositPercent: Number(row.deposit_percent),
    depositValue: Number(row.deposit_value),
    remainingValue: Number(row.remaining_value),
    status: row.status,
    paymentStatus: row.payment_status,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
    cancelledBy: row.cancelled_by,
    visitId: row.visit_id || null,
    source: row.source || "",
    extras: Array.isArray(row.extras) ? row.extras : [],
    utmSource: row.utm_source || "",
    utmCampaign: row.utm_campaign || "",
    utmMedium: row.utm_medium || "",
    utmContent: row.utm_content || "",
    utmTerm: row.utm_term || "",
    fbclid: row.fbclid || "",
    metaCampaignId: row.meta_campaign_id || "",
    metaAdsetId: row.meta_adset_id || "",
    metaAdId: row.meta_ad_id || "",
    paymentChoice: row.payment_choice || "",
    paymentMethodSelected: row.payment_method_selected || "",
    paymentDueDate: row.payment_due_date || "",
    paymentFollowupRequired: row.payment_followup_required || false,
    reservedUntil: row.reserved_until || undefined,
  };
}

function mapPayment(row: any) {
  return {
    id: row.id,
    contractId: row.contract_id,
    amount: Number(row.amount),
    date: row.date,
    description: row.description || "",
    createdAt: row.created_at,
  };
}

function mapDocument(row: any) {
  return {
    id: row.id,
    contractId: row.contract_id,
    name: row.name,
    type: row.type,
    fileName: row.file_name || "",
    createdAt: row.created_at,
  };
}

function mapExpense(row: any) {
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    amount: Number(row.amount),
    date: row.date,
    createdAt: row.created_at,
    paid: !!row.paid,
    paidDate: row.paid_date || null,
    employeeId: row.employee_id || null,
    subcategory: row.subcategory || "",
    parentExpenseId: row.parent_expense_id || null,
    installmentNumber: row.installment_number || null,
    totalInstallments: row.total_installments || null,
  };
}

function mapManualEntry(row: any) {
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    amount: Number(row.amount),
    date: row.date,
    paymentMethod: row.payment_method,
    notes: row.notes || "",
    createdAt: row.created_at,
  };
}
