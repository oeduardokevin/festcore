// Roda depois do `vite build`: grava dist/<slug>/index.html de cada página de SEO com título, descrição,
// canonical, dados estruturados e o texto já no HTML (o Google lê sem rodar o app), e gera dist/sitemap.xml.
// O app React substitui esse conteúdo ao abrir, com o mesmo texto.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function page(p) {
  const url = `${ORIGIN}/${p.slug}`;
  let html = base.replace(/<title>[^<]*<\/title>/, `<title>${esc(p.metaTitle)}</title>`);
  html = setMeta(html, 'name', 'description', p.metaDesc);
  html = setMeta(html, 'property', 'og:title', p.metaTitle);
  html = setMeta(html, 'property', 'og:description', p.metaDesc);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', p.metaTitle);
  html = setMeta(html, 'name', 'twitter:description', p.metaDesc);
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
  const head = `<link rel="canonical" href="${url}" />\n${ld.map((o) => `<script type="application/ld+json">${json(o)}</script>`).join('\n')}\n</head>`;
  html = html.replace('</head>', head);
  // Telas estáticas da home e do cadastro não fazem sentido aqui (e trariam outro <h1>).
  html = cut(html, '<div id="fc-static" aria-hidden="true">', '<!-- Tela de cadastro');
  html = cut(html, '<div id="fc-static-cad" aria-hidden="true">', '<script>');
  if (!html.includes('<div id="root"></div>')) throw new Error('div#root não encontrada');
  return html.replace('<div id="root"></div>', `<div id="root">${body(p)}</div>`);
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

// Páginas públicas da apresentação (as do SEO primeiro).
const today = new Date().toISOString().slice(0, 10);
const segments = [...readFileSync(join(root, 'src/pages/landing/segments.ts'), 'utf8').matchAll(/slug: '([a-z0-9-]+)'/g)].map((m) => `/para/${m[1]}`);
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
console.log(`SEO: ${pages.length + 1 + (cities.length ? 1 : 0)} páginas estáticas e sitemap com ${urls.length} endereços.`);
