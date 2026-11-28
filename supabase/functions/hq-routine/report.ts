// Rotinas de marketing: períodos, texto dos números (SEM IA) e instruções para a análise da IA.
// Arquivo puro (sem Deno nem rede) para poder ser testado. Os números do relatório saem daqui, nunca da IA.
export type Kind = "daily" | "weekly" | "monthly";
export type Row = Record<string, any>;

export const KINDS: Kind[] = ["daily", "weekly", "monthly"];
export const KIND_LABEL: Record<Kind, string> = { daily: "Diária", weekly: "Semanal", monthly: "Mensal" };

const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const fmtDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12

export type Periods = { from: string; to: string; pfrom: string; pto: string; title: string };
/** Períodos sempre FECHADOS (o dia de hoje ainda está incompleto). today = AAAA-MM-DD no fuso de Brasília. */
export function periodsFor(kind: Kind, today: string): Periods {
  if (kind === "daily") {
    const d = addDays(today, -1);
    return { from: d, to: d, pfrom: addDays(d, -1), pto: addDays(d, -1), title: `Marketing — dia ${fmtDay(d)}` };
  }
  if (kind === "weekly") {
    const to = addDays(today, -1), from = addDays(to, -6);
    return { from, to, pfrom: addDays(from, -7), pto: addDays(from, -1), title: `Marketing — semana de ${fmtDay(from)} a ${fmtDay(to)}` };
  }
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const from = `${py}-${String(pm).padStart(2, "0")}-01`;
  const to = `${py}-${String(pm).padStart(2, "0")}-${String(lastDayOfMonth(py, pm)).padStart(2, "0")}`;
  const ppy = pm === 1 ? py - 1 : py, ppm = pm === 1 ? 12 : pm - 1;
  return { from, to, pfrom: `${ppy}-${String(ppm).padStart(2, "0")}-01`, pto: `${ppy}-${String(ppm).padStart(2, "0")}-${String(lastDayOfMonth(ppy, ppm)).padStart(2, "0")}`,
    title: `Reunião mensal de marketing — ${String(pm).padStart(2, "0")}/${py}` };
}

const brl = (v: number | null | undefined) => (v == null || !isFinite(v) ? "—" : `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const int = (v: number | null | undefined) => (v == null || !isFinite(v) ? "—" : v.toLocaleString("pt-BR"));
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);

export function hasData(snap: Row): boolean {
  const m = snap?.marketing; if (!m) return false;
  return num(m.gasto?.periodo) > 0 || num(m.metricas?.visitantes_site) > 0 || num(m.metricas?.cadastros) > 0 || num(m.metricas?.pagantes) > 0;
}

/** Texto dos números do período. Tudo calculado aqui; "—" quando não há como calcular. */
export function buildNumbers(kind: Kind, snap: Row): string {
  const p = snap.periodo ?? {}, m = snap.marketing ?? {}, a = snap.marketing_anterior ?? {};
  const x = m.metricas ?? {}, y = a.metricas ?? {};
  const g = num(m.gasto?.periodo), gp = num(a.gasto?.periodo);
  const cac = num(x.pagantes) > 0 ? g / num(x.pagantes) : null;
  const cacP = num(y.pagantes) > 0 ? gp / num(y.pagantes) : null;
  const L: string[] = [];
  if (snap.dados_meta_problema) L.push(`> ⚠ Dados incompletos: ${snap.dados_meta_problema} Os números abaixo podem estar desatualizados.`, "");
  L.push(`## Números (${fmtDay(p.de)} a ${fmtDay(p.ate)}${kind === "daily" ? "" : ""})`);
  L.push("Gasto, cliques e leads vêm da Meta (janela de atribuição dela). Visitantes, contas e pagantes são medidos pelo FestCore. Entre parênteses, o período anterior.", "");
  L.push(`- Gasto (Meta): ${brl(g)} (${brl(gp)})`);
  L.push(`- Cliques no link (Meta): ${int(num(m.metricas?.cliques))} (${int(num(a.metricas?.cliques))})`);
  L.push(`- Visitantes no site: ${int(num(x.visitantes_site))} (${int(num(y.visitantes_site))})`);
  L.push(`- Abriram a tela de cadastro: ${int(num(x.abriram_cadastro))} (${int(num(y.abriram_cadastro))})`);
  L.push(`- Contas criadas: ${int(num(x.cadastros))} (${int(num(y.cadastros))}) · sem origem registrada: ${int(num(x.cadastros_sem_origem))}`);
  L.push(`- Clientes pagantes (primeiro pagamento no período): ${int(num(x.pagantes))} (${int(num(y.pagantes))})`);
  L.push(`- CAC: ${cac == null ? "— (sem pagante no período)" : brl(cac)} (${cacP == null ? "—" : brl(cacP)})`);
  L.push(`- MRR novo: ${brl(num(x.mrr_novo))} (${brl(num(y.mrr_novo))})`);
  const camps: Row[] = (m.campanhas ?? []).slice(0, 5);
  if (camps.length) {
    L.push("", "### Por campanha (primeiro toque / último toque não direto)");
    for (const c of camps) {
      const pg = num(c.pag_primeiro);
      L.push(`- ${c.nome}${c.na_meta ? "" : " (só link, sem campanha da Meta ligada)"}: gasto ${c.na_meta ? brl(num(c.gasto)) : "—"} · visitantes ${int(num(c.visitantes))} · contas ${int(num(c.cad_primeiro))}/${int(num(c.cad_ultimo))} · pagantes ${int(pg)}/${int(num(c.pag_ultimo))} · CAC ${c.na_meta && pg > 0 ? brl(num(c.gasto) / pg) : "—"}`);
    }
  }
  const alerts: Row[] = snap.alertas ?? [];
  L.push("", "### Alertas agora");
  if (!alerts.length) L.push("- Nenhum alerta.");
  for (const al of alerts) L.push(`- ${al.title}: ${al.text}`);
  return L.join("\n");
}

