// Desenho do site público de cada espaço (settings.site_design): modelo, cores, fonte, textos e blocos.
// Usado pelo editor (Site de reservas), pela prévia ao vivo e pelas páginas públicas.

export type TemplateId = 'celebracao' | 'jardim' | 'gala' | 'classico' | 'minimal' | 'infantil';
export type FontId = 'moderna' | 'elegante' | 'natural' | 'divertida' | 'limpa';
export type HeroStyle = 'cover' | 'split' | 'card';
export type Radius = 'soft' | 'round' | 'square';

export interface SiteColors { primary: string; accent: string; bg: string; text: string }

/** Blocos que aparecem abaixo da agenda, na ordem escolhida pelo espaço. */
export type BlockId = 'galeria' | 'destaques' | 'incluso' | 'valores' | 'sobre' | 'local' | 'instagram' | 'duvidas';
export interface SiteBlock { id: BlockId; on: boolean }
export const BLOCK_INFO: Record<BlockId, { label: string; hint: string }> = {
  galeria: { label: 'Fotos e vídeos', hint: 'Carrossel com as fotos do espaço' },
  destaques: { label: 'Por que fazer a festa aqui', hint: 'Lista curta de pontos fortes' },
  incluso: { label: 'O que está incluso', hint: 'Itens do espaço e capacidade' },
  valores: { label: 'Valores da diária', hint: 'Preço por tipo de dia' },
  sobre: { label: 'Sobre o espaço', hint: 'Um texto curto apresentando o lugar' },
  local: { label: 'Como chegar', hint: 'Endereço e mapa' },
  instagram: { label: 'Instagram', hint: 'Cartão com o seu perfil' },
  duvidas: { label: 'Dúvidas frequentes', hint: 'Perguntas e respostas' },
};
export const DEFAULT_BLOCKS: SiteBlock[] = [
  { id: 'galeria', on: true }, { id: 'destaques', on: true }, { id: 'incluso', on: true }, { id: 'valores', on: true },
  { id: 'sobre', on: true }, { id: 'local', on: true }, { id: 'instagram', on: true }, { id: 'duvidas', on: true },
];
export interface SiteDesign {
  version: 1;
  template: TemplateId;
  colors: SiteColors;
  font: FontId;
  radius: Radius;
  hero: { style: HeroStyle; title: string; subtitle: string; cta: string; cover?: string | null };
  about: string;
  highlights: string[];
  faq: { q: string; a: string }[];
  sections: { about: boolean; highlights: boolean; faq: boolean; instagram: boolean; scarcity: boolean };
  blocks: SiteBlock[];
  whatsapp_button: boolean;
  headline: string;
  generated_by?: 'ia' | 'auto' | 'manual';
  updated_at?: string;
}

