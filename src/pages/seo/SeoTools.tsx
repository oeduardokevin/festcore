// Ferramentas grátis das páginas de SEO: calculadora da diária, gerador de contrato e modelo de regras.
// Tudo roda no navegador; nada é enviado ao servidor.
import { useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Printer } from 'lucide-react';
import { track } from '@/lib/track';

const brl = (n: number) => (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const num = (v: string) => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[13.5px] font-bold" style={{ color: '#344054' }}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12.5px]" style={{ color: '#667085' }}>{hint}</span>}
    </label>
  );
}
const inputCls = 'h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none focus:ring-2 focus:ring-[#7A5AF8]';
const inputStyle = { border: '1px solid #D0D5DD' };

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 sm:p-8" style={{ border: '2px solid #DDD6FE', boxShadow: '0 20px 40px -28px rgba(91,80,240,0.45)' }}>
      <h2 className="text-[22px] font-extrabold tracking-tight sm:text-[26px]">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function CopyBar({ text, slug }: { text: string; slug: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setOk(true); window.setTimeout(() => setOk(false), 2000); } catch { /* sem permissão */ }
    track('pagina', `ferramenta-copiar-${slug}`);
  };
  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<pre style="white-space:pre-wrap;font:14px/1.6 system-ui,sans-serif;padding:32px;max-width:760px;margin:auto">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`);
    w.document.close(); w.focus(); w.print();
  };
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={copy} className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
        {ok ? <Check size={16} /> : <Copy size={16} />} {ok ? 'Copiado' : 'Copiar texto'}
      </button>
      <button type="button" onClick={print} className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-[14px] font-bold" style={{ border: '1px solid #D0D5DD', color: '#344054' }}>
        <Printer size={16} /> Imprimir
      </button>
    </div>
  );
}

function Output({ text }: { text: string }) {
  return <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-2xl p-4 text-[13.5px] leading-relaxed" style={{ background: '#F9FAFB', border: '1px solid #EAECF0', color: '#344054', fontFamily: 'inherit' }}>{text}</pre>;
}

/* ---------- Calculadora da diária ---------- */
function Calculadora() {
  const [fixo, setFixo] = useState('3000');
  const [porFesta, setPorFesta] = useState('250');
  const [festas, setFestas] = useState('8');
  const [margem, setMargem] = useState('40');
  const r = useMemo(() => {
    const f = Math.max(1, num(festas));
    const minimo = num(fixo) / f + num(porFesta);
    const sugerido = minimo * (1 + num(margem) / 100);
    const arred = (x: number) => Math.ceil(x / 10) * 10;
    return { minimo: arred(minimo), sugerido: arred(sugerido), sabado: arred(sugerido * 1.15), sextaDomingo: arred(sugerido * 0.95), semana: arred(sugerido * 0.7), mes: arred(sugerido * f - num(fixo) - num(porFesta) * f) };
  }, [fixo, porFesta, festas, margem]);
  return (
    <Panel title="Calcule a sua diária">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Custos fixos do mês (R$)" hint="Aluguel, contas, manutenção, pró-labore"><input inputMode="decimal" className={inputCls} style={inputStyle} value={fixo} onChange={(e) => setFixo(e.target.value)} /></Field>
        <Field label="Custo de cada festa (R$)" hint="Limpeza, água, luz, material"><input inputMode="decimal" className={inputCls} style={inputStyle} value={porFesta} onChange={(e) => setPorFesta(e.target.value)} /></Field>
        <Field label="Festas por mês" hint="A média de um mês normal"><input inputMode="numeric" className={inputCls} style={inputStyle} value={festas} onChange={(e) => setFestas(e.target.value)} /></Field>
        <Field label="Margem de lucro (%)"><input inputMode="numeric" className={inputCls} style={inputStyle} value={margem} onChange={(e) => setMargem(e.target.value)} /></Field>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl p-4" style={{ background: '#F9FAFB', border: '1px solid #EAECF0' }}>
          <p className="text-[13px] font-bold" style={{ color: '#667085' }}>Valor mínimo por festa</p>
          <p className="mt-1 text-[26px] font-extrabold">{brl(r.minimo)}</p>
          <p className="text-[12.5px]" style={{ color: '#667085' }}>Abaixo disso, o salão dá prejuízo.</p>
        </div>
        <div className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          <p className="text-[13px] font-bold text-white/80">Diária sugerida</p>
          <p className="mt-1 text-[26px] font-extrabold">{brl(r.sugerido)}</p>
          <p className="text-[12.5px] text-white/80">Lucro estimado no mês: {brl(r.mes)}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2 text-[14px] sm:grid-cols-3">
        {[['Sábado', r.sabado], ['Sexta e domingo', r.sextaDomingo], ['Segunda a quinta', r.semana]].map(([l, v]) => (
          <div key={l as string} className="flex items-center justify-between rounded-xl px-3.5 py-2.5" style={{ border: '1px solid #EAECF0' }}>
            <span style={{ color: '#475467' }}>{l}</span><b>{brl(v as number)}</b>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12.5px]" style={{ color: '#667085' }}>Sugestão por dia: sábado +15%, sexta e domingo −5%, dias de semana −30% sobre a diária. Ajuste à sua região.</p>
    </Panel>
  );
}

/* ---------- Gerador de contrato ---------- */
function Contrato() {
  const [d, setD] = useState({ espaco: '', locador: '', doc: '', endereco: '', cidade: '', valor: '1500', sinal: '30', saldoDias: '7', inicio: '18:00', fim: '23:00', convidados: '100', caucao: '300', cancelDias: '30' });
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const v = num(d.valor); const s = Math.round(v * num(d.sinal) / 100);
  const or = (x: string, ph: string) => x.trim() || ph;
  const text = `CONTRATO DE LOCAÇÃO DE ESPAÇO PARA EVENTO

