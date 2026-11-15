import { DashboardCharts } from "@/components/dashboard/DashboardCharts";
import { useEffect, useState, useMemo, useCallback } from "react";
import { parseLocalDate, formatDateBR } from "@/lib/dateUtils";
import {
  FileText, CheckCircle, Clock, CalendarDays, TrendingUp, TrendingDown, Wallet,
  Plus, DollarSign, AlertTriangle, ArrowRight, Receipt, Users, MessageCircle, Save, UserRound,
  Zap, BookOpen, Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getContracts, getClients, getTotalEntries, getTotalExpenses, getBalance, getActivePayments, getManualEntries, getExpenses } from "@/data/store";
import { getVisits } from "@/data/visitStore";
import type { Contract } from "@/types";
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUS_COLORS } from "@/types";
import { format, parseISO, startOfMonth, subMonths, isBefore, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/hooks/useAuth";
import { KpiCard } from "@/components/ui/fc-components";
import { GettingStarted } from "@/components/onboarding/GettingStarted";

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface MonthlyData {
  month: string;
  label: string;
  entradas: number;
  saidas: number;
  saldo: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const {
  isTrialing,
  trialDaysLeft,
  tenant,
  isPlatformAdmin,
} = useTenant();
  const { user } = useAuth();
  const tenantPath = useCallback((path: string) => {
    const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
    return slug ? `/${slug}${path}` : path;
  }, [tenant?.slug]);
  const firstName =
    (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] ||
    user?.email?.split("@")[0] ||
    "visitante";

  const todayFormatted = useMemo(() => {

  return new Date().toLocaleDateString(
    "pt-BR",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
    }
  );

}, []);

  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [upcoming, setUpcoming] = useState<(Contract & { clientName: string })[]>([]);
  const [pendingPayments, setPendingPayments] = useState<(Contract & { clientName: string })[]>([]);
  const [financialSummary, setFinancialSummary] = useState({ totalIn: 0, totalOut: 0, balance: 0 });
  const [confirmed, setConfirmed] = useState(0);
  const [awaiting, setAwaiting] = useState(0);
  const [futureCount, setFutureCount] = useState(0);
  const [ticketMedio, setTicketMedio] = useState(0);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [alerts, setAlerts] = useState<{ unsignedCount: number; urgentPayments: number }>({ unsignedCount: 0, urgentPayments: 0 });
  const [billingAlerts, setBillingAlerts] = useState<{ payLater: (Contract & { clientName: string })[]; partialDeposit: (Contract & { clientName: string })[] }>({ payLater: [], partialDeposit: [] });

  const [visitToContractRate, setVisitToContractRate] = useState<number | null>(null);
  const [visitToContractDetail, setVisitToContractDetail] = useState({ visits: 0, converted: 0 });
  const [whatsappToVisitRate, setWhatsappToVisitRate] = useState<number | null>(null);
  const [whatsappToVisitDetail, setWhatsappToVisitDetail] = useState({ whatsapp: 0, visits: 0 });

  const [waDate, setWaDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const [waCount, setWaCount] = useState("");
  const [waSaving, setWaSaving] = useState(false);
  const [funcDateFrom, setFuncDateFrom] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [funcDateTo, setFuncDateTo] = useState(() => {
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  });
  const [empTotalDue, setEmpTotalDue] = useState(0);
  const [empTotalPaid, setEmpTotalPaid] = useState(0);

  const loadWhatsAppConversion = useCallback(async (date: string, visitsData?: any[]) => {
    try {
      if (!tenant?.id) return;

      const { data } = await (supabase.from("daily_whatsapp_contacts" as any) as any)
        .select("contact_count")
        .eq("tenant_id", tenant.id)
        .eq("contact_date", date)
        .maybeSingle();

      const contactCount = data?.contact_count || 0;

      let dayVisits: any[];
      if (visitsData) {
        dayVisits = visitsData;
      } else {
        dayVisits = await getVisits();
      }
      const visitsOnDate = dayVisits.filter((v) => {
        const created = new Date(v.createdAt);
        const createdStr = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, "0")}-${String(created.getDate()).padStart(2, "0")}`;
        return createdStr === date;
      }).length;

      if (contactCount > 0) {
        setWhatsappToVisitRate(Math.round((visitsOnDate / contactCount) * 100));
      } else {
        setWhatsappToVisitRate(null);
      }
      setWhatsappToVisitDetail({ whatsapp: contactCount, visits: visitsOnDate });

      if (contactCount > 0) {
        setWaCount(String(contactCount));
      } else {
        setWaCount("");
      }
    } catch (err) {
  console.error(
  '[Dashboard]',
  err instanceof Error
    ? err.message
    : JSON.stringify(err, null, 2)
);
}
  }, [tenant?.id]);

    const loadData = useCallback(async () => {
      if (!tenant?.id) { setLoading(false); return; }
      try {
        const [allContracts, clients, totalIn, totalOut, balance, activePayments, manualEntries, expenses, visits] = await Promise.all([
          getContracts(), getClients(), getTotalEntries(), getTotalExpenses(), getBalance(),
          getActivePayments(), getManualEntries(), getExpenses(), getVisits(),
        ]);

        const active = allContracts.filter((c) => c.status !== "cancelled");
        const clientMap = Object.fromEntries(clients.map((c) => [c.id, c.name]));
        const conf = active.filter((c) => c.status === "confirmed").length;
        const awaitPay = active.filter(
          (c) => c.paymentStatus === "pending" || c.paymentStatus === "deposit_paid"
        ).length;
        const future = active.filter(
          (c) => parseLocalDate(c.eventDate) >= new Date()
        );

        const unsignedCount = active.filter(
          (c) => c.status === "awaiting_signature" || c.status === "awaiting_documents"
        ).length;
        const sevenDaysFromNow = addDays(new Date(), 7);
        const urgentPayments = active.filter(
          (c) => c.paymentStatus !== "paid_full" && parseLocalDate(c.eventDate) <= sevenDaysFromNow && parseLocalDate(c.eventDate) >= new Date()
        ).length;
        setAlerts({ unsignedCount, urgentPayments });

        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

        const payLaterContracts = active.filter(c =>
          c.paymentChoice === "pagar_depois" &&
          c.paymentStatus !== "paid_full" &&
          c.paymentDueDate &&
          c.paymentDueDate <= todayStr
        ).map(c => ({ ...c, clientName: clientMap[c.clientId] || "—" }));

        const partialDepositContracts = active.filter(c => {
          if (c.paymentStatus === "paid_full" || c.paymentStatus === "pending") return false;
          const depositValue = (c.totalValue * c.depositPercent) / 100;
          const paid = c.totalValue - c.remainingValue;
          return paid > 0 && paid < depositValue;
        }).map(c => ({ ...c, clientName: clientMap[c.clientId] || "—" }));

        setBillingAlerts({ payLater: payLaterContracts, partialDeposit: partialDepositContracts });

        setContracts(active);
        setConfirmed(conf);
        setAwaiting(awaitPay);
        setFutureCount(future.length);
        setFinancialSummary({ totalIn, totalOut, balance });
        setTicketMedio(active.length > 0 ? active.reduce((s, c) => s + c.totalValue, 0) / active.length : 0);

        setUpcoming(
          future
            .sort((a, b) => parseLocalDate(a.eventDate).getTime() - parseLocalDate(b.eventDate).getTime())
            .slice(0, 5)
            .map((c) => ({ ...c, clientName: clientMap[c.clientId] || "—" }))
        );

        setPendingPayments(
          active
            .filter((c) => c.paymentStatus !== "paid_full")
            .sort((a, b) => parseLocalDate(a.eventDate).getTime() - parseLocalDate(b.eventDate).getTime())
            .slice(0, 5)
            .map((c) => ({ ...c, clientName: clientMap[c.clientId] || "—" }))
        );

        const allVisits = visits.filter((v) => v.status === "Confirmada" || v.status === "Convertida em contrato");
        const activeVisitIds = new Set(
          active.filter((c) => c.visitId).map((c) => c.visitId)
        );
        const convertedVisits = allVisits.filter((v) =>
          activeVisitIds.has(v.id) || v.status === "Convertida em contrato"
        ).length;

        if (allVisits.length > 0) {
          setVisitToContractRate(Math.round((convertedVisits / allVisits.length) * 100));
          setVisitToContractDetail({ visits: allVisits.length, converted: convertedVisits });
        }

        await loadWhatsAppConversion(waDate, visits);

        const now = new Date();
        const months: MonthlyData[] = [];
        for (let i = 5; i >= 0; i--) {
          const monthStart = startOfMonth(subMonths(now, i));
          const monthEnd = startOfMonth(subMonths(now, i - 1));
          const label = format(monthStart, "MMM yy", { locale: ptBR });

          const monthEntries = activePayments.filter((p) => {
            const d = parseISO(p.date);
            return !isBefore(d, monthStart) && isBefore(d, monthEnd);
          }).reduce((s, p) => s + p.amount, 0);

          const monthManual = manualEntries.filter((e) => {
            const d = parseISO(e.date);
            return !isBefore(d, monthStart) && isBefore(d, monthEnd);
          }).reduce((s, e) => s + e.amount, 0);

          const monthExp = expenses.filter((e) => {
            const d = parseISO(e.date);
            return !isBefore(d, monthStart) && isBefore(d, monthEnd);
          }).reduce((s, e) => s + e.amount, 0);

          const entradas = monthEntries + monthManual;
          months.push({
            month: format(monthStart, "yyyy-MM"),
            label,
            entradas,
            saidas: monthExp,
            saldo: entradas - monthExp,
          });
        }
        setMonthlyData(months);
      } catch (err) {

  console.error(
    '[Dashboard]',
    err instanceof Error
      ? err.message
      : JSON.stringify(err, null, 2)
  );

} finally {
        setLoading(false);
      }
   }, [tenant?.id, waDate, loadWhatsAppConversion]);

    useEffect(() => {
  loadData();
}, [loadData]);

  const handleSaveWhatsAppCount = async () => {
    if (!waDate || !waCount) { toast.error("Preencha a data e a quantidade"); return; }
    setWaSaving(true);
    try {
      if (!tenant?.id) throw new Error("Não autenticado");

      const { data: existing } = await (supabase.from("daily_whatsapp_contacts" as any) as any)
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("contact_date", waDate)
        .maybeSingle();

      if (existing) {
        await (supabase.from("daily_whatsapp_contacts" as any) as any)
          .update({ contact_count: parseInt(waCount) })
          .eq("id", existing.id);
      } else {
        await (supabase.from("daily_whatsapp_contacts" as any) as any)
          .insert({ tenant_id: tenant.id, contact_date: waDate, contact_count: parseInt(waCount) });
      }

      toast.success("Contatos WhatsApp salvos!");
      await loadWhatsAppConversion(waDate);
    } catch {
      toast.error("Erro ao salvar");
    } finally {
      setWaSaving(false);
    }
  };

  const handleWaDateChange = async (newDate: string) => {
    setWaDate(newDate);
    await loadWhatsAppConversion(newDate);
  };

  const funcStart = useMemo(
  () => new Date(funcDateFrom + "T00:00:00"),
  [funcDateFrom]
);

const funcEnd = useMemo(
  () => new Date(funcDateTo + "T23:59:59"),
  [funcDateTo]
);
  const contratosFechadosDash = useMemo(() => {
  return contracts.filter(c => {
    const d = new Date(c.createdAt);
    return d >= funcStart && d <= funcEnd;
  });
}, [contracts, funcStart, funcEnd]);

  useEffect(() => {
    const loadEmpData = async () => {
      if (!tenant?.id) return;

      const { data: empData } = await (supabase.from("employees" as any) as any)
        .select("*").eq("tenant_id", tenant.id).eq("is_active", true);
      const { data: payData } = await (supabase.from("employee_payments" as any) as any)
        .select("*").eq("tenant_id", tenant.id);

      const employees = empData || [];
      const empPayments = payData || [];

      let totalDue = 0;
      let totalPaid = 0;
      for (const emp of employees) {
        if (emp.payment_type === "por_contrato") {
          totalDue += contratosFechadosDash.length * Number(emp.payment_value);
        } else if (emp.payment_type === "fixo_mensal") {
          totalDue += Number(emp.payment_value);
        }
        totalPaid += empPayments
          .filter((p: any) => p.employee_id === emp.id && new Date(p.date) >= funcStart && new Date(p.date) <= funcEnd)
          .reduce((s: number, p: any) => s + Number(p.amount), 0);
      }
      setEmpTotalDue(totalDue);
      setEmpTotalPaid(totalPaid);
    };
    loadEmpData();
  }, [funcDateFrom, funcDateTo, contratosFechadosDash.length, tenant?.id]);

  const funcFaltaDash = Math.max(0, empTotalDue - empTotalPaid);

const goContracts = useCallback(
  () => navigate(tenantPath("/contracts")),
  [navigate, tenantPath]
);

const goFinancial = useCallback(
  () => navigate(tenantPath("/financial")),
  [navigate, tenantPath]
);

const goAgenda = useCallback(
  () => navigate(tenantPath("/agenda")),
  [navigate, tenantPath]
);

  const statCards = useMemo(() => [
  {
    label: "Contratos",
    value: contracts.length,
    sub: "Ativos no total",
    icon: FileText,
    iconBg: { backgroundColor: "#EEF2FF" },
    iconColor: { color: "#4F46E5" },
    onClick: goContracts,
  },
  {
    label: "Confirmados",
    value: confirmed,
    sub: "Eventos confirmados",
    icon: CheckCircle,
    iconBg: { backgroundColor: "#F0FDF4" },
    iconColor: { color: "#16A34A" },
    onClick: goContracts,
  },
  {
    label: "Aguardando",
    value: awaiting,
    sub: "Pagamento pendente",
    icon: Clock,
    iconBg: { backgroundColor: "#FFF7ED" },
    iconColor: { color: "#EA580C" },
    onClick: goFinancial,
  },
  {
    label: "Próximos",
    value: futureCount,
    sub: "Eventos futuros",
    icon: CalendarDays,
    iconBg: { backgroundColor: "#FDF4FF" },
    iconColor: { color: "#9333EA" },
    onClick: goAgenda,
  },
], [
  contracts.length,
  confirmed,
  awaiting,
  futureCount,
  goContracts,
  goFinancial,
  goAgenda,
]);

  const finCards = useMemo(() => [
  {
    label: "Receita",
    value: fmt(financialSummary.totalIn),
    icon: TrendingUp,
    iconBg: "bg-success/10",
    iconColor: "text-success",
    valueColor: "text-success",
  },
  {
    label: "Despesas",
    value: fmt(financialSummary.totalOut),
    icon: TrendingDown,
    iconBg: "bg-danger/10",
    iconColor: "text-danger",
    valueColor: "text-danger",
  },
  {
    label: "Lucro líquido",
    value: fmt(financialSummary.balance - empTotalPaid),
    icon: Wallet,
    iconBg: "bg-primary/10",
    iconColor: "text-primary",
    valueColor:
      (financialSummary.balance - empTotalPaid) >= 0
        ? "text-primary"
        : "text-danger",
  },
  {
    label: "Ticket médio",
    value: fmt(ticketMedio),
    icon: Receipt,
    iconBg: "bg-gold/10",
    iconColor: "text-gold-dark",
    valueColor: "text-foreground",
  },
], [
  financialSummary.totalIn,
  financialSummary.totalOut,
  financialSummary.balance,
  empTotalPaid,
  ticketMedio
]);

  return (
    <div className="animate-fade-in space-y-6">

      {/* ─── Header ─── */}
      <div className="flex flex-wrap items-end justify-between gap-4 fc-reveal">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>
            Olá, {firstName}!
          </h1>
          <p className="text-sm mt-0.5 capitalize" style={{ color: 'var(--fc-text-500)' }}>
            {todayFormatted}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(tenantPath("/contracts"))} className="gap-1.5 h-9 rounded-xl text-xs">
            <Plus size={14} /> Novo contrato
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(tenantPath("/financial"))} className="gap-1.5 h-9 rounded-xl text-xs">
            <DollarSign size={14} /> Pagamento
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(tenantPath("/agenda"))} className="gap-1.5 h-9 rounded-xl text-xs">
            <CalendarDays size={14} /> Agenda
          </Button>
          <Button
  size="sm"
  variant="outline"
  onClick={() => window.dispatchEvent(new CustomEvent('festcore:start-tour'))}
  className="gap-1.5 h-9 rounded-xl text-xs"
>
            <BookOpen size={14} /> Ver tutorial
          </Button>
          {isPlatformAdmin && (
  <Button
    size="sm"
    variant="outline"
    onClick={() => navigate("/admin")}
    className="gap-1.5 h-9 rounded-xl text-xs border-red-200 text-red-600 hover:bg-red-50"
  >
    <Shield size={14} />
    Área Admin
  </Button>
)}
        </div>
      </div>

      <GettingStarted />

      {/* ─── Trial banner ─── */}
      {isTrialing && (
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4"
          style={{ background: "linear-gradient(135deg, #5B50F0 0%, #7A5AF8 100%)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Zap size={18} className="text-white shrink-0" fill="currentColor" />
            <div>
              <p className="text-white text-sm font-semibold">Trial gratuito — {trialDaysLeft} dias restantes</p>
              <p className="text-xs text-white/70">Assine um plano para continuar usando após o período</p>
            </div>
          </div>
          <button
            onClick={() => navigate(tenantPath("/settings?tab=plano"))}
            className="shrink-0 bg-white text-[#5B50F0] px-4 py-2 rounded-xl text-sm font-bold hover:bg-white/90 transition-colors whitespace-nowrap"
          >
            Ver Planos →
          </button>
        </div>
      )}

      {/* ─── Alerts ─── */}
      {(alerts.unsignedCount > 0 || alerts.urgentPayments > 0) && (
        <div className="flex flex-wrap gap-2.5">
          {alerts.unsignedCount > 0 && (
            <button
              onClick={() => navigate(tenantPath("/contracts"))}
              className="flex items-center gap-2.5 rounded-xl border border-warning/20 bg-warning/5 px-4 py-2.5 text-xs hover:bg-warning/10 transition-all duration-200 group"
            >
              <AlertTriangle size={14} className="text-warning" />
              <span className="text-warning font-medium">{alerts.unsignedCount} aguardando assinatura</span>
              <ArrowRight size={12} className="text-warning/40 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
          {alerts.urgentPayments > 0 && (
            <button
              onClick={() => navigate(tenantPath("/contracts?payment=pending_urgent"))}
              className="flex items-center gap-2.5 rounded-xl border border-danger/20 bg-danger/5 px-4 py-2.5 text-xs hover:bg-danger/10 transition-all duration-200 group"
            >
              <AlertTriangle size={14} className="text-danger" />
              <span className="text-danger font-medium">{alerts.urgentPayments} pagamento{alerts.urgentPayments > 1 ? "s" : ""} urgente{alerts.urgentPayments > 1 ? "s" : ""}</span>
              <ArrowRight size={12} className="text-danger/40 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
        </div>
      )}

      {/* ─── Billing alerts ─── */}
      {(billingAlerts.payLater.length > 0 || billingAlerts.partialDeposit.length > 0) && (
        <div className="space-y-2.5">
          {billingAlerts.payLater.map(c => (
            <button
              key={`pl-${c.id}`}
              onClick={() => navigate(tenantPath(`/contracts?highlight=${c.id}`))}
              className="w-full flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-left hover:bg-warning/10 transition-all duration-200 group cursor-pointer"
            >
              <DollarSign size={16} className="text-warning mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-warning">Cobrança pendente — {c.clientName}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-xs text-muted-foreground">
                  <span>Pagamento prometido: {c.paymentDueDate ? new Date(c.paymentDueDate + "T12:00:00").toLocaleDateString("pt-BR") : "—"}</span>
                  <span>Método: {c.paymentMethodSelected === "pix" ? "PIX" : c.paymentMethodSelected === "cartao" ? "Cartão" : c.paymentMethodSelected || "—"}</span>
                  <span className="font-medium text-warning">Pendente: {fmt(c.remainingValue)}</span>
                </div>
              </div>
              <ArrowRight size={14} className="text-warning/40 group-hover:translate-x-0.5 transition-transform mt-1 shrink-0" />
            </button>
          ))}
          {billingAlerts.partialDeposit.map(c => {
            const depositValue = (c.totalValue * c.depositPercent) / 100;
            const paid = c.totalValue - c.remainingValue;
            const falta = Math.max(0, depositValue - paid);
            return (
              <button
                key={`pd-${c.id}`}
                onClick={() => navigate(tenantPath(`/contracts?highlight=${c.id}`))}
                className="w-full flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-left hover:bg-warning/10 transition-all duration-200 group cursor-pointer"
              >
                <AlertTriangle size={16} className="text-warning mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-warning">Sinal incompleto — {c.clientName}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-xs text-muted-foreground">
                    <span>Pago: {fmt(paid)}</span>
                    <span className="font-medium text-warning">Faltando: {fmt(falta)}</span>
                    <span>Cobrar em até 7 dias</span>
                  </div>
                </div>
                <ArrowRight size={14} className="text-warning/40 group-hover:translate-x-0.5 transition-transform mt-1 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

     <div className="grid gap-4 grid-cols-2 lg:grid-cols-4 fc-stagger">
  {statCards.map((card) => (
    <div
      key={card.label}
      onClick={card.onClick}
      className="cursor-pointer transition-transform hover:scale-[1.01]"
    >
      <KpiCard
        label={card.label}
        value={String(card.value)}
        icon={<card.icon size={20} />}
        iconBg={card.iconBg.backgroundColor}
        iconColor={card.iconColor.color}
        change={card.sub}
        changeUp
      />
    </div>
  ))}
</div>

      {/* ─── Financial cards ─── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5 fc-stagger">
        {finCards.map((card) => (
          <div key={card.label} className="rounded-2xl border p-5 flex items-center gap-3"
               style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
            <div className={`rounded-full ${card.iconBg} p-2.5 shrink-0`}>
              <card.icon size={18} className={card.iconColor} strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium mb-0.5" style={{ color: 'var(--fc-text-500)' }}>{card.label}</p>
              <p className={`text-base md:text-lg font-bold leading-tight ${card.valueColor}`}
                 style={{ letterSpacing: '-0.3px' }}>{card.value}</p>
            </div>
          </div>
        ))}
        {/* Employee card */}
        <div className="rounded-2xl border p-5 col-span-2 lg:col-span-1"
             style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
          <div className="flex items-center gap-3 mb-2">
            <div className="rounded-full bg-violet-500/10 p-2.5 shrink-0">
              <UserRound size={18} className="text-violet-500" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium mb-0.5" style={{ color: 'var(--fc-text-500)' }}>
                Funcionários ({contratosFechadosDash.length})
              </p>
              <p className="text-base md:text-lg font-bold text-violet-600 leading-tight"
                 style={{ letterSpacing: '-0.3px' }}>{fmt(empTotalDue)}</p>
            </div>
          </div>
          <p className="text-[10px] mb-2" style={{ color: 'var(--fc-text-500)' }}>
            Pago: {fmt(empTotalPaid)} · Falta: {fmt(funcFaltaDash)}
          </p>
          <div className="flex items-center gap-1.5">
            <input type="date" value={funcDateFrom} onChange={(e) => setFuncDateFrom(e.target.value)}
                   className="text-[10px] rounded-lg px-1.5 py-1 w-[118px]" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)', color: 'var(--fc-text-500)' }} />
            <span className="text-[10px]" style={{ color: 'var(--fc-text-300)' }}>até</span>
            <input type="date" value={funcDateTo} onChange={(e) => setFuncDateTo(e.target.value)}
                   className="text-[10px] rounded-lg px-1.5 py-1 w-[118px]" style={{ background: 'var(--fc-bg)', border: '1px solid var(--fc-border)', color: 'var(--fc-text-500)' }} />
          </div>
        </div>
      </div>

      {/* ─── Conversion metrics ─── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="rounded-2xl border p-5" style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-xl p-2" style={{ background: 'var(--fc-blue-bg)' }}>
              <Users size={16} style={{ color: 'var(--fc-blue)' }} />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--fc-text-900)' }}>Visita → Contrato</h2>
              <p className="text-[11px]" style={{ color: 'var(--fc-text-500)' }}>Taxa de conversão</p>
            </div>
          </div>
          <div className="flex items-end gap-4">
            <div>
              <p className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--fc-primary)', letterSpacing: '-0.5px' }}>
                {visitToContractRate !== null ? `${visitToContractRate}%` : "—"}
              </p>
              <p className="text-[11px] mt-1" style={{ color: 'var(--fc-text-500)' }}>
                {visitToContractDetail.converted} de {visitToContractDetail.visits} visitas
              </p>
            </div>
            {visitToContractRate !== null && (
              <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--fc-primary-lt)' }}>
                <div className="h-full rounded-full transition-all duration-500"
                     style={{ width: `${Math.min(visitToContractRate, 100)}%`, background: 'var(--fc-primary)' }} />
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border p-5" style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-xl p-2" style={{ background: 'var(--fc-green-bg)' }}>
              <MessageCircle size={16} style={{ color: 'var(--fc-green)' }} />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--fc-text-900)' }}>WhatsApp → Visita</h2>
              <p className="text-[11px]" style={{ color: 'var(--fc-text-500)' }}>Contatos vs agendamentos</p>
            </div>
          </div>

          <div className="flex items-end gap-4 mb-4">
            <div>
              <p className="text-3xl font-extrabold tracking-tight" style={{ color: '#12B76A', letterSpacing: '-0.5px' }}>
                {whatsappToVisitRate !== null ? `${whatsappToVisitRate}%` : "—"}
              </p>
              <p className="text-[11px] mt-1" style={{ color: 'var(--fc-text-500)' }}>
                {whatsappToVisitDetail.visits} de {whatsappToVisitDetail.whatsapp} contatos
              </p>
            </div>
            {whatsappToVisitRate !== null && (
              <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: '#ECFDF3' }}>
                <div className="h-full rounded-full transition-all duration-500"
                     style={{ width: `${Math.min(whatsappToVisitRate, 100)}%`, background: '#12B76A' }} />
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3">
            <p className="text-[10px] font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--fc-text-300)' }}>
              Registrar contatos
            </p>
            <div className="flex gap-2">
              <Input type="date" value={waDate} onChange={(e) => handleWaDateChange(e.target.value)}
                     className="w-36 h-8 text-xs rounded-xl border-border" />
              <Input type="number" min="0" placeholder="Qtd" value={waCount}
                     onChange={(e) => setWaCount(e.target.value)} className="w-24 h-8 text-xs rounded-xl border-border" />
              <Button size="sm" onClick={handleSaveWhatsAppCount} disabled={waSaving}
                      className="h-8 gap-1 text-xs px-3 rounded-xl bg-[#5B50F0] hover:bg-[#4F46E5] text-white border-0">
                <Save size={12} /> Salvar
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Charts ─── */}
      <DashboardCharts
  monthlyData={monthlyData}
/>

      {/* ─── Bottom lists ─── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        {/* Upcoming events */}
        <div className="rounded-2xl border overflow-hidden" style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--fc-text-900)' }}>Próximos eventos</h2>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--fc-text-500)' }}>Agenda dos próximos dias</p>
            </div>
            <button onClick={() => navigate(tenantPath("/agenda"))}
                    className="text-[11px] font-medium flex items-center gap-1 rounded-lg px-3 py-1.5 transition-colors"
                    style={{ color: 'var(--fc-primary)', background: 'var(--fc-primary-lt)' }}>
              Ver agenda <ArrowRight size={10} />
            </button>
          </div>
          <div className="border-t border-border">
            {upcoming.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs" style={{ color: 'var(--fc-text-500)' }}>Nenhum evento agendado</p>
            ) : (
              <div className="divide-y divide-border">
                {upcoming.map((ev) => (
                  <div key={ev.id} className="flex items-center gap-3 px-5 py-3.5 cursor-pointer fc-table-row-hover" onClick={() => navigate(tenantPath("/agenda"))}>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: 'var(--fc-primary-lt)' }}>
                      <CalendarDays size={14} style={{ color: 'var(--fc-primary)' }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--fc-text-900)' }}>{ev.clientName}</p>
                      <p className="text-[11px]" style={{ color: 'var(--fc-text-500)' }}>{ev.eventType}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--fc-text-700)' }}>{formatDateBR(ev.eventDate)}</p>
                      <p className="text-[11px]" style={{ color: 'var(--fc-text-500)' }}>{ev.eventTime}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pending payments */}
        <div className="rounded-2xl border overflow-hidden" style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: 'var(--fc-shadow-sm)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--fc-text-900)' }}>Pagamentos pendentes</h2>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--fc-text-500)' }}>Aguardando confirmação</p>
            </div>
            <button onClick={() => navigate(tenantPath("/financial"))}
                    className="text-[11px] font-medium flex items-center gap-1 rounded-lg px-3 py-1.5 transition-colors"
                    style={{ color: 'var(--fc-primary)', background: 'var(--fc-primary-lt)' }}>
              Financeiro <ArrowRight size={10} />
            </button>
          </div>
          <div className="border-t border-border">
            {pendingPayments.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs" style={{ color: 'var(--fc-text-500)' }}>Pagamentos em dia</p>
            ) : (
              <div className="divide-y divide-border">
                {pendingPayments.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 px-5 py-3.5 cursor-pointer fc-table-row-hover" onClick={() => navigate(tenantPath("/financial"))}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--fc-text-900)' }}>{c.clientName}</p>
                      <p className="text-[11px]" style={{ color: 'var(--fc-text-500)' }}>{c.eventType}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold tabular-nums" style={{ color: '#EF6820' }}>{fmt(c.remainingValue)}</p>
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium border ${PAYMENT_STATUS_COLORS[c.paymentStatus]}`}>
                        {PAYMENT_STATUS_LABELS[c.paymentStatus]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
      );
}
