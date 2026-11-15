// Configurações da página pública de datas/eventos de cada espaço.
// Tudo é opcional: o que o espaço não preencher simplesmente não aparece no site.

export interface PublicSiteSettings {
  event_days: number[];          // 0 = domingo ... 6 = sábado
  event_hours: string[];         // ex.: "10:00 às 22:00"
  duration_hours: number | null; // duração padrão do evento
  capacity: number | null;       // capacidade máxima de pessoas
  price_from: number | null;     // preço "a partir de"
  amenities: string[];           // itens inclusos no espaço
  day_prices: DayPrices;         // valor da diária por tipo de dia (vazio = não mostra)
}

export interface DayPrices {
  weekday: number | null;  // segunda a quinta
  friday: number | null;
  saturday: number | null;
  sunday: number | null;   // domingo e feriados
}

export const DAY_PRICE_LABELS: { key: keyof DayPrices; label: string; hint: string }[] = [
  { key: 'weekday', label: 'Segunda a quinta', hint: 'Dias de semana' },
  { key: 'friday', label: 'Sexta-feira', hint: '' },
  { key: 'saturday', label: 'Sábado', hint: 'Normalmente o dia mais procurado' },
  { key: 'sunday', label: 'Domingo e feriados', hint: '' },
];

export const EMPTY_DAY_PRICES: DayPrices = { weekday: null, friday: null, saturday: null, sunday: null };

/** Menor valor preenchido (para o "a partir de"). */
export function minDayPrice(p: DayPrices): number | null {
  const v = Object.values(p).filter((x): x is number => typeof x === 'number' && x > 0);
  return v.length ? Math.min(...v) : null;
}

export const DEFAULT_PUBLIC_SITE: PublicSiteSettings = {
  event_days: [0, 1, 2, 3, 4, 5, 6],
  event_hours: [],
  duration_hours: null,
  capacity: null,
  price_from: null,
  amenities: [],
  day_prices: EMPTY_DAY_PRICES,
};

const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DAY_LONG = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];

function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function normalizePublicSite(settings: unknown): PublicSiteSettings {
  let s: any = settings;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = {}; } }
  const ps = (s && typeof s === "object" ? s.public_site : null) || {};
  const days = Array.isArray(ps.event_days)
    ? ps.event_days.map(Number).filter((d: number) => d >= 0 && d <= 6)
    : DEFAULT_PUBLIC_SITE.event_days;
  return {
    event_days: days.length ? [...new Set<number>(days)].sort() : DEFAULT_PUBLIC_SITE.event_days,
    event_hours: Array.isArray(ps.event_hours) ? ps.event_hours.map(String).filter(Boolean) : [],
    duration_hours: toNumberOrNull(ps.duration_hours),
    capacity: toNumberOrNull(ps.capacity),
    price_from: toNumberOrNull(ps.price_from),
    amenities: Array.isArray(ps.amenities) ? ps.amenities.map(String).map((a: string) => a.trim()).filter(Boolean) : [],
    day_prices: {
      weekday: toNumberOrNull(ps.day_prices?.weekday),
      friday: toNumberOrNull(ps.day_prices?.friday),
      saturday: toNumberOrNull(ps.day_prices?.saturday),
      sunday: toNumberOrNull(ps.day_prices?.sunday),
    },
  };
}

export function formatEventDays(days: number[], style: "short" | "long" = "short"): string {
  if (!days.length || days.length === 7) return style === "short" ? "Todos os dias" : "todos os dias";
  // Semana começando na segunda (domingo por último), como se fala no Brasil
  const ordered = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const names = ordered.map((d) => (style === "short" ? DAY_SHORT[d] : DAY_LONG[d]));
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: value % 1 ? 2 : 0 });
}

/** Número de WhatsApp só com dígitos; vazio quando o espaço não configurou. */
export function tenantWhatsapp(tenant?: { phone?: string | null; settings?: any } | null): string {
  if (!tenant) return "";
  let s: any = tenant.settings;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = {}; } }
  const raw = String(s?.whatsapp || tenant.phone || "").replace(/\D/g, "");
  if (!raw) return "";
  // Números brasileiros sem DDI recebem 55 na frente
  return raw.length <= 11 ? `55${raw}` : raw;
}

// ── Fotos e vídeos do espaço (settings.public_site.gallery) ──
export interface GalleryItem { id: string; type: 'image' | 'video'; url: string; path: string; poster?: string | null }
export const GALLERY_MAX_PHOTOS = 20;
export const GALLERY_MAX_VIDEOS = 4;

export function normalizeGallery(settings: unknown): GalleryItem[] {
  let s: any = settings;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = {}; } }
  const g = s?.public_site?.gallery;
  if (!Array.isArray(g)) return [];
  return g.filter((x: any) => x && typeof x.url === 'string' && (x.type === 'image' || x.type === 'video'))
    .map((x: any) => ({ id: String(x.id || x.path || x.url), type: x.type, url: x.url, path: String(x.path || ''), poster: x.poster ?? null }));
}
