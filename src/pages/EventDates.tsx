// Site público do espaço (festcore.com.br/nome-do-espaco): a agenda já no primeiro quadro, como gatilho
// ("próxima data livre", meses com vagas, "restam X datas"), depois o fluxo completo:
// data → seu evento → conhecer o espaço → valor com sinal e adicionais → reservar ou agendar visita.
// Abaixo da agenda entram os blocos que o espaço ligou, na ordem que escolheu (Site de reservas → Blocos).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { addDays, addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle, ArrowLeft, CalendarCheck, CalendarHeart, Check, ChevronLeft, ChevronRight, Clock, Flame,
  Loader2, Lock, MessageCircle, Minus, PartyPopper, Plus, ShieldCheck, Sparkles, Star, Users, Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTenantPublic } from "@/hooks/useTenantPublic";
import { PublicGallery } from "@/components/public/PublicGallery";
import { SiteAbout, SiteFaq, SiteHighlights, SiteIncluded, SiteInstagram, SiteLocation, SitePrices } from "@/components/site/SiteSections";
import { publicPath } from "@/lib/hosts";
import { track } from "@/lib/track";
import { captureUtmParams, getUtmForDb } from "@/lib/utmTracker";
import { designVars, ensureFont, normalizeDesign, publishedDesign, type BlockId, type SiteDesign } from "@/lib/siteDesign";
import {
  DAY_PRICE_LABELS, formatBRL, formatEventDays, normalizeGallery, normalizePublicSite, priceForDate, specialFor, tenantWhatsapp,
  type PublicSiteSettings,
} from "@/lib/publicSite";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const EVENT_PREFILL_KEY = "festcore:event-prefill";

type Step = "data" | "evento" | "espaco" | "valor" | "reservar";
const ORDER: Step[] = ["data", "evento", "espaco", "valor", "reservar"];
const LABELS = ["Data", "Seu evento", "O espaço", "Valor", "Reservar"];
const WEEK = ["D", "S", "T", "Q", "Q", "S", "S"];

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const longDate = (d: Date) => cap(format(d, "EEEE, d 'de' MMMM", { locale: ptBR }));

