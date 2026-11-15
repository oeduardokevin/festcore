// Consultor financeiro com IA do FestCore (Etapa I) — baseado no assistente do Finora.
// Responde em tempo real (NDJSON: step / card / delta / error / done) e usa ferramentas que
// leem os dados reais da empresa (com o login do usuário, respeitando a separação por empresa).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Row = Record<string, any>;
type Msg = { role: "user" | "assistant"; content: string };
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type Card =
  | { kind: "stat"; title: string; value: number; sub?: string; to?: string }
  | { kind: "list"; title: string; items: { label: string; value: number; sub?: string; to?: string }[]; total?: number; to?: string; money?: boolean }
  | { kind: "bars"; title: string; labels: string[]; series: { label: string; values: number[] }[]; to?: string };

const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const TZ = "America/Sao_Paulo";
const num = (v: unknown) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const addMonths = (month: string, delta: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7); };
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const monthLong = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const DOW = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const fmtDate = (d: string) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "";

async function loadData(db: any, tenantId: string) {
  const q = async (table: string, select: string, extra?: (b: any) => any) => {
    let b = db.from(table).select(select).eq("tenant_id", tenantId);
    if (extra) b = extra(b);
    const { data, error } = await b;
    if (error) console.error("[advisor] load", table, error.message);
    return (data ?? []) as Row[];
  };
  const since = addMonths(todayIso().slice(0, 7), -12) + "-01";
  const [contracts, payments, manual, expenses, visits, budgets, clients] = await Promise.all([
    q("contracts", "id, client_id, event_type, event_date, event_date_end, guest_count, total_value, deposit_value, remaining_value, status, payment_status, created_at, visit_id, source, utm_source, rental_type, clients(name)", (b) => b.order("event_date", { ascending: true }).limit(1500)),
    q("payments", "id, contract_id, amount, date, description", (b) => b.gte("date", since).limit(3000)),
    q("manual_entries", "id, description, category, amount, date, payment_method", (b) => b.gte("date", since).limit(2000)),
    q("expenses", "id, description, category, amount, date, due_date, paid, paid_date, is_fixed", (b) => b.gte("date", since).limit(3000)),
    q("visits", "id, client_name, visit_date, visit_time, status, lead_source, event_type_desired, interest_event_date, created_at", (b) => b.order("visit_date", { ascending: false }).limit(1500)),
    q("budgets", "id, client_name, event_type, event_date, status, final_total, created_at", (b) => b.limit(800)),
    q("clients", "id, name, origin, created_at", (b) => b.limit(3000)),
  ]);
  return { contracts: contracts.filter((c) => c.status !== "cancelled"), cancelled: contracts.filter((c) => c.status === "cancelled").length, payments, manual, expenses, visits, budgets, clients };
}
type Data = Awaited<ReturnType<typeof loadData>> & { eventDays: number[]; dayPrices: Row };

const income = (d: Data) => [
  ...d.payments.map((p) => ({ date: String(p.date), amount: num(p.amount), label: p.description || "Pagamento de contrato", kind: "contrato" })),
  ...d.manual.map((m) => ({ date: String(m.date), amount: num(m.amount), label: m.description || "Entrada", kind: m.category || "Outras entradas" })),
];
const paidExpenses = (d: Data) => d.expenses.filter((e) => e.paid !== false);
const clientName = (c: Row) => c.clients?.name || "Cliente";
const openBalance = (c: Row) => (c.payment_status === "paid_full" ? 0 : Math.max(0, num(c.remaining_value)));
const busyDates = (d: Data) => {
  const s = new Set<string>();
  for (const c of d.contracts) {
    if (!c.event_date) continue;
    let day = String(c.event_date);
    const end = String(c.event_date_end || c.event_date);
    for (let i = 0; i < 10 && day <= end; i++) { s.add(day); day = addDays(day, 1); }
  }
  return s;
};

