// Feriados: nacionais calculados aqui (fixos + os que dependem da Páscoa) e os locais do espaço
// (municipais/estaduais), guardados em settings.public_site.holidays. Usados na Agenda, no site
// (marca e preço de "domingo e feriados") e no servidor (função br_holiday_name).

export interface LocalHoliday { date: string; name: string; yearly?: boolean } // date: YYYY-MM-DD; yearly = repete todo ano

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

const shift = (d: Date, days: number) => { const x = new Date(d); x.setDate(x.getDate() + days); return x; };
const isoD = (d: Date) => isoOf(d.getFullYear(), d.getMonth() + 1, d.getDate());

/** Feriados nacionais (e datas de folga nacional: Carnaval, Corpus Christi) de um ano. */
export function nationalHolidays(year: number): { date: string; name: string }[] {
  const e = easter(year);
  return [
    { date: isoOf(year, 1, 1), name: "Ano Novo" },
    { date: isoD(shift(e, -48)), name: "Carnaval" },
    { date: isoD(shift(e, -47)), name: "Carnaval" },
    { date: isoD(shift(e, -2)), name: "Sexta-feira Santa" },
    { date: isoOf(year, 4, 21), name: "Tiradentes" },
    { date: isoOf(year, 5, 1), name: "Dia do Trabalho" },
    { date: isoD(shift(e, 60)), name: "Corpus Christi" },
    { date: isoOf(year, 9, 7), name: "Independência" },
    { date: isoOf(year, 10, 12), name: "Nossa Senhora Aparecida" },
    { date: isoOf(year, 11, 2), name: "Finados" },
    { date: isoOf(year, 11, 15), name: "Proclamação da República" },
    { date: isoOf(year, 11, 20), name: "Consciência Negra" },
    { date: isoOf(year, 12, 25), name: "Natal" },
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export function normalizeLocalHolidays(raw: unknown): LocalHoliday[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((h: any) => h && /^\d{4}-\d{2}-\d{2}$/.test(String(h.date)) && String(h.name || "").trim())
    .slice(0, 60)
    .map((h: any) => ({ date: String(h.date), name: String(h.name).trim().slice(0, 50), yearly: h.yearly !== false }));
}

/** Mapa data → nome de todos os feriados entre dois anos (nacionais + locais). */
export function holidayMap(years: number[], local: LocalHoliday[] = []): Map<string, string> {
  const map = new Map<string, string>();
  for (const y of years) {
    for (const h of nationalHolidays(y)) map.set(h.date, h.name);
    for (const h of local) {
      if (h.yearly) map.set(`${y}${h.date.slice(4)}`, h.name);
      else if (h.date.startsWith(String(y))) map.set(h.date, h.name);
    }
  }
  return map;
}

export function holidaysFromSettings(settings: unknown): LocalHoliday[] {
  let s: any = settings;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = {}; } }
  return normalizeLocalHolidays(s?.public_site?.holidays);
}
