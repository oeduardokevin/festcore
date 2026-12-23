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
  ArrowRight, Gift, Images, Loader2, Lock, MapPin, MessageCircle, Navigation, PartyPopper, ShieldCheck, Sparkles, Star, Users, X, Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTenantPublic } from "@/hooks/useTenantPublic";
import { PublicGallery } from "@/components/public/PublicGallery";
import { SiteAbout, SiteFaq, SiteHighlights, SiteIncluded, SiteInstagram, SiteLocation, SitePrices } from "@/components/site/SiteSections";
import { publicPath } from "@/lib/hosts";
import { track } from "@/lib/track";
import { captureUtmParams, getUtmForDb } from "@/lib/utmTracker";
import { SiteFooter, SiteLoading, readSiteLook, saveSiteLook, useFontReady } from "@/components/site/PublicShell";
import { PublicNotFound } from "@/components/public/PublicNotFound";
import { SiteChat, SiteChatButton } from "@/components/site/SiteChat";
import { designVars, ensureFont, normalizeDesign, publishedDesign, type BlockId, type SiteDesign } from "@/lib/siteDesign";
import {
  DAY_PRICE_LABELS, formatBRL, formatEventDays, normalizeGallery, normalizePublicSite, priceForDate, specialFor, holidayFor, packageAt, tenantWhatsapp,
  type PublicSiteSettings,
} from "@/lib/publicSite";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const EVENT_PREFILL_KEY = "festcore:event-prefill";

