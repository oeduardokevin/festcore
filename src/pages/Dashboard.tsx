import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, format, startOfMonth, subMonths, addMonths, endOfMonth, eachDayOfInterval, getDaysInMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, BookOpen, CalendarClock, CalendarDays, ChevronRight, DollarSign, FileSignature,
  FileText, MessageCircle, Plus, Shield, Sparkles, Users, Zap, PartyPopper, Wallet, Clock,
} from "lucide-react";
import { getContracts, getClients, getActivePayments, getManualEntries, getExpenses } from "@/data/store";
import { getVisits } from "@/data/visitStore";
import type { Contract } from "@/types";
import { parseLocalDate } from "@/lib/dateUtils";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/hooks/useAuth";
import { GettingStarted } from "@/components/onboarding/GettingStarted";
import { normalizePublicSite } from "@/lib/publicSite";
import { AskBar } from "@/components/advisor/AskOverlay";
import { CumulativeChart, Donut, HideValuesButton, Money, MonthBars, Shortcut, Tile, useValuesHidden, brl } from "@/components/kit/finora";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const inMonth = (dateStr: string, ref: Date) => dateStr?.slice(0, 7) === format(ref, "yyyy-MM");

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

type Row = Contract & { clientName: string };
type Attention = { id: string; title: string; body: string; tone: "danger" | "warning" | "info"; to: string };

