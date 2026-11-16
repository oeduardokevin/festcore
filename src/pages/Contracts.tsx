import { useEffect, useState, useCallback, useMemo } from "react";
import { parseLocalDate, formatDateBR } from "@/lib/dateUtils";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Eye, Pencil, Upload, Trash2, CalendarDays, FileText, CalendarCheck, Activity, Check, ChevronsUpDown, MapPin, Filter, X, AlertTriangle } from "lucide-react";
import { Money, Tile } from "@/components/kit/finora";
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
import { usePlanUsage } from "@/hooks/usePlanUsage";
import { ContractUsageMeter } from "@/components/billing/ContractUsageMeter";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { AttributionBadge } from "@/components/AttributionBadge";
import ReservationCountdown from "@/components/ReservationCountdown";
import { FcTable, FcThead, FcTh, FcTr, FcTd } from "@/components/ui/fc-components";
import { TableSkeleton } from "@/components/TableSkeleton";
import { formatCompactNumber } from "@/lib/formatCompactNumber";
import { holidayMap, holidaysFromSettings } from "@/lib/holidays";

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
  const { usage, reload: reloadUsage } = usePlanUsage();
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
  // Aviso de conflito: outra festa ou bloqueio nos mesmos dias (o dono pode confirmar e salvar mesmo assim)
  const [blocks, setBlocks] = useState<{ start_date: string; end_date: string; kind: string; note: string | null }[]>([]);
  const [conflictAck, setConflictAck] = useState(false);
  useEffect(() => {
    if (!tenant?.id) return;
    (supabase as any).from("date_blocks").select("start_date, end_date, kind, note").eq("tenant_id", tenant.id)
      .gte("end_date", new Date().toISOString().slice(0, 10)).then(({ data }: any) => setBlocks(data || []));
  }, [tenant?.id]);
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
      reloadUsage();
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
  const dateConflicts = useMemo(() => {
    if (!form.eventDate) return [] as string[];
    const start = form.eventDate;
    const end = form.eventDateEnd && form.eventDateEnd > start ? form.eventDateEnd : start;
    const out: string[] = [];
    for (const c of contracts) {
      if (c.id === editing?.id || c.status === "cancelled" || (c.status as string) === "expired") continue;
      if (c.reservedUntil && new Date(c.reservedUntil) < new Date() && !["signed", "confirmed"].includes(c.status)) continue;
      const cs = c.eventDate, ce = c.eventDateEnd && c.eventDateEnd > cs ? c.eventDateEnd : cs;
      if (cs <= end && ce >= start) out.push(`Festa de ${clientMap[c.clientId]?.name || "outro cliente"} em ${formatDateBR(cs)}${ce !== cs ? ` a ${formatDateBR(ce)}` : ""}${c.eventTime ? ` (${c.eventTime})` : ""}`);
    }
    for (const b of blocks) {
      if (b.start_date <= end && b.end_date >= start) out.push(`Dia bloqueado na agenda (${b.kind === "manutencao" ? "manutenção" : b.kind === "reserva_propria" ? "uso do espaço" : "outro motivo"}${b.note ? `: ${b.note}` : ""})`);
    }
    return out;
  }, [form.eventDate, form.eventDateEnd, contracts, blocks, editing?.id, clientMap]);
  useEffect(() => { setConflictAck(false); }, [form.eventDate, form.eventDateEnd]);
  const dateHoliday = useMemo(() => {
    if (!form.eventDate) return null;
    const y = Number(form.eventDate.slice(0, 4));
    return holidayMap([y], holidaysFromSettings((tenant as any)?.settings)).get(form.eventDate) || null;
  }, [form.eventDate, tenant]);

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
    const nq = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const digits = search.replace(/\D/g, "");
    const matchSearch = !search.trim() ||
      nq(client?.name || "").includes(nq(search.trim())) ||
      nq(c.eventType || "").includes(nq(search.trim())) ||
      (digits.length >= 2 && ((client?.cpf || "").replace(/\D/g, "").includes(digits) || (client?.phone || "").replace(/\D/g, "").includes(digits)));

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
    if (dateConflicts.length && !conflictAck) {
      toast.error("Há conflito nessa data. Confira o aviso e confirme para salvar mesmo assim.");
      document.getElementById("aviso-conflito")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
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
    } catch (e: any) {
      const m = getSafeErrorMessage(e);
      if (m.startsWith("Limite do plano")) {
        toast.error("Limite de contratos do mês atingido", {
          description: m.replace(/^Limite do plano: /, ""),
          action: { label: "Ver planos", onClick: () => { window.location.href = `/${tenant?.slug ?? ""}/settings?tab=plan`; } },
        });
      } else toast.error(m);
    }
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

  const live = contracts.filter((c) => c.status !== "cancelled" && c.status !== "expired");
  const totals = {
    contracted: live.reduce((s, c) => s + (Number(c.totalValue) || 0), 0),
    received: live.reduce((s, c) => s + Math.max(0, (Number(c.totalValue) || 0) - (Number(c.remainingValue) || 0)), 0),
    remaining: live.reduce((s, c) => s + Math.max(0, Number(c.remainingValue) || 0), 0),
    awaiting: contracts.filter((c) => c.status === "awaiting_signature" || c.status === "awaiting_documents").length,
  };
  const statusChips = [
    { value: "all", label: "Todos" },
    { value: "active_only", label: `Ativos (${activeContracts})` },
    { value: "awaiting_signature", label: "Aguardando assinatura" },
    { value: "signed", label: "Assinados" },
    { value: "confirmed", label: "Confirmados" },
    { value: "created_month", label: `Fechados este mês (${contractsThisMonth})` },
    { value: "cancelled", label: "Cancelados" },
  ];
  const paymentChips = [
    { value: "all", label: "Todos os pagamentos" },
    { value: "sinal_pendente", label: "Sinal pendente" },
    { value: "pending_urgent", label: "Festa em 7 dias sem quitar" },
    { value: "paid_full", label: "Quitados" },
  ];
  const statusTone = (st: string) =>
    st === "cancelled" || st === "expired" ? { bg: "#FEF3F2", fg: "#B42318" }
    : st === "signed" || st === "confirmed" ? { bg: "#ECFDF3", fg: "#027A48" }
    : { bg: "#FFFAEB", fg: "#B54708" };

  return (
    <div className="space-y-4">
      {/* Topo */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: "var(--fc-text-900)" }}>Contratos</h1>
          <p className="text-[13.5px]" style={{ color: "var(--fc-text-500)" }}>Contratos, assinaturas e pagamentos de cada festa.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setImportOpen(true)} aria-label="Importar contrato em PDF"
                  className="inline-flex h-11 items-center gap-2 rounded-full border px-3.5 text-[14px] font-semibold transition hover:bg-black/[0.03] sm:px-4"
                  style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-700)", background: "var(--fc-surface)" }}>
            <Upload size={16} /> <span className="hidden sm:inline">Importar PDF</span>
          </button>
          <button onClick={openNew} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white transition active:scale-[0.97]"
                  style={{ background: "var(--fc-primary)", boxShadow: "0 10px 24px -12px var(--fc-primary)" }}>
            <Plus size={17} /> <span className="hidden sm:inline">Novo contrato</span><span className="sm:hidden">Novo</span>
          </button>
        </div>
      </div>

      <ContractUsageMeter usage={usage} />

      {/* Dinheiro dos contratos */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Tile i={0} title="Valor contratado"><Money value={totals.contracted} className="text-[22px] font-extrabold sm:text-[26px]" /></Tile>
        <Tile i={1} title="Já recebido">
          <Money value={totals.received} className="text-[22px] font-extrabold sm:text-[26px]" tone="income" />
          <div className="fc-track mt-2 !h-1.5"><i style={{ width: `${totals.contracted ? (totals.received / totals.contracted) * 100 : 0}%`, background: "var(--fc-income)" }} /></div>
        </Tile>
        <Tile i={2} title="Falta receber" onClick={() => { setPaymentFilter("sinal_pendente"); setStatusFilter("all"); }} label="Ver contratos com sinal pendente">
          <Money value={totals.remaining} className="text-[22px] font-extrabold sm:text-[26px]" />
        </Tile>
        <Tile i={3} title="Aguardando assinatura" onClick={() => { setStatusFilter("awaiting_signature"); setPaymentFilter("all"); }} label="Ver contratos aguardando assinatura">
          <span className="text-[26px] font-extrabold fc-num" style={{ color: totals.awaiting ? "var(--fc-pending)" : "var(--fc-text-900)" }}>{formatCompactNumber(totals.awaiting)}</span>
        </Tile>
      </div>

      {/* Busca e filtros */}
      <div className="space-y-2.5">
        <label className="relative block sm:max-w-md">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--fc-text-300)" }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por cliente, telefone, CPF ou tipo de festa" aria-label="Buscar contratos"
                 className="h-11 w-full rounded-full border bg-white pl-10 pr-10 text-[15px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5"
                 style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-900)" }} />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca" className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: "var(--fc-text-500)" }}>
              <X size={16} />
            </button>
          )}
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }} role="group" aria-label="Filtrar por situação">
          {statusChips.map((o) => <button key={o.value} type="button" aria-pressed={statusFilter === o.value} onClick={() => setStatusFilter(o.value)} className="fc-chip-btn">{o.label}</button>)}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }} role="group" aria-label="Filtrar por pagamento">
          {paymentChips.map((o) => (
            <button key={o.value} type="button" aria-pressed={paymentFilter === o.value} onClick={() => setPaymentFilter(o.value)} className="fc-chip-btn !min-h-9 !text-[13px]">
              {o.value === "pending_urgent" && <AlertTriangle size={13} />} {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {pageLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : filtered.length === 0 ? (
        <div className="fc-tile py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: "var(--fc-primary-lt)", color: "var(--fc-primary)" }}><FileText size={24} /></span>
          <p className="mt-3 text-[16px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>{contracts.length ? "Nenhum contrato encontrado" : "Nenhum contrato ainda"}</p>
          <p className="mx-auto mt-1 max-w-sm text-[13.5px]" style={{ color: "var(--fc-text-500)" }}>
            {contracts.length ? "Tente outra busca ou tire os filtros." : "Crie o primeiro contrato ou receba uma reserva pelo seu site — ele aparece aqui pronto para assinar."}
          </p>
          {contracts.length ? (
            <button type="button" onClick={() => { setSearch(""); setStatusFilter("all"); setPaymentFilter("all"); }} className="mt-4 text-[14px] font-bold" style={{ color: "var(--fc-primary)" }}>Limpar filtros</button>
          ) : (
            <button type="button" onClick={openNew} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-bold text-white" style={{ background: "var(--fc-primary)" }}><Plus size={16} /> Novo contrato</button>
          )}
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label="Lista de contratos">
          {filtered.map((c, i) => {
            const isCancelled = c.status === "cancelled" || c.status === "expired";
            const total = Number(c.totalValue) || 0;
            const paid = Math.max(0, total - (Number(c.remainingValue) || 0));
            const pct = total ? Math.min(100, (paid / total) * 100) : 0;
            const depositPct = Number(c.depositPercent) || 0;
            const isGuaranteed = (c.status === "signed" || c.status === "confirmed") && c.paymentStatus !== "pending";
            const st = statusTone(c.status);
            const ev = parseLocalDate(c.eventDate);
            const client = clientMap[c.clientId];
            return (
              <li key={c.id} className={`fc-tile fc-rise !p-0 ${isCancelled ? "opacity-60" : ""}`} style={{ ["--i" as string]: Math.min(i, 12) }}>
                <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center">
                  {/* Cliente e festa */}
                  <button type="button" onClick={() => setDetailId(c.id)} className="flex min-w-0 items-center gap-3 text-left">
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl" style={{ background: "color-mix(in oklab, var(--fc-contract) 10%, transparent)" }}>
                      <span className="text-[9.5px] font-extrabold uppercase" style={{ color: "var(--fc-contract)" }}>{ev.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
                      <span className="text-[17px] font-extrabold leading-none" style={{ color: "var(--fc-text-900)" }}>{String(ev.getDate()).padStart(2, "0")}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[15.5px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>{client?.name || "—"}</span>
                        <AttributionBadge origin={c.source} compact />
                      </span>
                      <span className="block truncate text-[12.5px]" style={{ color: "var(--fc-text-500)" }}>
                        {c.eventType || "Festa"} · {formatDateBR(c.eventDate)}{c.eventDateEnd ? ` – ${formatDateBR(c.eventDateEnd)}` : ""}{c.guestCount ? ` · ${c.guestCount} convidados` : ""}
                      </span>
                    </span>
                  </button>

                  {/* Pagamento */}
                  <div className="min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <Money value={total} className={`text-[16px] font-extrabold ${isCancelled ? "line-through" : ""}`} />
                      <span className="text-[12px] font-semibold" style={{ color: pct >= 100 ? "var(--fc-income)" : "var(--fc-text-500)" }}>
                        {pct >= 100 ? "Quitado" : <>Pago <Money value={paid} className="font-bold" /></>}
                      </span>
                    </div>
                    <div className="relative mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: "rgba(16,24,40,.08)" }} role="img" aria-label={`Pago ${Math.round(pct)}% do contrato`}>
                      <i className="absolute inset-y-0 left-0 rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: pct >= 100 ? "var(--fc-income)" : pct >= depositPct ? "var(--fc-primary)" : "var(--fc-pending)" }} />
                      {depositPct > 0 && depositPct < 100 && <span className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${depositPct}%` }} title={`Sinal: ${depositPct}%`} />}
                    </div>
                    {!isCancelled && pct < depositPct && <p className="mt-1 text-[11.5px] font-semibold" style={{ color: "var(--fc-pending)" }}>Sinal de <Money value={(total * depositPct) / 100} className="font-bold" /> ainda não foi pago</p>}
                  </div>

                  {/* Situação e ações */}
                  <div className="-mb-2 -mt-1 flex items-center gap-2 md:m-0 md:justify-end">
                    <span className="inline-flex rounded-full px-2.5 py-1 text-[11.5px] font-bold md:hidden" style={{ background: st.bg, color: st.fg }}>{CONTRACT_STATUS_LABELS[c.status] || c.status}</span>
                    <div className="hidden gap-2 lg:flex">
                      <ContractStatusSelect contractId={c.id} value={c.status} onChanged={load} />
                      <PaymentStatusSelect contractId={c.id} value={c.paymentStatus} isCancelled={isCancelled} onChanged={load} />
                    </div>
                    <span className="hidden rounded-full px-2.5 py-1 text-[12px] font-bold md:inline-flex lg:hidden" style={{ background: st.bg, color: st.fg }}>{CONTRACT_STATUS_LABELS[c.status] || c.status}</span>
                    <div className="ml-auto flex items-center md:ml-0">
                      <button className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-black/[0.05]" style={{ color: "var(--fc-text-500)" }} onClick={() => setDetailId(c.id)} aria-label="Ver detalhes"><Eye size={17} /></button>
                      {!isCancelled && <button className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-black/[0.05]" style={{ color: "var(--fc-text-500)" }} onClick={() => openEdit(c)} aria-label="Editar"><Pencil size={16} /></button>}
                      <button className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-[#FFF1F3]" style={{ color: "#C01048" }} onClick={() => setDeleteTarget(c)} aria-label="Excluir"><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
                {c.reservedUntil && !isCancelled && (
                  <div className="border-t px-4 py-2.5" style={{ borderColor: "var(--fc-line)" }}>
                    <ReservationCountdown reservedUntil={c.reservedUntil} isGuaranteed={isGuaranteed} variant="compact" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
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
              {(dateConflicts.length > 0 || dateHoliday) && (
                <div id="aviso-conflito" className="space-y-2 sm:col-span-2">
                  {dateHoliday && (
                    <p className="flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: "color-mix(in oklab, var(--fc-primary) 9%, transparent)", color: "var(--fc-primary)" }}>
                      <CalendarDays size={15} /> Essa data é feriado: {dateHoliday}
                    </p>
                  )}
                  {dateConflicts.length > 0 && (
                    <div role="alert" className="rounded-xl border p-3" style={{ borderColor: "color-mix(in oklab, var(--fc-expense) 30%, transparent)", background: "color-mix(in oklab, var(--fc-expense) 7%, transparent)" }}>
                      <p className="flex items-center gap-2 text-[13.5px] font-bold" style={{ color: "var(--fc-expense)" }}><AlertTriangle size={16} /> Conflito na agenda</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-6 text-[13px]" style={{ color: "var(--fc-text-700)" }}>
                        {dateConflicts.slice(0, 4).map((c) => <li key={c}>{c}</li>)}
                      </ul>
                      <label className="mt-2 flex min-h-[40px] cursor-pointer items-center gap-2 text-[13px] font-semibold" style={{ color: "var(--fc-text-900)" }}>
                        <input type="checkbox" checked={conflictAck} onChange={(e) => setConflictAck(e.target.checked)} className="h-5 w-5" />
                        Sei do conflito e quero salvar mesmo assim
                      </label>
                    </div>
                  )}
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
