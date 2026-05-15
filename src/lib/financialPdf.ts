const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR");

interface FinancialPdfData {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  recebidoMes: number;
  despesasMes: number;
  lucroAtual: number;
  lucroProjetado: number;
  receitaProjetada: number;
  aReceberMes: number;
  aReceberTotal: number;
  compromissos90d: number;
  margem: number;
  caixaAtual: number;
  companyName?: string;
}

export async function exportFinancialPDF(data: FinancialPdfData) {
  const { default: jsPDF } = await import("jspdf");

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const M = 20;
  let y = 0;

  // ── Header ──────────────────────────────────────────────────────────────
  doc.setFillColor(30, 58, 43);
  doc.rect(0, 0, w, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text("RELATÓRIO FINANCEIRO", M, 16);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const company = data.companyName || "FestCore CRM";
  doc.text(company, M, 25);
  doc.text(`Emitido em: ${new Date().toLocaleDateString("pt-BR")}`, w - M, 25, { align: "right" });

  doc.setFontSize(8);
  const periodo = `Período: ${fmtDate(data.periodStart)} – ${fmtDate(data.periodEnd)}`;
  doc.text(periodo, M, 33);

  y = 50;

  // ── Section helper ───────────────────────────────────────────────────────
  const section = (title: string) => {
    doc.setFillColor(240, 245, 242);
    doc.rect(M, y - 4, w - M * 2, 7, "F");
    doc.setTextColor(30, 58, 43);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(title, M + 2, y + 0.5);
    y += 8;
    doc.setTextColor(40, 40, 40);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
  };

  const row = (label: string, value: string, bold = false, color?: [number, number, number]) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    if (color) doc.setTextColor(...color);
    else doc.setTextColor(60, 60, 60);
    doc.text(label, M + 2, y);
    doc.setTextColor(color ? color[0] : 40, color ? color[1] : 40, color ? color[2] : 40);
    doc.text(value, w - M, y, { align: "right" });
    y += 6;
  };

  const divider = () => {
    doc.setDrawColor(200, 210, 204);
    doc.line(M, y - 1, w - M, y - 1);
    y += 2;
  };

  // ── DRE ─────────────────────────────────────────────────────────────────
  section("DRE — Demonstrativo de Resultado");
  row("Receita recebida no período", BRL(data.recebidoMes));
  row("(-) Despesas no período", BRL(data.despesasMes));
  divider();
  const lucroColor: [number, number, number] = data.lucroAtual >= 0 ? [20, 130, 70] : [180, 40, 40];
  row("Lucro líquido", BRL(data.lucroAtual), true, lucroColor);
  row("Margem líquida", `${data.margem.toFixed(1)}%`, false, lucroColor);
  y += 4;

  // ── Projeção ─────────────────────────────────────────────────────────────
  section("Projeção do Período");
  row("Receita projetada (recebido + a receber)", BRL(data.receitaProjetada));
  row("Lucro projetado", BRL(data.lucroProjetado), true, data.lucroProjetado >= 0 ? [20, 130, 70] : [180, 40, 40]);
  y += 4;

  // ── Contas a receber ─────────────────────────────────────────────────────
  section("Contas a Receber");
  row("A receber no período (contratos)", BRL(data.aReceberMes));
  row("A receber total (todos os contratos ativos)", BRL(data.aReceberTotal));
  y += 4;

  // ── Contas a pagar ───────────────────────────────────────────────────────
  section("Contas a Pagar");
  row("Compromissos próximos 90 dias", BRL(data.compromissos90d));
  y += 4;

  // ── Caixa ────────────────────────────────────────────────────────────────
  section("Posição de Caixa");
  row("Caixa atual estimado", BRL(data.caixaAtual), true, data.caixaAtual >= 0 ? [20, 130, 70] : [180, 40, 40]);
  y += 8;

  // ── Footer ───────────────────────────────────────────────────────────────
  doc.setDrawColor(180, 200, 188);
  doc.line(M, y, w - M, y);
  y += 5;
  doc.setFontSize(7);
  doc.setTextColor(150, 150, 150);
  doc.text("Relatório gerado automaticamente pelo FestCore CRM. Valores baseados nos lançamentos do período selecionado.", M, y);

  const filename = `financeiro_${data.periodStart}_${data.periodEnd}.pdf`;
  doc.save(filename);
}