LOCADOR: ${or(d.locador, '[nome do locador]')}, CPF/CNPJ ${or(d.doc, '[documento]')}, responsável pelo espaço ${or(d.espaco, '[nome do espaço]')}, situado em ${or(d.endereco, '[endereço do espaço]')}.

LOCATÁRIO: [nome completo], CPF [número], residente em [endereço], telefone [número].

1. OBJETO
1.1. Locação do espaço ${or(d.espaco, '[nome do espaço]')} para a realização de evento no dia [data], das ${d.inicio} às ${d.fim}.
1.2. O número máximo de convidados é de ${d.convidados} pessoas, incluindo crianças e equipe de fornecedores.

2. VALOR E PAGAMENTO
2.1. O valor da locação é de ${brl(v)}.
2.2. Na assinatura deste contrato, o LOCATÁRIO paga o sinal de ${d.sinal}% (${brl(s)}), que garante a reserva da data.
2.3. O saldo de ${brl(v - s)} deve ser pago até ${d.saldoDias} dias antes do evento.

3. USO DO ESPAÇO
3.1. O LOCATÁRIO é responsável pelo evento e deve permanecer, ou indicar um responsável maior de idade, durante todo o período.
3.2. O som deve respeitar a legislação municipal e ser encerrado no horário de término.
3.3. É proibido obstruir extintores, saídas de emergência e quadros de energia.
3.4. Itens de decoração não podem ser fixados com pregos, fitas ou colas que danifiquem paredes e móveis.
3.5. A permanência após as ${d.fim} só é permitida com autorização do LOCADOR e cobrança de hora extra.

4. CAUÇÃO, VISTORIA E DANOS
4.1. O LOCATÁRIO deposita caução de ${brl(num(d.caucao))}, devolvida em até 3 dias úteis após a vistoria de saída, se não houver danos.
4.2. O espaço será vistoriado na entrega e na devolução, com registro por fotos.
4.3. Danos ao imóvel, móveis e equipamentos, causados pelo LOCATÁRIO, convidados ou fornecedores, serão cobrados pelo valor do conserto ou reposição, podendo ser descontados da caução.