export const FONTS: Record<FontId, { label: string; css: string; google?: string; sample: string }> = {
  moderna: { label: 'Moderna', css: "'Poppins', system-ui, sans-serif", google: 'Poppins:wght@400;500;600;700;800', sample: 'Aa' },
  elegante: { label: 'Elegante', css: "'Playfair Display', Georgia, serif", google: 'Playfair+Display:wght@500;600;700;800', sample: 'Aa' },
  natural: { label: 'Natural', css: "'Fraunces', Georgia, serif", google: 'Fraunces:opsz,wght@9..144,400;9..144,600;9..144,800', sample: 'Aa' },
  divertida: { label: 'Divertida', css: "'Baloo 2', 'Nunito', system-ui, sans-serif", google: 'Baloo+2:wght@500;600;700;800', sample: 'Aa' },
  limpa: { label: 'Limpa', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", sample: 'Aa' },
};

export const RADIUS_PX: Record<Radius, number> = { soft: 18, round: 28, square: 8 };

export interface TemplateInfo {
  id: TemplateId; name: string; forWho: string;
  colors: SiteColors; font: FontId; radius: Radius; heroStyle: HeroStyle;
}

export const TEMPLATES: TemplateInfo[] = [
  { id: 'celebracao', name: 'Celebração', forWho: 'Festas, aniversários e confraternizações', colors: { primary: '#E0457B', accent: '#F59E0B', bg: '#FFF7F2', text: '#2A1520' }, font: 'moderna', radius: 'round', heroStyle: 'cover' },
  { id: 'jardim', name: 'Jardim', forWho: 'Sítios, chácaras e espaços ao ar livre', colors: { primary: '#2F7D5B', accent: '#C9A227', bg: '#F5F7F0', text: '#1B2A22' }, font: 'natural', radius: 'soft', heroStyle: 'split' },
  { id: 'gala', name: 'Noite de gala', forWho: 'Casamentos, 15 anos e eventos sociais', colors: { primary: '#B8913A', accent: '#E9D8A6', bg: '#14161F', text: '#1D1B16' }, font: 'elegante', radius: 'soft', heroStyle: 'cover' },
  { id: 'classico', name: 'Clássico', forWho: 'Salões tradicionais e buffets completos', colors: { primary: '#7A2E3A', accent: '#C08B5C', bg: '#FBF6EF', text: '#2B1B1D' }, font: 'elegante', radius: 'soft', heroStyle: 'card' },
  { id: 'minimal', name: 'Minimalista', forWho: 'Espaços modernos e corporativos', colors: { primary: '#111827', accent: '#6366F1', bg: '#F7F7F8', text: '#111827' }, font: 'limpa', radius: 'square', heroStyle: 'card' },
  { id: 'infantil', name: 'Infantil', forWho: 'Buffets infantis e casas de festa', colors: { primary: '#2563EB', accent: '#FACC15', bg: '#F2F7FF', text: '#0F1E3D' }, font: 'divertida', radius: 'round', heroStyle: 'split' },
];

export const templateById = (id?: string | null) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

export function designFromTemplate(id: TemplateId, base?: Partial<SiteDesign> | null, name = 'nosso espaço'): SiteDesign {
  const t = templateById(id);
  return normalizeDesign({
    ...(base || {}),
    template: t.id,
    colors: { ...t.colors },
    font: t.font,
    radius: t.radius,
    hero: { ...(base?.hero || defaultHero(name)), style: t.heroStyle },
  });
}

export function defaultHero(name: string) {
  return { style: 'cover' as HeroStyle, title: `Sua festa no ${name}`, subtitle: 'Veja as datas livres, conheça o espaço e garanta o seu dia.', cta: 'Ver datas livres', cover: null };
}

const HEX = /^#[0-9a-f]{6}$/i;
const str = (v: unknown, max: number, fb = '') => (typeof v === 'string' ? v.trim().slice(0, max) : fb);

export function normalizeDesign(raw: unknown, name = 'nosso espaço'): SiteDesign {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const t = templateById(r.template);
  const c = r.colors || {};
  const h = r.hero || {};
  const dh = defaultHero(name);
  const s = r.sections || {};
  // Blocos: a ordem salva + os que ainda não existiam (entram desligados se a seção antiga estava desligada)
  const legacyOff: Partial<Record<BlockId, boolean>> = { sobre: s.about === false, destaques: s.highlights === false, duvidas: s.faq === false, instagram: s.instagram === false };
  const saved: SiteBlock[] = Array.isArray(r.blocks) ? r.blocks.filter((b: any) => b && b.id in BLOCK_INFO).map((b: any) => ({ id: b.id as BlockId, on: b.on !== false })) : [];
  const seen = new Set(saved.map((b) => b.id));
  const blocks = [...saved, ...DEFAULT_BLOCKS.filter((b) => !seen.has(b.id)).map((b) => ({ ...b, on: !legacyOff[b.id] }))];
  const on = (id: BlockId) => blocks.find((b) => b.id === id)?.on !== false;
  return {
    version: 1,
    template: t.id,
    colors: {
      primary: HEX.test(c.primary) ? c.primary : t.colors.primary,
      accent: HEX.test(c.accent) ? c.accent : t.colors.accent,
      bg: HEX.test(c.bg) ? c.bg : t.colors.bg,
      text: HEX.test(c.text) ? c.text : t.colors.text,
    },
    font: (r.font in FONTS ? r.font : t.font) as FontId,
    radius: (['soft', 'round', 'square'].includes(r.radius) ? r.radius : t.radius) as Radius,
    hero: {
      style: (['cover', 'split', 'card'].includes(h.style) ? h.style : t.heroStyle) as HeroStyle,
      title: str(h.title, 90, dh.title) || dh.title,
      subtitle: str(h.subtitle, 220, dh.subtitle),
      cta: str(h.cta, 32, dh.cta) || dh.cta,
      cover: typeof h.cover === 'string' && /^https?:\/\//.test(h.cover) ? h.cover : null,
    },
    about: str(r.about, 900),
    highlights: Array.isArray(r.highlights) ? r.highlights.map((x: unknown) => str(x, 70)).filter(Boolean).slice(0, 8) : [],
    faq: Array.isArray(r.faq) ? r.faq.map((f: any) => ({ q: str(f?.q, 120), a: str(f?.a, 400) })).filter((f: { q: string; a: string }) => f.q && f.a).slice(0, 8) : [],
    sections: {
      about: on('sobre'), highlights: on('destaques'), faq: on('duvidas'),
      instagram: on('instagram'), scarcity: s.scarcity !== false,
    },
    blocks,
    whatsapp_button: r.whatsapp_button !== false,
    headline: str(r.headline, 60, 'Escolha a data do seu evento') || 'Escolha a data do seu evento',
    generated_by: ['ia', 'auto', 'manual'].includes(r.generated_by) ? r.generated_by : undefined,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : undefined,
  };
}

/** Design publicado do espaço (ou nulo se ainda não montou). */
export function publishedDesign(settings: unknown, name?: string): SiteDesign | null {
  let s: any = settings;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = {}; } }
  return s?.site_design ? normalizeDesign(s.site_design, name) : null;
}