async function callBooking(action: string, extra: Record<string, unknown> = {}) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/public-booking`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
    body: JSON.stringify({ action, ...extra }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Erro na requisição");
  return json;
}

function StepDashes({ current }: { current: number }) {
  return (
    <div className="mb-4 flex items-center justify-center gap-1.5" aria-label={`Passo ${current + 1} de ${ORDER.length}: ${LABELS[current]}`}>
      {ORDER.map((s, i) => (
        <span key={s} className="h-1.5 rounded-full transition-all duration-300" style={{ width: i === current ? 28 : 12, background: i <= current ? "var(--sp)" : "rgba(0,0,0,0.12)" }} />
      ))}
    </div>
  );
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`border border-black/[0.06] bg-white p-4 shadow-sm sm:p-5 ${className}`} style={{ borderRadius: "var(--sr)" }}>{children}</section>;
}

const inputCls = "h-12 w-full rounded-2xl border border-black/10 bg-white px-3 text-[16px] outline-none focus:border-[var(--sp)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--sp)_25%,transparent)]";
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-bold text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-stone-400">{hint}</span>}
    </label>
  );
}
const maskPhone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
};
const maskCpf = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
};
function validCpf(v: string) {
  const c = v.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return calc(9) === Number(c[9]) && calc(10) === Number(c[10]);
}

function PrimaryButton({ children, onClick, disabled, type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit" }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 px-5 text-[15.5px] font-bold shadow-lg transition active:scale-[0.99] disabled:opacity-40"
            style={{ background: "var(--sp)", color: "var(--sp-on)", borderRadius: "var(--sr)" }}>
      {children}
    </button>
  );
}

export default function EventDates() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const { tenantSlug: slugParam } = useParams<{ tenantSlug?: string }>();
  const [searchParams] = useSearchParams();
  const tenantSlug = slugParam || searchParams.get("tenant") || null;
  const { tenant: publicTenant } = useTenantPublic(tenantSlug || undefined);

  // ── Prévia ao vivo: o editor manda o desenho e os ajustes do site em edição ──
  const isPreview = searchParams.get("preview") === "1";
  const [previewDesign, setPreviewDesign] = useState<SiteDesign | null>(null);
  const [previewSite, setPreviewSite] = useState<any>(null);
  const [previewInfo, setPreviewInfo] = useState<{ name?: string; logo_url?: string | null } | null>(null);
  useEffect(() => {
    if (!isPreview || window.parent === window) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== "fc-site-design") return;
      setPreviewDesign(e.data.design ? normalizeDesign(e.data.design, e.data.name) : null);
      if (e.data.site) setPreviewSite(e.data.site);
      setPreviewInfo({ name: e.data.name, logo_url: e.data.logo_url });
    };
    window.addEventListener("message", onMsg);
    window.parent.postMessage({ type: "fc-preview-ready" }, "*");
    return () => window.removeEventListener("message", onMsg);
  }, [isPreview]);

  const settings = publicTenant?.settings || {};
  const site: PublicSiteSettings = useMemo(
    () => normalizePublicSite(previewSite ? { ...settings, public_site: { ...(settings.public_site || {}), ...previewSite } } : settings),
    [settings, previewSite],
  );
  const design = previewDesign ?? publishedDesign(settings, publicTenant?.name) ?? normalizeDesign(null, publicTenant?.name);
  useEffect(() => { ensureFont(design.font); }, [design.font]);
  const vars = designVars(design, settings.primary_color);
  const name = publicTenant?.name || previewInfo?.name || "Espaço para eventos";
  const logo = publicTenant?.logo_url || previewInfo?.logo_url || null;
  const whatsapp = publicTenant ? tenantWhatsapp(publicTenant) : "";
  const gallery = normalizeGallery(settings);
  const eventDays = site.event_days;
  const address = [publicTenant?.street && `${publicTenant.street}${publicTenant.number ? `, ${publicTenant.number}` : ""}`, publicTenant?.neighborhood, publicTenant?.city && `${publicTenant.city}${publicTenant.state ? ` - ${publicTenant.state}` : ""}`].filter(Boolean).join(" · ");

  // ── Agenda ──
  const today = useMemo(() => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }, []);
  const minMonth = useMemo(() => startOfMonth(today), [today]);
  const maxMonth = useMemo(() => startOfMonth(addMonths(today, Math.max(1, site.booking_months) - 1)), [today, site.booking_months]);
  const [cursor, setCursor] = useState<Date>(minMonth);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [loadingDates, setLoadingDates] = useState(true);
  const [monthDir, setMonthDir] = useState(1);

  useEffect(() => { if (tenantSlug) track("pagina", "datas"); }, [tenantSlug]);

  useEffect(() => {
    let alive = true;
    if (!tenantSlug) { setLoadingDates(false); return; }
    setLoadingDates(true);
    const from = iso(today);
    const to = iso(endOfMonth(maxMonth));
    Promise.all([
      callBooking("get-busy-event-dates", { start_date: from, end_date: to, tenantSlug }).catch(() => ({ busy_dates: [] })),
      (supabase as any).rpc("get_public_blocked_dates", { p_slug: tenantSlug, p_from: from, p_to: to })
        .then((r: { data: { day: string }[] | null }) => r.data || [], () => []),
    ]).then(([data, blocked]: [any, { day: string }[]]) => {
      if (!alive) return;
      setBusy(new Set([...(data?.busy_dates || []), ...blocked.map((b) => b.day)]));
    }).finally(() => { if (alive) setLoadingDates(false); });
    return () => { alive = false; };
  }, [tenantSlug, today, maxMonth]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOpenDay = useCallback((d: Date) => d >= today && d <= endOfMonth(maxMonth) && eventDays.includes(d.getDay()), [today, maxMonth, eventDays]);
  const isFree = useCallback((d: Date) => isOpenDay(d) && !busy.has(iso(d)), [isOpenDay, busy]);

  const months = useMemo(() => {
    const out: { date: Date; ym: string; free: number; first: string | null }[] = [];
    for (let m = minMonth; m <= maxMonth; m = addMonths(m, 1)) {
      let free = 0; let first: string | null = null;
      for (let d = new Date(m); d.getMonth() === m.getMonth(); d.setDate(d.getDate() + 1)) {
        if (isFree(d)) { free++; if (!first) first = iso(d); }
      }
      out.push({ date: new Date(m), ym: format(m, "yyyy-MM"), free, first });
    }
    return out;
  }, [minMonth, maxMonth, isFree]);
  const nextFree = months.find((m) => m.first)?.first || null;

  const monthCells = useMemo(() => {
    const first = startOfMonth(cursor);
    const cells: (Date | null)[] = Array(first.getDay()).fill(null);
    for (let d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) cells.push(new Date(d));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [cursor]);

  const scarcity = useMemo(() => {
    const days = monthCells.filter((d): d is Date => !!d && isOpenDay(d));
    const total = days.length;
    const freeDays = days.filter((d) => !busy.has(iso(d)));
    const free = freeDays.length;
    const weekendFree = freeDays.filter((d) => d.getDay() === 0 || d.getDay() === 6).length;
    const level: "esgotado" | "alerta" | "ok" = free === 0 ? "esgotado" : free <= 3 || free / total <= 0.3 ? "alerta" : "ok";
    return { total, free, weekendFree, level };
  }, [monthCells, isOpenDay, busy]);
  const nextMonthWithFree = months.find((m) => m.date > cursor && m.free > 0);

  const goToMonth = (d: Date) => { setMonthDir(d > cursor ? 1 : -1); setCursor(startOfMonth(d)); };
  const shiftMonth = (n: number) => goToMonth(addMonths(cursor, n));

  // ── Fluxo da reserva ──
  const [step, setStep] = useState<Step>("data");
  const [date, setDate] = useState<Date | null>(null);
  const [eventType, setEventType] = useState("");
  const [guests, setGuests] = useState<number>(50);
  const [hour, setHour] = useState<string>("");
  const [addons, setAddons] = useState<string[]>([]);
  const [clientName, setClientName] = useState("");
  const [days, setDays] = useState(1);
  const [form, setForm] = useState({ phone: "", cpf: "", email: "" });
  const [reserving, setReserving] = useState(false);
  const [reserveError, setReserveError] = useState<string | null>(null);
  useEffect(() => { captureUtmParams(); }, []);
  const idx = ORDER.indexOf(step);
  const go = (s: Step) => { setStep(s); track("pagina", s === "data" ? "datas" : s); window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); };

  const pickDate = (d: Date) => {
    if (!isFree(d)) return;
    setDate(d);
    track("data", undefined, { mes: format(d, "yyyy-MM"), dia: d.getDay() });
    go("evento");
  };

  // Várias diárias: quantos dias seguidos estão livres a partir da data escolhida
  const maxDaysHere = useMemo(() => {
    if (!date || site.max_days <= 1) return 1;
    let n = 1;
    while (n < site.max_days) {
      const d = addDays(date, n);
      if (d > endOfMonth(maxMonth) || busy.has(iso(d))) break;
      n++;
    }
    return n;
  }, [date, site.max_days, busy, maxMonth]);
  useEffect(() => { setDays((d) => Math.min(d, maxDaysHere)); }, [maxDaysHere]);
  const dayList = useMemo(() => (date ? Array.from({ length: days }, (_, i) => addDays(date, i)) : []), [date, days]);
  const dayPrices = dayList.map((d) => ({ d, price: priceForDate(site, d), special: specialFor(site, d) }));
  const basePrice = dayPrices.length && dayPrices.every((x) => x.price != null) ? dayPrices.reduce((s, x) => s + (x.price as number), 0) : null;
  const chosenAddons = site.addons.filter((a) => addons.includes(a.id));
  const total = basePrice != null ? basePrice + chosenAddons.reduce((s, a) => s + a.price, 0) : null;
  // Reserva automática: contrato + sinal pelo site (o servidor confere tudo de novo)
  const canReserveOnline = !!tenantSlug && site.online_booking && settings.booking_ready !== false && basePrice != null;
  const depPct = site.deposit_percent ?? (canReserveOnline ? 30 : null);
  const deposit = total != null && depPct ? Math.round(total * depPct) / 100 : null;
  const onlineFormOk = clientName.trim().split(/\s+/).length >= 2 && form.phone.replace(/\D/g, "").length >= 10 && validCpf(form.cpf);
  const holdHours = Number(settings.reservation_hours) > 0 ? Number(settings.reservation_hours) : 24;

  const persistPrefill = () => {
    if (!date) return;
    try {
      sessionStorage.setItem(EVENT_PREFILL_KEY, JSON.stringify({ eventType, guestCount: guests, interestDate: iso(date), eventTime: hour }));
    } catch { /* sem armazenamento */ }
  };
  const scheduleVisit = () => {
    persistPrefill();
    track("visita_aberta");
    navigate(tenantSlug ? `${publicPath(tenantSlug)}/agendar-visita${isPreview ? "?preview=1" : ""}` : "/agendar-visita");
  };
  const reserveWhatsApp = () => {
    if (!date || !whatsapp) return;
    track("reservar");
    const details = [
      `📅 ${longDate(date)}${days > 1 ? ` (${days} dias, até ${format(addDays(date, days - 1), "dd/MM")})` : ""}`,
      eventType ? `🎉 ${eventType}` : null,
      `👥 ${guests} pessoas`,
      hour ? `🕐 ${hour}` : null,
      chosenAddons.length ? `➕ Adicionais: ${chosenAddons.map((a) => a.name).join(", ")}` : null,
      total != null ? `💰 Total: ${formatBRL(total)}${deposit ? ` (sinal de ${formatBRL(deposit)})` : ""}` : null,
    ].filter(Boolean);
    const msg = [`Olá! Quero reservar uma data no ${name}:`, "", ...details, ...(clientName.trim() ? ["", `Meu nome: ${clientName.trim()}`] : []), "", "Pode me enviar o contrato e o pagamento do sinal?"].join("\n");
    window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const reserveOnline = async () => {
    if (!date || !tenantSlug || reserving) return;
    setReserveError(null);
    if (isPreview) { setReserveError("Na prévia a reserva não é criada. Abra o site publicado para testar."); return; }
    setReserving(true);
    track("reservar", "online");
    try {
      const utm = getUtmForDb();
      const res = await fetch(`${SUPABASE_URL}/functions/v1/public-booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
        body: JSON.stringify({
          action: "reserve-event", tenantSlug,
          reservation: {
            date: iso(date), days, event_type: eventType, guests, event_time: hour, addons,
            name: clientName.trim(), phone: form.phone, cpf: form.cpf, email: form.email,
            utm_source: utm.utm_source, utm_medium: utm.utm_medium, utm_campaign: utm.utm_campaign, utm_content: utm.utm_content, utm_term: utm.utm_term, fbclid: utm.fbclid,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        if (json.code === "taken" && json.day) {
          setBusy((b) => new Set([...b, String(json.day)]));
          setReserveError(json.error || "Essa data acabou de ser reservada.");
          return;
        }
        setReserveError(json.error || "Não foi possível reservar agora. Tente de novo.");
        return;
      }
      navigate(`${publicPath(tenantSlug)}/assinar/${json.slug}`);
    } catch {
      setReserveError("Sem conexão. Confira a internet e tente de novo.");
    } finally {
      setReserving(false);
    }
  };

  const priceRows = DAY_PRICE_LABELS.filter(({ key }) => site.day_prices[key]).map(({ key, label }) => ({ label, value: formatBRL(site.day_prices[key] as number) }));
  const renderBlock = (id: BlockId) => {
    switch (id) {
      case "galeria": return <PublicGallery key={id} items={gallery} name={name} color={vars["--sp"]} />;
      case "destaques": return <SiteHighlights key={id} design={design} />;
      case "incluso": return <SiteIncluded key={id} amenities={site.amenities} capacity={site.capacity} />;
      case "valores": return <SitePrices key={id} rows={priceRows} priceFrom={site.price_from ? formatBRL(site.price_from) : null} />;
      case "sobre": return <SiteAbout key={id} design={design} name={name} />;
      case "local": return <SiteLocation key={id} address={address} />;
      case "instagram": return <SiteInstagram key={id} handle={settings.instagram || ""} name={name} />;
      case "duvidas": return <SiteFaq key={id} design={design} />;
      default: return null;
    }
  };

  const slide = reduce ? {} : { initial: { opacity: 0, x: 24 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -24 }, transition: { duration: 0.22 } };

  return (
    <div className="min-h-screen" style={{ ...(vars as React.CSSProperties), background: "var(--sbg)" }}>
      {/* Topo com o botão fixo de Mensagem */}
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
          {logo && <img src={logo} alt="" className="h-10 w-10 rounded-xl object-cover ring-1 ring-black/5" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold" style={{ color: "var(--sp)", fontFamily: "var(--sfont)" }}>{name}</p>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-stone-400">Reserve sua data</p>
          </div>
          {whatsapp && design.whatsapp_button && (
            <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(date ? `Olá! Estou vendo a data ${format(date, "dd/MM/yyyy")} no site e tenho uma dúvida.` : "Olá! Vi o site e tenho uma dúvida sobre o espaço.")}`}
               target="_blank" rel="noopener noreferrer"
               className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold shadow-sm"
               style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
              <MessageCircle className="h-4 w-4" /> Mensagem
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pb-16 pt-5">
        <StepDashes current={idx} />
        {idx > 0 && (
          <button type="button" onClick={() => go(ORDER[idx - 1])} className="mb-2 flex min-h-[40px] items-center gap-1 text-[13.5px] font-bold text-stone-500">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </button>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {/* ── 1. DATA (primeiro quadro) ── */}
          {step === "data" && (
            <motion.div key="data" {...slide} className="space-y-3">
              <div className="text-center">
                <h1 className="text-[26px] font-extrabold leading-tight text-stone-900" style={{ fontFamily: "var(--sfont)" }}>{design.headline}</h1>
                <p className="mt-1 text-[13.5px] text-stone-500">Toque numa data livre para ver o valor na hora.</p>
              </div>

              {nextFree && (
                <div className="flex w-full items-center gap-3 border bg-white p-3 shadow-sm"
                     style={{ borderRadius: "var(--sr)", borderColor: "color-mix(in oklab, var(--sp) 35%, transparent)" }}>
                  <button type="button" onClick={() => { const d = new Date(nextFree + "T12:00:00"); goToMonth(d); track("data", "proxima-livre"); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl text-white" style={{ background: "var(--sp)" }}>
                    <span className="text-[9.5px] font-extrabold uppercase">{format(new Date(nextFree + "T12:00:00"), "MMM", { locale: ptBR }).replace(".", "")}</span>
                    <span className="text-[19px] font-extrabold leading-none">{format(new Date(nextFree + "T12:00:00"), "d")}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "var(--sp)" }}><Zap className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Próxima data livre</span></span>
                    <span className="block truncate text-[16px] font-bold text-stone-900">{cap(format(new Date(nextFree + "T12:00:00"), "EEEE, d 'de' MMM", { locale: ptBR }).replace(".", "").replace("-feira", ""))}</span>
                  </span>
                  </button>
                  <button type="button" onClick={() => pickDate(new Date(nextFree + "T12:00:00"))}
                          className="flex min-h-[40px] shrink-0 items-center gap-0.5 rounded-full px-3.5 text-[13.5px] font-bold" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                    Quero <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Meses com vagas */}
              <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div className="flex w-max gap-1.5">
                  {months.map((m) => {
                    const on = m.ym === format(cursor, "yyyy-MM");
                    return (
                      <button key={m.ym} type="button" onClick={() => { goToMonth(m.date); track("data", "mes-" + m.ym); }} aria-pressed={on}
                              className="flex min-h-[48px] min-w-[64px] flex-col items-center justify-center rounded-2xl border px-2.5 transition"
                              style={on ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { background: "#fff", borderColor: m.free ? "color-mix(in oklab, var(--sp) 25%, transparent)" : "rgba(0,0,0,0.08)", color: m.free ? "#1c1917" : "#a8a29e" }}>
                        <span className="text-[12.5px] font-bold capitalize">{format(m.date, "MMM", { locale: ptBR }).replace(".", "")}{m.date.getFullYear() !== today.getFullYear() ? ` ${String(m.date.getFullYear()).slice(2)}` : ""}</span>
                        <span className="text-[10.5px] font-semibold" style={!on && m.free ? { color: "#15803d" } : undefined}>{loadingDates ? "…" : m.free ? `${m.free} ${m.free === 1 ? "livre" : "livres"}` : "esgotado"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Calendário */}
              <Panel>
                <div className="mb-3 flex items-center justify-between">
                  <button type="button" onClick={() => shiftMonth(-1)} disabled={cursor <= minMonth} aria-label="Mês anterior" className="grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08] disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
                  <div className="relative h-7 flex-1 overflow-hidden text-center">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.p key={format(cursor, "yyyy-MM")} initial={reduce ? false : { y: monthDir > 0 ? 20 : -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? undefined : { y: monthDir > 0 ? -20 : 20, opacity: 0 }}
                                className="text-[18px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>
                        {cap(format(cursor, "MMMM 'de' yyyy", { locale: ptBR }))}
                      </motion.p>
                    </AnimatePresence>
                  </div>
                  <button type="button" onClick={() => shiftMonth(1)} disabled={cursor >= maxMonth} aria-label="Próximo mês" className="grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08] disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
                </div>

                {!loadingDates && scarcity.total > 0 && design.sections.scarcity && (
                  <div className="mb-3 rounded-2xl border px-3 py-2.5" style={
                    scarcity.level === "esgotado" ? { borderColor: "rgba(220,38,38,.25)", background: "rgba(220,38,38,.06)" }
                      : scarcity.level === "alerta" ? { borderColor: "rgba(217,119,6,.3)", background: "rgba(217,119,6,.07)" }
                      : { borderColor: "color-mix(in oklab, var(--sp) 22%, transparent)", background: "color-mix(in oklab, var(--sp) 6%, white)" }}>
                    <p className="flex items-center gap-2 text-[13px] font-bold text-stone-800">
                      {scarcity.level === "esgotado" ? <AlertCircle className="h-4 w-4 shrink-0 text-red-600" /> : scarcity.level === "alerta" ? <Flame className="h-4 w-4 shrink-0 text-amber-600" /> : <CalendarHeart className="h-4 w-4 shrink-0" style={{ color: "var(--sp)" }} />}
                      {scarcity.level === "esgotado" ? `Nenhuma data livre em ${format(cursor, "MMMM", { locale: ptBR })}`
                        : scarcity.level === "alerta" ? `Atenção: ${scarcity.free === 1 ? "resta só 1 data livre" : `restam só ${scarcity.free} datas livres`} em ${format(cursor, "MMMM", { locale: ptBR })}`
                        : `${scarcity.free} datas livres em ${format(cursor, "MMMM", { locale: ptBR })}`}
                    </p>
                    <p className="mt-0.5 pl-6 text-[12px] text-stone-500">
                      {scarcity.level === "esgotado"
                        ? (nextMonthWithFree ? <button type="button" onClick={() => goToMonth(nextMonthWithFree.date)} className="font-bold underline underline-offset-2" style={{ color: "var(--sp)" }}>Ver {format(nextMonthWithFree.date, "MMMM", { locale: ptBR })}: {nextMonthWithFree.free} {nextMonthWithFree.free === 1 ? "data livre" : "datas livres"} →</button> : "Veja os próximos meses.")
                        : scarcity.weekendFree === 0 ? "Nenhuma no fim de semana — só dias de semana." : `${scarcity.weekendFree === 1 ? "1 delas é" : `${scarcity.weekendFree} delas são`} no fim de semana.`}
                    </p>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-black/[0.07]">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round(((scarcity.total - scarcity.free) / Math.max(1, scarcity.total)) * 100)}%`, background: scarcity.level === "esgotado" ? "#dc2626" : scarcity.level === "alerta" ? "#d97706" : "var(--sp)" }} />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEK.map((w, i) => <span key={i} className="pb-1 text-[11px] font-bold text-stone-400">{w}</span>)}
                  {monthCells.map((d, i) => {
                    if (!d) return <span key={`e${i}`} />;
                    const open = isOpenDay(d);
                    const taken = open && busy.has(iso(d));
                    const free = open && !taken;
                    const sel = date && iso(date) === iso(d);
                    const sp = free ? specialFor(site, d) : null;
                    return (
                      <button key={iso(d)} type="button" disabled={!free || loadingDates} onClick={() => pickDate(d)}
                              aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}: ${free ? "livre" : taken ? "reservado" : "sem eventos"}${sp ? ` — ${sp.label || "data especial"}` : ""}`}
                              className="relative flex aspect-square flex-col items-center justify-center rounded-xl text-[14px] font-bold transition active:scale-95"
                              style={
                                sel ? { background: "var(--sp)", color: "var(--sp-on)" }
                                  : free ? { background: "color-mix(in oklab, var(--sp) 9%, white)", color: "#1c1917", boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--sp) 22%, transparent)" }
                                  : taken ? { background: "rgba(220,38,38,.07)", color: "#dc2626" }
                                  : { color: "#d6d3d1" }}>
                        {d.getDate()}
                        {taken && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-red-500" />}
                        {sp && <Star className="absolute right-0.5 top-0.5 h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
                {loadingDates && <p className="mt-2 flex items-center justify-center gap-2 text-[12px] text-stone-400"><Loader2 className="h-3.5 w-3.5 animate-spin" />Conferindo a agenda…</p>}
                <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-stone-500">
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: "color-mix(in oklab, var(--sp) 35%, white)" }} />Disponível</span>
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-red-400" />Reservado</span>
                  {site.special_dates.length > 0 && <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />Data especial</span>}
                </div>
                {(() => {
                  const ym = format(cursor, "yyyy-MM");
                  const list = site.special_dates.filter((x) => x.date.startsWith(ym));
                  return list.length ? (
                    <ul className="mt-3 space-y-1 border-t border-black/[0.06] pt-3">
                      {list.map((x) => (
                        <li key={x.date} className="flex items-center gap-2 text-[12.5px] text-stone-600">
                          <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                          <b className="text-stone-800">{format(new Date(x.date + "T12:00:00"), "dd/MM")}</b>{x.label ? ` · ${x.label}` : ""}
                          <span className="ml-auto font-bold text-stone-800">{formatBRL(x.price)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null;
                })()}
              </Panel>
              <p className="text-center text-[12px] text-stone-500">
                {eventDays.length < 7 ? `Eventos: ${formatEventDays(eventDays, "long")}. ` : ""}Agenda aberta até <b>{format(endOfMonth(maxMonth), "MMMM 'de' yyyy", { locale: ptBR })}</b>.
              </p>

              {/* Blocos escolhidos pelo espaço */}
              <div className="space-y-3 pt-2">
                {design.blocks.filter((b) => b.on).map((b) => renderBlock(b.id))}
              </div>
            </motion.div>
          )}

          {/* ── 2. SEU EVENTO ── */}
          {step === "evento" && date && (
            <motion.div key="evento" {...slide} className="space-y-3">
              <h2 className="text-center text-[22px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Conte sobre a sua festa</h2>
              <p className="text-center text-[13.5px] font-semibold" style={{ color: "var(--sp)" }}><CalendarCheck className="mr-1 inline h-4 w-4" />{longDate(date)}</p>
              <Panel>
                <p className="mb-2 text-[13px] font-bold text-stone-500">Tipo de evento</p>
                <div className="flex flex-wrap gap-2">
                  {site.event_types.map((t) => (
                    <button key={t} type="button" onClick={() => setEventType(t)} aria-pressed={eventType === t}
                            className="min-h-[44px] rounded-2xl border px-3.5 text-[14px] font-bold transition"
                            style={eventType === t ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524" }}>
                      {t}
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel>
                <p className="mb-2 text-[13px] font-bold text-stone-500">Quantas pessoas, mais ou menos?</p>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setGuests((g) => Math.max(10, g - 10))} aria-label="Menos pessoas" className="grid h-12 w-12 place-items-center rounded-2xl border border-black/10"><Minus className="h-5 w-5" /></button>
                  <div className="flex-1 text-center"><span className="text-[28px] font-extrabold text-stone-900">{guests}</span><span className="ml-1 text-[13px] text-stone-500">pessoas</span></div>
                  <button type="button" onClick={() => setGuests((g) => Math.min(2000, g + 10))} aria-label="Mais pessoas" className="grid h-12 w-12 place-items-center rounded-2xl border border-black/10"><Plus className="h-5 w-5" /></button>
                </div>
                {site.capacity && guests > site.capacity && <p className="mt-2 text-center text-[12.5px] font-semibold text-amber-700">O espaço comporta até {site.capacity} pessoas.</p>}
              </Panel>
              {site.max_days > 1 && (
                <Panel>
                  <p className="mb-2 text-[13px] font-bold text-stone-500">Quantos dias de locação?</p>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: site.max_days }, (_, i) => i + 1).map((n) => {
                      const ok = n <= maxDaysHere;
                      return (
                        <button key={n} type="button" disabled={!ok} onClick={() => setDays(n)} aria-pressed={days === n}
                                className="min-h-[44px] min-w-[64px] rounded-2xl border px-3.5 text-[14px] font-bold transition disabled:opacity-35"
                                style={days === n ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524" }}>
                          {n} {n === 1 ? "dia" : "dias"}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[12.5px] text-stone-500">
                    {days > 1 ? `De ${format(date, "dd/MM")} a ${format(addDays(date, days - 1), "dd/MM")}.` : "Só o dia escolhido."}
                    {maxDaysHere < site.max_days ? ` O dia ${format(addDays(date, maxDaysHere), "dd/MM")} já está ocupado.` : ""}
                  </p>
                </Panel>
              )}
              {site.event_hours.length > 0 && (
                <Panel>
                  <p className="mb-2 text-[13px] font-bold text-stone-500"><Clock className="mr-1 inline h-4 w-4" />Horário</p>
                  <div className="flex flex-wrap gap-2">
                    {site.event_hours.map((h) => (
                      <button key={h} type="button" onClick={() => setHour(h)} aria-pressed={hour === h}
                              className="min-h-[44px] rounded-2xl border px-3.5 text-[14px] font-bold"
                              style={hour === h ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524" }}>{h}</button>
                    ))}
                  </div>
                </Panel>
              )}
              <PrimaryButton onClick={() => go("espaco")} disabled={!eventType || (site.event_hours.length > 0 && !hour)}>Continuar <ChevronRight className="h-5 w-5" /></PrimaryButton>
            </motion.div>
          )}

          {/* ── 3. O ESPAÇO ── */}
          {step === "espaco" && (
            <motion.div key="espaco" {...slide} className="space-y-3">
              <h2 className="text-center text-[22px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Conheça o espaço</h2>
              {gallery.length > 0 ? <PublicGallery items={gallery} name={name} color={vars["--sp"]} /> : null}
              <SiteIncluded amenities={site.amenities} capacity={site.capacity} />
              <SiteHighlights design={design} />
              <button type="button" onClick={scheduleVisit}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 border bg-white px-5 text-[15px] font-bold"
                      style={{ borderRadius: "var(--sr)", borderColor: "color-mix(in oklab, var(--sp) 35%, transparent)", color: "var(--sp)" }}>
                <CalendarHeart className="h-5 w-5" /> Prefiro conhecer pessoalmente
              </button>
              <PrimaryButton onClick={() => go("valor")}>Ver o valor <ChevronRight className="h-5 w-5" /></PrimaryButton>
            </motion.div>
          )}

          {/* ── 4. VALOR ── */}
          {step === "valor" && date && (
            <motion.div key="valor" {...slide} className="space-y-3">
              <h2 className="text-center text-[22px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Valor da sua festa</h2>
              <Panel>
                <p className="text-[13px] font-semibold text-stone-500">{longDate(date)}{days > 1 ? ` a ${format(addDays(date, days - 1), "dd/MM")}` : ""}{eventType ? ` · ${eventType}` : ""}</p>
                {basePrice != null ? (
                  dayPrices.length > 1 || dayPrices.some((x) => x.special) ? (
                    <ul className="mt-2 space-y-1.5">
                      {dayPrices.map(({ d, price, special }) => (
                        <li key={iso(d)} className="flex items-center justify-between gap-2 text-[14.5px]">
                          <span className="text-stone-700">{cap(format(d, "EEE dd/MM", { locale: ptBR }).replace(".", ""))}{special ? <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{special.label || "Data especial"}</span> : null}</span>
                          <b className="text-stone-900">{formatBRL(price as number)}</b>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-2 flex items-center justify-between text-[15px]"><span className="text-stone-700">Diária do espaço</span><b className="text-stone-900">{formatBRL(basePrice)}</b></div>
                  )
                ) : <p className="mt-2 text-[14px] text-stone-600">O espaço passa o valor certinho pelo WhatsApp.</p>}
              </Panel>
              {site.addons.length > 0 && (
                <Panel>
                  <p className="mb-2 text-[13px] font-bold text-stone-500">Adicionais (opcional)</p>
                  <div className="space-y-2">
                    {site.addons.map((a) => {
                      const on = addons.includes(a.id);
                      return (
                        <button key={a.id} type="button" onClick={() => setAddons((x) => (on ? x.filter((i) => i !== a.id) : [...x, a.id]))} aria-pressed={on}
                                className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-3 text-left transition"
                                style={on ? { borderColor: "var(--sp)", background: "color-mix(in oklab, var(--sp) 7%, white)" } : { borderColor: "rgba(0,0,0,.08)" }}>
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border" style={on ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.2)" }}>{on && <Check className="h-4 w-4" />}</span>
                          <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold text-stone-800">{a.name}</span>{a.desc && <span className="block text-[12px] text-stone-500">{a.desc}</span>}</span>
                          <span className="text-[14px] font-bold text-stone-800">+ {formatBRL(a.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </Panel>
              )}
              {total != null && (
                <Panel className="!p-0 overflow-hidden">
                  <div className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between text-[16px]"><span className="font-bold text-stone-800">Total</span><b className="text-[20px]" style={{ color: "var(--sp)" }}>{formatBRL(total)}</b></div>
                    {deposit != null && (
                      <>
                        <div className="flex items-center justify-between text-[14px]"><span className="text-stone-600">Sinal para garantir a data ({depPct}%)</span><b className="text-stone-900">{formatBRL(deposit)}</b></div>
                        <div className="flex items-center justify-between text-[14px]"><span className="text-stone-600">Restante</span><span className="text-stone-700">{formatBRL(total - deposit)}</span></div>
                      </>
                    )}
                  </div>
                  <p className="px-4 pb-3 text-[11.5px] text-stone-400">Valor de referência pelo site. O espaço confirma tudo no contrato.</p>
                </Panel>
              )}
              <PrimaryButton onClick={() => go("reservar")}>Quero reservar <ChevronRight className="h-5 w-5" /></PrimaryButton>
              <button type="button" onClick={scheduleVisit} className="flex min-h-[48px] w-full items-center justify-center gap-2 text-[14.5px] font-bold" style={{ color: "var(--sp)" }}>
                Prefiro agendar uma visita antes
              </button>
            </motion.div>
          )}

          {/* ── 5. RESERVAR ── */}
          {step === "reservar" && date && (
            <motion.div key="reservar" {...slide} className="space-y-3">
              <div className="text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: "color-mix(in oklab, var(--sp) 14%, white)", color: "var(--sp)" }}><PartyPopper className="h-7 w-7" /></span>
                <h2 className="mt-2 text-[22px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Falta pouco!</h2>
                <p className="text-[13.5px] text-stone-500">
                  {canReserveOnline
                    ? "Preencha seus dados. Na próxima tela você lê e assina o contrato e paga o sinal para garantir a data."
                    : "Mande o pedido de reserva. O espaço confirma a data e envia o contrato e o pagamento do sinal."}
                </p>
              </div>
              <Panel>
                <ul className="space-y-1.5 text-[14px] text-stone-700">
                  <li className="flex justify-between gap-3"><span className="text-stone-500">Data</span><b className="text-right">{longDate(date)}{days > 1 ? ` a ${format(addDays(date, days - 1), "dd/MM")}` : ""}</b></li>
                  {eventType && <li className="flex justify-between gap-3"><span className="text-stone-500">Evento</span><b>{eventType}</b></li>}
                  <li className="flex justify-between gap-3"><span className="text-stone-500">Pessoas</span><b><Users className="mr-1 inline h-3.5 w-3.5" />{guests}</b></li>
                  {hour && <li className="flex justify-between gap-3"><span className="text-stone-500">Horário</span><b>{hour}</b></li>}
                  {chosenAddons.length > 0 && <li className="flex justify-between gap-3"><span className="text-stone-500">Adicionais</span><b className="text-right">{chosenAddons.map((a) => a.name).join(", ")}</b></li>}
                  {total != null && <li className="flex justify-between gap-3 border-t border-stone-100 pt-1.5"><span className="text-stone-500">Total</span><b style={{ color: "var(--sp)" }}>{formatBRL(total)}{deposit ? ` · sinal ${formatBRL(deposit)}` : ""}</b></li>}
                </ul>
              </Panel>

              {canReserveOnline ? (
                <>
                  <Panel className="space-y-3">
                    <Field label="Nome completo" hint="Do jeito que vai no contrato.">
                      <input value={clientName} onChange={(e) => setClientName(e.target.value)} autoComplete="name" placeholder="Nome e sobrenome" className={inputCls} />
                    </Field>
                    <Field label="WhatsApp">
                      <input value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} inputMode="tel" autoComplete="tel" placeholder="(11) 90000-0000" className={inputCls} />
                    </Field>
                    <Field label="CPF" hint="Obrigatório no contrato.">
                      <input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: maskCpf(e.target.value) })} inputMode="numeric" placeholder="000.000.000-00" className={inputCls} />
                    </Field>
                    <Field label="E-mail (opcional)">
                      <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} inputMode="email" autoComplete="email" placeholder="voce@email.com" className={inputCls} />
                    </Field>
                  </Panel>
                  <div className="flex items-start gap-2.5 rounded-2xl px-3 py-2.5 text-[12.5px] text-stone-600" style={{ background: "color-mix(in oklab, var(--sp) 7%, white)" }}>
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--sp)" }} />
                    <span>Ao continuar, a data fica <b>guardada para você por {holdHours} {holdHours === 1 ? "hora" : "horas"}</b> enquanto você assina e paga o sinal. Depois desse prazo, ela volta a ficar livre.</span>
                  </div>
                  <AnimatePresence>
                    {reserveError && (
                      <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert"
                                className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{reserveError}</span>
                        {date && busy.has(iso(date)) && <button type="button" onClick={() => { setDate(null); go("data"); }} className="shrink-0 underline">Escolher outra</button>}
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <PrimaryButton onClick={reserveOnline} disabled={reserving || !onlineFormOk}>
                    {reserving ? <><Loader2 className="h-5 w-5 animate-spin" /> Guardando a data…</> : <><ShieldCheck className="h-5 w-5" /> Reservar e ir para o contrato</>}
                  </PrimaryButton>
                  {whatsapp && (
                    <button type="button" onClick={reserveWhatsApp} className="flex min-h-[48px] w-full items-center justify-center gap-2 text-[14.5px] font-bold" style={{ color: "var(--sp)" }}>
                      <MessageCircle className="h-4 w-4" /> Prefiro falar no WhatsApp
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Panel>
                    <Field label="Seu nome">
                      <input value={clientName} onChange={(e) => setClientName(e.target.value)} autoComplete="name" placeholder="Como podemos te chamar?" className={inputCls} />
                    </Field>
                  </Panel>
                  {whatsapp ? (
                    <PrimaryButton onClick={reserveWhatsApp}><MessageCircle className="h-5 w-5" /> Enviar pedido de reserva</PrimaryButton>
                  ) : <p className="text-center text-[13px] text-stone-500">Este espaço ainda não cadastrou o WhatsApp.</p>}
                </>
              )}
              <button type="button" onClick={scheduleVisit} className="flex min-h-[48px] w-full items-center justify-center gap-2 text-[14.5px] font-bold text-stone-500">
                <Sparkles className="h-4 w-4" /> Agendar uma visita antes
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {tenantSlug && (
          <p className="mt-8 text-center text-[11px] text-stone-400">
            © {new Date().getFullYear()} {name} · <a href={`${publicPath(tenantSlug)}/privacidade`} className="underline-offset-2 hover:underline">Privacidade</a>
            {!settings.hide_branding && <> · Feito com <a href="https://festcore.com.br" className="font-semibold">FestCore</a></>}
          </p>
        )}
      </main>
    </div>
  );
}
