import { useEffect, useState, useCallback, useMemo } from "react";
import { parseLocalDate, formatDateBR } from "@/lib/dateUtils";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Eye, Pencil, Upload, Trash2, CalendarDays, FileText, CalendarCheck, Activity, Check, ChevronsUpDown, MapPin, Filter } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { getContracts, getClients, addContract, updateContract, deleteContract } from "@/data/store";
import { deleteGoogleEvent } from "@/lib/googleSync";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CONTRACT_STATUS_LABELS, CONTRACT_STATUS_COLORS, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_COLORS } from "@/types";
import type { Contract, ContractStatus, EventType, Client, RentalType } from "@/types";
import ContractDetailModal from "@/components/ContractDetailModal";
import { ContractStatusSelect, PaymentStatusSelect } from "@/components/ContractStatusSelect";
import { CurrencyInput, PercentInput } from "@/components/CurrencyInput";
import { triggerGoogleSync } from "@/lib/googleSync";
import { NumericInput } from "@/components/NumericInput";
import { DateInput } from "@/components/DateInput";
import { FieldLabel, FieldError } from "@/components/FieldLabel";
import ImportContractModal from "@/components/ImportContractModal";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { AttributionBadge } from "@/components/AttributionBadge";
import ReservationCountdown from "@/components/ReservationCountdown";
import { FcTable, FcThead, FcTh, FcTr, FcTd } from "@/components/ui/fc-components";
import { TableSkeleton } from "@/components/TableSkeleton";
import { formatCompactNumber } from "@/lib/formatCompactNumber";

const EVENT_TYPES: EventType[] = [
  "Aniversário 15 anos", "Aniversário Adulto", "Aniversário Infantil", "Casamento",
  "Chá de bebê", "Chá de fraldas", "Chá de panela", "Chá de revelação",
  "Confraternização", "Evento Corporativo", "Recepção de casamento",
];

const RENTAL_TYPES: RentalType[] = ["Locação (1 dia)", "Locação (2 dias)"];

const DEFAULT_EVENT_TIME_SLOTS = [
  "08:00 às 20:00",
  "09:00 às 21:00",
  "10:00 às 22:00",
  "11:00 às 23:00",
];

function getContractEventTimeSlots(settings: any) {
  const parsed = typeof settings === "string"
    ? (() => { try { return JSON.parse(settings); } catch { return {}; } })()
    : settings || {};

  const ranges = Array.isArray(parsed.contract_event_times) ? parsed.contract_event_times : [];
  const slots = ranges
    .map((item: any) => {
      const start = String(item?.start || "").slice(0, 5);
      const end = String(item?.end || "").slice(0, 5);
      return /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end)
        ? `${start} às ${end}`
        : null;
    })
    .filter(Boolean) as string[];

  return slots.length ? Array.from(new Set(slots)).sort() : DEFAULT_EVENT_TIME_SLOTS;
}

const emptyForm = {
  clientId: "", eventType: "Aniversário Infantil" as EventType, eventDate: "", eventDateEnd: "",
  rentalType: "Locação (1 dia)" as RentalType, eventTime: "",
  guestCount: 0, totalValue: 0, depositPercent: 30,
  status: "awaiting_documents" as ContractStatus, paymentStatus: "pending" as Contract["paymentStatus"],
};