// ── Cores ──
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Texto que lê bem em cima da cor (branco ou quase preto). */
export const onColor = (hex: string) => (contrast(hex, '#FFFFFF') >= 3 ? '#FFFFFF' : '#16151A');
export const isDark = (hex: string) => luminance(hex) < 0.18;
/** Escurece a cor até ter contraste de leitura com fundo claro (para textos e botões). */
export function readable(hex: string, against = '#FFFFFF', min = 3.2) {
  let [r, g, b] = hexToRgb(hex);
  for (let i = 0; i < 14 && contrast(toHex(r, g, b), against) < min; i++) { r *= 0.88; g *= 0.88; b *= 0.88; }
  return toHex(r, g, b);
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0; const l = (max + min) / 2; const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) { h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, s, l];
}
function hslToHex(h: number, s: number, l: number) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Lê as cores principais da logo no próprio navegador (sem enviar a imagem para lugar nenhum). */
export async function logoColors(url?: string | null): Promise<string[]> {
  if (!url) return [];
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const size = 64; const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d'); if (!ctx) return [];
    ctx.drawImage(img, 0, 0, size, size);
    const px = ctx.getImageData(0, 0, size, size).data;
    const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
      if (a < 160) continue;
      const [, s, l] = rgbToHsl(r, g, b);
      if (l > 0.93 || l < 0.07 || s < 0.18) continue; // ignora fundo branco/preto e cinzas
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      e.n++; e.r += r; e.g += g; e.b += b; buckets.set(key, e);
    }
    const sorted = [...buckets.values()].sort((a, b) => b.n - a.n).map((e) => toHex(e.r / e.n, e.g / e.n, e.b / e.n));
    const out: string[] = [];
    for (const hex of sorted) {
      const [h1] = rgbToHsl(...hexToRgb(hex));
      if (out.every((o) => { const [h2] = rgbToHsl(...hexToRgb(o)); return Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) > 28; })) out.push(hex);
      if (out.length >= 3) break;
    }
    return out;
  } catch { return []; }
}

/** Três combinações prontas a partir das cores da logo, com contraste conferido. */
export function palettesFromLogo(colors: string[]): SiteColors[] {
  if (!colors.length) return [];
  const main = readable(colors[0]);
  const [h, s] = rgbToHsl(...hexToRgb(colors[0]));
  const second = colors[1] ? colors[1] : hslToHex((h + 40) % 360, Math.min(0.85, s + 0.1), 0.55);
  return [
    { primary: main, accent: second, bg: hslToHex(h, Math.min(0.5, s), 0.97), text: hslToHex(h, 0.35, 0.12) },
    { primary: readable(second), accent: main, bg: '#FFFFFF', text: '#17171C' },
    { primary: hslToHex(h, Math.min(0.6, s), 0.62), accent: second, bg: hslToHex(h, Math.min(0.45, s), 0.1), text: hslToHex(h, 0.3, 0.12) },
  ];
}

/** Carrega a fonte do Google uma vez por página. */
export function ensureFont(font: FontId) {
  const g = FONTS[font]?.google;
  if (!g || typeof document === 'undefined') return;
  const id = `fc-font-${font}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id; link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${g}&display=swap`;
  document.head.appendChild(link);
}

/** Variáveis CSS que as páginas públicas usam (--sp cor principal, --sp2 apoio, --sbg fundo...). */
export function designVars(d: SiteDesign | null, fallbackPrimary?: string | null): Record<string, string> {
  const primary = d ? readable(d.colors.primary) : (fallbackPrimary && HEX.test(fallbackPrimary) ? readable(fallbackPrimary) : '#5B50F0');
  const accent = d ? d.colors.accent : '#7A5AF8';
  const bg = d ? d.colors.bg : '#FAF9F7';
  return {
    '--sp': primary,
    '--sp2': accent,
    '--sp-on': onColor(primary),
    '--sbg': bg,
    '--sbg-on': isDark(bg) ? '#F5F3EE' : (d ? d.colors.text : '#1C1917'),
    '--sbg-muted': isDark(bg) ? 'rgba(245,243,238,0.7)' : 'rgba(28,25,23,0.55)',
    '--sfont': d ? FONTS[d.font].css : 'inherit',
    '--sr': `${d ? RADIUS_PX[d.radius] : 24}px`,
  };
}
