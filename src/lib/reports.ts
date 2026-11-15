// Relatórios do FestCore em PDF (Financeiro do mês, Locações futuras, Relatório para o contador).
// Layout: logo e nome do espaço no topo, título à direita, cartões com os números principais,
// tabelas com cabeçalho escuro e rodapé com nome, CNPJ (se houver), data de geração e página.
import { supabase } from '@/integrations/supabase/client';

type Rgb = [number, number, number];
const db = supabase as any;

export const brlFull = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const d2 = (iso?: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '—');
const pad = (n: number) => String(n).padStart(2, '0');
export const monthRange = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${pad(last)}`, label: new Date(y, m - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase()) };
};
const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };

/** Forma de pagamento: usa o campo quando existe; nos pagamentos de contrato tenta ler da descrição. */
export function methodOf(raw?: string | null, description?: string | null): string {
  const s = `${raw || ''} ${description || ''}`.toLowerCase();
  if (/pix/.test(s)) return 'Pix';
  if (/dinheiro|esp[eé]cie|cash/.test(s)) return 'Dinheiro';
  if (/cr[eé]dito|cart[aã]o|credit/.test(s)) return 'Cartão';
  if (/d[eé]bito|debit/.test(s)) return 'Débito';
  if (/boleto/.test(s)) return 'Boleto';
  if (/transfer|ted|doc/.test(s)) return 'Transferência';
  return raw ? String(raw) : '—';
}
const kindOf = (description?: string | null) => (/sinal|entrada|reserva/i.test(description || '') ? 'Sinal' : /restante|saldo|quita/i.test(description || '') ? 'Restante' : 'Pagamento');
const isCancelled = (s?: string | null) => ['cancelled', 'canceled', 'cancelado', 'cancelada'].includes(String(s || '').toLowerCase());
const PAY_LABEL: Record<string, string> = { paid_full: 'Quitado', deposit_paid: 'Sinal pago', paid_deposit: 'Sinal pago', partial: 'Parcial', pending: 'Pendente', overdue: 'Atrasado' };

export interface TenantForReport { id: string; name: string; cnpj?: string | null; logo_url?: string | null; settings?: any }

// ─────────────────────────── Dados ───────────────────────────

export interface FinanceData {
  label: string;
  entradas: { date: string; description: string; method: string; amount: number }[];
  despesas: { date: string; description: string; category: string; paid: boolean; amount: number }[];
  totalEntradas: number; totalPagas: number; totalAPagar: number; saldo: number;
  categorias: { category: string; amount: number; pct: number }[];
}

export async function loadFinance(tenantId: string, ym: string): Promise<FinanceData> {
  const { from, to, label } = monthRange(ym);
  const [pay, man, exp] = await Promise.all([
    db.from('payments').select('amount, date, description, contracts(event_date, clients(name))').eq('tenant_id', tenantId).gte('date', from).lte('date', to),
    db.from('manual_entries').select('amount, date, description, payment_method, category').eq('tenant_id', tenantId).gte('date', from).lte('date', to),
    db.from('expenses').select('amount, date, description, category, paid, payment_method').eq('tenant_id', tenantId).gte('date', from).lte('date', to),
  ]);
  if (pay.error || man.error || exp.error) throw new Error('Não foi possível ler o financeiro agora.');
  const entradas = [
    ...(pay.data || []).map((p: any) => ({
      date: p.date,
      description: [p.description || kindOf(p.description), p.contracts?.clients?.name, p.contracts?.event_date ? `festa ${d2(p.contracts.event_date)}` : null].filter(Boolean).join(' · '),
      method: methodOf(null, p.description), amount: Number(p.amount) || 0,
    })),
    ...(man.data || []).map((e: any) => ({ date: e.date, description: e.description || e.category || 'Entrada', method: methodOf(e.payment_method), amount: Number(e.amount) || 0 })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const despesas = (exp.data || []).map((e: any) => ({
    date: e.date, description: e.description || 'Despesa', category: e.category || 'Outros', paid: e.paid !== false, amount: Number(e.amount) || 0,
  })).sort((a: any, b: any) => a.date.localeCompare(b.date));
  const totalEntradas = entradas.reduce((s, e) => s + e.amount, 0);
  const totalPagas = despesas.filter((d: any) => d.paid).reduce((s: number, d: any) => s + d.amount, 0);
  const totalAPagar = despesas.filter((d: any) => !d.paid).reduce((s: number, d: any) => s + d.amount, 0);
  const cat = new Map<string, number>();
  despesas.filter((d: any) => d.paid).forEach((d: any) => cat.set(d.category, (cat.get(d.category) || 0) + d.amount));
  const categorias = [...cat.entries()].sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount, pct: totalPagas ? Math.round((amount / totalPagas) * 100) : 0 }));
  return { label, entradas, despesas, totalEntradas, totalPagas, totalAPagar, saldo: totalEntradas - totalPagas, categorias };
}

export interface FutureData {
  rows: { date: string; dateEnd?: string | null; time?: string | null; client: string; phone: string; status: string; payments: string; total: number; paid: number; due: number }[];
  total: number; paid: number; due: number;
}

export async function loadFuture(tenantId: string): Promise<FutureData> {
  const today = todayIso();
  const { data, error } = await db.from('contracts')
    .select('id, event_date, event_date_end, event_time, total_value, status, payment_status, clients(name, phone)')
    .eq('tenant_id', tenantId).gte('event_date', today).order('event_date', { ascending: true }).limit(2000);
  if (error) throw new Error('Não foi possível ler as reservas agora.');
  const list = (data || []).filter((c: any) => !isCancelled(c.status));
  const ids = list.map((c: any) => c.id);
  const byContract = new Map<string, { date: string; amount: number; description: string | null }[]>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: pays } = await db.from('payments').select('contract_id, amount, date, description').in('contract_id', ids.slice(i, i + 200)).order('date');
    (pays || []).forEach((p: any) => {
      const arr = byContract.get(p.contract_id) || [];
      arr.push({ date: p.date, amount: Number(p.amount) || 0, description: p.description });
      byContract.set(p.contract_id, arr);
    });
  }
  const rows = list.map((c: any) => {
    const pays = byContract.get(c.id) || [];
    const paid = pays.reduce((s, p) => s + p.amount, 0);
    const total = Number(c.total_value) || 0;
    return {
      date: c.event_date, dateEnd: c.event_date_end && c.event_date_end !== c.event_date ? c.event_date_end : null,
      time: c.event_time ? String(c.event_time).slice(0, 5) : null,
      client: c.clients?.name || 'Cliente', phone: c.clients?.phone || '—',
      status: PAY_LABEL[c.payment_status] || (paid >= total && total > 0 ? 'Quitado' : paid > 0 ? 'Parcial' : 'Pendente'),
      payments: pays.length ? pays.map((p) => `${d2(p.date).slice(0, 5)} ${brlFull(p.amount)}`).join(' · ') : '—',
      total, paid, due: Math.max(0, total - paid),
    };
  });
  return { rows, total: rows.reduce((s, r) => s + r.total, 0), paid: rows.reduce((s, r) => s + r.paid, 0), due: rows.reduce((s, r) => s + r.due, 0) };
}

export interface AccountantData {
  label: string; from: string; to: string;
  festas: { date: string; client: string; cpf: string; total: number; received: number }[];
  recebimentos: { date: string; client: string; cpf: string; party: string; future: boolean; kind: string; method: string; amount: number }[];
  outras: { date: string; description: string; method: string; amount: number }[];
  despesas: { date: string; description: string; category: string; amount: number }[];
  caixa: number; competencia: number; outrasTotal: number; despesasTotal: number; adiantamentos: number;
  porForma: { method: string; amount: number }[];
}

export async function loadAccountant(tenantId: string, ym: string): Promise<AccountantData> {
  const { from, to, label } = monthRange(ym);
  const [pay, man, exp, fest] = await Promise.all([
    db.from('payments').select('amount, date, description, contract_id, contracts(event_date, clients(name, cpf))').eq('tenant_id', tenantId).gte('date', from).lte('date', to).order('date'),
    db.from('manual_entries').select('amount, date, description, payment_method, category').eq('tenant_id', tenantId).gte('date', from).lte('date', to).order('date'),
    db.from('expenses').select('amount, date, description, category, paid, paid_date').eq('tenant_id', tenantId).gte('date', from).lte('date', to).order('date'),
    db.from('contracts').select('id, event_date, total_value, status, clients(name, cpf)').eq('tenant_id', tenantId).gte('event_date', from).lte('event_date', to).order('event_date'),
  ]);
  if (pay.error || man.error || exp.error || fest.error) throw new Error('Não foi possível ler os dados do mês agora.');
  const festasList = (fest.data || []).filter((c: any) => !isCancelled(c.status));
  const received = new Map<string, number>();
  if (festasList.length) {
    const { data: fp } = await db.from('payments').select('contract_id, amount').in('contract_id', festasList.map((c: any) => c.id));
    (fp || []).forEach((p: any) => received.set(p.contract_id, (received.get(p.contract_id) || 0) + (Number(p.amount) || 0)));
  }
  const festas = festasList.map((c: any) => ({ date: c.event_date, client: c.clients?.name || 'Cliente', cpf: c.clients?.cpf || '—', total: Number(c.total_value) || 0, received: received.get(c.id) || 0 }));
  const recebimentos = (pay.data || []).map((p: any) => {
    const party = p.contracts?.event_date || null;
    return {
      date: p.date, client: p.contracts?.clients?.name || '—', cpf: p.contracts?.clients?.cpf || '—',
      party: party ? d2(party) : '—', future: !!party && party > to, kind: kindOf(p.description), method: methodOf(null, p.description), amount: Number(p.amount) || 0,
    };
  });
  const outras = (man.data || []).map((e: any) => ({ date: e.date, description: e.description || e.category || 'Entrada', method: methodOf(e.payment_method), amount: Number(e.amount) || 0 }));
  const despesas = (exp.data || []).filter((e: any) => e.paid !== false).map((e: any) => ({ date: e.paid_date || e.date, description: e.description || 'Despesa', category: e.category || 'Outros', amount: Number(e.amount) || 0 }));
  const caixa = recebimentos.reduce((s, r) => s + r.amount, 0);
  const forma = new Map<string, number>();
  recebimentos.forEach((r) => forma.set(r.method, (forma.get(r.method) || 0) + r.amount));
  return {
    label, from, to, festas, recebimentos, outras, despesas, caixa,
    competencia: festas.reduce((s, f) => s + f.total, 0),
    outrasTotal: outras.reduce((s, o) => s + o.amount, 0),
    despesasTotal: despesas.reduce((s, d) => s + d.amount, 0),
    adiantamentos: recebimentos.filter((r) => r.future).reduce((s, r) => s + r.amount, 0),
    porForma: [...forma.entries()].map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount),
  };
}

// ─────────────────────────── PDF ───────────────────────────

function hexToRgb(hex?: string | null): Rgb {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return [99, 102, 241];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const mix = (c: Rgb, w: number): Rgb => c.map((v) => Math.round(v * w + 255 * (1 - w))) as Rgb;
const darken = (c: Rgb, f: number): Rgb => c.map((v) => Math.round(v * f)) as Rgb;

async function imageData(url?: string | null): Promise<{ data: string; w: number; h: number } | null> {
  if (!url) return null;
  try {
    const blob = await (await fetch(url, { mode: 'cors' })).blob();
    const data: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
    const dims: { w: number; h: number } = await new Promise((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 1, h: 1 }); i.src = data; });
    // jsPDF entende PNG/JPEG; outros formatos passam por um canvas
    if (/^data:image\/(png|jpe?g)/.test(data)) return { data, ...dims };
    const c = document.createElement('canvas'); c.width = dims.w; c.height = dims.h;
    const img = new Image(); img.src = data; await new Promise((r) => { img.onload = r; img.onerror = r; });
    c.getContext('2d')?.drawImage(img, 0, 0);
    return { data: c.toDataURL('image/png'), ...dims };
  } catch { return null; }
}

type Col = { label: string; w: number; align?: 'left' | 'right'; bold?: boolean };

async function makeDoc(tenant: TenantForReport, title: string, subtitle: string, landscape = false) {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const brand = hexToRgb(tenant.settings?.site_design?.colors?.primary || tenant.settings?.primary_color);
  const dark = darken(brand, 0.35);
  const logo = await imageData(tenant.logo_url);

  const header = () => {
    let x = M;
    if (logo) {
      const h = 14; const w = Math.min(46, (logo.w / Math.max(1, logo.h)) * h);
      try { doc.addImage(logo.data, 'PNG', M, 9, w, h); x = M + w + 4; } catch { /* imagem inválida: só o nome */ }
    }
    if (!logo || x === M) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...dark);
      doc.text(tenant.name, M, 18, { maxWidth: W / 2 - M });
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(25, 25, 30);
    doc.text(title, W - M, 15, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110, 110, 120);
    doc.text(subtitle, W - M, 20.5, { align: 'right', maxWidth: W / 2 });
    doc.setDrawColor(...mix(brand, 0.6)); doc.setLineWidth(0.4); doc.line(M, 27, W - M, 27);
  };
  header();
  const st = { y: 33 };

  const ensure = (need: number) => {
    if (st.y + need > H - 16) { doc.addPage(); header(); st.y = 33; return true; }
    return false;
  };

  const kpis = (items: { label: string; value: number; tone?: 'income' | 'expense' | 'neutral' | 'count' }[]) => {
    const gap = 4; const n = items.length; const bw = (W - 2 * M - gap * (n - 1)) / n; const bh = 17;
    ensure(bh + 6);
    items.forEach((it, i) => {
      const x = M + i * (bw + gap);
      doc.setDrawColor(...mix(brand, 0.55)); doc.setFillColor(...mix(brand, 0.05)); doc.setLineWidth(0.35);
      doc.roundedRect(x, st.y, bw, bh, 2.5, 2.5, 'FD');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(110, 110, 120);
      doc.text(it.label.toUpperCase(), x + 3.5, st.y + 5.5, { maxWidth: bw - 6 });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
      const c: Rgb = it.tone === 'income' ? [22, 128, 72] : it.tone === 'expense' ? [196, 43, 43] : [25, 25, 30];
      doc.setTextColor(...c);
      doc.text(it.tone === 'count' ? String(it.value) : brlFull(it.value), x + 3.5, st.y + 13);
    });
    st.y += bh + 7;
  };

  const section = (t: string) => {
    ensure(14);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(25, 25, 30);
    doc.text(t, M, st.y + 3); st.y += 6.5;
  };
  const note = (t: string) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110, 110, 120);
    const lines = doc.splitTextToSize(t, W - 2 * M);
    ensure(lines.length * 3.8 + 2);
    doc.text(lines, M, st.y + 2); st.y += lines.length * 3.8 + 3;
  };

  const table = (cols: Col[], rows: string[][], total?: string[]) => {
    const tw = W - 2 * M; const sum = cols.reduce((s, c) => s + c.w, 0);
    const ws = cols.map((c) => (c.w / sum) * tw);
    const drawHead = () => {
      doc.setFillColor(...dark); doc.rect(M, st.y, tw, 6.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(255, 255, 255);
      let x = M;
      cols.forEach((c, i) => { doc.text(c.label, c.align === 'right' ? x + ws[i] - 2 : x + 2, st.y + 4.3, { align: c.align === 'right' ? 'right' : 'left' }); x += ws[i]; });
      st.y += 6.5;
    };
    ensure(14); drawHead();
    rows.forEach((r, ri) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4);
      const wrapped = r.map((cell, i) => doc.splitTextToSize(cell ?? '', ws[i] - 4) as string[]);
      const lines = Math.max(...wrapped.map((w) => w.length));
      const rh = Math.max(6, lines * 3.3 + 2.6);
      if (ensure(rh + 2)) drawHead();
      if (ri % 2 === 1) { doc.setFillColor(...mix(brand, 0.05)); doc.rect(M, st.y, tw, rh, 'F'); }
      let x = M;
      wrapped.forEach((w, i) => {
        doc.setFont('helvetica', cols[i].bold ? 'bold' : 'normal'); doc.setTextColor(40, 40, 48);
        doc.text(w, cols[i].align === 'right' ? x + ws[i] - 2 : x + 2, st.y + 4, { align: cols[i].align === 'right' ? 'right' : 'left' });
        x += ws[i];
      });
      st.y += rh;
    });
    if (total) {
      if (ensure(8)) drawHead();
      doc.setFillColor(...mix(brand, 0.14)); doc.rect(M, st.y, tw, 7, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(25, 25, 30);
      let x = M;
      total.forEach((cell, i) => { if (cell) doc.text(cell, cols[i].align === 'right' ? x + ws[i] - 2 : x + 2, st.y + 4.6, { align: cols[i].align === 'right' ? 'right' : 'left' }); x += ws[i]; });
      st.y += 7;
    }
    st.y += 6;
  };

  const empty = (t: string) => { note(t); st.y += 1; };

  const finish = (fileName: string) => {
    const pages = doc.getNumberOfPages();
    const now = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const left = [tenant.name, tenant.cnpj ? `CNPJ ${tenant.cnpj}` : null, `gerado em ${now}`].filter(Boolean).join(' · ');
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(140, 140, 150);
      doc.text(left, M, H - 8);
      doc.text(`Página ${p} de ${pages}`, W - M, H - 8, { align: 'right' });
    }
    const blob = doc.output('blob') as Blob;
    return { blob, fileName };
  };

  return { doc, kpis, section, note, table, empty, finish };
}

const slugName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');

export async function financePdf(tenant: TenantForReport, ym: string, data?: FinanceData) {
  const f = data || await loadFinance(tenant.id, ym);
  const r = await makeDoc(tenant, 'Financeiro do mês', f.label);
  r.kpis([{ label: 'Entradas', value: f.totalEntradas, tone: 'income' }, { label: 'Despesas pagas', value: f.totalPagas, tone: 'expense' }, { label: 'Saldo', value: f.saldo, tone: f.saldo >= 0 ? 'income' : 'expense' }]);
  r.section('Despesas por categoria');
  if (f.categorias.length) r.table([{ label: 'Categoria', w: 60, bold: true }, { label: '%', w: 15, align: 'right' }, { label: 'Valor', w: 25, align: 'right' }],
    f.categorias.map((c) => [c.category, `${c.pct}%`, brlFull(c.amount)]), ['Total', '', brlFull(f.totalPagas)]);
  else r.empty('Nenhuma despesa paga neste mês.');
  r.section('Entradas');
  if (f.entradas.length) r.table([{ label: 'Data', w: 13 }, { label: 'Descrição', w: 57 }, { label: 'Forma', w: 14 }, { label: 'Valor', w: 16, align: 'right' }],
    f.entradas.map((e) => [d2(e.date), e.description, e.method, brlFull(e.amount)]), ['Total', '', '', brlFull(f.totalEntradas)]);
  else r.empty('Nenhuma entrada neste mês.');
  r.section('Despesas');
  if (f.despesas.length) r.table([{ label: 'Data', w: 13 }, { label: 'Descrição', w: 39 }, { label: 'Categoria', w: 19 }, { label: 'Situação', w: 13 }, { label: 'Valor', w: 16, align: 'right' }],
    f.despesas.map((d) => [d2(d.date), d.description, d.category, d.paid ? 'Paga' : 'A pagar', brlFull(d.amount)]),
    ['Total', '', '', f.totalAPagar ? `a pagar ${brlFull(f.totalAPagar)}` : '', brlFull(f.totalPagas + f.totalAPagar)]);
  else r.empty('Nenhuma despesa lançada neste mês.');
  return r.finish(`Financeiro_${ym}_-_${slugName(tenant.name)}.pdf`);
}

export async function futurePdf(tenant: TenantForReport, data?: FutureData) {
  const f = data || await loadFuture(tenant.id);
  const r = await makeDoc(tenant, 'Locações futuras', `Todas as datas reservadas a partir de hoje · ${f.rows.length} ${f.rows.length === 1 ? 'reserva' : 'reservas'}`, true);
  r.kpis([{ label: 'Reservas', value: f.rows.length, tone: 'count' }, { label: 'Valor total', value: f.total }, { label: 'Já recebido', value: f.paid, tone: 'income' }, { label: 'Falta receber', value: f.due, tone: 'expense' }]);
  if (f.rows.length) r.table([
    { label: 'Data', w: 11 }, { label: 'Horário', w: 7 }, { label: 'Cliente', w: 22, bold: true }, { label: 'Telefone', w: 12 }, { label: 'Situação', w: 9 },
    { label: 'Sinais e pagamentos', w: 21 }, { label: 'Total', w: 9, align: 'right' }, { label: 'Pago', w: 9, align: 'right' }, { label: 'Falta', w: 9, align: 'right' },
  ], f.rows.map((x) => [x.dateEnd ? `${d2(x.date)} a ${d2(x.dateEnd)}` : d2(x.date), x.time || '—', x.client, x.phone, x.status, x.payments, brlFull(x.total), brlFull(x.paid), brlFull(x.due)]),
  ['Total', '', '', '', '', '', brlFull(f.total), brlFull(f.paid), brlFull(f.due)]);
  else r.empty('Nenhuma data reservada a partir de hoje.');
  return r.finish(`Locacoes_futuras_-_${slugName(tenant.name)}.pdf`);
}

export async function accountantPdf(tenant: TenantForReport, ym: string, data?: AccountantData) {
  const a = data || await loadAccountant(tenant.id, ym);
  const r = await makeDoc(tenant, 'Relatório para o contador', `${d2(a.from)} a ${d2(a.to)} · ${a.label}`, true);
  r.kpis([
    { label: 'Recebido no mês (caixa)', value: a.caixa, tone: 'income' }, { label: 'Festas do mês (competência)', value: a.competencia },
    { label: 'Outras entradas', value: a.outrasTotal }, { label: 'Despesas pagas', value: a.despesasTotal, tone: 'expense' },
  ]);
  r.section(`Festas realizadas no mês (${a.festas.length})`);
  if (a.festas.length) r.table([{ label: 'Data da festa', w: 14 }, { label: 'Cliente', w: 34, bold: true }, { label: 'CPF', w: 16 }, { label: 'Valor da festa', w: 16, align: 'right' }, { label: 'Recebido até hoje', w: 16, align: 'right' }],
    a.festas.map((f) => [d2(f.date), f.client, f.cpf, brlFull(f.total), brlFull(f.received)]), ['Total', '', '', brlFull(a.competencia), brlFull(a.festas.reduce((s, f) => s + f.received, 0))]);
  else r.empty('Nenhuma festa neste mês.');
  r.section(`Recebimentos do mês (${a.recebimentos.length})`);
  if (a.recebimentos.length) r.table([
    { label: 'Pago em', w: 11 }, { label: 'Cliente', w: 24, bold: true }, { label: 'CPF', w: 13 }, { label: 'Referente à festa', w: 16 }, { label: 'Tipo', w: 10 }, { label: 'Forma', w: 10 }, { label: 'Valor', w: 12, align: 'right' },
  ], a.recebimentos.map((x) => [d2(x.date), x.client, x.cpf, x.party === '—' ? '—' : `${x.party}${x.future ? ' (futura)' : ''}`, x.kind, x.method, brlFull(x.amount)]),
  ['Total', a.porForma.map((p) => `${p.method} ${brlFull(p.amount)}`).join(' · ') || '', '', '', '', '', brlFull(a.caixa)]);
  else r.empty('Nenhum recebimento de contrato neste mês.');
  r.section('Outras entradas');
  if (a.outras.length) r.table([{ label: 'Data', w: 12 }, { label: 'Descrição', w: 60 }, { label: 'Forma', w: 14 }, { label: 'Valor', w: 14, align: 'right' }],
    a.outras.map((o) => [d2(o.date), o.description, o.method, brlFull(o.amount)]), ['Total', '', '', brlFull(a.outrasTotal)]);
  else r.empty('Nenhuma outra entrada no mês.');
  r.section('Despesas do mês');
  if (a.despesas.length) r.table([{ label: 'Pago em', w: 12 }, { label: 'Descrição', w: 50 }, { label: 'Categoria', w: 24 }, { label: 'Valor', w: 14, align: 'right' }],
    a.despesas.map((d) => [d2(d.date), d.description, d.category, brlFull(d.amount)]), ['Total', '', '', brlFull(a.despesasTotal)]);
  else r.empty('Nenhuma despesa paga no mês.');
  r.section('Observações para a contabilidade');
  r.note('• Regime de caixa: a receita do mês é o "Recebido no mês" (pagamentos com data neste mês). Regime de competência: é o valor das festas realizadas no mês. O PGDAS-D (Simples Nacional) pede a receita pelos dois critérios.');
  r.note('• Locação de espaço para festas e eventos costuma ser enquadrada como serviço (ISS); confirme o código da atividade com a sua contabilidade. Os dados de cada cliente (nome e CPF) estão nas listas acima para a emissão da nota fiscal.');
  if (a.adiantamentos > 0) r.note(`• Do recebido no mês, ${brlFull(a.adiantamentos)} são pagamentos de festas de meses seguintes (adiantamento de clientes).`);
  if (a.recebimentos.some((x) => x.method === '—')) r.note('• Forma "—": o pagamento foi lançado sem informar se foi Pix, dinheiro ou cartão.');
  return r.finish(`Contador_${ym}_-_${slugName(tenant.name)}.pdf`);
}

/** Baixa o arquivo ou, no celular, abre o compartilhar (WhatsApp, e-mail...). */
export async function deliverPdf({ blob, fileName }: { blob: Blob; fileName: string }, share = false) {
  const file = new File([blob], fileName, { type: 'application/pdf' });
  const nav = navigator as Navigator & { canShare?: (d: any) => boolean };
  if (share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: fileName }); return 'shared'; } catch { /* cancelou: baixa */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