type Step = "data" | "evento" | "espaco" | "valor" | "dados" | "revisao";
const ORDER: Step[] = ["data", "evento", "espaco", "valor", "dados", "revisao"];
const LABELS = ["Data", "Seu evento", "O espaço", "Valor", "Seus dados", "Revisão"];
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
    <div className="mb-5" aria-label={`Passo ${current + 1} de ${ORDER.length}: ${LABELS[current]}`}>
      <div className="mx-auto flex max-w-[260px] items-center gap-1.5">
        {ORDER.map((s, i) => (
          <div key={s} className="h-[5px] flex-1 overflow-hidden rounded-full bg-black/[0.08]">
            <motion.div className="h-full origin-left rounded-full" style={{ background: "var(--sp)" }}
                        initial={false} animate={{ scaleX: i <= current ? 1 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} />
          </div>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={current} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 text-center text-[12px] font-semibold text-stone-500">
          {LABELS[current]} · passo {current + 1} de {ORDER.length}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

function StepHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-4 text-center">
      <h2 className="text-[26px] font-extrabold leading-[1.15] text-stone-900" style={{ fontFamily: "var(--sfont)" }}>{title}</h2>
      {subtitle && <p className="mx-auto mt-1.5 max-w-[34ch] text-[14px] leading-relaxed text-stone-500">{subtitle}</p>}
    </div>
  );
}

function DataRow({ label, value, strong, accent }: { label: ReactNode; value: ReactNode; strong?: boolean; accent?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-[16px]" : "text-[14px]"}`}>
      <span className={strong ? "font-bold text-stone-900" : accent ? "font-bold" : "text-stone-500"} style={accent ? { color: "var(--sp)" } : undefined}>{label}</span>
      <span className={`text-right tabular-nums ${strong ? "font-extrabold text-stone-900" : "font-semibold text-stone-800"}`} style={accent ? { color: "var(--sp)" } : undefined}>{value}</span>
    </div>
  );
}

function ActionCard({ icon: Icon, title, text, onClick, highlight }: { icon: typeof Zap; title: string; text: string; onClick: () => void; highlight?: boolean }) {
  return (
    <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.98 }} whileHover={{ y: -2 }}
                   className="flex w-full items-center gap-3.5 border p-4 text-left shadow-sm"
                   style={{ borderRadius: "var(--sr)", ...(highlight ? { background: "var(--sp)", borderColor: "var(--sp)", color: "var(--sp-on)" } : { background: "#fff", borderColor: "rgba(0,0,0,.07)" }) }}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={highlight ? { background: "rgba(255,255,255,.18)" } : { background: "color-mix(in oklab, var(--sp) 12%, white)", color: "var(--sp)" }}><Icon className="h-[22px] w-[22px]" /></span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15.5px] font-bold ${highlight ? "" : "text-stone-900"}`}>{title}</span>
        <span className={`mt-0.5 block text-[13px] leading-snug ${highlight ? "opacity-80" : "text-stone-500"}`}>{text}</span>
      </span>
      <ChevronRight className={`h-5 w-5 shrink-0 ${highlight ? "opacity-70" : "text-stone-400"}`} />
    </motion.button>
  );
}

function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
                      initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white pb-[calc(env(safe-area-inset-bottom)+16px)] sm:rounded-[28px]">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-white px-5 pb-3 pt-5">
              <div><p className="text-[21px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>{title}</p>{subtitle && <p className="mt-0.5 text-[13px] text-stone-500">{subtitle}</p>}</div>
              <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.05]"><X className="h-[18px] w-[18px]" /></button>
            </div>
            <div className="px-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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

export default function EventDates() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const { tenantSlug: slugParam } = useParams<{ tenantSlug?: string }>();
  const [searchParams] = useSearchParams();
  const tenantSlug = slugParam || searchParams.get("tenant") || null;
  const { tenant: publicTenant, loading: tenantLoading, notFound: tenantNotFound } = useTenantPublic(tenantSlug || undefined);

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
  // Sem "piscar": só mostra a página com o visual e a fonte do espaço já carregados
  const fontReady = useFontReady(design.font, !!publicTenant || isPreview);
  useEffect(() => {
    if (publicTenant && tenantSlug) saveSiteLook(tenantSlug, { name: publicTenant.name, logo: publicTenant.logo_url || null, primary: vars["--sp"], bg: vars["--sbg"] });
  }, [publicTenant, tenantSlug, vars["--sp"], vars["--sbg"]]);
  const name = publicTenant?.name || previewInfo?.name || "Espaço para eventos";
  const logo = publicTenant?.logo_url || previewInfo?.logo_url || null;
  const whatsapp = publicTenant ? tenantWhatsapp(publicTenant) : "";
  const [chatOpen, setChatOpen] = useState(false);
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

  const isOpenDay = useCallback((d: Date) => d >= today && d <= endOfMonth(maxMonth) && (eventDays.includes(d.getDay()) || (site.holidays_open && !!holidayFor(site, d)) || !!packageAt(site, d)), [today, maxMonth, eventDays, site]);
  // Dia de pacote só fica livre se todos os dias do pacote estiverem livres (e o pacote ainda não começou)
  const isFree = useCallback((d: Date) => {
    if (!isOpenDay(d) || busy.has(iso(d))) return false;
    const p = packageAt(site, d);
    if (!p) return true;
    if (p.start < today || p.end > endOfMonth(maxMonth)) return false;
    for (let x = new Date(p.start); x <= p.end; x.setDate(x.getDate() + 1)) if (busy.has(iso(x))) return false;
    return true;
  }, [isOpenDay, busy, site, today, maxMonth]);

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
    const weekendFree = freeDays.filter((d) => d.getDay() === 0 || d.getDay() === 6 || !!holidayFor(site, d)).length;
    const level: "esgotado" | "alerta" | "ok" = free === 0 ? "esgotado" : free <= 3 || free / total <= 0.3 ? "alerta" : "ok";
    return { total, free, weekendFree, level };
  }, [monthCells, isOpenDay, busy, site]);
  const nextMonthWithFree = months.find((m) => m.date > cursor && m.free > 0);

  const goToMonth = (d: Date) => { setMonthDir(d > cursor ? 1 : -1); setCursor(startOfMonth(d)); };
  const shiftMonth = (n: number) => goToMonth(addMonths(cursor, n));

  // ── Fluxo da reserva (Data → Seu evento → O espaço → Valor → Seus dados → Revisão) ──
  const [step, setStep] = useState<Step>("data");
  const [dir, setDir] = useState(1);
  const [date, setDate] = useState<Date | null>(null);
  const [eventType, setEventType] = useState("");
  const [hour, setHour] = useState<string>("");
  const [addons, setAddons] = useState<string[]>([]);
  const [clientName, setClientName] = useState("");
  const [days, setDays] = useState(1);
  const [form, setForm] = useState({ phone: "", cpf: "", email: "", cep: "", street: "", number: "", complement: "", district: "", city: "", state: "" });
  const [cepLoading, setCepLoading] = useState(false);
  const [reserving, setReserving] = useState(false);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [fieldMsg, setFieldMsg] = useState<string | null>(null);
  const alertField = (m: string) => { setFieldMsg(m); window.setTimeout(() => setFieldMsg((x) => (x === m ? null : x)), 2600); };
  const [includesOpen, setIncludesOpen] = useState(false);
  useEffect(() => { captureUtmParams(); }, []);
  const idx = ORDER.indexOf(step);
  // "Seu evento" só aparece quando há algo para escolher (horário, várias diárias ou adicionais)
  const needsEvento = site.event_hours.length > 0 || site.addons.length > 0 || site.max_days > 1;
  const go = (s: Step) => {
    setDir(ORDER.indexOf(s) >= ORDER.indexOf(step) ? 1 : -1);
    setStep(s);
    setFieldMsg(null);
    track("pagina", s === "data" ? "datas" : s);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const back = () => {
    const prev = ORDER[Math.max(0, idx - 1)];
    go(prev === "evento" && !needsEvento ? "data" : prev);
  };

  const pickDate = (d: Date) => {
    if (!isFree(d)) return;
    const p = packageAt(site, d);
    if (p) { setDate(p.start); setDays(p.pkg.days); } else { setDate(d); }
    track("data", undefined, { mes: format(d, "yyyy-MM"), dia: d.getDay() });
    window.setTimeout(() => go(needsEvento ? "evento" : "espaco"), reduce ? 0 : 260);
  };

  // Várias diárias: quantos dias seguidos estão livres a partir da data escolhida
  const activePkg = date ? (() => { const p = packageAt(site, date); return p && iso(p.start) === iso(date) ? p : null; })() : null;
  const maxDaysHere = useMemo(() => {
    if (date && activePkg) return activePkg.pkg.days;
    if (!date || site.max_days <= 1) return 1;
    let n = 1;
    while (n < site.max_days) {
      const d = addDays(date, n);
      if (d > endOfMonth(maxMonth) || busy.has(iso(d)) || packageAt(site, d)) break;
      n++;
    }
    return n;
  }, [date, site, busy, maxMonth, activePkg?.pkg.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDays((d) => (activePkg ? activePkg.pkg.days : Math.min(d, maxDaysHere))); }, [maxDaysHere, activePkg?.pkg.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const dayList = useMemo(() => (date ? Array.from({ length: days }, (_, i) => addDays(date, i)) : []), [date, days]);
  const dayPrices = dayList.map((d) => ({ d, price: priceForDate(site, d), special: specialFor(site, d), holiday: holidayFor(site, d) }));
  const basePrice = activePkg && activePkg.pkg.price > 0 ? activePkg.pkg.price
    : dayPrices.length && dayPrices.every((x) => x.price != null) ? dayPrices.reduce((s, x) => s + (x.price as number), 0) : null;
  const chosenAddons = site.addons.filter((a) => addons.includes(a.id));
  const addonsTotal = chosenAddons.reduce((s, a) => s + a.price, 0);
  const total = basePrice != null ? basePrice + addonsTotal : null;
  // Reserva automática: contrato + sinal pelo site (o servidor confere tudo de novo)
  const canReserveOnline = !!tenantSlug && site.online_booking && settings.booking_ready !== false && basePrice != null;
  const depPct = site.deposit_percent ?? (canReserveOnline ? 30 : null);
  const deposit = total != null && depPct ? Math.round(total * depPct) / 100 : null;
  const nameOk = clientName.trim().split(/\s+/).length >= 2;
  const phoneOk = form.phone.replace(/\D/g, "").length >= 10;
  const emailOk = !form.email.trim() || /^\S+@\S+\.\S+$/.test(form.email.trim());
  const dataOk = canReserveOnline ? nameOk && phoneOk && validCpf(form.cpf) && emailOk : nameOk && phoneOk;
  const holdHours = Number(settings.reservation_hours) > 0 ? Number(settings.reservation_hours) : 24;
  const weekday = date ? cap(format(date, "EEEE", { locale: ptBR })) : "";
  const rangeLabel = date ? (days > 1 ? `${format(date, "dd/MM")} a ${format(addDays(date, days - 1), "dd/MM")}` : format(date, "d 'de' MMMM", { locale: ptBR })) : "";
  const dataMissing = !nameOk ? "Informe o nome completo." : !phoneOk ? "Informe o WhatsApp com DDD." : canReserveOnline && !validCpf(form.cpf) ? "Confira o CPF: ele vai no contrato." : !emailOk ? "Confira o e-mail." : null;

  const onCep = async (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 8);
    const masked = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    setForm((f) => ({ ...f, cep: masked }));
    if (d.length !== 8) return;
    setCepLoading(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const j = await r.json();
      if (!j.erro) setForm((f) => ({ ...f, street: j.logradouro || f.street, district: j.bairro || f.district, city: j.localidade || f.city, state: j.uf || f.state }));
    } catch { /* sem internet: preenche à mão */ }
    setCepLoading(false);
  };

  const persistPrefill = () => {
    if (!date) return;
    try {
      sessionStorage.setItem(EVENT_PREFILL_KEY, JSON.stringify({ eventType, guestCount: site.capacity || 0, interestDate: iso(date), eventTime: hour }));
    } catch { /* sem armazenamento */ }
  };
  const scheduleVisit = () => {
    persistPrefill();
    track("visita_aberta");
    navigate(tenantSlug ? `${publicPath(tenantSlug)}/agendar-visita${isPreview ? "?preview=1" : ""}` : "/agendar-visita");
  };
  const askWhatsApp = (text: string) => { if (whatsapp) { track("whatsapp", step); window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`, "_blank"); } };
  const reserveWhatsApp = () => {
    if (!date || !whatsapp) return;
    track("reservar", "whatsapp");
    const details = [
      `📅 ${longDate(date)}${days > 1 ? ` (${days} dias, até ${format(addDays(date, days - 1), "dd/MM")})` : ""}`,
      eventType ? `🎉 ${eventType}` : null,
      hour ? `🕐 ${hour}` : null,
      chosenAddons.length ? `➕ Adicionais: ${chosenAddons.map((a) => a.name).join(", ")}` : null,
      total != null ? `💰 Total: ${formatBRL(total)}${deposit ? ` (sinal de ${formatBRL(deposit)})` : ""}` : null,
    ].filter(Boolean);
    const msg = [`Olá! Quero reservar uma data no ${name}:`, "", ...details, "", `Meu nome: ${clientName.trim()}`, `WhatsApp: ${form.phone}`, "", "Pode me enviar o contrato e o pagamento do sinal?"].join("\n");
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
            date: iso(date), days, event_type: eventType, guests: 0, event_time: hour, addons,
            name: clientName.trim(), phone: form.phone, cpf: form.cpf, email: form.email.trim(),
            cep: form.cep, street: form.street, number: form.number, complement: form.complement, district: form.district, city: form.city, state: form.state,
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
      navigate(`${publicPath(tenantSlug)}/assinar/${json.slug}`, { replace: true });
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

  const hasBlocks = design.blocks.some((b) => b.on);
  const slide = reduce ? {} : { initial: { opacity: 0, x: 28 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -20 * dir }, transition: { type: "spring" as const, stiffness: 320, damping: 32 } };

  if (tenantSlug && !isPreview && tenantNotFound) return <PublicNotFound />;
  if (tenantSlug && !isPreview && (tenantLoading || !publicTenant || !fontReady)) return <SiteLoading look={readSiteLook(tenantSlug)} />;

  // Plano Grátis (Etapa S): o site de reservas fica fora do ar; mostra só o contato do espaço
  if (!isPreview && publicTenant && (settings as any).site_enabled === false) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center px-5" style={{ ...(vars as React.CSSProperties), background: "var(--sbg)" }}>
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] ring-1 ring-black/5">
          {logo
            ? <img src={logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover ring-1 ring-black/5" />
            : <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-extrabold text-white" style={{ background: "var(--sp)" }}>{name.slice(0, 1)}</span>}
          <h1 className="mt-4 text-[20px] font-extrabold leading-tight" style={{ color: "var(--sp)", fontFamily: "var(--sfont)" }}>{name}</h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-stone-500">As reservas pelo site estão pausadas no momento. Fale com o espaço para ver datas e valores.</p>
          {whatsapp && (
            <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent("Olá! Quero saber sobre datas disponíveis.")}`} target="_blank" rel="noreferrer"
               className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white" style={{ background: "#25D366" }}>
              <MessageCircle className="h-5 w-5" /> Chamar no WhatsApp
            </a>
          )}
          {address && <p className="mt-4 text-[12.5px] text-stone-400">{address}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ ...(vars as React.CSSProperties), background: "var(--sbg)" }}>
      {/* Topo com o botão fixo de Mensagem */}
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3 lg:max-w-6xl lg:px-8">
          {logo && <img src={logo} alt="" className="h-10 w-10 rounded-xl object-cover ring-1 ring-black/5" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold" style={{ color: "var(--sp)", fontFamily: "var(--sfont)" }}>{name}</p>
            <p className="truncate text-[10.5px] font-semibold uppercase tracking-[0.12em] text-stone-400">Reserve sua data</p>
          </div>
          {tenantSlug && <SiteChatButton onClick={() => setChatOpen(true)} />}
          {whatsapp && design.whatsapp_button && (
            <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(date ? `Olá! Estou vendo a data ${format(date, "dd/MM/yyyy")} no site e tenho uma dúvida.` : "Olá! Vi o site e tenho uma dúvida sobre o espaço.")}`}
               target="_blank" rel="noopener noreferrer" aria-label="Mensagem no WhatsApp"
               className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-bold shadow-sm sm:px-3.5"
               style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
              <MessageCircle className="h-4 w-4" /> <span className="hidden sm:inline">Mensagem</span>
            </a>
          )}
        </div>
      </header>
      {tenantSlug && (
        <SiteChat open={chatOpen} onClose={() => setChatOpen(false)} slug={tenantSlug} name={name} logo={logo} whatsapp={whatsapp}
                  onAgenda={() => go("data")} onVisit={scheduleVisit} />
      )}

      <main className={`mx-auto max-w-md px-4 pt-5 lg:max-w-6xl lg:px-8 lg:pt-8 ${step === "data" ? "pb-16" : "pb-32"}`}>
        <StepDashes current={idx} />

        <AnimatePresence mode="wait" initial={false}>
          {/* ── 1. DATA (primeiro quadro) ── */}
          {step === "data" && (
            <motion.div key="data" {...slide} className={hasBlocks ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10" : "lg:mx-auto lg:max-w-xl"}>
              <div className="space-y-3 lg:sticky lg:top-24">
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
                        : scarcity.weekendFree === 0 ? "Nenhuma no fim de semana — só dias de semana." : `${scarcity.weekendFree === 1 ? "1 delas é" : `${scarcity.weekendFree} delas são`} no fim de semana ou feriado.`}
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
                    const hol = holidayFor(site, d);
                    const pk = packageAt(site, d);
                    return (
                      <button key={iso(d)} type="button" disabled={!free || loadingDates} onClick={() => pickDate(d)}
                              aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}: ${free ? "livre" : taken ? "reservado" : "sem eventos"}${sp ? ` — ${sp.label || "data especial"}` : ""}${hol ? ` — feriado: ${hol}` : ""}${pk ? ` — pacote ${pk.pkg.name}` : ""}`}
                              title={hol || sp?.label || undefined}
                              className="relative flex aspect-square flex-col items-center justify-center rounded-xl text-[14px] font-bold transition active:scale-95"
                              style={
                                sel ? { background: "var(--sp)", color: "var(--sp-on)" }
                                  : free ? { background: "color-mix(in oklab, var(--sp) 9%, white)", color: "#1c1917", boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--sp) 22%, transparent)" }
                                  : taken ? { background: "rgba(220,38,38,.07)", color: "#dc2626" }
                                  : { color: "#d6d3d1" }}>
                        {d.getDate()}
                        {taken && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-red-500" />}
                        {sp && <Star className="absolute right-0.5 top-0.5 h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />}
                        {pk && !sel && <Gift className="absolute left-0.5 top-0.5 h-3 w-3" style={{ color: "var(--sp)" }} aria-hidden />}
                        {hol && !sp && !sel && <i className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full" style={{ background: "var(--sp)" }} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
                {loadingDates && <p className="mt-2 flex items-center justify-center gap-2 text-[12px] text-stone-400"><Loader2 className="h-3.5 w-3.5 animate-spin" />Conferindo a agenda…</p>}
                <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-stone-500">
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: "color-mix(in oklab, var(--sp) 35%, white)" }} />Disponível</span>
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-red-400" />Reservado</span>
                  <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--sp)" }} />Feriado</span>
                  {site.packages.length > 0 && <span className="flex items-center gap-1"><Gift className="h-3 w-3" style={{ color: "var(--sp)" }} />Pacote</span>}
                  {site.special_dates.length > 0 && <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />Data especial</span>}
                </div>
                {(() => {
                  const ym = format(cursor, "yyyy-MM");
                  const list = site.special_dates.filter((x) => x.date.startsWith(ym));
                  const hols = monthCells.filter((d): d is Date => !!d && !!holidayFor(site, d) && !list.some((x) => x.date === iso(d)));
                  const pkgs = site.packages.map((p) => packageAt(site, new Date(cursor.getFullYear(), Number(p.date.slice(5, 7)) - 1, Number(p.date.slice(8, 10)), 12))).filter((x): x is NonNullable<typeof x> => !!x && format(x.start, "yyyy-MM") === ym);
                  return list.length || hols.length || pkgs.length ? (
                    <ul className="mt-3 space-y-1 border-t border-black/[0.06] pt-3">
                      {list.map((x) => (
                        <li key={x.date} className="flex items-center gap-2 text-[12.5px] text-stone-600">
                          <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                          <b className="text-stone-800">{format(new Date(x.date + "T12:00:00"), "dd/MM")}</b>{x.label ? ` · ${x.label}` : ""}
                          <span className="ml-auto font-bold text-stone-800">{formatBRL(x.price)}</span>
                        </li>
                      ))}
                      {pkgs.map((x) => (
                        <li key={x.pkg.id} className="flex items-center gap-2 text-[12.5px] text-stone-600">
                          <Gift className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--sp)" }} />
                          <b className="text-stone-800">{format(x.start, "dd/MM")} a {format(x.end, "dd/MM")}</b> · Pacote {x.pkg.name}
                          {x.pkg.price > 0 && <span className="ml-auto font-bold text-stone-800">{formatBRL(x.pkg.price)}</span>}
                        </li>
                      ))}
                      {hols.map((d) => (
                        <li key={iso(d)} className="flex items-center gap-2 text-[12.5px] text-stone-600">
                          <i className="mx-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: "var(--sp)" }} />
                          <b className="text-stone-800">{format(d, "dd/MM")}</b> · {holidayFor(site, d)}
                          {isOpenDay(d) && priceForDate(site, d) != null && <span className="ml-auto font-bold text-stone-800">{formatBRL(priceForDate(site, d) as number)}</span>}
                        </li>
                      ))}
                    </ul>
                  ) : null;
                })()}
              </Panel>
              <p className="text-center text-[12px] text-stone-500">
                {eventDays.length < 7 ? `Eventos: ${formatEventDays(eventDays, "long")}. ` : ""}Agenda aberta até <b>{format(endOfMonth(maxMonth), "MMMM 'de' yyyy", { locale: ptBR })}</b>.
              </p>

              </div>

              {/* Blocos escolhidos pelo espaço (no computador, ao lado da agenda) */}
              {hasBlocks && (
                <div className="space-y-3 pt-5 lg:pt-0">
                  {design.blocks.filter((b) => b.on).map((b) => renderBlock(b.id))}
                </div>
              )}
            </motion.div>
          )}

          {/* ── 2. SEU EVENTO: horário, dias e adicionais ── */}
          {step === "evento" && date && (
            <motion.div key="evento" {...slide} className="lg:mx-auto lg:max-w-xl">
              <StepHeading title="Sobre o seu evento" subtitle={longDate(date)} />
              {site.event_hours.length > 0 && (
                <Panel className="mb-3">
                  <p className="mb-3 flex items-center gap-2 text-[14px] font-bold text-stone-800"><Clock className="h-4 w-4" style={{ color: "var(--sp)" }} /> Horário{site.duration_hours ? ` (${site.duration_hours} horas de evento)` : ""}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {site.event_hours.map((h) => (
                      <motion.button key={h} type="button" whileTap={{ scale: 0.97 }} onClick={() => setHour(h)} aria-pressed={hour === h}
                                     className="relative h-14 rounded-2xl border text-[15px] font-bold"
                                     style={hour === h ? { borderColor: "transparent", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524" }}>
                        {hour === h && <motion.span layoutId="faixa-escolhida" className="absolute inset-0 rounded-2xl" style={{ background: "var(--sp)" }} transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                        <span className="relative z-10">{h}</span>
                      </motion.button>
                    ))}
                  </div>
                </Panel>
              )}
              {activePkg && (
                <div className="mb-3 flex items-start gap-3 border p-4" style={{ borderRadius: "var(--sr)", borderColor: "color-mix(in oklab, var(--sp) 35%, transparent)", background: "color-mix(in oklab, var(--sp) 8%, white)" }}>
                  <Gift className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--sp)" }} />
                  <div>
                    <p className="font-bold text-stone-900">Pacote {activePkg.pkg.name}</p>
                    <p className="mt-0.5 text-[13.5px] text-stone-600">{format(activePkg.start, "dd/MM")} a {format(activePkg.end, "dd/MM")} juntos, numa reserva só{activePkg.pkg.price > 0 ? ` · ${formatBRL(activePkg.pkg.price)}` : ""}</p>
                  </div>
                </div>
              )}
              {site.max_days > 1 && !activePkg && (
                <Panel className="mb-3">
                  <p className="mb-3 flex items-center gap-2 text-[14px] font-bold text-stone-800"><CalendarHeart className="h-4 w-4" style={{ color: "var(--sp)" }} /> Quantos dias de locação?</p>
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: site.max_days }, (_, i) => i + 1).map((n) => {
                      const ok = n <= maxDaysHere;
                      return (
                        <motion.button key={n} type="button" whileTap={ok ? { scale: 0.97 } : undefined} disabled={!ok} onClick={() => setDays(n)} aria-pressed={days === n}
                                       className="relative h-14 rounded-2xl border text-[15px] font-bold disabled:opacity-35"
                                       style={days === n ? { borderColor: "transparent", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.1)", color: "#292524" }}>
                          {days === n && <motion.span layoutId="dias-escolhidos" className="absolute inset-0 rounded-2xl" style={{ background: "var(--sp)" }} transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                          <span className="relative z-10">{n} {n === 1 ? "dia" : "dias"}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[12.5px] text-stone-500">
                    {days > 1 ? `De ${format(date, "dd/MM")} a ${format(addDays(date, days - 1), "dd/MM")}.` : "Só o dia escolhido."}
                    {maxDaysHere < site.max_days ? ` O dia ${format(addDays(date, maxDaysHere), "dd/MM")} já está ocupado.` : ""}
                  </p>
                </Panel>
              )}
              {site.addons.length > 0 && (
                <>
                  <p className="mb-2.5 px-1 text-[13px] font-semibold text-stone-500">Adicionais (opcionais)</p>
                  <div className="space-y-2.5">
                    {site.addons.map((a) => {
                      const on = addons.includes(a.id);
                      return (
                        <motion.button key={a.id} type="button" whileTap={{ scale: 0.98 }} onClick={() => setAddons((x) => (on ? x.filter((i) => i !== a.id) : [...x, a.id]))} aria-pressed={on}
                                       className="flex w-full items-center gap-4 border p-4 text-left transition-colors"
                                       style={{ borderRadius: "var(--sr)", ...(on ? { borderColor: "var(--sp)", background: "color-mix(in oklab, var(--sp) 8%, white)" } : { borderColor: "rgba(0,0,0,.07)", background: "#fff" }) }}>
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl transition-colors" style={on ? { background: "var(--sp)", color: "var(--sp-on)" } : { background: "color-mix(in oklab, var(--sp) 12%, white)", color: "var(--sp)" }}><Gift className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold text-stone-900">{a.name} <span className="font-semibold tabular-nums" style={{ color: "var(--sp)" }}>+ {formatBRL(a.price)}</span></span>
                            {a.desc && <span className="block text-[13px] text-stone-500">{a.desc}</span>}
                          </span>
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors" style={on ? { borderColor: "var(--sp)", background: "var(--sp)", color: "var(--sp-on)" } : { borderColor: "rgba(0,0,0,.15)" }}>
                            <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check className="h-4 w-4" strokeWidth={3} /></motion.span>}</AnimatePresence>
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* ── 3. O ESPAÇO ── */}
          {step === "espaco" && date && (
            <motion.div key="espaco" {...slide} className="lg:mx-auto lg:max-w-xl">
              <StepHeading title="Conheça o espaço" subtitle={`${weekday}, ${rangeLabel}${hour ? ` · ${hour}` : ""}`} />
              {(() => {
                const trust = [
                  site.capacity ? { icon: Users, value: String(site.capacity), label: "máx. de convidados" } : null,
                  site.duration_hours ? { icon: Clock, value: `${site.duration_hours}h`, label: "de evento" } : null,
                  gallery.length ? { icon: Images, value: String(gallery.length), label: gallery.length === 1 ? "foto do espaço" : "fotos do espaço" } : null,
                  { icon: CalendarHeart, value: "1", label: "evento por dia" },
                ].filter(Boolean).slice(0, 3) as { icon: typeof Users; value: string; label: string }[];
                return (
                  <div className="mb-3 grid overflow-hidden border bg-white shadow-sm" style={{ borderRadius: "var(--sr)", borderColor: "rgba(0,0,0,.06)", gridTemplateColumns: `repeat(${trust.length}, minmax(0, 1fr))` }}>
                    {trust.map((t, i) => (
                      <div key={t.label} className={`px-2 py-4 text-center ${i > 0 ? "border-l border-black/[0.06]" : ""}`}>
                        <t.icon className="mx-auto h-5 w-5" style={{ color: "var(--sp)" }} />
                        <p className="mt-1.5 text-[22px] font-extrabold leading-none tabular-nums text-stone-900" style={{ fontFamily: "var(--sfont)" }}>{t.value}</p>
                        <p className="mt-1 text-[11.5px] text-stone-500">{t.label}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
              {gallery.length > 0 && <div className="mb-3"><PublicGallery items={gallery} name={name} color={vars["--sp"]} /></div>}
              {site.amenities.length > 0 && (
                <Panel className="mb-3">
                  <p className="mb-3 flex items-center gap-2 text-[19px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}><Sparkles className="h-[18px] w-[18px]" style={{ color: "var(--sp)" }} /> O que está incluso</p>
                  <div className="grid grid-cols-2 gap-2">
                    {site.amenities.slice(0, 6).map((h) => (
                      <div key={h} className="flex items-center gap-2.5 rounded-2xl bg-black/[0.035] px-3 py-2.5 text-[13px] font-medium text-stone-800">
                        <Check className="h-4 w-4 shrink-0" style={{ color: "var(--sp)" }} /><span className="leading-tight">{h}</span>
                      </div>
                    ))}
                  </div>
                  {(site.amenities.length > 6 || site.event_hours.length > 0) && (
                    <button type="button" onClick={() => { setIncludesOpen(true); track("galeria", "incluso"); }} className="mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-black/10 text-[14px] font-semibold text-stone-800">
                      Ver {site.amenities.length > 6 ? `os ${site.amenities.length} itens inclusos` : "tudo o que está incluso"}{site.event_hours.length ? " e os horários" : ""} <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </Panel>
              )}
              <div className="mb-3 flex items-start gap-3 border p-4" style={{ borderRadius: "var(--sr)", borderColor: "color-mix(in oklab, var(--sp) 30%, transparent)", background: "color-mix(in oklab, var(--sp) 6%, white)" }}>
                <CalendarHeart className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--sp)" }} />
                <div className="text-[13.5px]"><p className="font-bold text-stone-900">Um evento por dia</p><p className="text-stone-500">No seu dia, o espaço inteiro é só seu e dos seus convidados.</p></div>
              </div>
              {address && (
                <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={() => { setMapOpen(true); track("galeria", "mapa"); }} className="mb-3 flex w-full items-center gap-3.5 border bg-white p-4 text-left shadow-sm" style={{ borderRadius: "var(--sr)", borderColor: "rgba(0,0,0,.07)" }}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: "color-mix(in oklab, var(--sp) 12%, white)", color: "var(--sp)" }}><MapPin className="h-[22px] w-[22px]" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-bold text-stone-900">Onde fica</span><span className="block truncate text-[13px] text-stone-500">{address} · toque para ver no mapa</span></span>
                  <ChevronRight className="h-5 w-5 text-stone-400" />
                </motion.button>
              )}
            </motion.div>
          )}

          {/* ── 4. VALOR ── */}
          {step === "valor" && date && (
            <motion.div key="valor" {...slide} className="lg:mx-auto lg:max-w-xl">
              <StepHeading title="O valor da sua data" subtitle={`${weekday}, ${rangeLabel}${days === 1 ? ` de ${format(date, "yyyy")}` : ""}`} />
              {total != null ? (
                <div className="relative overflow-hidden px-5 pb-5 pt-6 text-center shadow-lg" style={{ borderRadius: "calc(var(--sr) + 6px)", background: "linear-gradient(145deg, var(--sp), color-mix(in oklab, var(--sp) 72%, black))", color: "var(--sp-on)" }}>
                  <PartyPopper className="absolute -left-3 -top-3 h-24 w-24 opacity-[0.12]" />
                  <p className="relative text-[13px] font-semibold opacity-80">{[days > 1 ? `${days} dias` : weekday, hour || null, site.capacity ? `até ${site.capacity} pessoas` : null].filter(Boolean).join(" · ")}</p>
                  <motion.p initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.1 }}
                            className="relative my-1 text-[48px] font-extrabold leading-none tabular-nums" style={{ fontFamily: "var(--sfont)" }}>
                    {formatBRL(total)}
                  </motion.p>
                  {deposit != null && (
                    <div className="relative mx-auto mt-3 inline-flex items-stretch gap-4 rounded-2xl px-4 py-2.5" style={{ background: "rgba(0,0,0,.14)" }}>
                      <div><p className="text-[11px] font-semibold opacity-75">Sinal ({depPct}%)</p><p className="text-[17px] font-bold tabular-nums">{formatBRL(deposit)}</p></div>
                      <div className="w-px bg-white/25" />
                      <div><p className="text-[11px] font-semibold opacity-75">Restante</p><p className="text-[17px] font-bold tabular-nums">{formatBRL(total - deposit)}</p></div>
                    </div>
                  )}
                  <p className="relative mt-3 text-[12px] opacity-80">
                    {!activePkg && dayPrices.some((x) => x.special || x.holiday) ? `${dayPrices.filter((x) => x.special || x.holiday).map((x) => x.special?.label || x.holiday || "Data especial").join(", ")} · ` : ""}
                    {activePkg ? `Pacote ${activePkg.pkg.name} (${format(activePkg.start, "dd/MM")} a ${format(activePkg.end, "dd/MM")})${addonsTotal > 0 ? ` + adicionais ${formatBRL(addonsTotal)}` : ""} · ` : ""}
                    {activePkg ? "" : addonsTotal > 0 || days > 1 ? `Locação ${formatBRL(basePrice as number)}${addonsTotal > 0 ? ` + adicionais ${formatBRL(addonsTotal)}` : ""}` : "Valor da diária do espaço."}
                  </p>
                </div>
              ) : (
                <Panel><p className="text-center text-[15px] text-stone-700">O valor dessa data é combinado direto com o espaço.</p></Panel>
              )}
              <p className="mb-2.5 mt-6 px-1 text-[13px] font-semibold text-stone-500">Como podemos te ajudar?</p>
              <div className="space-y-2.5">
                {total != null && (
                  <ActionCard icon={CalendarHeart} highlight title="Reservar esta data"
                              text={canReserveOnline ? "Garanta o dia agora: seus dados, as regras e o contrato para assinar." : "Envie o pedido e o espaço confirma com você pelo WhatsApp."}
                              onClick={() => go("dados")} />
                )}
                {total == null && whatsapp && <ActionCard icon={MessageCircle} highlight title="Pedir o valor no WhatsApp" text="O espaço responde com o valor dessa data." onClick={() => askWhatsApp(`Olá! Quero saber o valor do dia ${format(date, "dd/MM/yyyy")} no ${name}.`)} />}
                <ActionCard icon={Sparkles} title="Agendar uma visita" text="Conheça o espaço pessoalmente antes de fechar." onClick={scheduleVisit} />
                {address && <ActionCard icon={MapPin} title="Ver onde fica" text={address} onClick={() => setMapOpen(true)} />}
              </div>
            </motion.div>
          )}

          {/* ── 5. SEUS DADOS ── */}
          {step === "dados" && date && (
            <motion.div key="dados" {...slide} className="lg:mx-auto lg:max-w-xl">
              <StepHeading title="Seus dados" subtitle={canReserveOnline ? "Eles vão direto para o contrato. O endereço se completa sozinho pelo CEP." : "Para o espaço falar com você e confirmar a reserva."} />
              <Panel className="space-y-3">
                <Field label="Nome completo"><input value={clientName} onChange={(e) => setClientName(e.target.value)} autoComplete="name" placeholder="Nome e sobrenome" className={inputCls} /></Field>
                <div className={canReserveOnline ? "grid grid-cols-1 gap-3 min-[380px]:grid-cols-2" : ""}>
                  {canReserveOnline && <Field label="CPF"><input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: maskCpf(e.target.value) })} inputMode="numeric" placeholder="000.000.000-00" className={inputCls} /></Field>}
                  <Field label="WhatsApp"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} inputMode="tel" autoComplete="tel" placeholder="(11) 90000-0000" className={inputCls} /></Field>
                </div>
                {canReserveOnline && <Field label="E-mail (opcional)"><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} inputMode="email" autoComplete="email" placeholder="voce@email.com" className={inputCls} /></Field>}
                {site.event_types.length > 0 && (
                  <Field label="Tipo de evento (opcional)">
                    <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={inputCls}>
                      <option value="">Escolha…</option>
                      {site.event_types.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                )}
                {canReserveOnline && (
                  <>
                    <div className="grid grid-cols-[1fr_1.4fr] gap-3">
                      <Field label="CEP"><div className="relative"><input value={form.cep} onChange={(e) => onCep(e.target.value)} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" className={inputCls} />{cepLoading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-stone-400" />}</div></Field>
                      <Field label="Bairro"><input value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className={inputCls} /></Field>
                    </div>
                    <div className="grid grid-cols-[1fr_96px] gap-3">
                      <Field label="Rua"><input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} autoComplete="address-line1" className={inputCls} /></Field>
                      <Field label="Número"><input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} inputMode="numeric" className={inputCls} /></Field>
                    </div>
                    <Field label="Complemento"><input value={form.complement} onChange={(e) => setForm({ ...form, complement: e.target.value })} placeholder="Opcional" className={inputCls} /></Field>
                    <div className="grid grid-cols-[1fr_80px] gap-3">
                      <Field label="Cidade"><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inputCls} /></Field>
                      <Field label="UF"><input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase().slice(0, 2) })} className={inputCls} /></Field>
                    </div>
                  </>
                )}
              </Panel>
            </motion.div>
          )}

          {/* ── 6. REVISÃO ── */}
          {step === "revisao" && date && (
            <motion.div key="revisao" {...slide} className="lg:mx-auto lg:max-w-xl">
              <StepHeading title="Confira e reserve" subtitle={canReserveOnline ? "Está tudo certo? No próximo passo você lê as regras e assina." : "Está tudo certo? Enviamos o pedido pelo WhatsApp do espaço."} />
              <Panel className="mb-3">
                <div className="flex items-center gap-4">
                  <div className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-[20px] text-center" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>
                    <div className="leading-none">
                      <p className="text-[28px] font-extrabold" style={{ fontFamily: "var(--sfont)" }}>{format(date, "dd")}</p>
                      <p className="mt-1 text-[11px] font-bold">{format(date, "MMM yyyy", { locale: ptBR }).replace(".", "")}</p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold text-stone-900">{weekday}{days > 1 ? ` + ${days - 1} ${days === 2 ? "dia" : "dias"}` : ""}</p>
                    {hour && <p className="text-[14px] text-stone-500">{hour}</p>}
                    <p className="text-[13px] text-stone-500">{[eventType || null, site.capacity ? `até ${site.capacity} convidados` : null].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                {total != null && (
                  <>
                    <div className="my-4 h-px bg-black/[0.06]" />
                    <div className="space-y-2">
                      {activePkg && activePkg.pkg.price > 0 ? <DataRow label={`Pacote ${activePkg.pkg.name} (${days} dias)`} value={formatBRL(activePkg.pkg.price)} />
                        : dayPrices.length > 1 || dayPrices.some((x) => x.special || x.holiday)
                        ? dayPrices.map(({ d, price, special, holiday }) => <DataRow key={iso(d)} label={`${cap(format(d, "EEE dd/MM", { locale: ptBR }).replace(".", ""))}${special ? ` · ${special.label || "Data especial"}` : holiday ? ` · ${holiday}` : ""}`} value={formatBRL(price as number)} />)
                        : <DataRow label="Locação (1 dia)" value={formatBRL(basePrice as number)} />}
                      {chosenAddons.map((a) => <DataRow key={a.id} label={a.name} value={formatBRL(a.price)} />)}
                      <div className="!my-3 h-px bg-black/[0.06]" />
                      <DataRow label="Total" value={formatBRL(total)} strong />
                      {deposit != null && <DataRow label={`Sinal para confirmar (${depPct}%)`} value={formatBRL(deposit)} accent />}
                      {deposit != null && <DataRow label="Restante" value={formatBRL(total - deposit)} />}
                    </div>
                  </>
                )}
              </Panel>
              <Panel className="mb-3">
                <div className="mb-3 flex items-center gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[14px] font-bold" style={{ background: "color-mix(in oklab, var(--sp) 14%, white)", color: "var(--sp)" }}>
                    {clientName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
                  </div>
                  <div className="min-w-0"><p className="text-[12px] font-semibold text-stone-500">{canReserveOnline ? "Locatário(a)" : "Seu nome"}</p><p className="truncate font-bold text-stone-900">{clientName}</p></div>
                  <button type="button" onClick={() => go("dados")} className="ml-auto min-h-[40px] px-2 text-[13px] font-bold" style={{ color: "var(--sp)" }}>Editar</button>
                </div>
                <div className="space-y-1.5">
                  {canReserveOnline && <DataRow label="CPF" value={form.cpf} />}
                  <DataRow label="WhatsApp" value={form.phone} />
                  {form.email && <DataRow label="E-mail" value={<span className="break-all">{form.email}</span>} />}
                  {form.street && <DataRow label="Endereço" value={`${form.street}${form.number ? `, ${form.number}` : ""}${form.district ? ` · ${form.district}` : ""}`} />}
                </div>
              </Panel>
              {canReserveOnline ? (
                <Panel>
                  <p className="mb-3 text-[18px] font-extrabold text-stone-900" style={{ fontFamily: "var(--sfont)" }}>Como fica daqui para frente</p>
                  <ol className="relative space-y-4 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-black/10">
                    {[
                      ["Leia as regras e assine", "Você confere o contrato e assina com o dedo, pelo celular."],
                      ["Pague o sinal", deposit != null ? `${formatBRL(deposit)} pelo Pix (ou como o espaço aceitar).` : "Pelo Pix ou como o espaço aceitar."],
                      ["Data garantida", "Com o sinal confirmado, o dia é seu."],
                    ].map(([t, d], i) => (
                      <li key={t} className="relative flex gap-3">
                        <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: "var(--sp)", color: "var(--sp-on)" }}>{i + 1}</span>
                        <div className="pt-0.5"><p className="text-[14.5px] font-bold text-stone-900">{t}</p><p className="text-[13px] text-stone-500">{d}</p></div>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-4 flex items-start gap-2 rounded-2xl bg-black/[0.035] px-3.5 py-2.5 text-[12.5px] text-stone-600">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--sp)" }} />
                    <span>A data fica separada para você por <b className="text-stone-900">{holdHours} {holdHours === 1 ? "hora" : "horas"}</b> enquanto você assina e paga o sinal. Depois disso, volta a ficar livre.</span>
                  </p>
                </Panel>
              ) : null}
              <AnimatePresence>
                {reserveError && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert"
                            className="mt-3 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{reserveError}</span>
                    {busy.has(iso(date)) && <button type="button" onClick={() => { setDate(null); setReserveError(null); go("data"); }} className="shrink-0 underline">Escolher outra</button>}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        <SiteFooter name={name} privacyHref={tenantSlug ? `${publicPath(tenantSlug)}/privacidade` : null} hideBranding={!!settings.hide_branding} />
      </main>

      {/* Barra inferior fixa: voltar · resumo · continuar */}
      <AnimatePresence>
        {step !== "data" && date && (
          <motion.div key="bar" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
            <div className="mx-auto flex max-w-md items-center gap-2 rounded-full border border-black/[0.06] bg-white/90 p-2 lg:max-w-xl shadow-[0_12px_40px_-12px_rgba(0,0,0,.35)] backdrop-blur-xl">
              <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={back} aria-label="Voltar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-black/[0.05]"><ArrowLeft className="h-5 w-5" /></motion.button>
              <div className="min-w-0 flex-1 px-1">
                <p className="truncate text-[11.5px] font-semibold text-stone-500">
                  {(step === "valor" || step === "revisao") && deposit != null ? `Sinal (${depPct}%)` : cap(format(date, "EEE, d 'de' MMM", { locale: ptBR }).replace(/\./g, ""))}{days > 1 && step !== "valor" && step !== "revisao" ? ` · ${days} dias` : ""}
                </p>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.p key={String((step === "valor" || step === "revisao") && deposit != null ? deposit : total)} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}
                            className="truncate text-[16px] font-bold tabular-nums text-stone-900">
                    {total == null ? "Valor a combinar" : formatBRL((step === "valor" || step === "revisao") && deposit != null ? deposit : total)}
                  </motion.p>
                </AnimatePresence>
              </div>
              {(() => {
                const btn = (label: ReactNode, onClick: () => void, disabled = false) => (
                  <motion.button type="button" whileTap={disabled ? undefined : { scale: 0.96 }} onClick={onClick} disabled={disabled}
                                 className="flex h-12 shrink-0 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold disabled:opacity-45"
                                 style={{ background: "var(--sp)", color: "var(--sp-on)" }}>{label}</motion.button>
                );
                if (step === "evento") return btn(<>Continuar <ArrowRight className="h-4 w-4" /></>, () => go("espaco"), site.event_hours.length > 0 && !hour);
                if (step === "espaco") return btn(<>Ver o valor <ArrowRight className="h-4 w-4" /></>, () => go("valor"));
                if (step === "valor") return total != null ? btn(<>Reservar <ArrowRight className="h-4 w-4" /></>, () => go("dados")) : whatsapp ? btn(<><MessageCircle className="h-4 w-4" /> Chamar</>, () => askWhatsApp(`Olá! Quero saber o valor do dia ${format(date, "dd/MM/yyyy")} no ${name}.`)) : null;
                if (step === "dados") return btn(<>Continuar <ArrowRight className="h-4 w-4" /></>, () => { if (dataMissing) { setReserveError(null); alertField(dataMissing); return; } go("revisao"); });
                if (step === "revisao") return canReserveOnline
                  ? btn(reserving ? <><Loader2 className="h-4 w-4 animate-spin" /> Guardando…</> : <><ShieldCheck className="h-4 w-4" /> Ir para o contrato</>, reserveOnline, reserving)
                  : whatsapp ? btn(<><MessageCircle className="h-4 w-4" /> Enviar pedido</>, reserveWhatsApp) : null;
                return null;
              })()}
            </div>
            <AnimatePresence>
              {fieldMsg && (
                <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert"
                          className="mx-auto mt-2 max-w-md rounded-full bg-stone-900 px-4 py-2 text-center text-[13px] font-semibold text-white">{fieldMsg}</motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet open={mapOpen} onClose={() => setMapOpen(false)} title="Onde fica" subtitle={address}>
        {mapOpen && address && (
          <>
            <div className="relative h-[280px] overflow-hidden rounded-2xl bg-black/5">
              <iframe title={`Mapa — ${name}`} src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`} className="absolute inset-0 h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-full text-[14px] font-bold" style={{ background: "var(--sp)", color: "var(--sp-on)" }}><MapPin className="h-4 w-4" /> Google Maps</a>
              <a href={`https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-black/10 text-[14px] font-bold text-stone-800"><Navigation className="h-4 w-4" /> Waze</a>
            </div>
          </>
        )}
      </Sheet>
      <Sheet open={includesOpen} onClose={() => setIncludesOpen(false)} title="O que está incluso" subtitle={site.capacity ? `Para até ${site.capacity} convidados` : undefined}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {site.amenities.map((h) => <li key={h} className="flex items-center gap-2.5 rounded-2xl bg-black/[0.035] px-3 py-2.5 text-[14px] text-stone-800"><Check className="h-4 w-4 shrink-0" style={{ color: "var(--sp)" }} />{h}</li>)}
        </ul>
        {site.event_hours.length > 0 && (
          <>
            <p className="mb-2 mt-4 flex items-center gap-2 text-[14px] font-bold text-stone-800"><Clock className="h-4 w-4" style={{ color: "var(--sp)" }} /> Horários</p>
            <div className="flex flex-wrap gap-2">{site.event_hours.map((h) => <span key={h} className="rounded-full border border-black/10 px-3 py-1.5 text-[13px] font-semibold text-stone-700">{h}</span>)}</div>
          </>
        )}
      </Sheet>
    </div>
  );
}
