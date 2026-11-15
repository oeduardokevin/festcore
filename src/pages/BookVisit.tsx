import { useState, useEffect, useCallback, useMemo } from "react";
import { track } from "@/lib/track";
import { publicPath } from "@/lib/hosts";
import { tenantWhatsapp } from "@/lib/publicSite";
import { useNavigate, useParams } from "react-router-dom";
import { useTenantPublic } from "@/hooks/useTenantPublic";
import { PublicGallery } from "@/components/public/PublicGallery";
import { normalizeGallery } from "@/lib/publicSite";
import { PublicPageHeader } from "@/components/public/PublicPageHeader";
import { PublicNotFound } from "@/components/public/PublicNotFound";
import { captureUtmParams, getUtmForDb } from "@/lib/utmTracker";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfDay, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CalendarDays, Clock, CheckCircle2, Users, Phone, User, Loader2, MapPin, Sparkles, ChevronRight, CalendarHeart, PartyPopper } from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export const EVENT_TYPES_OPTIONS = [
  "Aniversário 15 anos", "Aniversário Adulto", "Aniversário Infantil", "Casamento",
  "Chá de bebê", "Chá de fraldas", "Chá de panela", "Chá de revelação",
  "Confraternização", "Recepção de casamento",
];

const EVENT_PREFILL_KEY = "festcore:event-prefill";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
async function callBooking(action: string, extra: Record<string, unknown> = {}) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/public-booking`, {
    method: "POST",
    // Keep this as a simple request. Some deployed projects reject OPTIONS preflight
    // for this function, which makes JSON/apikey headers fail from localhost.
    body: JSON.stringify({ action, ...extra }),
  });
  const text = await res.text();
  const json = text ? (() => { try { return JSON.parse(text); } catch { return {}; } })() : {};
  if (!res.ok) throw new Error(json.error || "Erro na requisição");
  return json;
}

function makeVisitSlug(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "visita";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}-${suffix}`;
}

function isNetworkFailure(err: unknown) {
  const message = err instanceof Error ? err.message : String(err || "");
  return /failed to fetch|network|cors|load failed|edge function|function|erro na requisição/i.test(message);
}

