// Configurações da página pública de datas/eventos de cada espaço.
// Tudo é opcional: o que o espaço não preencher simplesmente não aparece no site.
import { holidayMap, normalizeLocalHolidays, type LocalHoliday } from './holidays';

export interface PublicSiteSettings {
  event_days: number[];          // 0 = domingo ... 6 = sábado
  event_hours: string[];         // ex.: "10:00 às 22:00"
  duration_hours: number | null; // duração padrão do evento
  capacity: number | null;       // capacidade máxima de pessoas
  price_from: number | null;     // preço "a partir de"
  amenities: string[];           // itens inclusos no espaço
  day_prices: DayPrices;         // valor da diária por tipo de dia (vazio = não mostra)
  event_types: string[];         // tipos de evento que o cliente escolhe no site
  addons: SiteAddon[];           // adicionais opcionais com preço
  deposit_percent: number | null; // sinal para reservar (% do total)
  booking_months: number;        // até quantos meses a agenda fica aberta no site
  online_booking: boolean;       // reserva automática: contrato + sinal pelo site (desligado = pedido pelo WhatsApp)
  max_days: number;              // até quantas diárias seguidas o cliente pode reservar (1 = só um dia)
  special_dates: SpecialDate[];  // datas com valor próprio (ex.: Réveillon)
  holidays: LocalHoliday[];      // feriados locais do espaço (os nacionais são calculados)
  holidays_open: boolean;        // feriado conta como dia aberto para festa
  holiday_as_sunday: boolean;    // feriado cobra o valor de domingo
  packages: SitePackage[];       // pacotes de datas reservadas juntas (ex.: Réveillon 31/12 + 01/01)
}

/** Pacote de datas: dias seguidos reservados juntos por um valor único. */
export interface SitePackage { id: string; name: string; date: string; days: number; price: number; yearly: boolean }

export interface SpecialDate { date: string; price: number; label?: string }

export interface SiteAddon { id: string; name: string; price: number; desc?: string }

export const DEFAULT_EVENT_TYPES = ['Aniversário', 'Aniversário infantil', '15 anos', 'Casamento', 'Chá de bebê', 'Chá revelação', 'Confraternização', 'Outro'];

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
  event_types: DEFAULT_EVENT_TYPES,
  addons: [],
  deposit_percent: null,
  booking_months: 12,
  online_booking: true,
  max_days: 1,
  special_dates: [],
  holidays: [],
  holidays_open: true,
  holiday_as_sunday: true,
  packages: [],
};

/** Pacote que contém o dia (com o início e o fim dessa ocorrência), ou null. */
export function packageAt(site: PublicSiteSettings, date: Date): { pkg: SitePackage; start: Date; end: Date } | null {
  const t = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime();
  for (const pkg of site.packages) {
    const [y, m, d] = pkg.date.split('-').map(Number);
    const years = pkg.yearly ? [date.getFullYear(), date.getFullYear() - 1] : [y];
    for (const yy of years) {
      const start = new Date(yy, m - 1, d, 12);
      const end = new Date(yy, m - 1, d + pkg.days - 1, 12);
      if (t >= start.getTime() && t <= end.getTime()) return { pkg, start, end };
    }
  }
  return null;
}

const holidayCache = new WeakMap<object, Map<string, string>>();
/** Nome do feriado no dia (nacional ou local), ou null. */
export function holidayFor(site: PublicSiteSettings, date: Date): string | null {
  let map = holidayCache.get(site);
  if (!map) {
    const y = new Date().getFullYear();
    map = holidayMap([y - 1, y, y + 1, y + 2], site.holidays);
    holidayCache.set(site, map);
  }
  return map.get(isoDay(date)) || null;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function specialFor(site: PublicSiteSettings, date: Date): SpecialDate | null {
  const k = isoDay(date);
  return site.special_dates.find((s) => s.date === k) || null;
}

/** Valor da diária para um dia (segunda a quinta, sexta, sábado, domingo); sem valor do dia usa o "a partir de". */
export function priceForDate(site: PublicSiteSettings, date: Date): number | null {
  const sp = specialFor(site, date);
  if (sp && sp.price > 0) return sp.price;
  const d = date.getDay();
  let key: keyof DayPrices = d === 0 ? 'sunday' : d === 6 ? 'saturday' : d === 5 ? 'friday' : 'weekday';
  if (site.holiday_as_sunday && site.day_prices.sunday && holidayFor(site, date)) key = 'sunday';
  return site.day_prices[key] ?? site.price_from ?? minDayPrice(site.day_prices);
}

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
    event_types: Array.isArray(ps.event_types) && ps.event_types.length
      ? ps.event_types.map((x: unknown) => String(x).trim().slice(0, 40)).filter(Boolean).slice(0, 16)
      : DEFAULT_EVENT_TYPES,
    addons: Array.isArray(ps.addons)
      ? ps.addons.filter((a: any) => a && String(a.name || '').trim()).slice(0, 20).map((a: any, i: number) => ({
          id: String(a.id || `a${i}`), name: String(a.name).trim().slice(0, 60), price: Math.max(0, Number(a.price) || 0), desc: a.desc ? String(a.desc).slice(0, 120) : undefined,
        }))
      : [],
    deposit_percent: (() => { const n = Number(ps.deposit_percent); return Number.isFinite(n) && n > 0 && n <= 100 ? n : null; })(),
    booking_months: (() => { const n = Number(ps.booking_months); return Number.isFinite(n) && n >= 1 && n <= 24 ? Math.round(n) : 12; })(),
    online_booking: ps.online_booking !== false,
    max_days: (() => { const n = Number(ps.max_days); return Number.isFinite(n) && n >= 1 && n <= 7 ? Math.round(n) : 1; })(),
    special_dates: Array.isArray(ps.special_dates)
      ? ps.special_dates.filter((x: any) => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) && Number(x.price) > 0).slice(0, 60)
          .map((x: any) => ({ date: String(x.date), price: Number(x.price), label: x.label ? String(x.label).slice(0, 40) : undefined }))
      : [],
    holidays: normalizeLocalHolidays(ps.holidays),
    holidays_open: ps.holidays_open !== false,
    holiday_as_sunday: ps.holiday_as_sunday !== false,
    packages: Array.isArray(ps.packages)
      ? ps.packages.filter((x: any) => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) && String(x.name || '').trim()).slice(0, 20).map((x: any, i: number) => ({
          id: String(x.id || `p${i}`), name: String(x.name).trim().slice(0, 40), date: String(x.date),
          days: Math.min(7, Math.max(1, Math.round(Number(x.days) || 2))), price: Math.max(0, Number(x.price) || 0), yearly: x.yearly !== false,
        }))
      : [],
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
