import { VisitCard } from "@/components/visits/VisitCard";
import { formatPhone } from "@/lib/phone";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Phone, CalendarDays, Clock, Filter, Eye, Check, RotateCcw, X as XIcon, AlertTriangle, Pencil, Users, Megaphone, TrendingUp, Link2, ExternalLink, MessageCircle, DollarSign, Copy, Trash2, UserPlus, LinkIcon } from "lucide-react";
import { AttributionBadge } from "@/components/AttributionBadge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getVisits, addVisit, updateVisit, deleteVisit, type Visit, type LeadSource, LEAD_SOURCE_OPTIONS } from "@/data/visitStore";
import { syncVisitToGoogle, deleteVisitGoogleEvent } from "@/lib/visitGoogleSync";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { CurrencyInput } from "@/components/CurrencyInput";
import { NumericInput } from "@/components/NumericInput";
import { FcTable, FcThead, FcTh, FcTr, FcTd } from "@/components/ui/fc-components";
import { TableSkeleton } from "@/components/TableSkeleton";

const EVENT_TYPES_OPTIONS = [
  "Aniversário 15 anos", "Aniversário Adulto", "Aniversário Infantil", "Casamento",
  "Chá de bebê", "Chá de fraldas", "Chá de panela", "Chá de revelação",
  "Confraternização", "Recepção de casamento",
];

const NOTIFICATION_PHONE = "5531998595155";

const copyText = async (text: string) => {

  try {

    await navigator.clipboard.writeText(text);
    return true;

  } catch {

    const textarea = document.createElement("textarea");

    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";

    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();

    try {

      document.execCommand("copy");
      return true;

    } finally {

      document.body.removeChild(textarea);

    }

  }

};

type VisitStatus = "Agendada" | "Confirmada" | "Remarcada" | "Cancelada" | "Convertida em contrato";

const VISIT_STATUS_COLORS: Record<VisitStatus, string> = {
  Agendada: "bg-primary/15 text-primary border-primary/30",
  Confirmada: "bg-success/15 text-success border-success/30",
  Remarcada: "bg-warning/15 text-warning border-warning/30",
  Cancelada: "bg-danger/15 text-danger border-danger/30",
  "Convertida em contrato": "bg-violet-500/15 text-violet-600 border-violet-500/30",
};

const VISIT_STATUS_BG: Record<VisitStatus, string> = {
  Agendada: "border-l-primary",
  Confirmada: "border-l-success",
  Remarcada: "border-l-warning",
  Cancelada: "border-l-danger",
  "Convertida em contrato": "border-l-violet-500",
};

