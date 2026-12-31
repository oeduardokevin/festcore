// Depois de mexer em src/pages/seo/seo-pages.json, rode: node scripts/sync-seo-routes.mjs
// Atualiza a lista de endereços (src/pages/seo/slugs.ts) e a regra do vercel.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pages = JSON.parse(readFileSync(join(root, 'src/pages/seo/seo-pages.json'), 'utf8'));
const seen = new Set();
for (const p of pages) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) throw new Error(`slug inválido: ${p.slug}`);
  if (p.group === 'cidade' && (!p.city || !/^[A-Z]{2}$/.test(p.uf || ''))) throw new Error(`${p.slug}: página de cidade precisa de city e uf`);
  if (seen.has(p.slug)) throw new Error(`slug repetido: ${p.slug}`);
  seen.add(p.slug);
}
for (const p of pages) for (const r of p.related) if (!seen.has(r)) throw new Error(`${p.slug}: link para página que não existe (${r})`);

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
writeFileSync(join(root, 'src/pages/seo/slugs.ts'),
  `// Gerado por scripts/sync-seo-routes.mjs a partir do seo-pages.json. Não edite à mão.\n`
  + `// Endereços das páginas de SEO (festcore.com.br/<slug>); também ficam reservados para nenhum espaço usar.\n`
  + `export const SEO_LINKS = [\n${pages.map((p) => `  { slug: ${q(p.slug)}, menu: ${q(p.menu)}, group: ${q(p.group)} },`).join('\n')}\n] as const;\n\n`
  + `export const SEO_SLUGS: string[] = ['guias', 'cidades', ...SEO_LINKS.map((l) => l.slug)];\n`);

const vf = join(root, 'vercel.json');
const v = JSON.parse(readFileSync(vf, 'utf8'));
const rule = { source: `/:page(guias|cidades|${pages.map((p) => p.slug).join('|')})`, destination: '/:page/index.html' };
// /planos e /para/<segmento> também têm HTML pronto (gerado no build); segmento desconhecido continua no app.
const segs = [...readFileSync(join(root, 'src/pages/landing/segments.ts'), 'utf8').matchAll(/^\s+slug: '([a-z0-9-]+)',/gm)].map((m) => m[1]);
if (!segs.length) throw new Error('segmentos não encontrados em src/pages/landing/segments.ts');
const appRules = [
  { source: '/planos', destination: '/planos/index.html' },
  { source: `/para/:seg(${segs.join('|')})`, destination: '/para/:seg/index.html' },
];
const ours = (r) => r.source.startsWith('/:page(') || r.source === '/planos' || r.source.startsWith('/para/:seg(');
v.rewrites = [rule, ...appRules, ...v.rewrites.filter((r) => !ours(r))];
writeFileSync(vf, JSON.stringify(v, null, 2) + '\n');
console.log(`SEO: ${pages.length} páginas + /planos e ${segs.length} segmentos sincronizados (slugs.ts e vercel.json).`);