5. CANCELAMENTO E TROCA DE DATA
5.1. Cancelamentos com mais de ${d.cancelDias} dias de antecedência: [condição de devolução do sinal].
5.2. Cancelamentos com menos de ${d.cancelDias} dias: [condição].
5.3. A troca de data depende de disponibilidade e deve ser pedida com antecedência mínima de [prazo].

6. DISPOSIÇÕES GERAIS
6.1. O LOCATÁRIO declara ter lido e aceito as regras de uso do espaço, que fazem parte deste contrato.
6.2. Fica eleito o foro da comarca de ${or(d.cidade, '[cidade]')} para resolver qualquer questão deste contrato.

${or(d.cidade, '[cidade]')}, [data].

_____________________________          _____________________________
LOCADOR                                LOCATÁRIO

Modelo genérico gerado em festcore.com.br. Revise com um advogado antes de usar.`;
  return (
    <Panel title="Gere o seu contrato">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome do espaço"><input className={inputCls} style={inputStyle} value={d.espaco} onChange={set('espaco')} placeholder="Ex.: Espaço Jardim" /></Field>
        <Field label="Nome do locador"><input className={inputCls} style={inputStyle} value={d.locador} onChange={set('locador')} /></Field>
        <Field label="CPF ou CNPJ do locador"><input className={inputCls} style={inputStyle} value={d.doc} onChange={set('doc')} /></Field>
        <Field label="Cidade (foro)"><input className={inputCls} style={inputStyle} value={d.cidade} onChange={set('cidade')} /></Field>
        <div className="sm:col-span-2"><Field label="Endereço do espaço"><input className={inputCls} style={inputStyle} value={d.endereco} onChange={set('endereco')} /></Field></div>
        <Field label="Valor da locação (R$)"><input inputMode="decimal" className={inputCls} style={inputStyle} value={d.valor} onChange={set('valor')} /></Field>
        <Field label="Sinal (%)"><input inputMode="numeric" className={inputCls} style={inputStyle} value={d.sinal} onChange={set('sinal')} /></Field>
        <Field label="Saldo até quantos dias antes"><input inputMode="numeric" className={inputCls} style={inputStyle} value={d.saldoDias} onChange={set('saldoDias')} /></Field>
        <Field label="Máximo de convidados"><input inputMode="numeric" className={inputCls} style={inputStyle} value={d.convidados} onChange={set('convidados')} /></Field>
        <Field label="Início da festa"><input type="time" className={inputCls} style={inputStyle} value={d.inicio} onChange={set('inicio')} /></Field>
        <Field label="Fim da festa"><input type="time" className={inputCls} style={inputStyle} value={d.fim} onChange={set('fim')} /></Field>
        <Field label="Caução (R$)"><input inputMode="decimal" className={inputCls} style={inputStyle} value={d.caucao} onChange={set('caucao')} /></Field>
        <Field label="Prazo de cancelamento (dias)"><input inputMode="numeric" className={inputCls} style={inputStyle} value={d.cancelDias} onChange={set('cancelDias')} /></Field>
      </div>
      <div className="mt-6"><Output text={text} /><CopyBar text={text} slug="contrato" /></div>
    </Panel>
  );
}

/* ---------- Modelo de regras ---------- */
const RULES: { id: string; text: (v: Record<string, string>) => string; on: boolean }[] = [
  { id: 'horario', on: true, text: (v) => `A festa acontece das ${v.inicio} às ${v.fim}. A montagem pode começar a partir das ${v.montagem}.` },
  { id: 'convidados', on: true, text: (v) => `O número máximo é de ${v.convidados} convidados, incluindo crianças.` },
  { id: 'responsavel', on: true, text: () => 'Um responsável maior de idade deve permanecer no espaço durante todo o evento.' },
  { id: 'som', on: true, text: (v) => `O som deve ser mantido em volume moderado e desligado às ${v.fim}, respeitando a vizinhança.` },
  { id: 'seguranca', on: true, text: () => 'É proibido obstruir extintores, saídas de emergência e quadros de energia.' },
  { id: 'decoracao', on: true, text: () => 'Não é permitido usar pregos, fita adesiva ou cola nas paredes e móveis. Use apenas os pontos de fixação indicados.' },
  { id: 'confete', on: true, text: () => 'Não é permitido confete, purpurina, fogos de artifício ou velas fora do bolo.' },
  { id: 'fornecedores', on: true, text: () => 'Os fornecedores devem respeitar os horários do espaço e são de responsabilidade do contratante.' },
  { id: 'piscina', on: false, text: () => 'O uso da piscina e dos brinquedos é de responsabilidade dos pais e responsáveis. Crianças devem estar sempre acompanhadas.' },
  { id: 'fumar', on: true, text: () => 'É proibido fumar nas áreas fechadas.' },
  { id: 'limpeza', on: true, text: () => 'O espaço deve ser devolvido sem lixo espalhado. A limpeza básica está incluída; sujeira excessiva será cobrada.' },
  { id: 'danos', on: true, text: () => 'Danos ao imóvel, móveis e equipamentos serão cobrados do contratante pelo valor do conserto ou reposição.' },
  { id: 'caucao', on: true, text: (v) => `A caução de R$ ${v.caucao} é devolvida em até 3 dias úteis após a vistoria de saída, se não houver danos.` },
  { id: 'chaves', on: false, text: () => 'A entrega e a devolução das chaves são feitas com vistoria e assinatura do termo de entrega.' },
];

function Regras() {
  const [v, setV] = useState({ espaco: '', inicio: '18:00', fim: '23:00', montagem: '14:00', convidados: '100', caucao: '300' });
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(RULES.map((r) => [r.id, r.on])));
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const chosen = RULES.filter((r) => on[r.id]);
  const text = `REGRAS DE USO${v.espaco.trim() ? ` — ${v.espaco.trim().toUpperCase()}` : ''}\n\n${chosen.map((r, i) => `${i + 1}. ${r.text(v)}`).join('\n')}\n\nAo reservar, o contratante declara ter lido e aceito estas regras.`;
  return (
    <Panel title="Monte o seu regulamento">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-3"><Field label="Nome do espaço"><input className={inputCls} style={inputStyle} value={v.espaco} onChange={set('espaco')} placeholder="Ex.: Espaço Jardim" /></Field></div>
        <Field label="Início da festa"><input type="time" className={inputCls} style={inputStyle} value={v.inicio} onChange={set('inicio')} /></Field>
        <Field label="Fim da festa"><input type="time" className={inputCls} style={inputStyle} value={v.fim} onChange={set('fim')} /></Field>
        <Field label="Montagem a partir de"><input type="time" className={inputCls} style={inputStyle} value={v.montagem} onChange={set('montagem')} /></Field>
        <Field label="Máximo de convidados"><input inputMode="numeric" className={inputCls} style={inputStyle} value={v.convidados} onChange={set('convidados')} /></Field>
        <Field label="Caução (R$)"><input inputMode="decimal" className={inputCls} style={inputStyle} value={v.caucao} onChange={set('caucao')} /></Field>
      </div>
      <p className="mt-6 text-[13.5px] font-bold" style={{ color: '#344054' }}>Regras que valem no seu espaço</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {RULES.map((r) => (
          <label key={r.id} className="flex cursor-pointer gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] leading-snug" style={{ border: `1px solid ${on[r.id] ? '#C4B5FD' : '#EAECF0'}`, background: on[r.id] ? '#F5F3FF' : '#fff', color: '#344054' }}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#5B50F0]" checked={!!on[r.id]} onChange={(e) => setOn({ ...on, [r.id]: e.target.checked })} />
            <span>{r.text(v)}</span>
          </label>
        ))}
      </div>
      <div className="mt-6"><Output text={text} /><CopyBar text={text} slug="regras" /></div>
    </Panel>
  );
}

export default function SeoTool({ tool }: { tool: string }) {
  if (tool === 'calculadora') return <Calculadora />;
  if (tool === 'contrato') return <Contrato />;
  if (tool === 'regras') return <Regras />;
  return null;
}
