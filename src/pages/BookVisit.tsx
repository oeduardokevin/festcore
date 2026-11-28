import { useState, useEffect, useCallback, useMemo } from "react";
import { track } from "@/lib/track";
import { publicPath } from "@/lib/hosts";
import { tenantWhatsapp } from "@/lib/publicSite";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTenantPublic } from "@/hooks/useTenantPublic";
import { PublicGallery } from "@/components/public/PublicGallery";
import { normalizeGallery } from "@/lib/publicSite";
import { PublicNotFound } from "@/components/public/PublicNotFound";
import { captureUtmParams, getUtmForDb } from "@/lib/utmTracker";
import { supabase } from "@/integrations/supabase/client";
import { addDays, addMonths, endOfMonth, format, startOfDay, startOfMonth, isBefore } from "date-fns";
import { SiteFooter, SiteLoading, SiteTopBar, readSiteLook, useFontReady } from "@/components/site/PublicShell";
import { designVars, ensureFont, normalizeDesign, publishedDesign, type SiteDesign } from "@/lib/siteDesign";
import { ptBR } from "date-fns/locale";
import { ArrowLeft, ArrowRight, CalendarCheck, Clock, CheckCircle2, Loader2, MapPin, Sparkles, ChevronLeft, ChevronRight } from "lucide-react";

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
  // Prévia ao vivo no editor (aba Visitas): recebe o visual em edição, sem publicar
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "1";
  const [previewDesign, setPreviewDesign] = useState<SiteDesign | null>(null);
  const [previewInfo, setPreviewInfo] = useState<{ name?: string; logo_url?: string | null } | null>(null);
  useEffect(() => {
    if (!isPreview || window.parent === window) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== "fc-site-design") return;
      setPreviewDesign(e.data.design ? normalizeDesign(e.data.design, e.data.name) : null);
      setPreviewInfo({ name: e.data.name, logo_url: e.data.logo_url });
    };
    window.addEventListener("message", onMsg);
    window.parent.postMessage({ type: "fc-preview-ready" }, "*");
    return () => window.removeEventListener("message", onMsg);
  }, [isPreview]);
  const design = previewDesign ?? publishedDesign(publicTenant?.settings || {}, publicTenant?.name) ?? normalizeDesign(null, publicTenant?.name);
  useEffect(() => { ensureFont(design.font); }, [design.font]);
  const [step, setStep] = useState<"date" | "time" | "form" | "success">("date");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [name_, setName] = useState("");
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
    if (!name_.trim() || !phone.trim() || !selectedDate || !selectedTime) {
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
        clientName: name_.trim(),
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

  // ── Visual do site do espaço (mesmo da agenda) + prévia ao vivo no editor ──
  const vars = designVars(design, publicTenant?.settings?.primary_color);
  const fontReady = useFontReady(design.font, !!publicTenant || isPreview);
  const name = publicTenant?.name || previewInfo?.name || "Espaço para eventos";
  const logo = publicTenant?.logo_url || previewInfo?.logo_url || null;
  const waHref = whatsappDigits && design.whatsapp_button ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent("Olá! Quero agendar uma visita ao espaço.")}` : null;

  // Calendário do mês
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const monthCells = useMemo(() => {
    const first = startOfMonth(cursor);
    const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let d = 1; d <= endOfMonth(cursor).getDate(); d++) cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), d, 12));
    return cells;
  }, [cursor]);
  const minMonth = startOfMonth(today);
  const nextOpen = useMemo(() => {
    for (let i = 0; i < 120; i++) { const d = addDays(today, i); if (!isDateDisabled(d)) return d; }
    return null;
  }, [isDateDisabled]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tenantSlug && !isPreview && tenantNotFound) return <PublicNotFound />;
  if (tenantSlug && !isPreview && (tenantLoading || !publicTenant || !fontReady)) return <SiteLoading look={readSiteLook(tenantSlug)} />;

  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const panel = "border border-black/[0.06] bg-white p-4 shadow-sm sm:p-5";
  const inputCls = "h-12 w-full rounded-2xl border border-black/10 bg-white px-3 text-[16px] outline-none focus:border-[var(--sp)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--sp)_25%,transparent)]";

  return (
    <div className="min-h-screen" style={{ ...(vars as React.CSSProperties), background: "var(--sbg)" }}>
      <SiteTopBar name={name} logo={logo} subtitle="Agende sua visita" whatsappHref={waHref} />

      <main className="mx-auto max-w-md px-4 pb-10 pt-5 lg:max-w-6xl lg:px-8 lg:pt-8">
        <div className={step === "success" ? "mx-auto max-w-xl" : "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10"}>
          {/* Coluna da esquerda (no computador): convite e fotos */}
          {step !== "success" && (
            <div className="space-y-3 lg:sticky lg:top-24">
              <div className="relative overflow-hidden p-5 text-white" style={{ borderRadius: "var(--sr)", background: "linear-gradient(135deg, var(--sp), color-mix(in oklab, var(--sp) 70%, black))" }}>
                <span className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" aria-hidden />
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/75"><Sparkles className="h-3.5 w-3.5" /> Agendamento online</p>
                <h1 className="mt-2 text-[24px] font-extrabold leading-tight text-white lg:text-[30px]" style={{ fontFamily: "var(--sfont)" }}>{bookingSettings.headline}</h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/85">{bookingSettings.description}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-[12px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1"><MapPin className="h-3.5 w-3.5" /> Presencial</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1"><Clock className="h-3.5 w-3.5" /> {durationLabel}</span>
                  {bookingSettings.is_free && <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1"><CheckCircle2 className="h-3.5 w-3.5" /> Gratuito</span>}
                </div>
              </div>
              <ol className="hidden space-y-3 border border-black/[0.06] bg-white p-5 text-[13.5px] text-stone-600 lg:block" style={{ borderRadius: "var(--sr)" }}>
                {["Escolha o dia e o horário que ficam melhor para você.", "Deixe seu nome e WhatsApp para confirmarmos.", `Venha conhecer o espaço${bookingSettings.is_free ? " — a visita é gratuita" : ""}.`].map((t, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-extrabold" style={{ background: "color-mix(in oklab, var(--sp) 14%, white)", color: "var(--sp)" }}>{i + 1}</span>
                    <span className="pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
              <div className={step === "date" ? "" : "hidden lg:block"}>
                <PublicGallery items={normalizeGallery(publicTenant?.settings)} name={name} color={vars["--sp"]} />
              </div>
            </div>
          )}

          {/* Coluna da direita: passos */}
          <div className={step === "success" ? "" : "mt-5 lg:mt-0"}>
            {step !== "success" && (
              <div className="mb-5" aria-label={`Passo ${currentStepIdx + 1} de 3: ${STEP_LABELS[currentStepIdx]}`}>
                <div className="mx-auto flex max-w-[220px] items-center gap-1.5">
                  {STEPS.map((st, i) => (
                    <div key={st} className="h-[5px] flex-1 overflow-hidden rounded-full bg-black/[0.08]">
                      <div className="h-full rounded-full transition-all duration-300" style={{ background: "var(--sp)", width: i <= currentStepIdx ? "100%" : "0%" }} />
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-center text-[12px] font-semibold text-stone-500">{STEP_LABELS[currentStepIdx]} · passo {currentStepIdx + 1} de 3</p>
              </div>
            )}

            {/* 1. Data */}
            {step === "date" && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="text-center">
                  <h2 className="text-[26px] font-extrabold leading-tight text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Qual dia prefere visitar?</h2>
                  <p className="mt-1 text-[13.5px] text-stone-500">Visitas {availableDaysText === "dia disponível" ? "nos dias disponíveis" : `às ${availableDaysText.replace(/-feira/g, "s")}`}.</p>
                </div>
                {nextOpen && (
                  <div className="flex items-center gap-3 border bg-white p-3" style={{ borderRadius: "var(--sr)", borderColor: "color-mix(in oklab, var(--sp) 35%, transparent)" }}>
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-white" style={{ background: "var(--sp)" }}>
                      <span className="text-[9px] font-bold uppercase leading-none opacity-85">{format(nextOpen, "MMM", { locale: ptBR }).replace(".", "")}</span>
                      <span className="text-[19px] font-extrabold leading-none">{nextOpen.getDate()}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "var(--sp)" }}>Próximo dia de visita</p>
                      <p className="truncate text-[15px] font-bold text-stone-900">{cap(format(nextOpen, "EEEE, d 'de' MMM", { locale: ptBR }))}</p>
                    </div>
                    <button type="button" onClick={() => setSelectedDate(nextOpen)} className="flex min-h-[40px] shrink-0 items-center gap-0.5 rounded-full px-3.5 text-[13.5px] font-bold" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                      Quero <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <section className={panel} style={{ borderRadius: "var(--sr)" }}>
                  <div className="mb-3 flex items-center justify-between">
                    <button type="button" onClick={() => setCursor(addMonths(cursor, -1))} disabled={cursor <= minMonth} aria-label="Mês anterior" className="grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08] disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
                    <p className="flex-1 text-center text-[18px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>{cap(format(cursor, "MMMM 'de' yyyy", { locale: ptBR }))}</p>
                    <button type="button" onClick={() => setCursor(addMonths(cursor, 1))} aria-label="Próximo mês" className="grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08]"><ChevronRight className="h-5 w-5" /></button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {["D", "S", "T", "Q", "Q", "S", "S"].map((w, i) => <span key={i} className="pb-1 text-[11px] font-bold text-stone-400">{w}</span>)}
                    {monthCells.map((d, i) => {
                      if (!d) return <span key={`e${i}`} />;
                      const off = isDateDisabled(d);
                      const sel = selectedDate && format(selectedDate, "yyyy-MM-dd") === format(d, "yyyy-MM-dd");
                      return (
                        <button key={d.toISOString()} type="button" disabled={off} onClick={() => setSelectedDate(d)}
                                aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}${off ? ": sem visitas" : ""}`}
                                className="flex aspect-square items-center justify-center rounded-xl text-[14px] font-bold transition active:scale-95"
                                style={sel ? { background: "var(--sp)", color: "var(--sp-on)" }
                                  : !off ? { background: "color-mix(in oklab, var(--sp) 9%, white)", color: "#1c1917", boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--sp) 22%, transparent)" }
                                  : { color: "#d6d3d1" }}>
                          {d.getDate()}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-stone-500">
                    <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: "color-mix(in oklab, var(--sp) 35%, white)" }} />Dia de visita</span>
                    <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-stone-200" />Sem visitas</span>
                  </div>
                </section>
              </div>
            )}

            {/* 2. Horário */}
            {step === "time" && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="text-center">
                  <h2 className="text-[26px] font-extrabold leading-tight text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Escolha o horário</h2>
                  {selectedDate && <p className="mt-1 text-[13.5px] text-stone-500">{cap(format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR }))}</p>}
                </div>
                <section className={panel} style={{ borderRadius: "var(--sr)" }}>
                  {loadingSlots ? (
                    <p className="flex items-center justify-center gap-2 py-10 text-[13px] text-stone-400"><Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--sp)" }} /> Vendo os horários livres…</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {slots.map((sl) => {
                        const on = selectedTime === sl.time;
                        return (
                          <button key={sl.time} type="button" disabled={!sl.available} onClick={() => setSelectedTime(sl.time)} aria-pressed={on}
                                  className="h-12 rounded-2xl border text-[15px] font-bold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:line-through disabled:opacity-40"
                                  style={on ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524", background: "#fff" }}>
                            {sl.time}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 3. Dados */}
            {step === "form" && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="text-center">
                  <h2 className="text-[26px] font-extrabold leading-tight text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Seus dados</h2>
                  <p className="mt-1 text-[13.5px] text-stone-500">
                    {selectedDate && cap(format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR }))} · <b style={{ color: "var(--sp)" }}>{selectedTime}h</b>
                  </p>
                </div>
                {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">{error}</p>}
                <section className={`${panel} space-y-3`} style={{ borderRadius: "var(--sr)" }}>
                  <label className="block"><span className="mb-1 block text-[13px] font-bold text-stone-600">Nome completo *</span>
                    <input value={name_} onChange={(e) => setName(e.target.value)} placeholder="Seu nome completo" autoComplete="name" className={inputCls} /></label>
                  <label className="block"><span className="mb-1 block text-[13px] font-bold text-stone-600">WhatsApp *</span>
                    <input value={phone} onChange={(e) => setPhone(phoneMask(e.target.value))} placeholder="(00) 00000-0000" inputMode="tel" autoComplete="tel" className={inputCls} /></label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block min-w-0"><span className="mb-1 block text-[13px] font-bold text-stone-600">Data do evento</span>
                      <input type="date" value={interestDate} onChange={(e) => setInterestDate(e.target.value)} className={inputCls} /></label>
                    <label className="block min-w-0"><span className="mb-1 block text-[13px] font-bold text-stone-600">Convidados</span>
                      <input type="number" min="1" inputMode="numeric" value={guestCount} onChange={(e) => setGuestCount(e.target.value)} placeholder="Ex.: 100" className={inputCls} /></label>
                  </div>
                  <label className="block"><span className="mb-1 block text-[13px] font-bold text-stone-600">Tipo de evento</span>
                    <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={`${inputCls} appearance-none bg-[length:16px] bg-[right_14px_center] bg-no-repeat pr-10`}
                            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2378716c' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
                      <option value="">Selecione</option>
                      {EVENT_TYPES_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select></label>
                  <label className="block"><span className="mb-1 block text-[13px] font-bold text-stone-600">Observações</span>
                    <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Preferências, dúvidas…" className={`${inputCls} h-auto resize-none py-2.5`} /></label>
                </section>
                {tenantSlug && (
                  <p className="text-center text-[11.5px] leading-relaxed text-stone-400">
                    Ao confirmar, você concorda com a <a href={`${publicPath(tenantSlug)}/privacidade`} target="_blank" rel="noopener noreferrer" className="underline">política de privacidade</a> de {name}.
                  </p>
                )}
              </div>
            )}

            {/* Confirmada */}
            {step === "success" && confirmData && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <section className={`${panel} text-center`} style={{ borderRadius: "var(--sr)" }}>
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-white" style={{ background: "var(--sp)" }}><CheckCircle2 className="h-8 w-8" /></span>
                  <h2 className="mt-4 text-[24px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Visita confirmada!</h2>
                  <p className="mt-1 text-[14px] text-stone-500">Esperamos você, {confirmData.clientName.split(" ")[0]}.</p>
                  <p className="mt-3 text-[15px] font-bold text-stone-800">{cap(format(new Date(confirmData.visitDate + "T12:00:00"), "EEEE, d 'de' MMMM", { locale: ptBR }))} · {confirmData.visitTime}h</p>
                </section>
                {whatsappDigits && (
                  <a href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent("Olá! Preciso remarcar/cancelar minha visita agendada.")}`} target="_blank" rel="noopener noreferrer"
                     className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] text-[15px] font-bold text-white">Remarcar ou falar pelo WhatsApp</a>
                )}
              </div>
            )}
          </div>
        </div>

        <SiteFooter name={name} privacyHref={tenantSlug ? `${publicPath(tenantSlug)}/privacidade` : null} hideBranding={!!publicTenant?.settings?.hide_branding} />
      </main>

      {/* Barra inferior: voltar · resumo · continuar */}
      {(step === "time" || step === "form") && selectedDate && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
          <div className="mx-auto flex max-w-md items-center gap-2 rounded-full border border-black/[0.06] bg-white/90 p-2 shadow-[0_12px_40px_-12px_rgba(0,0,0,.35)] backdrop-blur-xl lg:max-w-xl">
            <button type="button" onClick={() => { if (step === "form") setStep("time"); else { setStep("date"); setSelectedDate(undefined); } }} aria-label="Voltar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-black/[0.05]"><ArrowLeft className="h-5 w-5" /></button>
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-[11.5px] font-semibold text-stone-500">Visita</p>
              <p className="truncate text-[16px] font-bold text-stone-900">{cap(format(selectedDate, "EEE, d 'de' MMM", { locale: ptBR }).replace(/\./g, ""))}{selectedTime ? ` · ${selectedTime}` : ""}</p>
            </div>
            {step === "time" ? (
              <button type="button" onClick={() => selectedTime && setStep("form")} disabled={!selectedTime} className="flex h-12 shrink-0 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold disabled:opacity-45" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                Continuar <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" onClick={() => { if (isPreview) { setError("Na prévia a visita não é agendada. Abra o site publicado para testar."); return; } void handleSubmit(); }} disabled={submitting}
                      className="flex h-12 shrink-0 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold disabled:opacity-45" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Agendando…</> : <><CalendarCheck className="h-4 w-4" /> Confirmar</>}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