function runTool(name: string, args: Row, d: Data): { result: unknown; card?: Card; step: string } {
  const t = todayIso();
  const month = t.slice(0, 7);

  if (name === "entradas_vs_despesas") {
    const months = Math.min(12, Math.max(1, num(args.meses) || 6));
    const keys = Array.from({ length: months }, (_, i) => addMonths(month, i - months + 1));
    const inc = income(d), exp = paidExpenses(d);
    const rows = keys.map((k) => ({ mes: k, entradas: r2(inc.filter((x) => x.date.startsWith(k)).reduce((s, x) => s + x.amount, 0)), despesas: r2(exp.filter((e) => String(e.date).startsWith(k)).reduce((s, e) => s + num(e.amount), 0)) }))
      .map((r) => ({ ...r, sobra: r2(r.entradas - r.despesas) }));
    return { step: "Comparando entradas e despesas mês a mês…", result: rows,
      card: { kind: "bars", title: "Entradas x despesas", labels: keys.map(monthName), series: [{ label: "Entradas", values: rows.map((r) => r.entradas) }, { label: "Despesas", values: rows.map((r) => r.despesas) }], to: "/financial" } };
  }

  if (name === "despesas") {
    const m = String(args.mes || month).slice(0, 7);
    const list = d.expenses.filter((e) => String(e.date).startsWith(m));
    const by = new Map<string, { v: number; n: number }>();
    for (const e of list) { const k = e.category || "Outros"; const g = by.get(k) ?? { v: 0, n: 0 }; g.v += num(e.amount); g.n++; by.set(k, g); }
    const items = [...by.entries()].map(([label, g]) => ({ label, value: r2(g.v), sub: `${g.n} ${g.n === 1 ? "lançamento" : "lançamentos"}` })).sort((a, b) => b.value - a.value);
    const total = list.reduce((s, e) => s + num(e.amount), 0);
    const unpaid = list.filter((e) => e.paid === false);
    return { step: `Somando as despesas de ${monthLong(m)}…`,
      result: { mes: m, total: r2(total), em_aberto: r2(unpaid.reduce((s, e) => s + num(e.amount), 0)), por_categoria: items, maiores: [...list].sort((a, b) => num(b.amount) - num(a.amount)).slice(0, 8).map((e) => ({ descricao: e.description, valor: num(e.amount), categoria: e.category, data: e.date, paga: e.paid !== false })) },
      card: { kind: "list", title: `Despesas de ${monthName(m)}`, items: items.slice(0, 6), total, to: "/financial", money: true } };
  }

  if (name === "a_receber") {
    const list = d.contracts.filter((c) => openBalance(c) > 0).map((c) => {
      const late = c.event_date && String(c.event_date) < t;
      const depositMissing = num(c.deposit_value) > 0 && c.payment_status === "pending";
      return { cliente: clientName(c), festa: c.event_date, tipo: c.event_type, falta: openBalance(c), total: num(c.total_value), situacao: late ? "festa já passou e não está quitada" : depositMissing ? "sinal ainda não pago" : "restante a receber" };
    }).sort((a, b) => String(a.festa).localeCompare(String(b.festa)));
    const total = list.reduce((s, x) => s + x.falta, 0);
    const atrasados = list.filter((x) => x.situacao !== "restante a receber");
    return { step: "Conferindo o que falta receber dos contratos…",
      result: { total: r2(total), quantidade: list.length, atrasados_ou_sinal_pendente: atrasados, todos: list.slice(0, 40) },
      card: { kind: "list", title: "Falta receber", items: list.slice(0, 6).map((x) => ({ label: x.cliente, value: x.falta, sub: `${x.festa ? fmtDate(String(x.festa)) : "sem data"} · ${x.situacao}`, to: "/contracts" })), total, to: "/contracts", money: true } };
  }

  if (name === "agenda") {
    const days = Math.min(120, Math.max(7, num(args.dias) || 60));
    const end = addDays(t, days);
    const busy = busyDates(d);
    const events = d.contracts.filter((c) => c.event_date && String(c.event_date) >= t && String(c.event_date) <= end)
      .map((c) => ({ data: c.event_date, dia: DOW[dow(String(c.event_date))], cliente: clientName(c), tipo: c.event_type, convidados: num(c.guest_count), falta_receber: openBalance(c) }));
    const free: string[] = [];
    for (let day = t; day <= end && free.length < 60; day = addDays(day, 1)) if (d.eventDays.includes(dow(day)) && !busy.has(day)) free.push(day);
    const freeWeekend = free.filter((x) => [5, 6, 0].includes(dow(x)));
    return { step: `Olhando a agenda dos próximos ${days} dias…`,
      result: { proximas_festas: events, datas_livres: free.map((x) => ({ data: x, dia: DOW[dow(x)] })), datas_livres_fim_de_semana: freeWeekend.map((x) => ({ data: x, dia: DOW[dow(x)] })), dias_que_o_espaco_aluga: d.eventDays.map((x) => DOW[x]) },
      card: { kind: "list", title: "Próximas festas", items: events.slice(0, 6).map((e) => ({ label: e.cliente, value: e.falta_receber, sub: `${fmtDate(String(e.data))} (${e.dia})${e.tipo ? ` · ${e.tipo}` : ""} · falta receber`, to: "/agenda" })), to: "/agenda", money: true } };
  }

  if (name === "ocupacao") {
    const months = Math.min(12, Math.max(1, num(args.meses) || 6));
    const from = Number(args.a_partir_de_agora) ? 0 : -(months - 1);
    const keys = Array.from({ length: months }, (_, i) => addMonths(month, from + i));
    const busy = busyDates(d);
    const rows = keys.map((k) => {
      let possible = 0, booked = 0;
      for (let i = 1; i <= lastDay(k); i++) { const day = `${k}-${String(i).padStart(2, "0")}`; if (!d.eventDays.includes(dow(day))) continue; possible++; if (busy.has(day)) booked++; }
      return { mes: k, dias_de_festa: possible, reservados: booked, ocupacao: possible ? Math.round((booked / possible) * 100) : 0 };
    });
    const byDow = DOW.map((name, i) => ({ dia: name, festas: [...busy].filter((x) => dow(x) === i).length }));
    return { step: "Calculando a ocupação do espaço…", result: { por_mes: rows, festas_por_dia_da_semana: byDow },
      card: { kind: "bars", title: "Ocupação por mês (%)", labels: keys.map(monthName), series: [{ label: "Ocupação", values: rows.map((r) => r.ocupacao) }], to: "/agenda" } };
  }

  if (name === "ticket_medio") {
    const months = Math.min(24, Math.max(1, num(args.meses) || 12));
    const fromM = addMonths(month, -(months - 1));
    const list = d.contracts.filter((c) => String(c.created_at).slice(0, 7) >= fromM && num(c.total_value) > 0);
    const avg = list.length ? list.reduce((s, c) => s + num(c.total_value), 0) / list.length : 0;
    const byType = new Map<string, { v: number; n: number }>();
    const byDay = new Map<string, { v: number; n: number }>();
    for (const c of list) {
      const k = c.event_type || "Outros"; const g = byType.get(k) ?? { v: 0, n: 0 }; g.v += num(c.total_value); g.n++; byType.set(k, g);
      if (c.event_date) { const dk = DOW[dow(String(c.event_date))]; const h = byDay.get(dk) ?? { v: 0, n: 0 }; h.v += num(c.total_value); h.n++; byDay.set(dk, h); }
    }
    const types = [...byType.entries()].map(([label, g]) => ({ label, value: r2(g.v / g.n), sub: `${g.n} ${g.n === 1 ? "contrato" : "contratos"}` })).sort((a, b) => b.value - a.value);
    return { step: "Calculando o ticket médio…",
      result: { contratos: list.length, ticket_medio: r2(avg), por_tipo_de_festa: types, por_dia_da_semana: [...byDay.entries()].map(([dia, g]) => ({ dia, media: r2(g.v / g.n), contratos: g.n })), valores_da_diaria_configurados: d.dayPrices },
      card: { kind: "stat", title: "Ticket médio por contrato", value: r2(avg), sub: `${list.length} contratos nos últimos ${months} meses`, to: "/contracts" } };
  }

  if (name === "conversao_visitas") {
    const months = Math.min(12, Math.max(1, num(args.meses) || 3));
    const fromD = addMonths(month, -(months - 1)) + "-01";
    const vis = d.visits.filter((v) => String(v.visit_date) >= fromD && String(v.visit_date) <= t && v.status !== "Cancelada");
    const linked = new Set(d.contracts.filter((c) => c.visit_id).map((c) => c.visit_id));
    const conv = vis.filter((v) => v.status === "Convertida em contrato" || linked.has(v.id));
    const bySource = new Map<string, { v: number; c: number }>();
    for (const v of vis) { const k = v.lead_source || "Orgânico"; const g = bySource.get(k) ?? { v: 0, c: 0 }; g.v++; if (conv.includes(v)) g.c++; bySource.set(k, g); }
    const budgetsSent = d.budgets.filter((b) => String(b.created_at) >= fromD && b.status !== "draft");
    const budgetsWon = budgetsSent.filter((b) => ["approved", "converted"].includes(String(b.status)));
    const rate = vis.length ? Math.round((conv.length / vis.length) * 100) : 0;
    return { step: "Vendo quantas visitas viraram contrato…",
      result: { visitas_realizadas: vis.length, viraram_contrato: conv.length, conversao_percentual: rate, por_origem: [...bySource.entries()].map(([origem, g]) => ({ origem, visitas: g.v, contratos: g.c, conversao: g.v ? Math.round((g.c / g.v) * 100) : 0 })),
        orcamentos_enviados: budgetsSent.length, orcamentos_aprovados: budgetsWon.length, visitas_futuras_marcadas: d.visits.filter((v) => String(v.visit_date) > t && v.status !== "Cancelada").length },
      card: { kind: "stat", title: "Visitas que viraram contrato", value: rate, sub: `${conv.length} de ${vis.length} visitas nos últimos ${months} meses (%)`, to: "/visits" } };
  }

  if (name === "origem_clientes") {
    const months = Math.min(24, Math.max(1, num(args.meses) || 6));
    const fromM = addMonths(month, -(months - 1));
    const list = d.contracts.filter((c) => String(c.created_at).slice(0, 7) >= fromM);
    const by = new Map<string, { n: number; v: number }>();
    for (const c of list) { const k = c.utm_source || c.source || "Não informado"; const g = by.get(k) ?? { n: 0, v: 0 }; g.n++; g.v += num(c.total_value); by.set(k, g); }
    const items = [...by.entries()].map(([label, g]) => ({ label, value: r2(g.v), sub: `${g.n} ${g.n === 1 ? "contrato" : "contratos"}` })).sort((a, b) => b.value - a.value);
    return { step: "Vendo de onde vêm os clientes que fecham…", result: { meses: months, por_origem: items },
      card: { kind: "list", title: "Valor fechado por origem", items: items.slice(0, 6), to: "/marketing", money: true } };
  }

  if (name === "previsao_caixa") {
    const months = Math.min(6, Math.max(1, num(args.meses) || 3));
    const keys = Array.from({ length: months }, (_, i) => addMonths(month, i));
    const exp = paidExpenses(d);
    const past = Array.from({ length: 3 }, (_, i) => addMonths(month, -(i + 1)));
    const avgExpense = past.reduce((s, k) => s + exp.filter((e) => String(e.date).startsWith(k)).reduce((a, e) => a + num(e.amount), 0), 0) / 3;
    const rows = keys.map((k) => {
      const receivable = d.contracts.filter((c) => String(c.event_date || "").startsWith(k)).reduce((s, c) => s + openBalance(c), 0);
      const already = k === month ? income(d).filter((x) => x.date.startsWith(k)).reduce((s, x) => s + x.amount, 0) : 0;
      const billsOpen = d.expenses.filter((e) => e.paid === false && String(e.due_date || e.date).startsWith(k)).reduce((s, e) => s + num(e.amount), 0);
      return { mes: k, ja_recebido: r2(already), a_receber_das_festas: r2(receivable), contas_em_aberto: r2(billsOpen), despesa_media_estimada: r2(avgExpense) };
    });
    return { step: "Projetando o caixa dos próximos meses…",
      result: { observacao: "a_receber_das_festas = saldo dos contratos com festa no mês; despesa estimada = média dos 3 últimos meses", meses: rows },
      card: { kind: "bars", title: "Previsão: a receber x despesa média", labels: keys.map(monthName), series: [{ label: "A receber", values: rows.map((r) => r.a_receber_das_festas + r.ja_recebido) }, { label: "Despesa média", values: rows.map((r) => r.despesa_media_estimada) }], to: "/financial" } };
  }

  if (name === "dados") {
    const table = String(args.tabela ?? "contratos");
    const term = String(args.busca ?? "").toLowerCase();
    const from = String(args.de ?? ""), to = String(args.ate ?? "");
    const limit = Math.min(60, Math.max(1, num(args.limite) || 25));
    const between = (date: unknown) => { const s = String(date ?? ""); return (!from || s >= from) && (!to || s <= to); };
    const match = (text: string) => !term || text.toLowerCase().includes(term);
    let rows: Row[] = [];
    if (table === "contratos") rows = d.contracts.filter((c) => match(`${clientName(c)} ${c.event_type ?? ""}`) && between(c.event_date)).map((c) => ({ cliente: clientName(c), festa: c.event_date, tipo: c.event_type, convidados: c.guest_count, total: num(c.total_value), sinal: num(c.deposit_value), falta: openBalance(c), status: c.status, pagamento: c.payment_status, origem: c.utm_source || c.source }));
    else if (table === "pagamentos") rows = d.payments.filter((p) => match(String(p.description ?? "")) && between(p.date)).map((p) => ({ data: p.date, valor: num(p.amount), descricao: p.description, cliente: clientName(d.contracts.find((c) => c.id === p.contract_id) ?? {}) }));
    else if (table === "entradas") rows = d.manual.filter((m) => match(`${m.description} ${m.category}`) && between(m.date)).map((m) => ({ data: m.date, valor: num(m.amount), descricao: m.description, categoria: m.category, forma: m.payment_method }));
    else if (table === "despesas") rows = d.expenses.filter((e) => match(`${e.description} ${e.category}`) && between(e.date)).map((e) => ({ data: e.date, valor: num(e.amount), descricao: e.description, categoria: e.category, paga: e.paid !== false, vence: e.due_date }));
    else if (table === "visitas") rows = d.visits.filter((v) => match(`${v.client_name} ${v.event_type_desired ?? ""}`) && between(v.visit_date)).map((v) => ({ cliente: v.client_name, data: v.visit_date, hora: String(v.visit_time ?? "").slice(0, 5), status: v.status, origem: v.lead_source, festa_desejada: v.event_type_desired, data_de_interesse: v.interest_event_date }));
    else if (table === "orcamentos") rows = d.budgets.filter((b) => match(`${b.client_name} ${b.event_type ?? ""}`) && between(b.event_date)).map((b) => ({ cliente: b.client_name, festa: b.event_date, tipo: b.event_type, total: num(b.final_total), status: b.status }));
    else if (table === "clientes") rows = d.clients.filter((c) => match(String(c.name))).map((c) => ({ nome: c.name, origem: c.origin, cadastrado_em: String(c.created_at).slice(0, 10) }));
    return { step: `Consultando ${table}${term ? ` com “${term}”` : ""}…`, result: { tabela: table, quantidade: rows.length, itens: rows.slice(0, limit) } };
  }

  // resumo do mês
  const inc = income(d);
  const received = inc.filter((x) => x.date.startsWith(month)).reduce((s, x) => s + x.amount, 0);
  const spent = paidExpenses(d).filter((e) => String(e.date).startsWith(month)).reduce((s, e) => s + num(e.amount), 0);
  const bills = d.expenses.filter((e) => e.paid === false).reduce((s, e) => s + num(e.amount), 0);
  const receivable = d.contracts.reduce((s, c) => s + openBalance(c), 0);
  const prevM = addMonths(month, -1);
  const day = Number(t.slice(8, 10));
  const prevSameDay = inc.filter((x) => x.date.startsWith(prevM) && Number(x.date.slice(8, 10)) <= day).reduce((s, x) => s + x.amount, 0);
  const next = d.contracts.filter((c) => c.event_date && String(c.event_date) >= t).slice(0, 5).map((c) => ({ data: c.event_date, cliente: clientName(c), falta: openBalance(c) }));
  return { step: "Montando o resumo do mês…",
    result: { hoje: t, mes: monthLong(month), recebido_no_mes: r2(received), recebido_no_mesmo_dia_do_mes_passado: r2(prevSameDay), despesas_pagas_no_mes: r2(spent), sobra_do_mes: r2(received - spent), contas_a_pagar_em_aberto: r2(bills), a_receber_dos_contratos: r2(receivable), contratos_ativos: d.contracts.length, contratos_cancelados: d.cancelled, proximas_festas: next },
    card: { kind: "stat", title: `Sobra de ${monthName(month)} até hoje`, value: r2(received - spent), sub: `Entrou ${brl(received)} · Saiu ${brl(spent)} · A receber ${brl(receivable)}`, to: "/financial" } };
}