export default function Contracts() {
  const isMobile = useIsMobile();
  const { tenant } = useTenant();
  const [searchParams, setSearchParams] = useSearchParams();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Contract | null>(null);
  const [clientSearchOpen, setClientSearchOpen] = useState(false);
  const [selectedClientOrigin, setSelectedClientOrigin] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pageLoading, setPageLoading] = useState(true);
  const eventTimeSlots = useMemo(() => {
    const slots = getContractEventTimeSlots(tenant?.settings);
    return form.eventTime && !slots.includes(form.eventTime)
      ? [form.eventTime, ...slots]
      : slots;
  }, [tenant?.settings, form.eventTime]);

  const validateField = (field: string, value: any, currentForm = form): string => {
    switch (field) {
      case "clientId":
        return !value ? "Selecione um cliente" : "";
      case "eventDate":
        return !value ? "A data do evento é obrigatória" : "";
      case "eventDateEnd":
        return currentForm.rentalType === "Locação (2 dias)" && !value ? "Informe a data fim" : "";
      case "eventTime":
        return !value ? "Selecione o horário" : "";
      default:
        return "";
    }
  };

  const setFieldError = (field: string, message: string) => {
    setErrors(prev => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  };

  const load = async (showSkeleton = true) => {
    if (!tenant?.id) return;
    if (showSkeleton) setPageLoading(true);
    try {
      const [c, cl] = await Promise.all([getContracts(), getClients()]);
      setContracts(c); setClients(cl);
    } catch {} finally {
      setPageLoading(false);
    }
  };
  useEffect(() => { load(true); }, [tenant?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle query params from dashboard alerts and QuickActions
  useEffect(() => {
    const paymentParam = searchParams.get("payment");
    const highlightParam = searchParams.get("highlight");
    const newParam = searchParams.get("new");
    if (paymentParam === "pending_urgent") {
      setPaymentFilter("pending_urgent");
      setSearchParams({}, { replace: true });
    }
    if (highlightParam) {
      setDetailId(highlightParam);
      setSearchParams({}, { replace: true });
    }
    if (newParam === "1") {
      setEditing(null);
      setForm(emptyForm);
      setOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const getLocalDateStr = (isoStr: string) => {
    const d = new Date(isoStr);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const filtered = contracts.filter((c) => {
    const client = clientMap[c.clientId];
    const matchSearch = !search ||
      (client?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (client?.cpf || "").includes(search);

    let matchStatus = true;
    if (statusFilter === "created_today") {
      matchStatus = getLocalDateStr(c.createdAt || "") === todayStr;
    } else if (statusFilter === "created_month") {
      const d = new Date(c.createdAt || c.eventDate);
      matchStatus = d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    } else if (statusFilter === "created_last_month") {
      const d = new Date(c.createdAt || c.eventDate);
      const pm = currentMonth === 0 ? 11 : currentMonth - 1;
      const py = currentMonth === 0 ? currentYear - 1 : currentYear;
      matchStatus = d.getMonth() === pm && d.getFullYear() === py;
    } else if (statusFilter === "active_only") {
      matchStatus = c.status !== "cancelled";
    } else if (statusFilter !== "all") {
      matchStatus = c.status === statusFilter;
    }

    let matchPayment = true;
    if (paymentFilter === "pending_urgent") {
      const sevenDays = new Date();
      sevenDays.setDate(sevenDays.getDate() + 7);
      const eventDate = parseLocalDate(c.eventDate);
      matchPayment = c.paymentStatus !== "paid_full" && c.status !== "cancelled" && eventDate >= new Date() && eventDate <= sevenDays;
    } else if (paymentFilter === "sinal_pendente") {
      if (c.status === "cancelled" || c.paymentStatus === "paid_full") {
        matchPayment = false;
      } else {
        const depositTarget = (c.totalValue * c.depositPercent) / 100;
        const paid = c.totalValue - c.remainingValue;
        matchPayment = paid < depositTarget;
      }
    } else if (paymentFilter !== "all") {
      matchPayment = c.paymentStatus === paymentFilter;
    }
    return matchSearch && matchStatus && matchPayment;
  });

  const openNew = () => {
    if (clients.length === 0) { toast.error("Cadastre um cliente antes de criar um contrato"); return; }
    // clients already sorted by created_at desc — pick most recent
    const mostRecent = clients[0];
    setEditing(null); setForm({ ...emptyForm, clientId: mostRecent.id, rentalType: "Locação (1 dia)", eventDateEnd: "" }); setOpen(true);
    setSelectedClientOrigin(mostRecent.utmSource || "");
    setErrors({});
    autoFillFromClient(mostRecent.id);
  };

  const autoFillFromClient = async (clientId: string) => {
    try {
      const { data: visitRows } = await supabase
        .from("visits")
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(1);
      if (visitRows && visitRows.length > 0) {
        const v = visitRows[0];
        const updates: Record<string, any> = {};
        if (v.event_type_desired) {
          if (EVENT_TYPES.includes(v.event_type_desired as EventType)) {
            updates.eventType = v.event_type_desired;
          }
        }
        if (v.interest_event_date) updates.eventDate = v.interest_event_date;
        if (v.guest_count > 0) updates.guestCount = v.guest_count;
        if (Number(v.event_value) > 0) updates.totalValue = Number(v.event_value);
        if (Number(v.deposit_percent) > 0) updates.depositPercent = Number(v.deposit_percent);
        if (Object.keys(updates).length > 0) {
          setForm(prev => ({ ...prev, ...updates }));
          toast.info("Dados preenchidos automaticamente com base na visita", { duration: 3000 });
        }
      }
    } catch {}
  };

  const openEdit = (c: Contract) => {
    setEditing(c);
    setForm({ clientId: c.clientId, eventType: c.eventType, eventDate: c.eventDate, eventDateEnd: c.eventDateEnd || "", rentalType: c.rentalType || "Locação (1 dia)", eventTime: c.eventTime, guestCount: c.guestCount, totalValue: c.totalValue, depositPercent: c.depositPercent, status: c.status, paymentStatus: c.paymentStatus });
    setSelectedClientOrigin(clientMap[c.clientId]?.utmSource || "");
    setErrors({});
    setOpen(true);
  };

  const handleSave = async () => {
    // Run all required-field validations and aggregate errors
    const newErrors: Record<string, string> = {};
    const fieldsToValidate = ["clientId", "eventDate", "eventTime", "eventDateEnd"] as const;
    fieldsToValidate.forEach(f => {
      const msg = validateField(f, (form as any)[f]);
      if (msg) newErrors[f] = msg;
    });
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error("Verifique os campos obrigatórios destacados");
      return;
    }
    setErrors({});
    if (!editing || form.eventDate !== editing.eventDate) {
      const conflict = contracts.find(
        (c) => c.eventDate === form.eventDate && c.status !== "cancelled" && c.id !== editing?.id
      );
      if (conflict) {
        const conflictClient = clientMap[conflict.clientId]?.name || "outro evento";
        toast.error(`Data bloqueada! Já existe um evento em ${formatDateBR(form.eventDate)} (${conflictClient})`);
        return;
      }
    }
    try {
      if (editing) {
        const paymentStatusChanged = form.paymentStatus !== editing.paymentStatus;
        const updates: Record<string, any> = { ...form };
        if (paymentStatusChanged) {
          updates.paymentStatus = form.paymentStatus;
        }
        await updateContract(editing.id, updates);
        toast.success("Contrato salvo com sucesso");
        // Sync to Google Calendar on edit too
        triggerGoogleSync(editing.id);
      } else {
        // Find linked visit for this client
        let visitId: string | undefined;
        let visitOrigin = "";
        try {
          const { data: visitRows } = await supabase
            .from("visits")
            .select("id, lead_source")
            .eq("client_id", form.clientId)
            .order("created_at", { ascending: false })
            .limit(1);
          if (visitRows && visitRows.length > 0) {
            visitId = visitRows[0].id;
            visitOrigin = (visitRows[0] as any).lead_source || "";
          }
        } catch {}

        // Determine origin: client > visit > fallback
        const clientOrigin = selectedClientOrigin || "";
        const finalOrigin = clientOrigin || visitOrigin || "Orgânico";

        const newContract = await addContract({ ...form, visitId, source: finalOrigin });
        toast.success("Contrato criado com sucesso");
        triggerGoogleSync(newContract.id);

        // Auto-update visit status to "Convertida em contrato"
        if (visitId) {
          try {
            const { updateVisit } = await import("@/data/visitStore");
            await updateVisit(visitId, { status: "Convertida em contrato" });
          } catch {}
        }
      }
      setOpen(false); await load(false);
    } catch (e: any) { toast.error(getSafeErrorMessage(e)); }
  };

  const set = (field: string, value: any) => setForm((p) => ({ ...p, [field]: value }));
  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const depositValue = (form.totalValue * form.depositPercent) / 100;

  const contractsThisMonth = contracts.filter((c) => {
    const d = new Date(c.createdAt || c.eventDate);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).length;

  const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
  const prevMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
  const contractsLastMonth = contracts.filter((c) => {
    const d = new Date(c.createdAt || c.eventDate);
    return d.getMonth() === prevMonth && d.getFullYear() === prevMonthYear;
  }).length;

  const contractsToday = contracts.filter((c) => {
    return getLocalDateStr(c.createdAt || "") === todayStr;
  }).length;

  const activeContracts = contracts.filter((c) => c.status !== "cancelled" && c.status !== "expired").length;

  return (
    <div className="animate-fade-in space-y-6">
      {!isMobile && (
        <div className="fc-reveal flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Contratos</h1>
            <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>Gestão de contratos e eventos</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-border transition-colors"
                    style={{ color: 'var(--fc-text-700)', background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
              <Upload size={15} /> Importar PDF
            </button>
            <button onClick={openNew}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#5B50F0] hover:bg-[#4F46E5] shadow-sm transition-colors">
              <Plus size={15} /> Novo contrato
            </button>
          </div>
        </div>
      )}

      {/* Stats cards */}
      <div className="fc-stagger grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: "created_today", value: contractsToday, label: "Hoje", iconBg: 'var(--fc-blue-bg)', iconColor: 'var(--fc-blue)', Icon: CalendarCheck },
          { key: "created_month", value: contractsThisMonth, label: "Este mês", iconBg: 'var(--fc-green-bg)', iconColor: 'var(--fc-green)', Icon: FileText },
          { key: "created_last_month", value: contractsLastMonth, label: "Mês anterior", iconBg: 'var(--fc-orange-bg)', iconColor: 'var(--fc-orange)', Icon: CalendarDays },
          { key: "active_only", value: activeContracts, label: "Ativos", iconBg: 'var(--fc-purple-bg)', iconColor: 'var(--fc-purple)', Icon: Activity },
        ].map(({ key, value, label, iconBg, iconColor, Icon }) => (
          <div key={key}
               className="bg-white rounded-2xl border p-4 cursor-pointer transition-all"
               style={{
                 borderColor: statusFilter === key ? '#5B50F0' : '#EAECF0',
                 boxShadow: statusFilter === key ? '0 0 0 2px #EEF0FD' : 'none',
               }}
               onClick={() => setStatusFilter(statusFilter === key ? "all" : key)}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: iconBg }}>
                <Icon size={13} style={{ color: iconColor }} />
              </div>
              <span className="text-xs font-medium truncate" style={{ color: 'var(--fc-text-500)' }}>{label}</span>
              {statusFilter === key && <Badge variant="outline" className="text-[9px] px-1.5 py-0 ml-auto shrink-0">✓</Badge>}
            </div>
            <p className="text-2xl font-bold tabular-nums" style={{ color: 'var(--fc-text-900)' }}>{formatCompactNumber(value)}</p>
          </div>
        ))}
      </div>

      <div className={isMobile ? "flex items-center gap-3" : "flex flex-wrap gap-3"}>
        <div className={isMobile ? "relative min-w-0 flex-1" : "relative flex-1 min-w-[200px] max-w-sm"}>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder={isMobile ? "Buscar..." : "Buscar por nome ou CPF"} className="pl-9 h-9 text-sm rounded-lg" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {isMobile ? (
          <>
            <Filter size={13} className="shrink-0 text-muted-foreground" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-40 rounded-lg text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        ) : (
          <>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px] h-9 text-sm rounded-lg">
                <SelectValue placeholder="Todos os status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={paymentFilter} onValueChange={setPaymentFilter}>
              <SelectTrigger className={`w-[220px] h-9 text-sm rounded-lg ${paymentFilter !== "all" ? "border-danger/50 bg-danger/5" : ""}`}>
                <SelectValue placeholder="Todos os pagamentos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os pagamentos</SelectItem>
                <SelectItem value="pending_urgent">⚠ Pendentes (próx. 7 dias)</SelectItem>
                <SelectItem value="sinal_pendente">💰 Sinal pendente</SelectItem>
                {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>

      {pageLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : isMobile ? (
        <div className="space-y-3 stagger-fade-in">
          {filtered.length === 0 ? (
            <div className="text-center text-muted-foreground py-16 text-sm">
              <FileText size={40} className="mx-auto mb-3 text-muted-foreground/30" />
              <p>Nenhum contrato encontrado</p>
            </div>
          ) : (
            filtered.map((c) => {
              const isCancelled = c.status === "cancelled" || c.status === "expired";
              const statusLabel = CONTRACT_STATUS_LABELS[c.status] || c.status;
              const statusColor = CONTRACT_STATUS_COLORS[c.status] || "";
              const paymentLabel = PAYMENT_STATUS_LABELS[c.paymentStatus] || c.paymentStatus;
              const paymentColor = PAYMENT_STATUS_COLORS[c.paymentStatus] || "";
              const isGuaranteed = (c.status === "signed" || c.status === "confirmed") && c.paymentStatus !== "pending";
              return (
                <div key={c.id} className={`rounded-2xl border bg-card shadow-sm transition-all duration-200 overflow-hidden ${isCancelled ? "opacity-50" : ""}`}>
                  <div className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-display font-semibold text-base truncate">{clientMap[c.clientId]?.name || "—"}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-xs text-muted-foreground">{c.eventType}</p>
                          <AttributionBadge origin={c.source} compact />
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Badge className={`text-[10px] font-semibold border rounded-full px-3 py-1 ${statusColor}`}>
                          {statusLabel}
                        </Badge>
                        <Badge className={`text-[10px] font-medium border rounded-full px-2.5 py-0.5 ${paymentColor}`}>
                          {paymentLabel}
                        </Badge>
                      </div>
                    </div>

                    {/* Reservation countdown */}
                    {c.reservedUntil && !isCancelled && (
                      <div className="mb-3">
                        <ReservationCountdown reservedUntil={c.reservedUntil} isGuaranteed={isGuaranteed} variant="compact" />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2">
                        <CalendarDays size={14} className="text-muted-foreground shrink-0" />
                        <span className="text-sm font-medium">
                          {formatDateBR(c.eventDate)}
                          {c.eventDateEnd && <span className="text-xs text-muted-foreground"> – {formatDateBR(c.eventDateEnd)}</span>}
                        </span>
                      </div>
                      <div className="flex items-center justify-center rounded-xl bg-primary/8 px-3 py-2">
                        <span className="text-sm font-display font-bold text-primary">{fmt(c.totalValue)}</span>
                      </div>
                    </div>

                    {!isCancelled && (
                      <div className="grid grid-cols-2 gap-2 mb-3">
                        <div className="rounded-xl bg-success/8 px-3 py-2 text-center">
                          <p className="text-[10px] text-muted-foreground uppercase font-medium tracking-wider">Sinal</p>
                          <p className="text-sm font-bold text-success">{fmt(c.depositValue)}</p>
                        </div>
                        <div className="rounded-xl bg-warning/8 px-3 py-2 text-center">
                          <p className="text-[10px] text-muted-foreground uppercase font-medium tracking-wider">Restante</p>
                          <p className="text-sm font-bold text-warning">{fmt(c.remainingValue)}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex border-t border-border">
                    <button
                      className="flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
                      onClick={() => setDetailId(c.id)}
                    >
                      <Eye size={15} /> Detalhes
                    </button>
                    {!isCancelled && (
                      <button
                        className="flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors border-l border-border"
                        onClick={() => openEdit(c)}
                      >
                        <Pencil size={15} /> Editar
                      </button>
                    )}
                    <button
                      className="flex items-center justify-center gap-1.5 px-4 py-3 text-sm font-medium text-destructive hover:bg-destructive/5 transition-colors border-l border-border"
                      onClick={() => setDeleteTarget(c)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <FcTable>
            <FcThead>
              <FcTh>Cliente</FcTh>
              <FcTh className="hidden sm:table-cell">Data</FcTh>
              <FcTh className="hidden lg:table-cell text-right">Valor</FcTh>
              <FcTh>Contrato</FcTh>
              <FcTh className="hidden md:table-cell">Pagamento</FcTh>
              <FcTh className="text-center">Ações</FcTh>
            </FcThead>
            <tbody>
              {filtered.length === 0 ? (
                <FcTr>
                  <FcTd colSpan={6 as any} className="text-center py-12" style={{ color: 'var(--fc-text-500)' }}>Nenhum contrato encontrado</FcTd>
                </FcTr>
              ) : (
                filtered.map((c) => {
                  const isCancelled = c.status === "cancelled" || c.status === "expired";
                  return (
                    <FcTr key={c.id} className={isCancelled ? "opacity-50" : ""}>
                      <FcTd>
                        <div>
                          <p className="font-semibold" style={{ color: 'var(--fc-text-900)' }}>{clientMap[c.clientId]?.name || "—"}</p>
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs" style={{ color: 'var(--fc-text-500)' }}>{c.eventType}</p>
                            <AttributionBadge origin={c.source} compact />
                          </div>
                          {c.visitId && <p className="text-[10px] mt-0.5" style={{ color: 'var(--fc-text-500)' }}>📋 Veio de visita</p>}
                        </div>
                      </FcTd>
                      <FcTd className="hidden sm:table-cell tabular-nums" style={{ color: 'var(--fc-text-500)' }}>
                        {formatDateBR(c.eventDate)}{c.eventDateEnd && ` – ${formatDateBR(c.eventDateEnd)}`}
                      </FcTd>
                      <FcTd className="hidden lg:table-cell text-right font-bold tabular-nums" style={{ color: isCancelled ? 'var(--fc-text-500)' : '#5B50F0' }}>
                        {isCancelled ? <span className="line-through">{fmt(c.totalValue)}</span> : fmt(c.totalValue)}
                      </FcTd>
                      <FcTd>
                        <ContractStatusSelect contractId={c.id} value={c.status} onChanged={load} />
                      </FcTd>
                      <FcTd className="hidden md:table-cell">
                        <PaymentStatusSelect contractId={c.id} value={c.paymentStatus} isCancelled={isCancelled} onChanged={load} />
                      </FcTd>
                      <FcTd>
                        <div className="flex items-center justify-center gap-1">
                          <button className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors" style={{ color: 'var(--fc-text-500)' }} onClick={() => setDetailId(c.id)} title="Ver">
                            <Eye size={15} />
                          </button>
                          {!isCancelled && (
                            <button className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors" style={{ color: 'var(--fc-text-500)' }} onClick={() => openEdit(c)} title="Editar">
                              <Pencil size={15} />
                            </button>
                          )}
                          <button className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[#FFF1F3] transition-colors" style={{ color: '#C01048' }} onClick={() => setDeleteTarget(c)} title="Excluir">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </FcTd>
                    </FcTr>
                  );
                })
              )}
            </tbody>
          </FcTable>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideClose={isMobile} className={isMobile ? "max-w-[100vw] w-full h-[100dvh] max-h-[100dvh] rounded-none border-0 flex flex-col p-0" : "max-w-lg max-h-[90vh] overflow-y-auto"}>
          {isMobile && (
            <div className="shrink-0 flex items-center justify-between border-b border-border px-4" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)", paddingBottom: "12px" }}>
              <div>
                <h2 className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{editing ? "Editar contrato" : "Novo contrato"}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{editing ? "Atualize as informações" : "Preencha os dados"}</p>
              </div>
              <button onClick={() => setOpen(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-muted" aria-label="Fechar">
                <Plus size={20} className="rotate-45" />
              </button>
            </div>
          )}
          {!isMobile && (
            <DialogHeader>
              <DialogTitle className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{editing ? "Editar contrato" : "Novo contrato"}</DialogTitle>
              <p className="text-xs text-muted-foreground mt-1">{editing ? "Atualize as informações do contrato" : "Preencha os dados para criar um novo contrato"}</p>
            </DialogHeader>
          )}
          <div className={isMobile ? "flex-1 overflow-y-auto px-4 py-5" : ""}>
            <div className="grid gap-5">
            {/* Step 1: Client & Event */}
            <div className="space-y-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest">Cliente e evento</p>
              <div className="grid gap-1.5">
                <FieldLabel required>Cliente</FieldLabel>
                <Popover open={clientSearchOpen} onOpenChange={setClientSearchOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" aria-expanded={clientSearchOpen} className={cn("w-full justify-between rounded-lg font-normal", errors.clientId && "border-red-500")}>
                      {form.clientId ? clients.find(c => c.id === form.clientId)?.name || "Selecione" : "Selecione um cliente"}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar cliente..." />
                      <CommandList>
                        <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                        <CommandGroup>
                          {clients.map((c) => (
                            <CommandItem
                              key={c.id}
                              value={c.name}
                            onSelect={() => {
                                set("clientId", c.id);
                                setSelectedClientOrigin(c.utmSource || "");
                                setFieldError("clientId", "");
                                if (!editing) autoFillFromClient(c.id);
                                setClientSearchOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", form.clientId === c.id ? "opacity-100" : "opacity-0")} />
                              {c.name}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FieldError message={errors.clientId} />
              </div>
              {/* Read-only origin */}
              <div className="grid gap-1.5">
                <FieldLabel>Origem do Lead</FieldLabel>
                <div className="h-10 flex items-center px-3 rounded-lg border border-border bg-muted/50 text-sm">
                  {(editing ? (contracts.find(c => c.id === editing.id)?.source || "") : selectedClientOrigin) || "Não definido"}
                </div>
              </div>
              <div className="grid gap-1.5">
                <FieldLabel>Tipo de evento</FieldLabel>
                <Select value={form.eventType} onValueChange={(v) => set("eventType", v)}>
                  <SelectTrigger className="rounded-lg"><SelectValue /></SelectTrigger>
                  <SelectContent>{EVENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <FieldLabel>Tipo de locação</FieldLabel>
                <Select value={form.rentalType} onValueChange={(v) => {
                  set("rentalType", v);
                  if (v === "Locação (1 dia)") { set("eventDateEnd", ""); setFieldError("eventDateEnd", ""); }
                }}>
                  <SelectTrigger className="rounded-lg"><SelectValue /></SelectTrigger>
                  <SelectContent>{RENTAL_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <FieldLabel required>{form.rentalType === "Locação (2 dias)" ? "Data início" : "Data do evento"}</FieldLabel>
                <DateInput
                  value={form.eventDate}
                  onChange={(v) => { set("eventDate", v); setFieldError("eventDate", validateField("eventDate", v)); }}
                  onBlur={() => setFieldError("eventDate", validateField("eventDate", form.eventDate))}
                  hasError={!!errors.eventDate}
                />
                <FieldError message={errors.eventDate} />
              </div>
              {form.rentalType === "Locação (2 dias)" && (
                <div className="grid gap-1.5">
                  <FieldLabel required>Data fim</FieldLabel>
                  <DateInput
                    value={form.eventDateEnd}
                    onChange={(v) => { set("eventDateEnd", v); setFieldError("eventDateEnd", validateField("eventDateEnd", v)); }}
                    onBlur={() => setFieldError("eventDateEnd", validateField("eventDateEnd", form.eventDateEnd))}
                    min={form.eventDate || undefined}
                    hasError={!!errors.eventDateEnd}
                  />
                  <FieldError message={errors.eventDateEnd} />
                </div>
              )}
              <div className="grid gap-1.5">
                <FieldLabel required>Horário do evento</FieldLabel>
                <Select value={form.eventTime} onValueChange={(v) => { set("eventTime", v); setFieldError("eventTime", validateField("eventTime", v)); }}>
                  <SelectTrigger className={cn("rounded-lg", errors.eventTime && "border-red-500")}><SelectValue placeholder="Selecione o horário" /></SelectTrigger>
                  <SelectContent>{eventTimeSlots.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
                <FieldError message={errors.eventTime} />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Convidados</Label>
                <NumericInput value={form.guestCount} onChange={(v) => set("guestCount", v)} placeholder="Nº de convidados" />
              </div>
            </div>

            {/* Step 2: Values */}
            <div className="space-y-4 rounded-xl border border-border bg-secondary/30 p-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest">Valores</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Valor total</Label>
                  <CurrencyInput value={form.totalValue} onChange={(v) => set("totalValue", v)} placeholder="R$ 0,00" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Sinal</Label>
                  <PercentInput value={form.depositPercent} onChange={(v) => set("depositPercent", v)} placeholder="30%" />
                </div>
              </div>
              {form.totalValue > 0 && (
                <div className="text-xs text-muted-foreground bg-card rounded-lg p-3 space-y-1 border border-border">
                  <p>Sinal: <span className="font-semibold text-foreground">{fmt(depositValue)}</span></p>
                  <p>Restante: <span className="font-semibold text-foreground">{fmt(form.totalValue - depositValue)}</span></p>
                </div>
              )}
            </div>

            {/* Step 3: Status */}
            <div className="space-y-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest">Status</p>
              <div className="grid gap-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Status do contrato</Label>
                <Select value={form.status} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger className="rounded-lg"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {editing && form.status !== "cancelled" && (
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Status de pagamento</Label>
                  <Select value={form.paymentStatus} onValueChange={(v) => set("paymentStatus", v)}>
                    <SelectTrigger className="rounded-lg"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                  </Select>
                  {form.paymentStatus === "deposit_paid" && (
                    <p className="text-[11px] text-muted-foreground">O sinal ({form.depositPercent}%) será registrado automaticamente como entrada financeira.</p>
                  )}
                  {form.paymentStatus === "paid_full" && (
                    <p className="text-[11px] text-muted-foreground">O valor restante será registrado automaticamente como entrada financeira.</p>
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
          {isMobile ? (
            <div className="shrink-0 flex flex-col gap-2 px-4 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
              <Button onClick={handleSave} className="h-12 w-full font-semibold rounded-lg">{editing ? "Salvar contrato" : "Criar contrato"}</Button>
              <Button variant="outline" className="h-12 w-full rounded-lg" onClick={() => setOpen(false)}>Cancelar</Button>
            </div>
          ) : (
            <Button onClick={handleSave} className="mt-1 rounded-lg h-10">{editing ? "Salvar contrato" : "Criar contrato"}</Button>
          )}
        </DialogContent>
      </Dialog>

      {detailId && <ContractDetailModal contractId={detailId} onClose={() => { setDetailId(null); load(false); }} onEdit={() => { const c = contracts.find(x => x.id === detailId); if (c) openEdit(c); }} />}

      <ImportContractModal open={importOpen} onOpenChange={setImportOpen} onImported={() => load(false)} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir contrato definitivamente</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>Esta ação é <strong>irreversível</strong>. Serão removidos permanentemente:</p>
              <ul className="list-disc pl-5 text-sm space-y-1">
                <li>O contrato e todos os dados associados</li>
                <li>Pagamentos vinculados</li>
                <li>Documentos anexados</li>
                <li>Registros de assinatura e auditoria</li>
              </ul>
              <p className="text-destructive font-medium">Tem certeza que deseja excluir este contrato?</p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deleteTarget) return;
                try {
                  // Delete Google Calendar event before deleting the contract
                  try { await deleteGoogleEvent(deleteTarget.id); } catch {}
                  await deleteContract(deleteTarget.id);
                  toast.success("Contrato excluído definitivamente");
                  setDeleteTarget(null);
                  await load(false);
                } catch (e: any) {
                  toast.error(getSafeErrorMessage(e));
                }
              }}
            >
              Excluir definitivamente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