const WORDS: Record<Kind, number> = { daily: 120, weekly: 250, monthly: 400 };
export const MAX_TOKENS: Record<Kind, number> = { daily: 450, weekly: 700, monthly: 1000 };

/** Dados compactos que a IA recebe (sem séries longas), para custar pouco. */
export function compactSnap(snap: Row): Row {
  const strip = (mk: Row | undefined) => mk && ({ gasto: mk.gasto, metricas: mk.metricas, campanhas: (mk.campanhas ?? []).slice(0, 8).map(({ k: _k, links: _l, ...c }: Row) => c) });
  return { periodo: snap.periodo, marketing: strip(snap.marketing), marketing_anterior: strip(snap.marketing_anterior), alertas: snap.alertas, regras: snap.regras, dados_meta_problema: snap.dados_meta_problema, financeiro: snap.financeiro };
}

export function buildPrompt(kind: Kind, snap: Row): { system: string; user: string } {
  const volume = num(snap.marketing?.metricas?.visitantes_site), pag = num(snap.marketing?.metricas?.pagantes);
  const system = `Você é o analista de marketing do FestCore (SaaS para espaços de eventos), escrevendo para Eduardo, o CEO. Português do Brasil, direto, sem jargão.
REGRAS (obrigatórias):
- Use APENAS os números do JSON abaixo. Não invente, não estime, não arredonde para melhor. Os números do período já estão no relatório; você escreve só a ANÁLISE.
- Se o JSON não tem um dado, diga que não há dado. Hipóteses devem ser marcadas como "hipótese".
- Amostra pequena: com menos de 30 visitantes no período ou nenhum pagante, diga claramente que ainda é cedo para concluir; não declare campanha vencedora ou perdedora e não trate CAC/ROAS como confiáveis.
- ${snap.dados_meta_problema ? "ATENÇÃO: há problema nos dados da Meta (" + snap.dados_meta_problema + "). Não recomende mudar verba; recomende só normalizar a sincronização." : "Dados da Meta em dia."}
- Você NÃO executa nada na Meta. Qualquer mudança de verba, pausa, retomada, nova campanha ou teste A/B é só uma SUGESTÃO para o CEO decidir e precisa de pedido de aprovação; respeite as regras de proteção do JSON (limites, aumento máximo).
- Máximo de ${WORDS[kind]} palavras. Use exatamente estes títulos em markdown: "## Leitura do período", "## Pontos de atenção", "## Sugestões (para você decidir)"${kind === "monthly" ? ', "## Plano para o próximo mês"' : ""}. Sugestões: no máximo 3, curtas, cada uma ligada a um número do JSON.`;
  const user = `Tipo de rotina: ${KIND_LABEL[kind]}. Visitantes no período: ${volume}. Pagantes: ${pag}.\nDADOS (JSON):\n${JSON.stringify(compactSnap(snap))}`;
  return { system, user };
}