function phoneMask(v: string): string {
  const digits = v.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

interface Slot {
  time: string;
  available: boolean;
}

const DEFAULT_BOOKING_SETTINGS = {
  allowed_days: [2, 4],
  available_hours: ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"],
  headline: "Conheça nosso espaço pessoalmente",
  description: "Visitas às terças e quintas, das 9h às 20h. Escolha o melhor horário para você.",
  card_color: "#5B50F0",
  duration_minutes: 60,
  is_free: true,
};

const DAY_LABELS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

function parseBookingSettings(settings: Record<string, any> | undefined) {
  const booking = settings?.booking || {};
  const availableHours = Array.isArray(booking.available_hours) && booking.available_hours.length
    ? booking.available_hours
        .map((hour: unknown) => String(hour).slice(0, 5))
        .filter((hour: string) => /^\d{2}:\d{2}$/.test(hour))
    : DEFAULT_BOOKING_SETTINGS.available_hours;

  return {
    allowed_days: Array.isArray(booking.allowed_days) && booking.allowed_days.length
      ? booking.allowed_days.map(Number).filter((day: number) => day >= 0 && day <= 6)
      : DEFAULT_BOOKING_SETTINGS.allowed_days,
    available_hours: Array.from(new Set(availableHours)).sort(),
    headline: booking.headline || DEFAULT_BOOKING_SETTINGS.headline,
    description: booking.description || DEFAULT_BOOKING_SETTINGS.description,
    card_color: booking.card_color || settings?.primary_color || DEFAULT_BOOKING_SETTINGS.card_color,
    duration_minutes: Number(booking.duration_minutes) || DEFAULT_BOOKING_SETTINGS.duration_minutes,
    is_free: booking.is_free ?? DEFAULT_BOOKING_SETTINGS.is_free,
  };
}

function formatDayList(days: number[]) {
  const labels = days.map(day => DAY_LABELS[day]).filter(Boolean);
  if (labels.length <= 1) return labels[0] || "dia disponível";
  return `${labels.slice(0, -1).join(", ")} ou ${labels[labels.length - 1]}`;
}

function onlyDigits(value?: string | null) {
  return (value || "").replace(/\D/g, "");
}

function hexToHsl(hex: string) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((char) => char + char).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

const STEPS = ["date", "time", "form"] as const;
const STEP_LABELS = ["Data", "Horário", "Dados"];

export default function BookVisit() {
  const navigate = useNavigate();
  const { tenantSlug } = useParams<{ tenantSlug?: string }>();
  const { tenant: publicTenant, branding, loading: tenantLoading, notFound: tenantNotFound } = useTenantPublic(tenantSlug);
  const [step, setStep] = useState<"date" | "time" | "form" | "success">("date");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [interestDate, setInterestDate] = useState("");
  const [guestCount, setGuestCount] = useState("");
  const [notes, setNotes] = useState("");
  const [eventType, setEventType] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirmData, setConfirmData] = useState<{ clientName: string; visitDate: string; visitTime: string; confirmationSlug?: string } | null>(null);
  const bookingSettings = useMemo(() => parseBookingSettings(publicTenant?.settings), [publicTenant?.settings]);
  const primaryColor = branding?.primaryColor || publicTenant?.settings?.primary_color || "#5B50F0";
  const cardColor = bookingSettings.card_color || primaryColor;
  const cardSoftColor = `${cardColor}14`;
  const allowedDays = bookingSettings.allowed_days;
  const availableDaysText = formatDayList(allowedDays);
  const whatsappDigits = tenantWhatsapp(publicTenant);
  const whatsappDisplay = publicTenant?.settings?.whatsapp || publicTenant?.phone || "";
  const durationLabel = bookingSettings.duration_minutes < 60
    ? `~${bookingSettings.duration_minutes} min`
    : `~${Math.round(bookingSettings.duration_minutes / 60)} hora`;

  // Capture UTM params on mount
  useEffect(() => { captureUtmParams(); }, []);
  useEffect(() => { if (tenantSlug) { track("pagina", "agendar-visita"); track("visita_aberta"); } }, [tenantSlug]);

  // Pre-fill from sessionStorage (when arriving from /datas-eventos)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(EVENT_PREFILL_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.eventType) setEventType(data.eventType);
      if (data.guestCount) setGuestCount(String(data.guestCount));
      if (data.interestDate) setInterestDate(data.interestDate);
    } catch {}
  }, []);

  const isDateDisabled = useCallback((date: Date) => {
    const today = startOfDay(new Date());
    if (isBefore(date, today)) return true;
    const day = date.getDay();
    return !allowedDays.includes(day);
  }, [allowedDays]);

  const fetchSlots = useCallback(async (date: Date) => {
    setLoadingSlots(true);
    setSlots([]);
    setSelectedTime(null);
    try {
      const dateStr = format(date, "yyyy-MM-dd");
      const [data, blocked] = await Promise.all([
        callBooking("get-available-slots", { date: dateStr, tenantSlug }),
        tenantSlug
          ? (supabase as any).rpc("get_public_blocked_dates", { p_slug: tenantSlug, p_from: dateStr, p_to: dateStr })
              .then((r: { data: { block_visits: boolean }[] | null }) => r.data || [], () => [])
          : Promise.resolve([]),
      ]);
      // Dia bloqueado pela empresa sem visitas: nenhum horário livre
      if (blocked.some((b: { block_visits: boolean }) => b.block_visits)) {
        setSlots(bookingSettings.available_hours.map((time: string) => ({ time, available: false })));
        return;
      }
      const remoteSlots = new Map<string, boolean>(
        (data.slots || []).map((slot: Slot) => [slot.time.slice(0, 5), slot.available])
      );
      const configuredSlots = bookingSettings.available_hours.map((time: string) => ({
        time,
        available: remoteSlots.has(time) ? Boolean(remoteSlots.get(time)) : true,
      }));
      setSlots(configuredSlots);
    } catch (e: any) {
      setSlots(bookingSettings.available_hours.map((time: string) => ({ time, available: true })));
      setError(null);
    } finally {
      setLoadingSlots(false);
    }
  }, [bookingSettings.available_hours, tenantSlug]);

  useEffect(() => {
    if (selectedDate) {
      fetchSlots(selectedDate);
      setStep("time");
    }
  }, [selectedDate, fetchSlots]);

  const handleSubmit = async () => {
    if (!name.trim() || !phone.trim() || !selectedDate || !selectedTime) {
      setError("Preencha todos os campos obrigatórios");
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      setError("Telefone inválido");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const utm = getUtmForDb();
      const payload = {
        clientName: name.trim(),
        clientPhone: phone.trim(),
        interestEventDate: interestDate || null,
        guestCount: guestCount ? parseInt(guestCount) : 0,
        visitDate: format(selectedDate!, "yyyy-MM-dd"),
        visitTime: selectedTime,
        notes: notes.trim(),
        eventTypeDesired: eventType || "",
        tenantSlug,
        ...utm,
      };
      let data: any;
      try {
        data = await bookVisitFallback(payload);
      } catch {
        try {
          data = await callBooking("book-visit", payload);
        } catch (functionError) {
          data = await bookVisitAuthenticatedFallback(payload, functionError);
        }
      }

      // Clear pre-fill data
      try { sessionStorage.removeItem(EVENT_PREFILL_KEY); } catch {}

      if (data?.visit?.confirmationSlug) {
        track("visita_agendada");
        navigate(tenantSlug ? `${publicPath(tenantSlug)}/visita/${data.visit.confirmationSlug}` : `/visita/${data.visit.confirmationSlug}`);
        return;
      }

      setConfirmData(data.visit);
      setStep("success");
    } catch (e: any) {
      setError(e.message);
      if (e.message?.includes("indisponível")) {
        fetchSlots(selectedDate!);
        setSelectedTime(null);
        setStep("time");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const bookVisitFallback = async (payload: Record<string, any>) => {
    const rpcPayload = {
      p_tenant_slug: tenantSlug,
      p_client_name: payload.clientName,
      p_client_phone: payload.clientPhone,
      p_interest_event_date: payload.interestEventDate || null,
      p_guest_count: payload.guestCount || 0,
      p_visit_date: payload.visitDate,
      p_visit_time: payload.visitTime,
      p_notes: payload.notes || "",
      p_event_type_desired: payload.eventTypeDesired || "",
      p_utm: {
        utm_source: payload.utm_source || "",
        utm_medium: payload.utm_medium || "",
        utm_campaign: payload.utm_campaign || "",
        utm_content: payload.utm_content || "",
        utm_term: payload.utm_term || "",
        fbclid: payload.fbclid || "",
        meta_campaign_id: payload.meta_campaign_id || "",
        meta_adset_id: payload.meta_adset_id || "",
        meta_ad_id: payload.meta_ad_id || "",
      },
    };

    const { data: rpcData, error: rpcError } = await (supabase as any)
      .rpc("public_book_visit", rpcPayload);

    if (!rpcError && rpcData) return rpcData;
    throw rpcError || new Error("RPC de agendamento indisponível");
  };

  const bookVisitAuthenticatedFallback = async (payload: Record<string, any>, originalError: unknown) => {
    if (!isNetworkFailure(originalError)) {
      throw originalError instanceof Error ? originalError : new Error(String(originalError));
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId || !publicTenant?.id) {
      throw new Error("Não foi possível conectar ao agendamento público. Tente novamente em instantes.");
    }

    const confirmationSlug = makeVisitSlug(payload.clientName);
    const { data: visit, error: insertError } = await (supabase as any)
      .from("visits")
      .insert({
        user_id: userId,
        tenant_id: publicTenant.id,
        client_name: payload.clientName,
        client_phone: payload.clientPhone,
        interest_event_date: payload.interestEventDate || null,
        guest_count: payload.guestCount || 0,
        visit_date: payload.visitDate,
        visit_time: `${payload.visitTime}:00`,
        notes: payload.notes || "",
        lead_source: "Orgânico",
        status: "Agendada",
        event_type_desired: payload.eventTypeDesired || "",
        confirmation_slug: confirmationSlug,
        utm_source: payload.utm_source || "",
        utm_medium: payload.utm_medium || "",
        utm_campaign: payload.utm_campaign || "",
        utm_content: payload.utm_content || "",
        utm_term: payload.utm_term || "",
        fbclid: payload.fbclid || "",
        meta_campaign_id: payload.meta_campaign_id || "",
        meta_adset_id: payload.meta_adset_id || "",
        meta_ad_id: payload.meta_ad_id || "",
      })
      .select("id, client_name, visit_date, visit_time, confirmation_slug")
      .single();

    if (insertError) {
      throw new Error(insertError.message || "Erro ao agendar visita");
    }

    return {
      success: true,
      visit: {
        id: visit.id,
        clientName: visit.client_name,
        visitDate: visit.visit_date,
        visitTime: String(visit.visit_time).slice(0, 5),
        confirmationSlug: visit.confirmation_slug,
      },
    };
  };

  const currentStepIdx = STEPS.indexOf(step as any);

  if (tenantSlug && tenantLoading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#F7F8FA' }}>
      <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
           style={{ borderColor: primaryColor, borderTopColor: 'transparent' }} />
    </div>
  );
  if (tenantSlug && tenantNotFound) return <PublicNotFound />;

  return (
    <div className="min-h-screen bg-[#FAF9F7]" style={{ '--primary': hexToHsl(primaryColor), '--ring': hexToHsl(primaryColor) } as React.CSSProperties}>
      {/* Decorative top gradient */}
      <div className="absolute inset-x-0 top-0 h-72 pointer-events-none" style={{ background: `linear-gradient(to bottom, ${primaryColor}0D, transparent)` }} />

      {/* Header */}
      {publicTenant ? (
        <PublicPageHeader
          tenant={publicTenant}
          branding={branding}
          title="Agendar Visita"
          subtitle="Escolha o melhor dia e horário para conhecer o espaço"
        />
      ) : (
      <header className="relative bg-white/90 backdrop-blur-md border-b border-stone-100 sticky top-0 z-20">
        <div className="max-w-md mx-auto px-5 py-4 flex items-center gap-3.5">
          <img src="/images/logo.png" alt={publicTenant?.name || 'Logo'} className="h-11 w-11 rounded-2xl object-cover shadow-sm ring-1 ring-stone-100" />
          <div>
            <h1 className="text-base font-bold tracking-tight" style={{ color: primaryColor }}>{publicTenant?.name || 'Agendar Visita'}</h1>
            <p className="text-[11px] text-stone-400 font-medium tracking-wide uppercase">Agende sua visita</p>
          </div>
        </div>
      </header>
      )}

      <div className="relative max-w-md mx-auto px-5 pt-6 pb-10 space-y-5">

        {step === "date" && <PublicGallery items={normalizeGallery(publicTenant?.settings)} name={publicTenant?.name} color={primaryColor} />}

        {/* Success */}
        {step === "success" && confirmData && (
          <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white rounded-3xl shadow-xl shadow-emerald-500/5 border border-emerald-100 overflow-hidden">
              <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 px-6 pt-8 pb-6 text-center">
                <div className="mx-auto w-16 h-16 bg-white rounded-2xl shadow-lg shadow-emerald-200/50 flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                </div>
                <h2 className="text-xl font-bold text-stone-800">Visita confirmada!</h2>
                <p className="text-sm text-stone-500 mt-1">Tudo certo, esperamos você</p>
              </div>
              <div className="px-6 py-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-stone-50 flex items-center justify-center"><User className="w-4 h-4" style={{ color: primaryColor }} /></div>
                  <span className="text-sm font-semibold text-stone-800">{confirmData.clientName}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-stone-50 flex items-center justify-center"><CalendarDays className="w-4 h-4" style={{ color: primaryColor }} /></div>
                  <span className="text-sm text-stone-600 capitalize">{format(new Date(confirmData.visitDate + "T12:00:00"), "EEEE, dd 'de' MMMM", { locale: ptBR })}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-stone-50 flex items-center justify-center"><Clock className="w-4 h-4" style={{ color: primaryColor }} /></div>
                  <span className="text-sm text-stone-600">{confirmData.visitTime}h</span>
                </div>
              </div>
            </div>
            {whatsappDigits && <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-[#25D366] text-white py-3.5 rounded-2xl font-semibold text-sm shadow-lg shadow-emerald-500/20 hover:brightness-105 transition-all active:scale-[0.98]"
            >
              Falar pelo WhatsApp
            </a>}

            {/* Reschedule / Cancel notice */}
            {whatsappDigits && <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 text-center space-y-1.5">
              <p className="text-xs font-semibold text-amber-800">Precisa remarcar ou cancelar?</p>
              <p className="text-[11px] text-amber-700 leading-relaxed">
                Entre em contato pelo WhatsApp:{" "}
                <a href={`https://wa.me/${whatsappDigits}?text=Olá! Preciso remarcar/cancelar minha visita agendada.`} target="_blank" rel="noopener noreferrer" className="font-bold underline">{whatsappDisplay}</a>
              </p>
            </div>}
          </div>
        )}

        {step !== "success" && (
          <>
            {/* Hero banner */}
            <div className="rounded-3xl p-5 text-white relative overflow-hidden"
                 style={{ background: `linear-gradient(135deg, ${cardColor}, ${cardColor}dd)` }}>
              <div className="absolute -right-6 -top-6 w-28 h-28 bg-white/5 rounded-full" />
              <div className="absolute -right-2 -bottom-8 w-20 h-20 bg-white/5 rounded-full" />
              <div className="relative">
                <div className="flex items-center gap-1.5 text-white/75 text-[11px] font-semibold uppercase tracking-wider mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  Agendamento online
                </div>
                <h2 className="text-lg font-bold leading-snug text-white">{bookingSettings.headline}</h2>
                <p className="text-white/80 text-xs mt-1.5 leading-relaxed">
                  {bookingSettings.description}
                </p>
              </div>
            </div>

            {/* Progress */}
            <div className="flex items-center gap-1 bg-white rounded-2xl p-2 shadow-sm border border-stone-100">
              {STEPS.map((s, i) => (
                <div key={s} className="flex-1 relative">
                  <button
                    onClick={() => {
                      if (i < currentStepIdx) {
                        if (i === 0) { setStep("date"); setSelectedDate(undefined); }
                        if (i === 1) setStep("time");
                      }
                    }}
                    className={cn(
                      "w-full py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                      step === s
                        ? "text-white shadow-sm"
                        : currentStepIdx > i
                        ? "cursor-pointer"
                        : "text-stone-400 bg-transparent"
                    )}
                    style={step === s ? { background: cardColor } : currentStepIdx > i ? { color: cardColor, background: cardSoftColor } : undefined}
                  >
                    {currentStepIdx > i && <CheckCircle2 className="w-3 h-3" />}
                    {STEP_LABELS[i]}
                  </button>
                </div>
              ))}
            </div>

            {/* Step 1: Date */}
            {step === "date" && (
              <div className="bg-white rounded-3xl shadow-sm border border-stone-100 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="px-5 pt-5 pb-2 text-center">
                  <h2 className="text-base font-bold text-stone-800">Qual dia prefere visitar?</h2>
                  <p className="text-xs text-stone-400 mt-0.5">Selecione {availableDaysText}</p>
                </div>
                <div className="flex justify-center px-2 pb-4">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={setSelectedDate}
                    disabled={isDateDisabled}
                    locale={ptBR}
                    className="p-3 pointer-events-auto"
                    fromDate={new Date()}
                  />
                </div>
              </div>
            )}

            {/* Step 2: Time */}
            {step === "time" && (
              <div className="bg-white rounded-3xl shadow-sm border border-stone-100 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="px-5 pt-5 pb-3">
                  <h2 className="text-base font-bold text-stone-800 text-center">Escolha o horário</h2>
                  {selectedDate && (
                    <p className="text-xs text-stone-400 mt-0.5 text-center capitalize">
                      {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })}
                    </p>
                  )}
                </div>

                <div className="px-5 pb-5">
                  {loadingSlots ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2">
                      <Loader2 className="w-6 h-6 animate-spin" style={{ color: cardColor }} />
                      <span className="text-xs text-stone-400">Verificando disponibilidade...</span>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {slots.map(slot => (
                          <button
                            key={slot.time}
                            disabled={!slot.available}
                            onClick={() => setSelectedTime(slot.time)}
                            className={cn(
                              "relative py-3 rounded-xl text-sm font-semibold transition-all border-2",
                              slot.available
                                ? selectedTime === slot.time
                                  ? "text-white shadow-md shadow-emerald-900/10"
                                  : "bg-white text-stone-700 border-stone-100 hover:bg-emerald-50/50 active:scale-[0.97]"
                                : "bg-stone-50 text-stone-300 border-transparent cursor-not-allowed"
                            )}
                            style={slot.available && selectedTime === slot.time ? { background: cardColor, borderColor: cardColor } : undefined}
                          >
                            {slot.time}
                            {!slot.available && <span className="absolute inset-0 flex items-center justify-center"><span className="w-8 h-px bg-stone-300 rotate-[-20deg]" /></span>}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-4 mt-3 px-1">
                        <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                          <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-stone-200" /> Disponível
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                          <span className="w-2.5 h-2.5 rounded-full bg-stone-200" /> Ocupado
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: cardColor }} /> Selecionado
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex gap-2.5 px-5 pb-5">
                  <Button variant="outline" onClick={() => { setStep("date"); setSelectedDate(undefined); }} className="flex-1 rounded-xl h-11">
                    Voltar
                  </Button>
                  <Button
                    onClick={() => selectedTime && setStep("form")}
                    disabled={!selectedTime}
                    className="flex-1 rounded-xl h-11 text-white shadow-md shadow-emerald-900/10"
                    style={{ background: cardColor }}
                  >
                    Continuar <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Form */}
            {step === "form" && (
              <div className="bg-white rounded-3xl shadow-sm border border-stone-100 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                {/* Summary badge */}
                <div className="mx-5 mt-5 mb-4 flex items-center gap-3 bg-emerald-50/70 rounded-xl px-4 py-2.5 border border-emerald-100">
                  <CalendarHeart className="w-5 h-5 shrink-0" style={{ color: cardColor }} />
                  <div className="text-xs">
                    <span className="font-semibold text-stone-700 capitalize">
                      {selectedDate && format(selectedDate, "EEEE, dd/MM", { locale: ptBR })}
                    </span>
                    <span className="text-stone-400 mx-1.5">•</span>
                    <span className="font-semibold" style={{ color: cardColor }}>{selectedTime}h</span>
                  </div>
                </div>

                {error && (
                  <div className="mx-5 bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-sm text-red-600 font-medium">{error}</div>
                )}

                <div className="px-5 pb-5 space-y-3.5">
                  <div>
                    <Label htmlFor="name" className="text-xs font-semibold text-stone-600">Nome completo *</Label>
                    <div className="relative mt-1.5">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                      <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome completo" className="pl-10 h-11 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white" />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="phone" className="text-xs font-semibold text-stone-600">Telefone *</Label>
                    <div className="relative mt-1.5">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                      <Input id="phone" value={phone} onChange={e => setPhone(phoneMask(e.target.value))} placeholder="(00) 00000-0000" className="pl-10 h-11 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white" />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', width: '100%' }}>
                    <div className="min-w-0 overflow-hidden">
                      <Label htmlFor="interestDate" className="text-xs font-semibold text-stone-600">Data do evento</Label>
                      <div className="relative mt-1.5">
                        <CalendarDays className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300 pointer-events-none z-10" />
                        <Input id="interestDate" type="date" value={interestDate} onChange={e => setInterestDate(e.target.value)} className="pl-10 h-11 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white text-sm w-full box-border" />
                      </div>
                    </div>
                    <div className="min-w-0 overflow-hidden">
                      <Label htmlFor="guests" className="text-xs font-semibold text-stone-600">Nº de pessoas</Label>
                      <div className="relative mt-1.5">
                        <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300 pointer-events-none z-10" />
                        <Input id="guests" type="number" min="1" value={guestCount} onChange={e => setGuestCount(e.target.value)} placeholder="Ex: 100" className="pl-10 h-11 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white w-full box-border" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="eventType" className="text-xs font-semibold text-stone-600">Tipo de evento</Label>
                    <div className="mt-1.5">
                      <Select value={eventType} onValueChange={setEventType}>
                        <SelectTrigger className="h-11 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white">
                          <div className="flex items-center gap-2">
                            <PartyPopper className="w-4 h-4 text-stone-300" />
                            <SelectValue placeholder="Selecione o tipo de evento" />
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          {EVENT_TYPES_OPTIONS.map((t) => (
                            <SelectItem key={t} value={t}>{t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="notes" className="text-xs font-semibold text-stone-600">Observações</Label>
                    <Textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Preferências, detalhes..." className="mt-1.5 rounded-xl bg-stone-50/50 border-stone-200 focus:bg-white resize-none" rows={2} />
                  </div>
                </div>

                <div className="flex gap-2.5 px-5 pb-5">
                  <Button variant="outline" onClick={() => setStep("time")} className="flex-1 rounded-xl h-12">
                    Voltar
                  </Button>
                  <Button onClick={handleSubmit} disabled={submitting}
                          className="flex-1 rounded-xl h-12 text-white shadow-lg shadow-emerald-900/10 text-sm font-semibold"
                          style={{ background: cardColor }}>
                    {submitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Agendando...</> : "Confirmar agendamento"}
                  </Button>
                </div>
                {tenantSlug && (
                  <p className="px-5 pb-5 -mt-2 text-[11px] text-center text-stone-400 leading-relaxed">
                    Ao confirmar, você concorda com a{" "}
                    <a href={`${publicPath(tenantSlug)}/privacidade`} target="_blank" rel="noopener noreferrer" className="underline">política de privacidade</a>
                    {publicTenant?.name ? ` de ${publicTenant.name}` : ""}.
                  </p>
                )}
              </div>
            )}

            {/* Trust indicators */}
            <div className="flex items-center justify-center gap-4 pt-1 pb-4">
              <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                <MapPin className="w-3 h-3" /> Presencial
              </div>
              <div className="w-px h-3 bg-stone-200" />
              <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                <Clock className="w-3 h-3" /> {durationLabel}
              </div>
              {bookingSettings.is_free && (
                <>
                  <div className="w-px h-3 bg-stone-200" />
                  <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                    <CheckCircle2 className="w-3 h-3" /> Gratuito
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
