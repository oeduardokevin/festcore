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