const fn = (name: string, description: string, properties: Row = {}, required: string[] = []) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } } });
const TOOLS = [
  fn("resumo", "Resumo do mês atual: recebido, despesas pagas, sobra, contas a pagar, quanto falta receber dos contratos e próximas festas."),
  fn("entradas_vs_despesas", "Entradas e despesas pagas mês a mês, com a sobra de cada mês.", { meses: { type: "integer", minimum: 1, maximum: 12 } }),
  fn("despesas", "Despesas de um mês por categoria, as maiores e o que está em aberto.", { mes: { type: "string", description: "AAAA-MM; padrão: mês atual" } }),
  fn("a_receber", "Contratos com saldo a receber, sinais pendentes e festas que já passaram sem quitar."),
  fn("agenda", "Próximas festas e datas livres (inclusive fins de semana livres) considerando os dias em que o espaço aluga.", { dias: { type: "integer", minimum: 7, maximum: 120 } }),
  fn("ocupacao", "Ocupação por mês (dias reservados ÷ dias de festa) e festas por dia da semana.", { meses: { type: "integer", minimum: 1, maximum: 12 }, a_partir_de_agora: { type: "integer", enum: [0, 1], description: "1 = meses futuros a partir do atual; 0 = meses passados até o atual" } }),
  fn("ticket_medio", "Ticket médio dos contratos, por tipo de festa e por dia da semana, e os valores de diária configurados.", { meses: { type: "integer", minimum: 1, maximum: 24 } }),
  fn("conversao_visitas", "Quantas visitas viraram contrato (geral e por origem) e orçamentos enviados/aprovados.", { meses: { type: "integer", minimum: 1, maximum: 12 } }),
  fn("origem_clientes", "Contratos e valor fechado por origem (Instagram, anúncios, indicação…).", { meses: { type: "integer", minimum: 1, maximum: 24 } }),
  fn("previsao_caixa", "Previsão dos próximos meses: o que falta receber das festas de cada mês, contas em aberto e despesa média.", { meses: { type: "integer", minimum: 1, maximum: 6 } }),
  fn("dados", "Consulta livre nos cadastros: contratos, pagamentos, entradas, despesas, visitas, orçamentos ou clientes. Use para perguntas sobre um cliente, um lançamento, um período ou um status.", {
    tabela: { type: "string", enum: ["contratos", "pagamentos", "entradas", "despesas", "visitas", "orcamentos", "clientes"] },
    busca: { type: "string" }, de: { type: "string", description: "AAAA-MM-DD" }, ate: { type: "string", description: "AAAA-MM-DD" }, limite: { type: "integer", minimum: 1, maximum: 60 },
  }, ["tabela"]),
];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Entre novamente para usar o consultor" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const userDb = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await userDb.auth.getUser();
  if (!user) return json({ error: "Entre novamente para usar o consultor" }, 401);

  let body: Row = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const history: Msg[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: Msg) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_MESSAGES).map((m: Msg) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!history.length || history[history.length - 1].role !== "user") return json({ error: "Envie uma pergunta" }, 400);

  // Empresa e plano: Elite ativo (consultor) ou teste grátis; admin da plataforma pode testar
  const { data: memberships } = await admin.from("tenant_members")
    .select("tenant_id, tenants(id, name, settings, access_blocked, plan_status, trial_ends_at, plan_expires_at, plans(feature_ids))")
    .eq("user_id", user.id).eq("is_active", true);
  const wanted = typeof body.tenant_id === "string" ? body.tenant_id : null;
  const list = (memberships ?? []).filter((m: any) => !wanted || m.tenant_id === wanted);
  const now = Date.now();
  const okPlan = (t: any) => t && !t.access_blocked && (
    (t.plan_status === "trial" && t.trial_ends_at && new Date(t.trial_ends_at).getTime() > now) ||
    (["active", "past_due"].includes(t.plan_status) && !(t.plan_expires_at && new Date(t.plan_expires_at).getTime() < now) && (t.plans?.feature_ids ?? []).includes("tab_financial_ai")));
  const member: any = list.find((m: any) => okPlan(m.tenants)) ?? null;
  const { data: isAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!member && !(isAdmin && wanted)) return json({ error: "O consultor com IA faz parte do plano Elite." }, 403);
  const tenantId: string = member?.tenant_id ?? wanted!;
  let tenant: any = member?.tenants;
  if (!tenant) { const { data: t } = await admin.from("tenants").select("id, name, settings").eq("id", tenantId).maybeSingle(); tenant = t; }

  const DAILY = Number(Deno.env.get("AI_ADVISOR_DAILY_LIMIT") || 60);
  if (member) {
    const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("kind", "advisor").gte("created_at", new Date(now - 864e5).toISOString());
    if ((count ?? 0) >= DAILY) return json({ error: `Vocês já fizeram ${DAILY} perguntas nas últimas 24 horas. O consultor volta a responder amanhã.` }, 429);
  }
  const openAIKey = Deno.env.get("OPENAI_API_KEY");
  if (!openAIKey) return json({ error: "O consultor ainda está sendo ativado. Tente de novo mais tarde." }, 503);

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (e: Row) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        send({ t: "step", text: "Entendi a pergunta" });
        // Dados lidos com o login do usuário (RLS) e filtrados pela empresa
        const db = isAdmin && !member ? admin : userDb;
        const raw = await loadData(db, tenantId);
        const ps = tenant?.settings?.public_site ?? {};
        const eventDays = Array.isArray(ps.event_days) && ps.event_days.length ? ps.event_days.map(Number) : [0, 1, 2, 3, 4, 5, 6];
        const data: Data = { ...raw, eventDays, dayPrices: ps.day_prices ?? {} };
        if (member) await admin.from("ai_usage").insert({ tenant_id: tenantId, user_id: user.id, kind: "advisor" });

        const firstName = String(user.user_metadata?.full_name || "").split(" ")[0];
        const system = `Você é o consultor financeiro do FestCore, um sistema para espaços de festas (salões, chácaras, sítios, buffets). Está ajudando o espaço "${tenant?.name || "do usuário"}".
Hoje é ${todayIso()} (fuso de São Paulo). ${firstName ? `Quem pergunta se chama ${firstName}.` : ""}
Regras:
- Responda qualquer pergunta do jeito que vier, mesmo curta, vaga ou com erro de digitação. Entenda a intenção; só peça esclarecimento se for impossível deduzir.
- Português do Brasil, curto, direto, amigável e sem jargão. O dono do espaço não é contador. Valores em reais (R$ 1.234,56).
- Para qualquer número do espaço, chame ferramentas (quantas precisar). Nunca invente valores. Se não houver dados, diga isso e sugira o que cadastrar no FestCore.
- Perguntas sobre um cliente, um lançamento, um mês ou um status: use "dados". Planejamento, "quanto vou receber", "vai sobrar": use "previsao_caixa" e "resumo". Datas livres: "agenda".
- Dê conselhos práticos para o negócio de festas quando fizer sentido: preencher datas livres (promoção para dias de semana, pacotes), cobrar sinal antes de reservar, cobrar o restante antes da festa, cortar despesas que mais pesam, investir no canal que mais fecha contrato.
- Use **negrito** só nos valores mais importantes e listas curtas quando ajudar. Não repita tudo o que o cartão visual já mostra; comente o que importa.
- Você analisa e aconselha, mas não cria, edita nem apaga nada. Oriente onde fazer no FestCore (Financeiro, Contratos, Agenda, Visitas, Orçamentos).
- Pagamento só conta como recebido se estiver lançado. Festa que já passou com saldo é dinheiro atrasado.`;
        const messages: Row[] = [{ role: "system", content: system }, ...history];
        const model = Deno.env.get("OPENAI_ADVISOR_MODEL") || "gpt-4o-mini";

        for (let round = 0; round < 4; round++) {
          const ai = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: `Bearer ${openAIKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ model, temperature: 0.3, stream: true, messages, tools: TOOLS, tool_choice: round === 3 ? "none" : "auto" }),
          });
          if (!ai.ok || !ai.body) {
            console.error("[advisor] OpenAI", ai.status, await ai.text().catch(() => ""));
            send({ t: "error", text: ai.status === 429 ? "O consultor está muito requisitado agora. Tente de novo em instantes." : "Não consegui falar com o consultor agora." });
            break;
          }
          const reader = ai.body.getReader();
          const dec = new TextDecoder();
          let buffer = "", content = "", finish = "";
          const calls: ToolCall[] = [];
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += dec.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              const tr = line.trim();
              if (!tr.startsWith("data:")) continue;
              const payload = tr.slice(5).trim();
              if (payload === "[DONE]") continue;
              let j: any; try { j = JSON.parse(payload); } catch { continue; }
              const choice = j.choices?.[0]; if (!choice) continue;
              const delta = choice.delta ?? {};
              if (typeof delta.content === "string" && delta.content) { content += delta.content; send({ t: "delta", text: delta.content }); }
              for (const c of delta.tool_calls ?? []) {
                const i = c.index ?? 0;
                calls[i] ??= { id: "", type: "function", function: { name: "", arguments: "" } };
                if (c.id) calls[i].id = c.id;
                if (c.function?.name) calls[i].function.name += c.function.name;
                if (c.function?.arguments) calls[i].function.arguments += c.function.arguments;
              }
              if (choice.finish_reason) finish = choice.finish_reason;
            }
          }
          if (finish !== "tool_calls" || !calls.length) break;
          messages.push({ role: "assistant", content: content || null, tool_calls: calls });
          for (const call of calls) {
            let args: Row = {};
            try { args = JSON.parse(call.function.arguments || "{}"); } catch { args = {}; }
            const { result, card, step } = runTool(call.function.name, args, data);
            send({ t: "step", text: step });
            if (card) send({ t: "card", card });
            messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 12000) });
          }
        }
        send({ t: "done" });
      } catch (err) {
        console.error("[advisor]", err instanceof Error ? err.message : err);
        send({ t: "error", text: "Algo deu errado ao montar a resposta." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { ...cors, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
});