function phoneMask(v: string): string {
  const digits = v.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatCurrency(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function Visits() {
  const { tenant } = useTenant();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailVisit, setDetailVisit] = useState<Visit | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    clientName: "", clientPhone: "", visitDate: "", visitTime: "",
    interestEventDate: "", notes: "", status: "" as string, leadSource: "Orgânico" as string,
    eventTypeDesired: "", eventValue: 0, depositPercent: 0, guestCount: 0,
  });
  const isMobile = useIsMobile();

  // Confirmation WhatsApp modal
  const [confirmMsgVisit, setConfirmMsgVisit] = useState<Visit | null>(null);
  // Post-create link modal
  const [createdVisitLink, setCreatedVisitLink] = useState<{ visit: Visit; url: string } | null>(null);

  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formInterestDate, setFormInterestDate] = useState("");
  const [formVisitDate, setFormVisitDate] = useState("");
  const [formVisitTime, setFormVisitTime] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formLeadSource, setFormLeadSource] = useState<LeadSource>("Orgânico");
  const [formEventType, setFormEventType] = useState("");
  const [formEventValue, setFormEventValue] = useState(0);
  const [formDepositPercent, setFormDepositPercent] = useState(0);
  const [formGuestCount, setFormGuestCount] = useState(0);
  const [dateConflicts, setDateConflicts] = useState<{ name: string; phone: string; stage: string; type: string }[]>([]);
  
  const [contracts, setContracts] = useState<any[]>([]);

  // Client autocomplete state
  const [allClients, setAllClients] = useState<{ id: string; name: string; phone: string; email: string; notes: string }[]>([]);
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const clientInputRef = useRef<HTMLDivElement>(null);
  const [deleteConfirmVisit, setDeleteConfirmVisit] = useState<Visit | null>(null);

  const loadVisits = useCallback(async () => {
  if (!tenant?.id) {
    setLoading(false);
    return;
  }

  setLoading(true);

  try {
    const [visitsData, contractsRes, clientsRes] = await Promise.all([
      getVisits(),
      supabase.from("contracts")
        .select("id, visit_id, client_id, status")
        .neq("status", "cancelled"),

      supabase.from("clients")
        .select("id, name, phone, email, notes")
        .eq("tenant_id", tenant.id),
    ]);

    setVisits(visitsData);
    setContracts(contractsRes.data || []);

    setAllClients(
      (clientsRes.data || []).map(c => ({
        id: c.id,
        name: c.name,
        phone: c.phone || "",
        email: c.email || "",
        notes: c.notes || "",
      }))
    );

  } catch (e) {

    if (import.meta.env.DEV) {
      console.error("Erro ao carregar visitas:", e);
    }

    toast.error("Erro ao carregar visitas");

  } finally {
    setLoading(false);
  }

}, [tenant?.id]);

  useEffect(() => { loadVisits(); }, [loadVisits]);

  // Auto-open visit details when arriving via notification link (e.g. /visits?visit=ID)
  // Also support ?new=1 from QuickActions to open the create modal directly.
  useEffect(() => {
    const visitId = searchParams.get("visit");
    const wantNew = searchParams.get("new");
    if (wantNew === "1") {
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
      return;
    }
    if (!visitId || visits.length === 0) return;
    const target = visits.find((v) => v.id === visitId);
    if (target) {
      setDetailVisit(target);
      // Clean the param so the modal can be closed normally
      const next = new URLSearchParams(searchParams);
      next.delete("visit");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, visits, setSearchParams]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (clientInputRef.current && !clientInputRef.current.contains(e.target as Node)) {
        setShowClientSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filteredClients = useMemo(() => {
    if (!formName.trim() || formName.trim().length < 2) return [];
    const q = formName.toLowerCase();
    return allClients.filter(c => c.name.toLowerCase().includes(q)).slice(0, 8);
  }, [formName, allClients]);

  const selectClient = (client: { id: string; name: string; phone: string; email: string; notes: string }) => {
    setFormName(client.name);
    setFormPhone(client.phone ? phoneMask(client.phone) : "");
    if (client.notes && !formNotes) setFormNotes(client.notes);
    setSelectedClientId(client.id);
    setShowClientSuggestions(false);
  };

  const handleDeleteVisit = async (visit: Visit) => {
    try {
      // Check if client has other visits or contracts
      const clientId = visit.clientId;
      
      // Delete Google event first
      if (visit.googleEventId) {
        try { await deleteVisitGoogleEvent(visit.id); } catch {}
      }
      
      // Delete the visit
      await deleteVisit(visit.id);
      
      // Delete the associated client if it has no other contracts
      if (clientId) {
        const { data: otherContracts } = await supabase
          .from("contracts")
          .select("id")
          .eq("client_id", clientId)
          .limit(1);
        
        const { data: otherVisits } = await (supabase.from("visits" as any) as any)
          .select("id")
          .eq("client_id", clientId)
          .neq("id", visit.id)
          .limit(1);
        
        if ((!otherContracts || otherContracts.length === 0) && (!otherVisits || otherVisits.length === 0)) {
          await supabase.from("clients").delete().eq("id", clientId);
          toast.success("Visita e cliente excluídos com sucesso!");
        } else {
          toast.success("Visita excluída! Cliente mantido pois possui outros vínculos.");
        }
      } else {
        toast.success("Visita excluída com sucesso!");
      }
      
      setDetailVisit(null);
      setDeleteConfirmVisit(null);
      loadVisits();
    } catch (e: any) {
      toast.error(getSafeErrorMessage(e));
    }
  };

  // Check for date interest conflicts
  useEffect(() => {
    if (!formInterestDate) {
      setDateConflicts([]);
      return;
    }
    const checkConflicts = async () => {
      const conflicts: { name: string; phone: string; stage: string; type: string }[] = [];
      const { data: otherVisits } = await supabase
        .from("visits")
        .select("client_name, client_phone, status, interest_event_date")
        .eq("interest_event_date", formInterestDate)
        .eq("tenant_id", tenant.id)
        .neq("status", "Cancelada");
      if (otherVisits) {
        for (const v of otherVisits) {
          conflicts.push({ name: v.client_name, phone: v.client_phone, stage: v.status, type: "Visita" });
        }
      }
      const { data: leads } = await supabase
        .from("leads")
        .select("name, phone, stage, interest_date")
        .eq("interest_date", formInterestDate)
        .eq("tenant_id", tenant.id)
      if (leads) {
        for (const l of leads) {
          if (l.stage !== "perdido") {
            conflicts.push({ name: l.name, phone: l.phone, stage: l.stage, type: "Lead" });
          }
        }
      }
      const { data: contracts } = await supabase
        .from("contracts")
        .select("id, client_id, event_date, status")
        .eq("event_date", formInterestDate)
        .eq("tenant_id", tenant.id)
        .neq("status", "cancelled");
      if (contracts && contracts.length > 0) {
        const clientIds = contracts.map(c => c.client_id);
        const { data: clients } = await supabase
          .from("clients")
          .select("id, name, phone")
          .in("id", clientIds);
        const clientMap = Object.fromEntries((clients || []).map(c => [c.id, c]));
        for (const c of contracts) {
          const cl = clientMap[c.client_id];
          conflicts.push({ name: cl?.name || "—", phone: cl?.phone || "", stage: c.status, type: "Contrato" });
        }
      }
      setDateConflicts(conflicts);
    };
    checkConflicts();
  }, [formInterestDate, tenant?.id]);

  const stats = useMemo(() => {
    const now = new Date();
    const spFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
    const today = spFormatter.format(now);
    const spDayMonth = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(now);
    const toLocalDate = (isoStr: string) => spFormatter.format(new Date(isoStr));
    const activeVisits = visits.filter(v => v.status !== "Cancelada");
    const visitsToday = activeVisits.filter(v => v.visitDate === today).length;
    const scheduledToday = activeVisits.filter(v => toLocalDate(v.createdAt) === today).length;
    const organicCount = activeVisits.filter(v => !v.leadSource || v.leadSource === "Orgânico").length;
    const paidCount = activeVisits.filter(v => ["Tráfego Pago", "Facebook", "Instagram", "Google"].includes(v.leadSource)).length;
    const indicacaoCount = activeVisits.filter(v => v.leadSource === "Indicação").length;
    
    // Cross-reference: visits that have a linked contract via visit_id
    const contractVisitIds = new Set(contracts.filter(c => c.visit_id).map(c => c.visit_id));
    const convertedCount = visits.filter(v => 
      v.status === "Convertida em contrato" || contractVisitIds.has(v.id)
    ).length;
    
    const totalLeads = activeVisits.length;
    return { visitsToday, scheduledToday, organicCount, paidCount, indicacaoCount, convertedCount, totalLeads, spDayMonth };
  }, [visits, contracts]);

  const filtered = useMemo(() => {
    const spFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
    const today = spFormatter.format(new Date());
    let list = visits;
    const toLocalDate = (isoStr: string) => spFormatter.format(new Date(isoStr));
    const contractVisitIds = new Set(contracts.filter(c => c.visit_id).map(c => c.visit_id));
    if (filterStatus === "today") {
      list = list.filter((v) => v.visitDate === today && v.status !== "Cancelada");
    } else if (filterStatus === "scheduled_today") {
      list = list.filter((v) => toLocalDate(v.createdAt) === today && v.status !== "Cancelada");
    } else if (filterStatus === "organic") {
      list = list.filter((v) => v.leadSource === "Orgânico" && v.status !== "Cancelada");
    } else if (filterStatus === "paid_traffic") {
      list = list.filter((v) => v.leadSource === "Tráfego Pago" && v.status !== "Cancelada");
    } else if (filterStatus === "converted") {
      list = list.filter((v) => v.status === "Convertida em contrato" || contractVisitIds.has(v.id));
    } else if (filterStatus === "all") {
      list = list.filter((v) => v.status !== "Cancelada");
    } else {
      list = list.filter((v) => v.status === filterStatus);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (v) => v.clientName.toLowerCase().includes(q) || v.clientPhone.includes(q)
      );
    }
    list = [...list].sort((a, b) => {
      const dateCompare = a.visitDate.localeCompare(b.visitDate);
      if (dateCompare !== 0) return dateCompare;
      return (a.visitTime || "23:59").localeCompare(b.visitTime || "23:59");
    });
    return list;
  }, [visits, contracts, filterStatus, search]);

  const resetForm = () => {
    setFormName(""); setFormPhone(""); setFormInterestDate("");
    setFormVisitDate(""); setFormVisitTime(""); setFormNotes("");
    setFormLeadSource("Orgânico"); setFormEventType(""); setFormEventValue(0);
    setFormDepositPercent(0); setFormGuestCount(0);
    setDateConflicts([]); setSelectedClientId(null);
    setShowClientSuggestions(false);
  };

  const handleCreate = async () => {
    if (!formName.trim() || !formPhone.trim() || !formVisitDate || !formVisitTime) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }
    setSaving(true);
    try {
      const visit = await addVisit({
        clientName: formName.trim(),
        clientPhone: formPhone.trim(),
        interestEventDate: formInterestDate || null,
        visitDate: formVisitDate,
        visitTime: formVisitTime,
        notes: formNotes.trim(),
        leadSource: formLeadSource,
        eventTypeDesired: formEventType,
        eventValue: formEventValue,
        depositPercent: formDepositPercent,
        guestCount: formGuestCount,
      });
      try {
        await syncVisitToGoogle(visit.id);
      } catch (syncError) {
        console.warn("Falha ao sincronizar visita no Google Agenda:", syncError);
        toast.warning("Visita salva, mas não foi sincronizada com o Google Agenda.");
      }

      // Auto-generate confirmation link
      const slug = generateSlug(formName.trim());
      const { data: existing } = await (supabase.from("visits" as any) as any)
        .select("id")
        .eq("confirmation_slug", slug)
        .neq("id", visit.id)
        .limit(1);
      const finalSlug = existing && existing.length > 0 ? `${slug}-${visit.id.slice(0, 6)}` : slug;
      await updateVisit(visit.id, { confirmation_slug: finalSlug } as any);

      const _tp = tenant?.slug ? `/p/${tenant.slug}` : '';
      const url = `${window.location.origin}${_tp}/visita/${finalSlug}`;
      setCreatedVisitLink({ visit: { ...visit, confirmationSlug: finalSlug }, url });

      toast.success("Visita agendada!");
      setModalOpen(false);
      resetForm();
      loadVisits();
    } catch (e: any) {
      toast.error(getSafeErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const buildWhatsAppMessage = (v: Visit) => {
    const visitDateFmt = format(new Date(v.visitDate + "T12:00:00"), "dd/MM/yyyy");
    const timeFmt = v.visitTime.slice(0, 5);
    let msg = `*Visita Confirmada!* ✅\n\n`;
    msg += `*Cliente:* ${v.clientName}\n`;
    msg += `*Data da visita:* ${visitDateFmt}\n`;
    msg += `*Horário:* ${timeFmt}\n`;
    if (v.eventTypeDesired) msg += `*Evento de interesse:* ${v.eventTypeDesired}\n`;
    if (v.interestEventDate) msg += `*Data de interesse:* ${format(new Date(v.interestEventDate + "T12:00:00"), "dd/MM/yyyy")}\n`;
    if (v.guestCount > 0) msg += `*Quantidade de pessoas:* ${v.guestCount}\n`;
    if (v.eventValue > 0) msg += `*Valor informado:* ${formatCurrency(v.eventValue)}\n`;
    if (v.depositPercent > 0) msg += `*Sinal para reserva:* ${v.depositPercent}%${v.eventValue > 0 ? ` (${formatCurrency(v.eventValue * v.depositPercent / 100)})` : ''}\n`;
    msg += `\nInformações da visita que será realizada em breve!`;
    return msg;
  };

  // Mensagem em texto puro (sem emojis e sem markdown) para colar no grupo do WhatsApp
  const buildGroupMessage = (v: Visit) => {
    const visitDateFmt = format(new Date(v.visitDate + "T12:00:00"), "dd/MM/yyyy");
    const timeFmt = v.visitTime.slice(0, 5);
    const lines: string[] = [];
    lines.push("Nova visita agendada");
    lines.push("");
    lines.push(`Cliente: ${v.clientName}`);
    if (v.clientPhone) lines.push(`Telefone: ${v.clientPhone}`);
    lines.push(`Data da visita: ${visitDateFmt}`);
    lines.push(`Horario: ${timeFmt}`);
    if (v.eventTypeDesired) lines.push(`Evento de interesse: ${v.eventTypeDesired}`);
    if (v.interestEventDate) lines.push(`Data de interesse: ${format(new Date(v.interestEventDate + "T12:00:00"), "dd/MM/yyyy")}`);
    if (v.guestCount > 0) lines.push(`Quantidade de pessoas: ${v.guestCount}`);
    if (v.eventValue > 0) lines.push(`Valor informado: ${formatCurrency(v.eventValue)}`);
    if (v.depositPercent > 0) {
      const depositInfo = v.eventValue > 0
        ? `${v.depositPercent}% (${formatCurrency(v.eventValue * v.depositPercent / 100)})`
        : `${v.depositPercent}%`;
      lines.push(`Sinal para reserva: ${depositInfo}`);
    }
    if (v.notes) {
      lines.push("");
      lines.push(`Observacoes: ${v.notes}`);
    }
    return lines.join("\n");
  };

  const handleStatusChange = async (visit: Visit, newStatus: VisitStatus) => {
    try {
      if (newStatus === "Cancelada") {
        setVisits((prev) => prev.filter((v) => v.id !== visit.id));
        setDetailVisit(null);
        await updateVisit(visit.id, { status: newStatus });
        if (visit.googleEventId) {
          try {
            await deleteVisitGoogleEvent(visit.id);
            toast.success("Visita cancelada e removida da lista.");
          } catch {
            toast.warning("Visita cancelada, mas não foi possível excluir do Google Agenda.");
          }
        } else {
          toast.success("Visita cancelada e removida da lista.");
        }
        loadVisits();
      } else if (newStatus === "Confirmada") {
        await updateVisit(visit.id, { status: newStatus });
        await syncVisitToGoogle(visit.id);
        toast.success(`Status alterado para "Confirmada"`);
        setDetailVisit(null);
        // Show WhatsApp message modal
        const updatedVisit = { ...visit, status: "Confirmada" };
        setConfirmMsgVisit(updatedVisit);
        loadVisits();
      } else {
        await updateVisit(visit.id, { status: newStatus });
        await syncVisitToGoogle(visit.id);
        toast.success(`Status alterado para "${newStatus}"`);
        setDetailVisit(null);
        loadVisits();
      }
    } catch (e: any) {
      toast.error(getSafeErrorMessage(e));
      loadVisits();
    }
  };

  const renderFormFields = (mobile: boolean) => {
    const inputH = mobile ? "h-12" : "h-12";
    return (
      <>
        <div ref={clientInputRef} className="relative">
          <Label>Nome do cliente *</Label>
          <Input
            value={formName}
            onChange={(e) => {
              setFormName(e.target.value);
              setSelectedClientId(null);
              setShowClientSuggestions(true);
            }}
            onFocus={() => { if (formName.trim().length >= 2) setShowClientSuggestions(true); }}
            placeholder="Digite o nome para buscar..."
            className={inputH}
            autoFocus={mobile}
            autoComplete="off"
          />
          {selectedClientId && (
            <span className="absolute right-3 top-[38px] text-xs text-success font-medium">✓ Cliente selecionado</span>
          )}
          {showClientSuggestions && filteredClients.length > 0 && !selectedClientId && (
            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-lg max-h-48 overflow-y-auto">
              {filteredClients.map(c => (
                <button
                  key={c.id}
                  type="button"
                  className="w-full text-left px-3 py-2.5 hover:bg-accent/50 transition-colors flex items-center gap-3 border-b border-border/50 last:border-0"
                  onClick={() => selectClient(c)}
                >
                  <Users size={14} className="text-muted-foreground shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{c.name}</p>
                    {c.phone && <p className="text-xs text-muted-foreground">{c.phone}</p>}
                  </div>
                </button>
              ))}
            </div>
          )}
          {showClientSuggestions && formName.trim().length >= 2 && filteredClients.length === 0 && !selectedClientId && (
            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-lg p-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <UserPlus size={14} />
                <span>Novo cliente será criado automaticamente</span>
              </div>
            </div>
          )}
        </div>
        <div>
          <Label>Telefone *</Label>
          <Input type="tel" value={formPhone} onChange={(e) => setFormPhone(phoneMask(e.target.value))} placeholder="(00) 00000-0000" className={inputH} />
        </div>
        <div>
          <Label>Data de interesse do evento (opcional)</Label>
          <Input type="date" value={formInterestDate} onChange={(e) => setFormInterestDate(e.target.value)} className={inputH} />
        </div>
        {dateConflicts.length > 0 && (
          <Alert variant="default" className="border-warning/50 bg-warning/10">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <AlertTitle className="text-warning font-semibold text-sm">Atenção: já existe interesse nesta data</AlertTitle>
            <AlertDescription className="text-xs space-y-1 mt-1">
              {dateConflicts.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-muted-foreground">({formatPhone(c.phone)})</span>
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0">{c.type} — {c.stage}</Badge>
                </div>
              ))}
              <p className="text-muted-foreground mt-1">Você ainda pode salvar normalmente.</p>
            </AlertDescription>
          </Alert>
        )}
        <div>
          <Label>Evento que deseja</Label>
          <Select value={formEventType} onValueChange={setFormEventType}>
            <SelectTrigger className={inputH}><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
            <SelectContent>
              {EVENT_TYPES_OPTIONS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Valor do evento</Label>
            <CurrencyInput value={formEventValue} onChange={setFormEventValue} placeholder="R$ 0,00" />
          </div>
          <div>
            <Label>% Sinal</Label>
            <NumericInput value={formDepositPercent} onChange={setFormDepositPercent} placeholder="0" />
          </div>
          <div>
            <Label>Qtd. pessoas</Label>
            <NumericInput value={formGuestCount} onChange={setFormGuestCount} placeholder="0" />
          </div>
        </div>
        <div>
          <Label>Data da visita *</Label>
          <Input type="date" value={formVisitDate} onChange={(e) => setFormVisitDate(e.target.value)} className={inputH} />
        </div>
        <div>
          <Label>Horário *</Label>
          <Input type="time" value={formVisitTime} onChange={(e) => setFormVisitTime(e.target.value)} className={inputH} />
        </div>
        <div>
          <Label>Origem do Lead *</Label>
          <Select value={formLeadSource} onValueChange={(v) => setFormLeadSource(v as LeadSource)}>
            <SelectTrigger className={inputH}><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_SOURCE_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Observações</Label>
          <Textarea value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="Anotações..." rows={3} />
        </div>
      </>
    );
  };

  const renderEditFormFields = (mobile: boolean) => {
    const inputH = mobile ? "h-12" : "h-12";
    return (
      <>
        <div><Label>Nome do cliente *</Label><Input className={inputH} value={editForm.clientName} onChange={(e) => setEditForm(p => ({ ...p, clientName: e.target.value }))} /></div>
        <div><Label>Telefone *</Label><Input className={inputH} type="tel" value={editForm.clientPhone} onChange={(e) => setEditForm(p => ({ ...p, clientPhone: phoneMask(e.target.value) }))} /></div>
        <div><Label>Data da visita *</Label><Input className={inputH} type="date" value={editForm.visitDate} onChange={(e) => setEditForm(p => ({ ...p, visitDate: e.target.value }))} /></div>
        <div><Label>Horário *</Label><Input className={inputH} type="time" value={editForm.visitTime} onChange={(e) => setEditForm(p => ({ ...p, visitTime: e.target.value }))} /></div>
        <div><Label>Data de interesse (opcional)</Label><Input className={inputH} type="date" value={editForm.interestEventDate} onChange={(e) => setEditForm(p => ({ ...p, interestEventDate: e.target.value }))} /></div>
        <div>
          <Label>Evento que deseja</Label>
          <Select value={editForm.eventTypeDesired} onValueChange={(v) => setEditForm(p => ({ ...p, eventTypeDesired: v }))}>
            <SelectTrigger className={inputH}><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>
              {EVENT_TYPES_OPTIONS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Valor do evento</Label>
            <CurrencyInput value={editForm.eventValue} onChange={(v) => setEditForm(p => ({ ...p, eventValue: v }))} placeholder="R$ 0,00" />
          </div>
          <div>
            <Label>% Sinal</Label>
            <NumericInput value={editForm.depositPercent} onChange={(v) => setEditForm(p => ({ ...p, depositPercent: v }))} placeholder="0" />
          </div>
          <div>
            <Label>Qtd. pessoas</Label>
            <NumericInput value={editForm.guestCount} onChange={(v) => setEditForm(p => ({ ...p, guestCount: v }))} placeholder="0" />
          </div>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={editForm.status} onValueChange={(v) => setEditForm(p => ({ ...p, status: v }))}>
            <SelectTrigger className={inputH}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Agendada">Agendada</SelectItem>
              <SelectItem value="Confirmada">Confirmada</SelectItem>
              <SelectItem value="Remarcada">Remarcada</SelectItem>
              <SelectItem value="Convertida em contrato">Convertida em contrato</SelectItem>
              <SelectItem value="Cancelada">Cancelada</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Origem do Lead</Label>
          <Select value={editForm.leadSource} onValueChange={(v) => setEditForm(p => ({ ...p, leadSource: v as LeadSource }))}>
            <SelectTrigger className={inputH}><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_SOURCE_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div><Label>Observações</Label><Textarea value={editForm.notes} onChange={(e) => setEditForm(p => ({ ...p, notes: e.target.value }))} rows={3} /></div>
      </>
    );
  };

  const handleEditSave = async () => {
    if (!detailVisit) return;
    if (!editForm.clientName.trim() || !editForm.visitDate || !editForm.visitTime) {
      toast.error("Preencha os campos obrigatórios"); return;
    }
    setEditSaving(true);
    try {
      const updates: Record<string, any> = {
        clientName: editForm.clientName.trim(),
        clientPhone: editForm.clientPhone.trim(),
        visitDate: editForm.visitDate,
        visitTime: editForm.visitTime,
        interestEventDate: editForm.interestEventDate || null,
        notes: editForm.notes.trim(),
        status: editForm.status,
        leadSource: editForm.leadSource,
        eventTypeDesired: editForm.eventTypeDesired,
        eventValue: editForm.eventValue,
        depositPercent: editForm.depositPercent,
        guestCount: editForm.guestCount,
      };
      await updateVisit(detailVisit.id, updates);
      if (editForm.status === "Cancelada" && detailVisit.googleEventId) {
        try {
          await deleteVisitGoogleEvent(detailVisit.id);
          toast.success("Visita cancelada e removida do Google Agenda!");
        } catch {
          toast.warning("Salvo no CRM, mas falhou remover do Google Agenda.");
        }
      } else {
  try {
    await syncVisitToGoogle(detailVisit.id);
    toast.success("Visita atualizada e sincronizada!");
  } catch {
    toast.warning("Salvo no CRM, mas falhou sincronizar no Google Agenda.");
  }
}
      // If status changed to Confirmada, show WhatsApp message
      if (editForm.status === "Confirmada" && detailVisit.status !== "Confirmada") {
        const updatedVisit = { ...detailVisit, ...updates, status: "Confirmada" };
        setConfirmMsgVisit(updatedVisit as Visit);
      }
      setEditing(false);
      setDetailVisit(null);
      loadVisits();
    } catch (e: any) {
      toast.error(getSafeErrorMessage(e));
    } finally {
      setEditSaving(false);
    }
  };

  const openEditForm = (visit: Visit) => {
    setEditForm({
      clientName: visit.clientName,
      clientPhone: visit.clientPhone,
      visitDate: visit.visitDate,
      visitTime: visit.visitTime.slice(0, 5),
      interestEventDate: visit.interestEventDate || "",
      notes: visit.notes || "",
      status: visit.status,
      leadSource: visit.leadSource || "Orgânico",
      eventTypeDesired: visit.eventTypeDesired || "",
      eventValue: visit.eventValue || 0,
      depositPercent: visit.depositPercent || 0,
      guestCount: visit.guestCount || 0,
    });
    setEditing(true);
  };

  const generateSlug = (name: string) => {
    return name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  };

  const handleGenerateLink = async (visit: Visit) => {
    try {
      const slug = generateSlug(visit.clientName);
      // Check for slug collision and append short id if needed
      const { data: existing } = await (supabase.from("visits" as any) as any)
        .select("id")
        .eq("confirmation_slug", slug)
        .neq("id", visit.id)
        .limit(1);
      const finalSlug = existing && existing.length > 0 ? `${slug}-${visit.id.slice(0, 6)}` : slug;

      await updateVisit(visit.id, { confirmation_slug: finalSlug } as any);
      toast.success("Link de confirmação gerado!");
      loadVisits();
      // Update detail visit with new slug
      setDetailVisit(prev => prev ? { ...prev, confirmationSlug: finalSlug } as Visit : null);
    } catch (e: any) {
      toast.error(getSafeErrorMessage(e));
    }
  };

  const getConfirmationUrl = (visit: Visit) => {
    const _tp = tenant?.slug ? `/p/${tenant.slug}` : '';
    return `${window.location.origin}${_tp}/visita/${visit.confirmationSlug}`;
  };

  const renderDetailView = (visit: Visit) => (
    <div className="space-y-3 text-sm">
      <div className="flex justify-between"><span className="text-muted-foreground">Cliente</span><span className="font-medium">{visit.clientName}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Telefone</span><a href={`tel:${visit.clientPhone.replace(/\D/g, "")}`} className="text-primary">{formatPhone(visit.clientPhone)}</a></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Data de interesse</span><span>{visit.interestEventDate ? format(new Date(visit.interestEventDate + "T12:00:00"), "dd/MM/yyyy") : "—"}</span></div>
      {visit.eventTypeDesired && (
        <div className="flex justify-between"><span className="text-muted-foreground">Evento desejado</span><span className="font-medium">{visit.eventTypeDesired}</span></div>
      )}
      {visit.eventValue > 0 && (
        <div className="flex justify-between"><span className="text-muted-foreground">Valor do evento</span><span className="font-semibold">{formatCurrency(visit.eventValue)}</span></div>
      )}
      {visit.depositPercent > 0 && (
        <div className="flex justify-between"><span className="text-muted-foreground">Sinal para reserva</span><span className="font-semibold">{visit.depositPercent}%{visit.eventValue > 0 ? ` (${formatCurrency(visit.eventValue * visit.depositPercent / 100)})` : ''}</span></div>
      )}
      {visit.guestCount > 0 && (
        <div className="flex justify-between"><span className="text-muted-foreground">Qtd. de pessoas</span><span>{visit.guestCount}</span></div>
      )}
      <div className="flex justify-between"><span className="text-muted-foreground">Data da visita</span><span className="font-medium">{format(new Date(visit.visitDate + "T12:00:00"), "dd/MM/yyyy")}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Horário</span><span>{visit.visitTime.slice(0, 5)}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Status</span><Badge className={`text-[10px] font-medium border rounded-full px-2.5 py-0.5 ${VISIT_STATUS_COLORS[visit.status as VisitStatus] || ""}`}>{visit.status}</Badge></div>
      <div className="flex justify-between items-center"><span className="text-muted-foreground">Origem</span><AttributionBadge origin={visit.leadSource} utmSource={visit.utmSource} utmCampaign={visit.utmCampaign} utmMedium={visit.utmMedium} metaAdId={visit.metaAdId} metaAdsetId={visit.metaAdsetId} compact /></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Data de cadastro</span><span className="text-sm">{format(new Date(visit.createdAt), "dd/MM/yyyy 'às' HH:mm")}</span></div>
      {visit.confirmedAt && (
        <div className="flex justify-between"><span className="text-muted-foreground">Confirmada em</span><span className="text-sm text-green-600 font-medium">{format(new Date(visit.confirmedAt), "dd/MM/yyyy 'às' HH:mm")}</span></div>
      )}
      {visit.notes && (
        <div><span className="text-muted-foreground block mb-1">Observações</span><p className="text-sm bg-muted/50 rounded-lg p-3">{visit.notes}</p></div>
      )}

      {/* Confirmation Link Section */}
      <div className="pt-3 border-t border-border">
        {visit.confirmationSlug ? (
          <div className="rounded-2xl border border-border bg-muted/30 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <LinkIcon size={14} className="text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold">Link de confirmação</p>
                <p className="text-[11px] text-muted-foreground">Envie ao cliente para confirmar a visita</p>
              </div>
            </div>
            <div
              className="bg-background rounded-xl p-3 border border-border cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => {
                copyText(getConfirmationUrl(visit));
                toast.success("Link copiado com sucesso! ✅");
              }}
            >
              <p className="text-xs text-muted-foreground break-all select-all leading-relaxed">{getConfirmationUrl(visit)}</p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1 gap-1.5 h-11 rounded-xl font-semibold"
                onClick={() => {
                  copyText(getConfirmationUrl(visit));
                  toast.success("Link copiado com sucesso! ✅");
                }}
              >
                <Copy size={14} /> Copiar link
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 h-11 rounded-xl px-4"
                onClick={() => window.open(getConfirmationUrl(visit), "_blank")}
              >
                <ExternalLink size={14} /> Abrir
              </Button>
            </div>

            {/* Mensagem pronta para o grupo do WhatsApp */}
            <div className="pt-3 border-t border-border space-y-2">
              <div>
                <p className="text-sm font-semibold">Mensagem para o grupo</p>
                <p className="text-[11px] text-muted-foreground">Cole no grupo do WhatsApp da sua escolha</p>
              </div>
              <div
                className="bg-background rounded-xl p-3 border border-border cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => {
                  copyText(buildGroupMessage(visit));
                  toast.success("Mensagem copiada!");
                }}
              >
                <pre className="text-xs text-foreground whitespace-pre-wrap break-words font-sans leading-relaxed select-all">{buildGroupMessage(visit)}</pre>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5 h-11 rounded-xl"
                onClick={() => {
                  copyText(buildGroupMessage(visit));
                  toast.success("Mensagem copiada!");
                }}
              >
                <Copy size={14} /> Copiar mensagem
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-1.5 h-11 rounded-xl"
            onClick={() => handleGenerateLink(visit)}
          >
            <LinkIcon size={14} /> Gerar link de confirmação
          </Button>
        )}
      </div>
    </div>
  );

  const bookingUrl = `${window.location.origin}${tenant?.slug ? `/p/${tenant.slug}` : ''}/agendar-visita`;

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Visitas</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>Gerencie visitas presenciais ao espaço</p>
        </div>
        {!isMobile && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => { copyText(bookingUrl); toast.success("Link copiado!"); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#EAECF0] bg-white hover:bg-[#F7F8FA] transition-colors"
              style={{ color: 'var(--fc-text-700)' }}
            >
              <Link2 size={15} /> Copiar link
            </button>
            <button
              onClick={() => window.open(bookingUrl, "_blank")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#EAECF0] bg-white hover:bg-[#F7F8FA] transition-colors"
              style={{ color: 'var(--fc-text-700)' }}
            >
              <ExternalLink size={15} /> Abrir página
            </button>
            <button
              onClick={() => { resetForm(); setModalOpen(true); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#5B50F0] hover:bg-[#4F46E5] shadow-sm transition-colors"
            >
              <Plus size={15} /> Nova visita
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { key: "today", label: "Visitas Hoje", value: stats.visitsToday, icon: CalendarDays, iconBg: 'var(--fc-blue-bg)', iconColor: 'var(--fc-blue)' },
          { key: "scheduled_today", label: `Agendadas ${stats.spDayMonth}`, value: stats.scheduledToday, icon: Plus, iconBg: 'var(--fc-purple-bg)', iconColor: 'var(--fc-purple)' },
          { key: "organic", label: "Orgânico", value: stats.organicCount, sub: stats.totalLeads, icon: Users, iconBg: 'var(--fc-green-bg)', iconColor: 'var(--fc-green)' },
          { key: "paid_traffic", label: "Tráfego Pago", value: stats.paidCount, sub: stats.totalLeads, icon: Megaphone, iconBg: 'var(--fc-orange-bg)', iconColor: 'var(--fc-orange)' },
          { key: "converted", label: "Convertidas", value: stats.convertedCount, sub: stats.totalLeads, icon: Check, iconBg: 'var(--fc-purple-bg)', iconColor: 'var(--fc-purple)' },
        ].map(({ key, label, value, sub, icon: Icon, iconBg, iconColor }) => {
          const active = filterStatus === key;
          return (
            <div
              key={key}
              className="bg-white rounded-2xl border p-4 cursor-pointer transition-all"
              style={{
                borderColor: active ? '#5B50F0' : '#EAECF0',
                boxShadow: active ? '0 0 0 2px #EEF0FD' : 'none',
              }}
              onClick={() => setFilterStatus(active ? "all" : key)}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: iconBg }}>
                  <Icon size={13} style={{ color: iconColor }} />
                </div>
                <span className="text-xs font-medium truncate" style={{ color: 'var(--fc-text-500)' }}>{label}</span>
                {active && <Badge variant="outline" className="text-[9px] px-1.5 py-0 ml-auto shrink-0">✓</Badge>}
              </div>
              <p className="text-2xl font-bold" style={{ color: 'var(--fc-text-900)' }}>
                {value}
                {sub !== undefined && <span className="text-sm font-normal ml-1" style={{ color: 'var(--fc-text-500)' }}>/ {sub}</span>}
              </p>
            </div>
          );
        })}
      </div>

      {/* Link de agendamento */}
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-3">
        <Link2 size={16} className="text-muted-foreground shrink-0" />
        <span className="text-sm text-muted-foreground truncate flex-1">{bookingUrl}</span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            copyText(bookingUrl)
            toast.success("Link copiado!");
          }}
          className="gap-1.5 shrink-0"
        >
          <Link2 size={14} /> Copiar
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => window.open(bookingUrl, "_blank")}
          className="gap-1.5 shrink-0"
        >
          <ExternalLink size={14} /> Abrir
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={13} className="text-muted-foreground" />
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="h-9 text-xs w-40 rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="Agendada">Agendada</SelectItem>
              <SelectItem value="Confirmada">Confirmada</SelectItem>
              <SelectItem value="Remarcada">Remarcada</SelectItem>
              <SelectItem value="Cancelada">Cancelada</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Mobile: Cards / Desktop: Table */}
      {loading ? (
  <TableSkeleton rows={6} cols={5} />
) : isMobile ? (
  <div className="space-y-3 stagger-fade-in">
    {filtered.length === 0 ? (
      <div className="text-center text-muted-foreground py-16 text-sm">
  Nenhuma visita encontrada
</div>
    ) : (
      filtered.map((v) => (
        <VisitCard
          key={v.id}
          visit={v}
          onOpen={setDetailVisit}
          onCancel={(visit) =>
            handleStatusChange(
              visit,
              "Cancelada"
            )
          }
        />
      ))
    )}
  </div>
) : (
  <div className="rounded-3xl border border-border bg-white overflow-hidden shadow-sm">
    <table className="w-full">
      <thead className="bg-muted/30 border-b border-border">
        <tr>
          <th className="text-left px-6 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Cliente
          </th>

          <th className="text-left px-6 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Data
          </th>

          <th className="text-left px-6 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Status
          </th>

          <th className="text-left px-6 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Origem
          </th>

          <th className="text-right px-6 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Ações
          </th>
        </tr>
      </thead>

      <tbody>
        {filtered.length === 0 ? (
          <tr>
            <td
              colSpan={5}
              className="py-16 text-center text-muted-foreground"
            >
              Nenhuma visita encontrada
            </td>
          </tr>
        ) : (
          filtered.map((visit) => (
            <tr
              key={visit.id}
              className="
                border-b border-border/60
                hover:bg-muted/20
                transition-colors
              "
            >
              {/* CLIENTE */}
              <td className="px-6 py-5">
                <div className="flex flex-col">
                  <span className="font-semibold text-[15px]">
                    {visit.clientName}
                  </span>

                  <span className="text-sm text-muted-foreground mt-1">
                    {formatPhone(visit.clientPhone)}
                  </span>
                </div>
              </td>

              {/* DATA */}
              <td className="px-6 py-5">
                <div className="flex flex-col">
                  <span className="font-medium">
                    {format(
                      new Date(
                        visit.visitDate + "T12:00:00"
                      ),
                      "dd/MM/yyyy"
                    )}
                  </span>

                  <span className="text-sm text-muted-foreground mt-1">
                    {visit.visitTime?.slice(0, 5)}
                  </span>
                </div>
              </td>

              {/* STATUS */}
              <td className="px-6 py-5">
                <Badge
                  className={`
                    px-3 py-1 rounded-full border text-xs font-semibold
                    ${VISIT_STATUS_COLORS[
                      visit.status as VisitStatus
                    ]}
                  `}
                >
                  {visit.status}
                </Badge>
              </td>

              {/* ORIGEM */}
              <td className="px-6 py-5">
                <AttributionBadge
                  origin={visit.leadSource}
                  utmSource={visit.utmSource}
                  utmCampaign={visit.utmCampaign}
                  utmMedium={visit.utmMedium}
                  metaAdId={visit.metaAdId}
                  metaAdsetId={visit.metaAdsetId}
                  compact
                />
              </td>

              {/* AÇÕES */}
              <td className="px-6 py-5">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-10 w-10 rounded-xl"
                    onClick={() =>
                      setDetailVisit(visit)
                    }
                  >
                    <Eye size={16} />
                  </Button>

                  <Button
                    size="icon"
                    variant="destructive"
                    className="h-10 w-10 rounded-xl"
                    onClick={() =>
                      handleStatusChange(
                        visit,
                        "Cancelada"
                      )
                    }
                  >
                    <XIcon size={16} />
                  </Button>
                </div>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
)}

      {/* Create Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent hideClose={isMobile} className={isMobile ? "max-w-[100vw] w-full h-[100dvh] max-h-[100dvh] rounded-none border-0 flex flex-col p-0" : "max-w-md max-h-[90vh] overflow-y-auto"}>
          {isMobile ? (
            <>
              <div className="shrink-0 flex items-center justify-between border-b border-border px-4" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)", paddingBottom: "12px" }}>
                <h2 className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Nova Visita</h2>
                <button onClick={() => setModalOpen(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-muted" aria-label="Fechar">
                  <XIcon size={20} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
                {renderFormFields(true)}
              </div>
              <div className="shrink-0 flex flex-col gap-2 px-4 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
                <Button onClick={handleCreate} disabled={saving} className="h-12 w-full font-semibold">
                  {saving ? "Agendando..." : "Salvar visita"}
                </Button>
                <Button variant="outline" className="h-12 w-full" onClick={() => setModalOpen(false)}>Cancelar</Button>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-[17px] font-bold">Nova Visita</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                {renderFormFields(false)}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
                <Button onClick={handleCreate} disabled={saving} className="h-12 font-semibold">
                  {saving ? "Agendando..." : "Salvar visita"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Modal */}
      <Dialog open={!!detailVisit} onOpenChange={(open) => { if (!open) { setDetailVisit(null); setEditing(false); } }}>
        <DialogContent hideClose={isMobile} className={isMobile ? "max-w-[100vw] w-full h-[100dvh] max-h-[100dvh] rounded-none border-0 flex flex-col p-0" : "max-w-md max-h-[90vh] overflow-y-auto"}>
          {detailVisit && (
            isMobile ? (
              <>
                <div className="shrink-0 flex items-center justify-between border-b border-border px-4" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)", paddingBottom: "12px" }}>
                  <h2 className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Detalhes da Visita</h2>
                  <div className="flex items-center gap-1">
                    {!editing && detailVisit.status !== "Cancelada" && (
                      <button onClick={() => openEditForm(detailVisit)} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-muted">
                        <Pencil size={18} />
                      </button>
                    )}
                    <button onClick={() => { setDetailVisit(null); setEditing(false); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-muted">
                      <XIcon size={20} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
                  {editing ? renderEditFormFields(true) : renderDetailView(detailVisit)}
                </div>

                <div className="shrink-0 flex flex-col gap-2 px-4 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
                  {editing ? (
                    <>
                      <Button className="h-12 w-full font-semibold" disabled={editSaving} onClick={handleEditSave}>
                        {editSaving ? "Salvando..." : "Salvar alterações"}
                      </Button>
                      <Button variant="outline" className="h-12 w-full" onClick={() => setEditing(false)}>Cancelar edição</Button>
                    </>
                  ) : detailVisit.status !== "Cancelada" ? (
                    <>
                      <Button variant="destructive" className="h-12 w-full gap-1.5" onClick={() => handleStatusChange(detailVisit, "Cancelada")}>
                        <XIcon size={16} /> Cancelar visita
                      </Button>
                      <Button variant="outline" className="h-12 w-full gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setDeleteConfirmVisit(detailVisit)}>
                        <Trash2 size={16} /> Excluir visita e cliente
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" className="h-12 w-full gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setDeleteConfirmVisit(detailVisit)}>
                      <Trash2 size={16} /> Excluir visita e cliente
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <DialogHeader>
                  <div className="flex items-center justify-between pr-8">
                    <DialogTitle className="text-[17px] font-bold">Detalhes da Visita</DialogTitle>
                    {!editing && detailVisit.status !== "Cancelada" && (
                      <Button variant="ghost" size="sm" className="gap-1.5 h-8" onClick={() => openEditForm(detailVisit)}>
                        <Pencil size={14} /> Editar
                      </Button>
                    )}
                  </div>
                </DialogHeader>
                {editing ? (
                  <div className="space-y-4">
                    {renderEditFormFields(false)}
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setEditing(false)}>Cancelar</Button>
                      <Button disabled={editSaving} onClick={handleEditSave}>{editSaving ? "Salvando..." : "Salvar alterações"}</Button>
                    </DialogFooter>
                  </div>
                ) : (
                  <>
                    {renderDetailView(detailVisit)}
                    {detailVisit.status !== "Cancelada" ? (
                      <DialogFooter className="flex-wrap gap-2">
                        {detailVisit.status !== "Remarcada" && (
                          <Button size="sm" variant="outline" className="gap-1.5 h-11" onClick={() => handleStatusChange(detailVisit, "Remarcada")}>
                            <RotateCcw size={14} /> Remarcar
                          </Button>
                        )}
                        <Button size="sm" variant="destructive" className="gap-1.5 h-11" onClick={() => handleStatusChange(detailVisit, "Cancelada")}>
                          <XIcon size={14} /> Cancelar
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1.5 h-11 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setDeleteConfirmVisit(detailVisit)}>
                          <Trash2 size={14} /> Excluir
                        </Button>
                      </DialogFooter>
                    ) : (
                      <DialogFooter>
                        <Button size="sm" variant="outline" className="gap-1.5 h-11 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setDeleteConfirmVisit(detailVisit)}>
                          <Trash2 size={14} /> Excluir visita e cliente
                        </Button>
                      </DialogFooter>
                    )}
                  </>
                )}
              </>
            )
          )}
        </DialogContent>
      </Dialog>

      {/* WhatsApp Confirmation Message Modal */}
      <Dialog open={!!confirmMsgVisit} onOpenChange={(open) => { if (!open) setConfirmMsgVisit(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <MessageCircle size={20} className="text-green-500" />
              Enviar confirmação no grupo
            </DialogTitle>
          </DialogHeader>
          {confirmMsgVisit && (
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-xl p-4 text-sm whitespace-pre-wrap border border-border">
                {buildWhatsAppMessage(confirmMsgVisit)}
              </div>
              <p className="text-xs text-muted-foreground">
                A mensagem será copiada. Cole no grupo do WhatsApp.
              </p>
              <div className="flex gap-2">
                <Button
                  className="flex-1 gap-2 bg-green-600 hover:bg-green-700 text-white"
                  onClick={() => {
                    const msg = buildWhatsAppMessage(confirmMsgVisit);
                    copyText(msg).then(() => {
                      toast.success("Mensagem copiada!");
                    }).catch(() => {
                      toast.error("Não foi possível copiar");
                    });
                    window.open("https://web.whatsapp.com/", "_blank");
                    setConfirmMsgVisit(null);
                  }}
                >
                  <Copy size={16} /> Copiar e abrir WhatsApp
                </Button>
                <Button variant="outline" onClick={() => setConfirmMsgVisit(null)}>
                  Fechar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteConfirmVisit} onOpenChange={(open) => { if (!open) setDeleteConfirmVisit(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2 text-destructive">
              <Trash2 size={20} />
              Confirmar exclusão
            </DialogTitle>
          </DialogHeader>
          {deleteConfirmVisit && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Tem certeza que deseja excluir a visita de <strong>{deleteConfirmVisit.clientName}</strong>?
              </p>
              <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3">
                ⚠️ O cliente associado também será excluído, caso não tenha outros contratos ou visitas vinculadas.
              </p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setDeleteConfirmVisit(null)}>
                  Cancelar
                </Button>
                <Button variant="destructive" className="flex-1 gap-1.5" onClick={() => handleDeleteVisit(deleteConfirmVisit)}>
                  <Trash2 size={14} /> Excluir
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Post-Create Link Modal */}
      <Dialog open={!!createdVisitLink} onOpenChange={(open) => { if (!open) setCreatedVisitLink(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-success/15 flex items-center justify-center">
                <Check size={16} className="text-success" />
              </div>
              Visita agendada!
            </DialogTitle>
          </DialogHeader>
          {createdVisitLink && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Copie o link abaixo e envie ao cliente <strong>{createdVisitLink.visit.clientName}</strong> para confirmar a visita.
              </p>
              <div
                className="bg-muted/50 rounded-xl p-3 border border-border cursor-pointer hover:bg-muted transition-colors"
                onClick={() => {
                  copyText(createdVisitLink.url);
                  toast.success("Link copiado com sucesso! ✅");
                }}
              >
                <p className="text-xs text-muted-foreground break-all select-all leading-relaxed">{createdVisitLink.url}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  className="flex-1 gap-1.5 h-11 rounded-xl font-semibold"
                  onClick={() => {
                    copyText(createdVisitLink.url);
                    toast.success("Link copiado com sucesso! ✅");
                  }}
                >
                  <Copy size={14} /> Copiar link
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 h-11 rounded-xl px-4"
                  onClick={() => window.open(createdVisitLink.url, "_blank")}
                >
                  <ExternalLink size={14} /> Abrir
                </Button>
              </div>

              {/* Mensagem pronta para colar no grupo do WhatsApp */}
              <div className="pt-3 border-t border-border space-y-2">
                <div>
                  <p className="text-sm font-semibold">Mensagem para o grupo</p>
                  <p className="text-[11px] text-muted-foreground">Cole no grupo do WhatsApp da sua escolha</p>
                </div>
                <div
                  className="bg-muted/50 rounded-xl p-3 border border-border cursor-pointer hover:bg-muted transition-colors max-h-56 overflow-y-auto"
                  onClick={() => {
                    copyText(buildGroupMessage(createdVisitLink.visit));
                    toast.success("Mensagem copiada!");
                  }}
                >
                  <pre className="text-xs text-foreground whitespace-pre-wrap break-words font-sans leading-relaxed select-all">{buildGroupMessage(createdVisitLink.visit)}</pre>
                </div>
                <Button
                  variant="outline"
                  className="w-full gap-1.5 h-11 rounded-xl"
                  onClick={() => {
                    copyText(buildGroupMessage(createdVisitLink.visit));
                    toast.success("Mensagem copiada!");
                  }}
                >
                  <Copy size={14} /> Copiar mensagem
                </Button>
              </div>
              <Button variant="ghost" className="w-full text-xs" onClick={() => setCreatedVisitLink(null)}>
                Fechar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
