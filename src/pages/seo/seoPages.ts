// Conteúdo das páginas de SEO. O mesmo JSON gera o HTML estático no build (scripts/prerender-seo.mjs),
// para o Google ler o texto sem precisar rodar o app.
import data from './seo-pages.json';

export interface SeoSection { h2: string; p?: string[]; list?: string[] }
export interface SeoFaq { q: string; a: string }
export interface SeoPageData {
  slug: string;
  group: 'espaco' | 'recurso' | 'guia' | 'ferramenta' | 'cidade';
  /** Só páginas de cidade: nome da cidade e sigla do estado. */
  city?: string;
  uf?: string;
  tool?: 'calculadora' | 'contrato' | 'regras';
  menu: string;
  metaTitle: string;
  metaDesc: string;
  eyebrow: string;
  h1: string;
  lead: string;
  sections: SeoSection[];
  faq: SeoFaq[];
  related: string[];
}

export const SEO_PAGES = data as SeoPageData[];
export const seoPageBySlug = (slug?: string) => SEO_PAGES.find((p) => p.slug === slug);
