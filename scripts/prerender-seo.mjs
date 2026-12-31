// Roda depois do `vite build`: grava dist/<slug>/index.html de cada página de SEO com título, descrição,
// canonical, dados estruturados e o texto já no HTML (o Google lê sem rodar o app), e gera dist/sitemap.xml.
// Também grava dist/planos/index.html e dist/para/<segmento>/index.html (páginas do app que estão no sitemap),
// com o mesmo texto que os componentes Plans e SegmentPage mostram.
// O app React substitui esse conteúdo ao abrir, com o mesmo texto.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ORIGIN = 'https://festcore.com.br';
const pages = JSON.parse(readFileSync(join(root, 'src/pages/seo/seo-pages.json'), 'utf8'));
const base = readFileSync(join(dist, 'index.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  if (!re.test(html)) throw new Error(`meta ${key} não encontrada no index.html`);
  return html.replace(re, tag);
}

function cut(html, start, until) {
  const i = html.indexOf(start);
  if (i < 0) return html;
  const j = html.indexOf(until, i);
  if (j < 0) throw new Error(`fim de ${start} não encontrado`);
  return html.slice(0, i) + html.slice(j);
}

function body(p) {
  const bySlug = Object.fromEntries(pages.map((x) => [x.slug, x]));
  const sections = p.sections.map((s) =>
    `<section><h2>${esc(s.h2)}</h2>${(s.p || []).map((t) => `<p>${esc(t)}</p>`).join('')}${s.list ? `<ul>${s.list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${s.links ? `<ul>${s.links.map((x) => `<li><a href="/${x.slug}">${esc(x.h1)}</a> — ${esc(x.metaDesc)}</li>`).join('')}</ul>` : ''}</section>`).join('');
  const faq = p.faq.length ? `<section><h2>Perguntas frequentes</h2>${p.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>` : '';
  const related = p.related.length === 0 ? '' : `<nav aria-label="Veja também"><ul>${p.related.map((r) => `<li><a href="/${r}">${esc(bySlug[r].h1)}</a></li>`).join('')}</ul></nav>`;
  const others = `<nav aria-label="Páginas"><ul>${pages.filter((x) => x.slug !== p.slug && x.group !== 'cidade').map((x) => `<li><a href="/${x.slug}">${esc(x.menu)}</a></li>`).join('')}<li><a href="/planos">Planos e preços</a></li><li><a href="/">FestCore</a></li></ul></nav>`;
  return `<div style="max-width:760px;margin:0 auto;padding:96px 20px 40px;font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#101828;line-height:1.6">`
    + `<nav aria-label="Você está em"><a href="/">Início</a> › ${esc(p.menu)}</nav>`
    + `<main><p>${esc(p.eyebrow)}</p><h1>${esc(p.h1)}</h1><p>${esc(p.lead)}</p>`
    + `<p><a href="https://app.festcore.com.br/cadastro">Testar grátis por 30 dias</a> · <a href="/planos">Ver planos e preços</a></p>`
    + sections + faq + `</main>` + related + others + `</div>`;
}

// Página inteira: index.html do build com título, descrição, canonical, dados estruturados e o texto em #root.
function shell({ path, title, desc, ld, html: bodyHtml }) {
  const url = `${ORIGIN}${path}`;
  let html = base.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = setMeta(html, 'name', 'description', desc);
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', desc);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', desc);
  const head = `<link rel="canonical" href="${url}" />\n${ld.map((o) => `<script type="application/ld+json">${json(o)}</script>`).join('\n')}\n</head>`;
  html = html.replace('</head>', head);
  // Telas estáticas da home e do cadastro não fazem sentido aqui (e trariam outro <h1>).
  html = cut(html, '<div id="fc-static" aria-hidden="true">', '<!-- Tela de cadastro');
  html = cut(html, '<div id="fc-static-cad" aria-hidden="true">', '<script>');
  if (!html.includes('<div id="root"></div>')) throw new Error('div#root não encontrada');
  return html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
}

const SOFTWARE_LD = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'FestCore', applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web, Android, iOS', url: ORIGIN, description: 'Site de reservas e sistema para espaços de festas: agenda, contratos, Pix e financeiro.',
  offers: { '@type': 'AggregateOffer', priceCurrency: 'BRL', lowPrice: '99', highPrice: '199', offerCount: 3 } };
const webPageLd = (title, desc, url) => ({ '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url, inLanguage: 'pt-BR',
  isPartOf: { '@type': 'WebSite', name: 'FestCore', url: ORIGIN } });
const crumbsLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });

function page(p) {
  const url = `${ORIGIN}/${p.slug}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: p.metaTitle, description: p.metaDesc, url, inLanguage: 'pt-BR',
      isPartOf: { '@type': 'WebSite', name: 'FestCore', url: ORIGIN } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'FestCore', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: p.menu, item: url }] },
    { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'FestCore', applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS', url: ORIGIN, description: 'Site de reservas e sistema para espaços de festas: agenda, contratos, Pix e financeiro.',
      offers: { '@type': 'AggregateOffer', priceCurrency: 'BRL', lowPrice: '99', highPrice: '199', offerCount: 3 } },
  ];
  if (p.faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  return shell({ path: `/${p.slug}`, title: p.metaTitle, desc: p.metaDesc, ld, html: body(p) });
}

// Índice /guias com todas as páginas.
function hub() {
  const groups = [['ferramenta', 'Ferramentas grátis'], ['guia', 'Guias para o seu espaço'], ['recurso', 'Recursos do FestCore'], ['espaco', 'FestCore para cada tipo de espaço']];
  const fake = { slug: 'guias', menu: 'Guias', metaTitle: 'Guias e ferramentas grátis para salão de festas | FestCore',
    metaDesc: 'Guias práticos e ferramentas grátis para quem aluga salão de festas, chácara ou espaço de eventos: preço, contrato, regras, divulgação e organização.',
    eyebrow: 'Guias e ferramentas', h1: 'Guias e ferramentas grátis para quem aluga espaço de festas',
    lead: 'Preço da diária, contrato, regras, divulgação e organização das reservas, explicados de forma prática.',
    sections: [...groups.map(([g, t]) => ({ h2: t, links: pages.filter((p) => p.group === g) })).filter((s) => s.links.length), ...(pages.some((p) => p.group === 'cidade') ? [{ h2: 'Por cidade', p: ['Informações para quem aluga espaço de festas em cada cidade.'], links: [{ slug: 'cidades', h1: 'FestCore nas cidades do Brasil', metaDesc: 'Veja a página da sua cidade.' }] }] : [])], faq: [], related: [] };
  return fake;
}

// Índice /cidades (só existe quando há páginas de cidade). As páginas de cidade não aparecem no menu nem no rodapé.
const cities = pages.filter((p) => p.group === 'cidade');
function citiesHub() {
  const ufs = [...new Set(cities.map((c) => c.uf))].sort();
  return { slug: 'cidades', menu: 'Cidades', metaTitle: 'FestCore nas cidades do Brasil | Sistema para salão de festas',
    metaDesc: 'Sistema e site de reservas para salões de festas, chácaras e espaços de eventos nas cidades do Brasil. Veja a página da sua cidade.',
    eyebrow: 'Cidades', h1: 'FestCore para espaços de festas em todo o Brasil',
    lead: 'O FestCore funciona em qualquer cidade. Nestas páginas você encontra informações para quem aluga espaço de festas em cada região.',
    sections: ufs.map((uf) => ({ h2: uf, links: cities.filter((c) => c.uf === uf).sort((a, b) => a.city.localeCompare(b.city, 'pt-BR')) })), faq: [], related: [] };
}

for (const p of [...pages, hub(), ...(cities.length ? [citiesHub()] : [])]) {
  const out = join(dist, p.slug, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page(p));
}

// ─── /planos e /para/<segmento>: mesmo conteúdo dos componentes do app ───
// Lê os dados direto do código (src/lib/plans.ts e src/pages/landing/segments.ts), para o texto nunca divergir.
async function loadTs(file, stubs = '') {
  let src = readFileSync(join(root, file), 'utf8');
  src = src.replace(/^import\s[^;]*;\s*$/gm, ''); // tira imports (supabase etc.); o que é usado só dentro de funções vira stub
  const out = ts.transpileModule(stubs + src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(out).toString('base64')}`);
}
const { PLANS, COMPARISON, PRICING_FAQ } = await loadTs('src/lib/plans.ts', 'const supabase = null; const openEmbeddedCheckout = () => {};\n');
const { SEGMENTS } = await loadTs('src/pages/landing/segments.ts');
const brlInt = (v) => `R$ ${Number(v).toLocaleString('pt-BR')}`;
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
function grab(file, re, what) {
  const m = readFileSync(join(root, file), 'utf8').match(re);
  if (!m) throw new Error(`${what} não encontrado em ${file} (o prerender de /planos e /para/* lê esse texto do componente)`);
  return strip(m[1]);
}
const wrap = (inner) => `<div style="max-width:760px;margin:0 auto;padding:96px 20px 40px;font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#101828;line-height:1.6">${inner}</div>`;
const navAll = `<nav aria-label="Páginas"><ul><li><a href="/">FestCore</a></li><li><a href="/planos">Planos e preços</a></li>${SEGMENTS.map((s) => `<li><a href="/para/${s.slug}">${esc(s.name)}</a></li>`).join('')}<li><a href="/guias">Guias e ferramentas</a></li></ul></nav>`;

function plansPage() {
  const title = 'Planos e preços — FestCore'; // mesmo título que src/pages/Plans.tsx coloca
  const h1 = grab('src/pages/Plans.tsx', /<h1[^>]*>([\s\S]*?)<\/h1>/, 'título (h1)');
  const sub = grab('src/pages/Plans.tsx', /<\/h1>\s*<p[^>]*>([\s\S]*?)<\/p>/, 'texto abaixo do título');
  const guarantees = [...readFileSync(join(root, 'src/components/billing/PricingTable.tsx'), 'utf8')
    .matchAll(/\{ icon: \w+, title: '([^']+)', text: '([^']+)' \}/g)].map((m) => ({ title: m[1], text: m[2] }));
  if (guarantees.length < 3) throw new Error('garantias não encontradas em PricingTable.tsx');
  const cards = PLANS.map((p) => `<section><h2>${esc(p.name)}${p.recommended ? ' (mais escolhido)' : ''}</h2><p>${esc(p.forWho)}</p>`
    + `<p>${brlInt(p.monthly)}/mês ou ${brlInt(p.yearly)}/ano</p>`
    + `<ul>${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}${(p.whyMore || []).map((w) => `<li>${esc(w.title)}: ${esc(w.gain)}</li>`).join('')}</ul></section>`).join('');
  const cell = (v) => (typeof v === 'string' ? esc(v) : v ? 'Sim' : 'Não');
  const table = `<section><h2>Compare os planos</h2><table><thead><tr><th>Recurso</th>${PLANS.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>`
    + COMPARISON.map((g) => `<tr><th colspan="4">${esc(g.group)}</th></tr>` + g.rows.map((r) => `<tr><td>${esc(r.label)}${r.hint ? ` (${esc(r.hint)})` : ''}</td>${r.values.map((v) => `<td>${cell(v)}</td>`).join('')}</tr>`).join('')).join('')
    + `</tbody></table></section>`;
  const faq = `<section><h2>Perguntas frequentes</h2>${PRICING_FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>`;
  const html = wrap(`<nav aria-label="Você está em"><a href="/">Início</a> › Planos e preços</nav><main><h1>${esc(h1)}</h1><p>${esc(sub)}</p>`
    + `<p><a href="https://app.festcore.com.br/cadastro">Começar teste grátis</a></p>`
    + `<ul>${guarantees.map((g) => `<li>${esc(g.title)}: ${esc(g.text)}</li>`).join('')}</ul>` + cards + table + faq + `</main>` + navAll);
  const url = `${ORIGIN}/planos`;
  const ld = [webPageLd(title, sub, url), crumbsLd([['FestCore', `${ORIGIN}/`], ['Planos e preços', url]]), SOFTWARE_LD, faqLd(PRICING_FAQ)];
  return shell({ path: '/planos', title, desc: sub, ld, html });
}

function segmentPage(seg) {
  const name = seg.name.toLowerCase();
  const url = `${ORIGIN}/para/${seg.slug}`;
  const others = SEGMENTS.filter((s) => s.slug !== seg.slug);
  // Mesmos textos de src/pages/landing/SegmentPage.tsx
  const html = wrap(`<nav aria-label="Você está em"><a href="/">Início</a> › ${esc(seg.name)}</nav><main>`
    + `<p>FestCore para ${esc(name)}</p><h1>${esc(seg.title)} ${esc(seg.highlight)}</h1><p>${esc(seg.sub)}</p>`
    + `<p><a href="https://app.festcore.com.br/cadastro">Testar grátis por 30 dias</a></p>`
    + `<ul><li>30 dias grátis</li><li>Sem cartão de crédito</li><li>Sem taxa de implantação</li></ul>`
    + `<ul>${seg.pains.map((p) => `<li>Chega de ${esc(p.charAt(0).toLowerCase() + p.slice(1))}</li>`).join('')}</ul>`
    + `<section><p>Feito para o seu dia a dia</p><h2>O que muda no seu ${esc(name)}</h2>${seg.benefits.map((b) => `<h3>${esc(b.title)}</h3><p>${esc(b.text)}</p>`).join('')}`
    + `<p>E mais: agenda, contratos digitais, Pix do sinal, financeiro, avisos no celular e o site montado pela IA. <a href="/#recursos">Ver tudo</a></p></section>`
    + `<section><h2>Teste no seu ${esc(name)} por 30 dias</h2><p>Crie a conta, deixe a IA montar o seu site e mande o link aos clientes ainda hoje.</p>`
    + `<p>Sem cartão · sem fidelidade · reembolso em 7 dias se assinar e não gostar</p></section>`
    + `<nav aria-label="Também para"><p>Também para</p><ul>${others.map((o) => `<li><a href="/para/${o.slug}">${esc(o.name)}</a></li>`).join('')}</ul></nav></main>` + navAll);
  const ld = [webPageLd(seg.seoTitle, seg.seoDesc, url), crumbsLd([['FestCore', `${ORIGIN}/`], [seg.name, url]]), SOFTWARE_LD];
  return shell({ path: `/para/${seg.slug}`, title: seg.seoTitle, desc: seg.seoDesc, ld, html });
}

const appPages = [['planos', plansPage()], ...SEGMENTS.map((s) => [`para/${s.slug}`, segmentPage(s)])];
for (const [dir, html] of appPages) {
  const out = join(dist, dir, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
}

// Páginas públicas da apresentação (as do SEO primeiro).
const today = new Date().toISOString().slice(0, 10);
const segments = SEGMENTS.map((s) => `/para/${s.slug}`);
const urls = [
  ['/', '1.0'],
  ...pages.map((p) => [`/${p.slug}`, p.group === 'espaco' || p.group === 'recurso' ? '0.9' : p.group === 'cidade' ? '0.5' : '0.7']),
  ['/guias', '0.8'],
  ...(cities.length ? [['/cidades', '0.6']] : []),
  ['/planos', '0.8'],
  ...segments.map((s) => [s, '0.6']),
  ['/seguranca', '0.4'], ['/termos', '0.2'], ['/privacidade', '0.2'],
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
  + urls.map(([u, pr]) => `  <url><loc>${ORIGIN}${u}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join('\n')
  + `\n</urlset>\n`;
writeFileSync(join(dist, 'sitemap.xml'), sitemap);
console.log(`SEO: ${pages.length + 1 + (cities.length ? 1 : 0) + appPages.length} páginas estáticas e sitemap com ${urls.length} endereços.`);
