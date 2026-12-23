import { describe, expect, it } from 'vitest';
import { SEO_PAGES } from '../seoPages';
import { SEO_LINKS } from '../slugs';
import { RESERVED_SLUGS } from '@/lib/hosts';

describe('páginas de SEO', () => {
  it('lista de endereços igual ao conteúdo', () => {
    expect(SEO_LINKS.map((l) => [l.slug, l.menu, l.group])).toEqual(SEO_PAGES.map((p) => [p.slug, p.menu, p.group]));
  });
  it('endereços reservados e links internos válidos', () => {
    const slugs = new Set(SEO_PAGES.map((p) => p.slug));
    for (const p of SEO_PAGES) {
      expect(RESERVED_SLUGS.has(p.slug)).toBe(true);
      for (const r of p.related) expect(slugs.has(r)).toBe(true);
      expect(p.metaDesc.length).toBeLessThanOrEqual(160);
    }
  });
});

import vercel from '../../../../vercel.json';
describe('rotas das páginas de SEO', () => {
  it('vercel.json tem todas as páginas (rode scripts/sync-seo-routes.mjs)', () => {
    const rule = (vercel as any).rewrites.find((r: any) => r.source.startsWith('/:page('));
    const listed = rule.source.slice('/:page('.length, -1).split('|');
    expect(new Set(listed)).toEqual(new Set(['guias', 'cidades', ...SEO_PAGES.map((p) => p.slug)]));
  });
});
