import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { todayLocalStr } from "@/lib/dateUtils";

export type AlertCategory =
  | "awaiting_signature"
  | "sinal_pendente"
  | "despesa_vencida"
  | "despesa_proxima"
  | "evento_proximo"
  | "visita_amanha"
  | "orcamento_parado";

export type AlertSeverity = "danger" | "warning" | "info";

export interface AlertItem {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  subtitle: string;
  meta: string;
  actionUrl: string;
  whatsappUrl?: string;
}

function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function daysDiff(from: string, to: string): number {
  const a = new Date(from + "T12:00:00").getTime();
  const b = new Date(to + "T12:00:00").getTime();
  return Math.round((b - a) / 86400000);
}

function fmtDate(s: string) {
  return new Date(s + "T12:00:00").toLocaleDateString("pt-BR");
}

function fmtBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function whatsappUrl(phone: string, message: string) {
  const clean = phone.replace(/\D/g, "");
  const num = clean.startsWith("55") ? clean : `55${clean}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export function useAlerts() {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const today = todayLocalStr();
    const tomorrow = addDays(today, 1);
    const in7 = addDays(today, 7);
    const ago7 = addDays(today, -7);

    const [contractsRes, clientsRes, expensesRes, visitsRes, budgetsRes] = await Promise.all([
      supabase
        .from("contracts")
        .select("id, status, payment_status, event_date, event_type, payment_due_date, deposit_value, total_value, created_at, client_id")
        .eq("user_id", user.id)
        .not("status", "in", "(cancelled,expired)"),
      supabase
        .from("clients")
        .select("id, name, phone")
        .eq("user_id", user.id),
      supabase
        .from("expenses")
        .select("id, description, amount, due_date, date, paid, category")
        .eq("user_id", user.id)
        .eq("paid", false),
      supabase
        .from("visits")
        .select("id, client_name, client_phone, visit_date, visit_time, event_type_desired, status")
        .eq("user_id", user.id)
        .gte("visit_date", tomorrow)
        .lte("visit_date", tomorrow),
      supabase
        .from("budgets")
        .select("id, client_name, client_phone, event_type, final_total, updated_at, created_at")
        .eq("user_id", user.id)
        .eq("status", "sent")
        .lt("updated_at", ago7 + "T00:00:00"),
    ]);

    const contracts = contractsRes.data || [];
    const clients = clientsRes.data || [];
    const expenses = expensesRes.data || [];
    const visits = visitsRes.data || [];
    const budgets = budgetsRes.data || [];

    const clientMap: Record<string, { name: string; phone: string }> = {};
    clients.forEach(c => { clientMap[c.id] = { name: c.name, phone: c.phone }; });

    const result: AlertItem[] = [];

    // ── 1. Contratos aguardando assinatura ──────────────────────────────
    contracts
      .filter(c => c.status === "awaiting_signature")
      .forEach(c => {
        const client = clientMap[c.client_id] || { name: "Cliente", phone: "" };
        const days = daysDiff(c.created_at.slice(0, 10), today);
        result.push({
          id: `sig-${c.id}`,
          category: "awaiting_signature",
          severity: days > 3 ? "danger" : "warning",
          title: `${client.name} — ${c.event_type}`,
          subtitle: `Evento: ${fmtDate(c.event_date)}`,
          meta: days === 0 ? "Pendente hoje" : `Há ${days} dia${days !== 1 ? "s" : ""}`,
          actionUrl: `/contracts?id=${c.id}`,
        });
      });

    // ── 2. Sinal pendente / vencido ──────────────────────────────────────
    contracts
      .filter(c => c.payment_status === "pending")
      .forEach(c => {
        const client = clientMap[c.client_id] || { name: "Cliente", phone: "" };
        const overdue = c.payment_due_date ? c.payment_due_date < today : false;
        const daysOverdue = c.payment_due_date ? daysDiff(c.payment_due_date, today) : 0;

        const waMsgParts = [
          `Olá, ${client.name}! Tudo bem?`,
          `Passando para lembrar que o sinal do seu evento (${c.event_type} em ${fmtDate(c.event_date)}) no valor de ${fmtBRL(c.deposit_value)} ainda está pendente.`,
          "Quando puder, é só entrar em contato para regularizar. 😊",
        ];

        result.push({
          id: `sinal-${c.id}`,
          category: "sinal_pendente",
          severity: overdue ? "danger" : "warning",
          title: `${client.name} — ${c.event_type}`,
          subtitle: `Sinal: ${fmtBRL(c.deposit_value)} · Evento: ${fmtDate(c.event_date)}`,
          meta: overdue
            ? `Vencido há ${daysOverdue} dia${daysOverdue !== 1 ? "s" : ""}`
            : c.payment_due_date
            ? `Vence em ${fmtDate(c.payment_due_date)}`
            : "Sem data de vencimento",
          actionUrl: `/contracts?id=${c.id}`,
          whatsappUrl: client.phone ? whatsappUrl(client.phone, waMsgParts.join(" ")) : undefined,
        });
      });

    // ── 3. Despesas vencidas ─────────────────────────────────────────────
    expenses
      .filter(e => {
        const ref = (e as any).due_date || (e as any).date;
        return ref && ref < today;
      })
      .forEach(e => {
        const ref = (e as any).due_date || (e as any).date;
        const days = daysDiff(ref, today);
        result.push({
          id: `exp-ov-${e.id}`,
          category: "despesa_vencida",
          severity: "danger",
          title: `${e.description}`,
          subtitle: `${e.category} · ${fmtBRL((e as any).amount)}`,
          meta: `Vencida há ${days} dia${days !== 1 ? "s" : ""}`,
          actionUrl: `/financial-ai`,
        });
      });

    // ── 4. Despesas vencendo em até 7 dias ───────────────────────────────
    expenses
      .filter(e => {
        const ref = (e as any).due_date || (e as any).date;
        return ref && ref >= today && ref <= in7;
      })
      .forEach(e => {
        const ref = (e as any).due_date || (e as any).date;
        const days = daysDiff(today, ref);
        result.push({
          id: `exp-up-${e.id}`,
          category: "despesa_proxima",
          severity: "warning",
          title: `${e.description}`,
          subtitle: `${e.category} · ${fmtBRL((e as any).amount)}`,
          meta: days === 0 ? "Vence hoje" : `Vence em ${days} dia${days !== 1 ? "s" : ""}`,
          actionUrl: `/financial-ai`,
        });
      });

    // ── 5. Eventos nos próximos 7 dias ───────────────────────────────────
    contracts
      .filter(c => c.status === "confirmed" && c.event_date >= today && c.event_date <= in7)
      .forEach(c => {
        const client = clientMap[c.client_id] || { name: "Cliente", phone: "" };
        const days = daysDiff(today, c.event_date);
        result.push({
          id: `ev-${c.id}`,
          category: "evento_proximo",
          severity: days <= 1 ? "danger" : "info",
          title: `${client.name} — ${c.event_type}`,
          subtitle: `${fmtDate(c.event_date)} · ${fmtBRL(c.total_value)}`,
          meta: days === 0 ? "Hoje!" : days === 1 ? "Amanhã" : `Em ${days} dias`,
          actionUrl: `/contracts?id=${c.id}`,
        });
      });

    // ── 6. Visitas amanhã ────────────────────────────────────────────────
    visits.forEach(v => {
      result.push({
        id: `vis-${v.id}`,
        category: "visita_amanha",
        severity: "info",
        title: `${v.client_name} — ${v.event_type_desired || "Visita"}`,
        subtitle: `Amanhã às ${v.visit_time}`,
        meta: "Visita agendada",
        actionUrl: `/visits`,
        whatsappUrl: v.client_phone
          ? whatsappUrl(v.client_phone, `Olá, ${v.client_name}! Lembrando da sua visita amanhã às ${v.visit_time}. Aguardamos você! 😊`)
          : undefined,
      });
    });

    // ── 7. Orçamentos parados ────────────────────────────────────────────
    budgets.forEach(b => {
      const days = daysDiff(b.updated_at.slice(0, 10), today);
      result.push({
        id: `bud-${b.id}`,
        category: "orcamento_parado",
        severity: "warning",
        title: `${b.client_name} — ${b.event_type}`,
        subtitle: `${fmtBRL(b.final_total)} · Enviado e sem resposta`,
        meta: `Há ${days} dia${days !== 1 ? "s" : ""}`,
        actionUrl: `/budgets`,
        whatsappUrl: b.client_phone
          ? whatsappUrl(b.client_phone, `Olá, ${b.client_name}! Tudo bem? Passando para saber se teve alguma dúvida sobre o orçamento que enviamos. Estamos à disposição! 😊`)
          : undefined,
      });
    });

    // Sort: danger first, then warning, then info
    const order: Record<AlertSeverity, number> = { danger: 0, warning: 1, info: 2 };
    result.sort((a, b) => order[a.severity] - order[b.severity]);

    setAlerts(result);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { alerts, loading, totalCount: alerts.length, refresh: load };
}