export default function Dashboard() {
  const navigate = useNavigate();
  const { isTrialing, trialDaysLeft, tenant, isPlatformAdmin, canScreen, memberRole } = useTenant();
  const isManager = isPlatformAdmin || memberRole === 'owner' || memberRole === 'admin';
  const { user } = useAuth();
  const hidden = useValuesHidden();
  const go = useCallback((path: string) => {
    const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
    navigate(slug ? `/${slug}${path}` : path);
  }, [navigate, tenant?.slug]);
  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] || user?.email?.split("@")[0] || "";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    contracts: Row[]; payments: { date: string; amount: number }[]; manual: { date: string; amount: number }[];
    expenses: { date: string; amount: number }[]; visits: any[];
  }>({ contracts: [], payments: [], manual: [], expenses: [], visits: [] });

  // WhatsApp → visita (contatos do dia, registrados à mão)
  const [waDate, setWaDate] = useState(() => iso(new Date()));
  const [waCount, setWaCount] = useState("");
  const [waSaved, setWaSaved] = useState(0);
  const [waSaving, setWaSaving] = useState(false);
  // Funcionários do mês
  const [emp, setEmp] = useState({ due: 0, paid: 0, count: 0 });

  const load = useCallback(async () => {
    if (!tenant?.id) { setLoading(false); return; }
    try {
      // Cada fonte carrega sozinha: se uma falhar, o resto do Início continua aparecendo
      const pick = <T,>(r: PromiseSettledResult<T>, fallback: T): T => {
        if (r.status === "fulfilled") return r.value;
        console.error("[Dashboard]", r.reason);
        return fallback;
      };
      const res = await Promise.allSettled([getContracts(), getClients(), getActivePayments(), getManualEntries(), getExpenses(), getVisits()]);
      const contracts = pick(res[0], [] as Awaited<ReturnType<typeof getContracts>>);
      const clients = pick(res[1], [] as Awaited<ReturnType<typeof getClients>>);
      const payments = pick(res[2], [] as any[]);
      const manual = pick(res[3], [] as any[]);
      const expenses = pick(res[4], [] as any[]);
      const visits = pick(res[5], [] as any[]);
      const names = Object.fromEntries(clients.map((c) => [c.id, c.name]));
      setData({
        contracts: contracts.filter((c) => c.status !== "cancelled").map((c) => ({ ...c, clientName: names[c.clientId] || "—" })),
        payments: payments.map((p: any) => ({ date: p.date, amount: Number(p.amount) || 0 })),
        manual: manual.map((m: any) => ({ date: m.date, amount: Number(m.amount) || 0 })),
        expenses: expenses.map((e: any) => ({ date: e.date, amount: Number(e.amount) || 0 })),
        visits,
      });
    } catch (err) {
      console.error("[Dashboard]", err);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!tenant?.id) return;
    (supabase.from("daily_whatsapp_contacts" as any) as any).select("contact_count").eq("tenant_id", tenant.id).eq("contact_date", waDate).maybeSingle()
      .then(({ data: d }: any) => { setWaSaved(d?.contact_count || 0); setWaCount(d?.contact_count ? String(d.contact_count) : ""); });
  }, [tenant?.id, waDate]);

  useEffect(() => {
    if (!tenant?.id) return;
    const from = startOfMonth(new Date()), to = endOfMonth(new Date());
    Promise.all([
      (supabase.from("employees" as any) as any).select("*").eq("tenant_id", tenant.id).eq("is_active", true),
      (supabase.from("employee_payments" as any) as any).select("*").eq("tenant_id", tenant.id),
    ]).then(([{ data: es }, { data: ps }]: any) => {
      const closed = data.contracts.filter((c) => { const d = new Date(c.createdAt); return d >= from && d <= to; }).length;
      let due = 0, paid = 0;
      for (const e of es || []) {
        if (e.payment_type === "por_contrato") due += closed * Number(e.payment_value);
        else if (e.payment_type === "fixo_mensal") due += Number(e.payment_value);
        paid += (ps || []).filter((p: any) => p.employee_id === e.id && new Date(p.date) >= from && new Date(p.date) <= to).reduce((s: number, p: any) => s + Number(p.amount), 0);
      }
      setEmp({ due, paid, count: (es || []).length });
    });
  }, [tenant?.id, data.contracts]);

  // ── Números do mês ──
  const m = useMemo(() => {
    const now = new Date();
    const prev = subMonths(now, 1);
    const entries = [...data.payments, ...data.manual];
    const sumIn = (ref: Date, untilDay?: number) => entries.filter((e) => inMonth(e.date, ref) && (!untilDay || Number(e.date.slice(8, 10)) <= untilDay)).reduce((s, e) => s + e.amount, 0);
    const received = sumIn(now);
    const prevSameDay = sumIn(prev, now.getDate());
    const spent = data.expenses.filter((e) => inMonth(e.date, now)).reduce((s, e) => s + e.amount, 0);
    const curve = (ref: Date, days: number) => {
      const out: number[] = []; let acc = 0;
      for (let d = 1; d <= days; d++) {
        acc += entries.filter((e) => inMonth(e.date, ref) && Number(e.date.slice(8, 10)) === d).reduce((s, e) => s + e.amount, 0);
        out.push(acc);
      }
      return out;
    };
    const receivable = data.contracts.filter((c) => c.paymentStatus !== "paid_full").reduce((s, c) => s + Math.max(0, Number(c.remainingValue) || 0), 0);
    const future = data.contracts.filter((c) => parseLocalDate(c.eventDate) >= new Date(new Date().toDateString()))
      .sort((a, b) => parseLocalDate(a.eventDate).getTime() - parseLocalDate(b.eventDate).getTime());

    // Ocupação: festas no mês ÷ dias de festa do mês (dias configurados no site)
    const days = normalizePublicSite((tenant as any)?.settings).event_days;
    const eventDays = eachDayOfInterval({ start: startOfMonth(now), end: endOfMonth(now) }).filter((d) => days.includes(d.getDay())).length;
    const booked = new Set(data.contracts.filter((c) => inMonth(c.eventDate, now)).map((c) => c.eventDate)).size;
    const occupancy = eventDays ? Math.round((booked / eventDays) * 100) : 0;

    // 6 meses de entradas + 3 meses previstos (o que falta receber das festas de cada mês)
    const bars = [
      ...Array.from({ length: 6 }, (_, i) => { const d = subMonths(now, 5 - i); return { key: format(d, "yyyy-MM"), label: format(d, "MMM", { locale: ptBR }).replace(".", ""), value: sumIn(d) }; }),
      ...Array.from({ length: 3 }, (_, i) => {
        const d = addMonths(now, i + 1);
        const v = data.contracts.filter((c) => inMonth(c.eventDate, d) && c.paymentStatus !== "paid_full").reduce((s, c) => s + Math.max(0, Number(c.remainingValue) || 0), 0);
        return { key: format(d, "yyyy-MM"), label: format(d, "MMM", { locale: ptBR }).replace(".", ""), value: v, forecast: true };
      }),
    ];

    // O que precisa de atenção
    const today = iso(now);
    const attention: Attention[] = [];
    for (const c of data.contracts) {
      if (c.status === "awaiting_signature" || c.status === "awaiting_documents")
        attention.push({ id: `s-${c.id}`, title: `Contrato de ${c.clientName} sem assinatura`, body: `Festa em ${format(parseLocalDate(c.eventDate), "dd/MM")}`, tone: "warning", to: "/contracts" });
      if (c.paymentChoice === "pagar_depois" && c.paymentStatus !== "paid_full" && c.paymentDueDate && c.paymentDueDate <= today)
        attention.push({ id: `p-${c.id}`, title: `Pagamento de ${c.clientName} venceu`, body: `Combinado para ${format(parseLocalDate(c.paymentDueDate), "dd/MM")}`, tone: "danger", to: "/contracts" });
      const ev = parseLocalDate(c.eventDate);
      if (c.paymentStatus !== "paid_full" && ev >= new Date(now.toDateString()) && ev <= addDays(now, 7))
        attention.push({ id: `u-${c.id}`, title: `Festa de ${c.clientName} em ${format(ev, "dd/MM")} ainda não está quitada`, body: `Falta ${hidden ? "R$ •••" : brl(Number(c.remainingValue) || 0)}`, tone: "danger", to: "/financial" });
    }
    const visitsWeek = data.visits.filter((v) => v.visitDate >= today && v.visitDate <= iso(addDays(now, 7)) && !/cancel/i.test(v.status));
    const confirmedVisits = data.visits.filter((v) => v.status === "Confirmada" || v.status === "Convertida em contrato");
    const visitIds = new Set(data.contracts.filter((c) => c.visitId).map((c) => c.visitId));
    const converted = confirmedVisits.filter((v) => visitIds.has(v.id) || v.status === "Convertida em contrato").length;
    const visitsToday = data.visits.filter((v) => (v.createdAt || "").slice(0, 10) === waDate).length;

    return {
      received, prevSameDay, spent, receivable, future, occupancy, booked, eventDays, bars, attention, visitsWeek,
      conversion: confirmedVisits.length ? Math.round((converted / confirmedVisits.length) * 100) : null, converted, confirmedVisits: confirmedVisits.length,
      curveNow: curve(now, now.getDate()), curvePrev: curve(prev, getDaysInMonth(prev)), visitsToday,
      ticket: data.contracts.length ? data.contracts.reduce((s, c) => s + (Number(c.totalValue) || 0), 0) / data.contracts.length : 0,
      awaitingSignature: data.contracts.filter((c) => c.status === "awaiting_signature" || c.status === "awaiting_documents").length,
    };
  }, [data, tenant, hidden, waDate]);

  const delta = m.prevSameDay > 0 ? ((m.received - m.prevSameDay) / m.prevSameDay) * 100 : null;

  const saveWa = async () => {
    if (!tenant?.id || !waCount) { toast.error("Preencha a quantidade"); return; }
    setWaSaving(true);
    try {
      const t = supabase.from("daily_whatsapp_contacts" as any) as any;
      const { data: ex } = await t.select("id").eq("tenant_id", tenant.id).eq("contact_date", waDate).maybeSingle();
      if (ex) await (supabase.from("daily_whatsapp_contacts" as any) as any).update({ contact_count: parseInt(waCount) }).eq("id", ex.id);
      else await (supabase.from("daily_whatsapp_contacts" as any) as any).insert({ tenant_id: tenant.id, contact_date: waDate, contact_count: parseInt(waCount) });
      setWaSaved(parseInt(waCount));
      toast.success("Contatos do WhatsApp salvos!");
    } catch { toast.error("Não deu para salvar"); } finally { setWaSaving(false); }
  };

  const sk = (w: string) => <span className={`mt-2 block h-9 ${w} animate-pulse rounded-xl bg-black/[0.06]`} />;
  const next = m.future[0];

  return (
    <div className="grid gap-3 sm:gap-4">
      {/* ─── Topo: saudação e atalhos ─── */}
      <section className="relative pb-4 pt-1">
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold" style={{ color: "var(--fc-text-500)" }}>{(() => { const t = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR }); return t.charAt(0).toUpperCase() + t.slice(1); })()}</p>
            <h1 className="mt-1 text-[clamp(1.9rem,7vw,2.6rem)] font-extrabold leading-[1.05] tracking-[-.04em]" style={{ color: "var(--fc-text-900)" }}>
              {greeting()}{firstName ? `, ${firstName}` : ""}
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            <HideValuesButton />
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("festcore:start-tour"))}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold hover:bg-black/[0.05]" style={{ color: "var(--fc-text-500)" }}>
              <BookOpen size={16} /> Ver tutorial
            </button>
            {isPlatformAdmin && (
              <button type="button" onClick={() => navigate("/admin")} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-red-600 hover:bg-red-50">
                <Shield size={16} /> Admin
              </button>
            )}
          </div>
        </div>
        <div className="relative mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-6">
        <nav className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="Atalhos">
          {canScreen("contratos") && <Shortcut i={1} label="Contrato" icon={FileText} tone="var(--fc-contract)" onClick={() => go("/contracts?new=1")} />}
          {canScreen("visitas") && <Shortcut i={2} label="Visita" icon={CalendarClock} tone="var(--fc-receivable)" onClick={() => go("/visits?new=1")} />}
          {canScreen("financeiro") && <Shortcut i={3} label="Entrada" icon={DollarSign} tone="var(--fc-income)" onClick={() => go("/financial?action=new")} />}
          {canScreen("agenda") && <Shortcut i={4} label="Agenda" icon={CalendarDays} tone="var(--fc-pending)" onClick={() => go("/agenda")} />}
          {!canScreen("financeiro") && canScreen("clientes") && <Shortcut i={3} label="Clientes" icon={Users} tone="var(--fc-income)" onClick={() => go("/clients")} />}
        </nav>
        {canScreen("financeiro") && <div className="fc-rise relative" style={{ ["--i" as string]: 5 }}><AskBar className="lg:!min-h-[3.75rem] lg:text-[1rem]" /></div>}
        </div>
      </section>

      {isManager && <GettingStarted />}

      {isTrialing && isManager && (
        <button type="button" onClick={() => go("/settings?tab=plan")}
                className="fc-rise flex items-center gap-3 rounded-[1.75rem] px-5 py-4 text-left text-white" style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15"><Zap size={18} fill="currentColor" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">Teste grátis · {trialDaysLeft} {trialDaysLeft === 1 ? "dia restante" : "dias restantes"}</span>
            <span className="block text-[12.5px] text-white/75">Escolha um plano para continuar depois do teste.</span>
          </span>
          <span className="hidden rounded-full bg-white px-4 py-2 text-[13px] font-bold text-[#5B50F0] sm:inline">Ver planos</span>
          <ChevronRight size={18} className="sm:hidden" />
        </button>
      )}

      {/* ─── Dinheiro do mês ─── */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Tile i={0} title="Recebido este mês" onClick={() => go("/financial")} className="min-h-44">
          {loading ? sk("w-40") : <Money value={m.received} className="fc-hero-number" />}
          {delta !== null && !loading && (
            <span className="mt-1 text-[12.5px] font-bold" style={{ color: delta >= 0 ? "var(--fc-income)" : "var(--fc-expense)" }}>
              {delta >= 0 ? "↑" : "↓"} {Math.abs(delta).toFixed(0)}% em relação ao mesmo dia do mês passado
            </span>
          )}
          {canScreen("financeiro") ? <div className="pointer-events-none -mx-1 mt-auto pt-3"><CumulativeChart current={m.curveNow} previous={m.curvePrev} height={150} /></div>
            : <p className="mt-auto pt-3 text-[13px]" style={{ color: "var(--fc-text-500)" }}>Os valores ficam com o dono do espaço.</p>}
          {canScreen("financeiro") && <div className="mt-1 flex gap-4 text-[11.5px] font-semibold" style={{ color: "var(--fc-text-500)" }}>
            <span className="flex items-center gap-1.5"><i className="h-2 w-4 rounded-full" style={{ background: "var(--fc-primary)" }} />Este mês</span>
            <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: "var(--fc-text-300)" }} />Mês passado</span>
          </div>}
        </Tile>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Tile i={1} title="A receber" onClick={() => go("/financial")} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: "color-mix(in oklab, var(--fc-receivable) 15%, transparent)", color: "var(--fc-receivable)" }}><ArrowDownLeft size={20} /></span>
            <div className="mt-auto pt-3">{loading ? sk("w-28") : <Money value={m.receivable} className="text-[22px] font-extrabold tracking-tight" />}</div>
            <span className="text-[12px]" style={{ color: "var(--fc-text-500)" }}>Restante dos contratos</span>
          </Tile>
          <Tile i={2} title="Despesas do mês" onClick={() => go("/financial")} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: "color-mix(in oklab, var(--fc-expense) 13%, transparent)", color: "var(--fc-expense)" }}><ArrowUpRight size={20} /></span>
            <div className="mt-auto pt-3">{loading ? sk("w-28") : <Money value={m.spent} className="text-[22px] font-extrabold tracking-tight" />}</div>
            <span className="text-[12px]" style={{ color: "var(--fc-text-500)" }}>Sobra: <Money value={m.received - m.spent - emp.paid} tone="auto" className="font-bold" /></span>
          </Tile>
          <Tile i={3} title="Ocupação do mês" onClick={() => go("/agenda")} className="min-h-[10.5rem]">
            <Donut value={m.occupancy} size={74} stroke={11} tone={m.occupancy >= 70 ? "var(--fc-income)" : m.occupancy >= 35 ? "var(--fc-primary)" : "var(--fc-pending)"} label={`Ocupação ${m.occupancy}%`}>
              <span className="text-[14px] font-extrabold fc-num" style={{ color: "var(--fc-text-900)" }}>{m.occupancy}%</span>
            </Donut>
            <span className="mt-auto pt-2 text-[12px]" style={{ color: "var(--fc-text-500)" }}>{m.booked} de {m.eventDays} dias de festa</span>
          </Tile>
          <Tile i={4} title="Ticket médio" onClick={() => go("/contracts")} className="min-h-[10.5rem]">
            <span className="mt-1 grid h-11 w-11 place-items-center rounded-full" style={{ background: "color-mix(in oklab, var(--fc-contract) 14%, transparent)", color: "var(--fc-contract)" }}><PartyPopper size={20} /></span>
            <div className="mt-auto pt-3">{loading ? sk("w-24") : <Money value={m.ticket} className="text-[22px] font-extrabold tracking-tight" />}</div>
            <span className="text-[12px]" style={{ color: "var(--fc-text-500)" }}>{data.contracts.length} contratos ativos</span>
          </Tile>
        </div>
      </div>

      {/* ─── Entradas por mês + previsão ─── */}
      {canScreen("financeiro") && <Tile i={5} title={<span className="text-[16px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>Entradas por mês</span>}
            action={<span className="text-[12px] font-semibold" style={{ color: "var(--fc-text-500)" }}>tracejado = previsto</span>}>
        <p className="mb-4 text-[12.5px]" style={{ color: "var(--fc-text-500)" }}>Últimos 6 meses e o que ainda falta receber das festas dos próximos 3.</p>
        <MonthBars data={m.bars} />
      </Tile>}

      {/* ─── Próximos eventos e atenção ─── */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Tile i={6} title={<span className="text-[16px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>Próximos eventos</span>}
              action={<button type="button" onClick={() => go("/agenda")} className="text-[12.5px] font-bold" style={{ color: "var(--fc-primary)" }}>Ver agenda</button>}>
          {next && (
            <div className="mb-2 mt-2 flex items-center gap-3 rounded-2xl p-3" style={{ background: "color-mix(in oklab, var(--fc-primary) 7%, transparent)" }}>
              <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-center shadow-sm dark:bg-white/10">
                <span className="text-[10px] font-extrabold uppercase" style={{ color: "var(--fc-primary)" }}>{format(parseLocalDate(next.eventDate), "MMM", { locale: ptBR }).replace(".", "")}</span>
                <span className="text-[20px] font-extrabold leading-none" style={{ color: "var(--fc-text-900)" }}>{format(parseLocalDate(next.eventDate), "dd")}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-bold uppercase tracking-wide" style={{ color: "var(--fc-primary)" }}>Próxima festa</span>
                <span className="block truncate text-[15px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>{next.clientName}</span>
                <span className="block text-[12.5px] first-letter:uppercase" style={{ color: "var(--fc-text-500)" }}>{format(parseLocalDate(next.eventDate), "EEEE", { locale: ptBR })}{next.eventTime ? ` · ${next.eventTime}` : ""}{next.guestCount ? ` · ${next.guestCount} convidados` : ""}</span>
              </span>
            </div>
          )}
          {m.future.length > 1 ? (
            <ul className="-mx-2">
              {m.future.slice(1, 5).map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => go("/agenda")} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-black/[0.03]">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[12px] font-extrabold" style={{ background: "var(--fc-purple-bg)", color: "var(--fc-contract)" }}>{format(parseLocalDate(c.eventDate), "dd/MM")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold" style={{ color: "var(--fc-text-900)" }}>{c.clientName}</span>
                      <span className="block text-[12px]" style={{ color: c.paymentStatus === "paid_full" ? "var(--fc-income)" : "var(--fc-text-500)" }}>
                        {c.paymentStatus === "paid_full" ? "Quitado" : c.paymentStatus === "deposit_paid" ? "Sinal pago" : "Aguardando sinal"}
                      </span>
                    </span>
                    <Money value={Number(c.totalValue) || 0} className="text-[13.5px] font-extrabold" />
                  </button>
                </li>
              ))}
            </ul>
          ) : !next && !loading ? (
            <div className="py-6 text-center">
              <p className="text-[14px] font-semibold" style={{ color: "var(--fc-text-500)" }}>Nenhuma festa marcada ainda.</p>
              <button type="button" onClick={() => go("/contracts?new=1")} className="mt-2 inline-flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: "var(--fc-primary)" }}><Plus size={15} /> Novo contrato</button>
            </div>
          ) : null}
        </Tile>

        <Tile i={7} title={<span className="text-[16px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>Precisa da sua atenção</span>}
              action={m.attention.length ? <span className="rounded-full px-2 py-0.5 text-[12px] font-extrabold text-white" style={{ background: "var(--fc-expense)" }}>{m.attention.length}</span> : undefined}>
          {m.attention.length ? (
            <ul className="-mx-2 mt-1">
              {m.attention.slice(0, 5).map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => go(a.to)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-black/[0.03]">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                          style={a.tone === "danger" ? { background: "color-mix(in oklab, var(--fc-expense) 12%, transparent)", color: "var(--fc-expense)" } : { background: "color-mix(in oklab, var(--fc-pending) 14%, transparent)", color: "var(--fc-pending)" }}>
                      {a.tone === "danger" ? <AlertTriangle size={18} /> : <FileSignature size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold" style={{ color: "var(--fc-text-900)" }}>{a.title}</span>
                      <span className="block text-[12px]" style={{ color: "var(--fc-text-500)" }}>{a.body}</span>
                    </span>
                    <ChevronRight size={16} style={{ color: "var(--fc-text-300)" }} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <span className="text-[28px]">🎉</span>
              <p className="mt-1 text-[14px] font-semibold" style={{ color: "var(--fc-text-500)" }}>Tudo em dia por aqui.</p>
            </div>
          )}
        </Tile>
      </div>

      {/* ─── Funil e equipe ─── */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
        <Tile i={8} title="Visitas → contratos" onClick={() => go("/visits")}>
          <div className="mt-1 flex items-center gap-4">
            <Donut value={m.conversion ?? 0} size={72} stroke={10} tone="var(--fc-receivable)" label={`Conversão ${m.conversion ?? 0}%`}>
              <span className="text-[13px] font-extrabold fc-num" style={{ color: "var(--fc-text-900)" }}>{m.conversion === null ? "—" : `${m.conversion}%`}</span>
            </Donut>
            <div>
              <p className="text-[13.5px] font-bold" style={{ color: "var(--fc-text-900)" }}>{m.converted} de {m.confirmedVisits} visitas viraram contrato</p>
              <p className="mt-0.5 text-[12px]" style={{ color: "var(--fc-text-500)" }}>{m.visitsWeek.length} {m.visitsWeek.length === 1 ? "visita marcada" : "visitas marcadas"} nos próximos 7 dias</p>
            </div>
          </div>
        </Tile>

        <Tile i={9} title="WhatsApp → visitas">
          <div className="mt-1 flex items-center gap-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: "color-mix(in oklab, var(--fc-income) 13%, transparent)", color: "var(--fc-income)" }}><MessageCircle size={18} /></span>
            <p className="text-[13px]" style={{ color: "var(--fc-text-700)" }}>
              {waSaved ? <><b>{m.visitsToday}</b> visitas de <b>{waSaved}</b> contatos ({Math.round((m.visitsToday / waSaved) * 100)}%)</> : "Quantas pessoas chamaram no WhatsApp?"}
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            <input type="date" value={waDate} onChange={(e) => setWaDate(e.target.value)} aria-label="Dia" className="h-10 min-w-0 flex-1 rounded-xl border bg-transparent px-2 text-[13px]" style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-900)" }} />
            <input value={waCount} inputMode="numeric" placeholder="Qtd" aria-label="Quantidade de contatos" onChange={(e) => setWaCount(e.target.value.replace(/\D/g, ""))} className="h-10 w-16 rounded-xl border bg-transparent px-2 text-center text-[13px]" style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-900)" }} />
            <button type="button" onClick={saveWa} disabled={waSaving} className="h-10 rounded-xl px-3 text-[13px] font-bold text-white disabled:opacity-60" style={{ background: "var(--fc-text-900)" }}>Salvar</button>
          </div>
        </Tile>

        {canScreen("financeiro") && (
        <Tile i={10} title="Equipe no mês" onClick={() => go("/settings?tab=team")}>
          {emp.count ? (
            <>
              <div className="mt-1 flex items-center gap-2"><span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: "var(--fc-purple-bg)", color: "var(--fc-contract)" }}><Users size={18} /></span>
                <Money value={emp.due} className="text-[20px] font-extrabold" /></div>
              <div className="fc-track mt-3"><i style={{ width: `${emp.due ? Math.min(100, (emp.paid / emp.due) * 100) : 0}%`, background: "var(--fc-income)" }} /></div>
              <p className="mt-1.5 text-[12px]" style={{ color: "var(--fc-text-500)" }}>Pago <Money value={emp.paid} className="font-bold" /> · falta <Money value={Math.max(0, emp.due - emp.paid)} className="font-bold" /></p>
            </>
          ) : (
            <div className="mt-1 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: "var(--fc-purple-bg)", color: "var(--fc-contract)" }}><Wallet size={18} /></span>
              <p className="text-[13px]" style={{ color: "var(--fc-text-500)" }}>Cadastre funcionários para acompanhar os pagamentos da equipe.</p>
            </div>
          )}
        </Tile>
        )}
      </div>

      {m.awaitingSignature > 0 && (
        <p className="fc-rise flex items-center justify-center gap-1.5 pb-2 text-[12.5px]" style={{ color: "var(--fc-text-500)", ["--i" as string]: 11 }}>
          <Clock size={13} /> {m.awaitingSignature} {m.awaitingSignature === 1 ? "contrato aguarda" : "contratos aguardam"} assinatura · <Sparkles size={13} /> dica: envie o link pelo WhatsApp
        </p>
      )}
    </div>
  );
}
