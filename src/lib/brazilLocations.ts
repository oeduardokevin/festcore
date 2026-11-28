// Estados, cidades (IBGE), CEP e coordenadas.
// Usado no cadastro, no onboarding, nas configurações e no mapa do administrativo.

export type UfOption = { uf: string; name: string };

export const UFS: UfOption[] = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins' },
];

export const ufName = (uf?: string | null) =>
  UFS.find((u) => u.uf === String(uf || '').toUpperCase())?.name || '';

/** Tira acento e deixa minúsculo, para comparar "Sao Paulo" com "São Paulo". */
export const foldText = (v: string) =>
  v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export const onlyDigits = (v?: string | null) => String(v || '').replace(/\D/g, '');

export const cepMask = (v: string) => {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

// ── Cidades do IBGE ────────────────────────────────────────
const cityCache = new Map<string, string[]>();

/** Cidades da UF, em ordem alfabética. Devolve [] se a API do IBGE não responder. */
export async function fetchCities(uf: string, signal?: AbortSignal): Promise<string[]> {
  const key = String(uf || '').toUpperCase();
  if (!key) return [];
  const cached = cityCache.get(key);
  if (cached) return cached;

  try {
    const stored = sessionStorage.getItem(`fc_cities_${key}`);
    if (stored) {
      const list = JSON.parse(stored) as string[];
      if (Array.isArray(list) && list.length) { cityCache.set(key, list); return list; }
    }
  } catch { /* sessionStorage bloqueado: segue sem cache */ }

  const response = await fetch(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${key}/municipios?orderBy=nome`,
    { signal, headers: { Accept: 'application/json' } },
  );
  if (!response.ok) throw new Error('IBGE indisponível');
  const data = await response.json();
  const list: string[] = Array.isArray(data)
    ? (data as Array<{ nome?: string }>).map((c) => String(c?.nome || '')).filter(Boolean)
    : [];
  if (list.length) {
    cityCache.set(key, list);
    try { sessionStorage.setItem(`fc_cities_${key}`, JSON.stringify(list)); } catch { /* sem cache */ }
  }
  return list;
}

// ── Coordenadas ────────────────────────────────────────────
export type Coords = { lat: number; lng: number };

export const isBrazilCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= -34.2 && lat <= 6.0 && lng >= -74.0 && lng <= -32.0;

const toNumber = (value: unknown) => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value.replace(',', '.'));
  return Number.NaN;
};

const coordsOf = (lat: unknown, lng: unknown): Coords | null => {
  const a = toNumber(lat);
  const b = toNumber(lng);
  return isBrazilCoordinate(a, b) ? { lat: a, lng: b } : null;
};

export type AddressParts = {
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
};

export type CepInfo = AddressParts & { coords: Coords | null };

/** CEP na BrasilAPI (já traz coordenadas) e, se falhar, no ViaCEP. */
export async function lookupCep(cep: string, signal?: AbortSignal): Promise<CepInfo | null> {
  const digits = onlyDigits(cep);
  if (digits.length !== 8) return null;

  try {
    const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${digits}`, {
      signal, headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      const data = await response.json();
      return {
        cep: digits,
        street: data?.street || '',
        neighborhood: data?.neighborhood || '',
        city: data?.city || '',
        state: data?.state || '',
        coords: coordsOf(data?.location?.coordinates?.latitude, data?.location?.coordinates?.longitude),
      };
    }
  } catch { /* cai para o ViaCEP */ }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal, headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.erro) return null;
    return {
      cep: digits,
      street: data?.logradouro || '',
      neighborhood: data?.bairro || '',
      city: data?.localidade || '',
      state: data?.uf || '',
      coords: null,
    };
  } catch { return null; }
}

const addressQuery = (a: AddressParts) =>
  [[a.street, a.number].filter(Boolean).join(' '), a.neighborhood, a.city, a.state, 'Brasil']
    .map((p) => String(p || '').trim()).filter(Boolean).join(', ');

async function fromNominatim(a: AddressParts, signal?: AbortSignal): Promise<Coords | null> {
  const attempts: Record<string, string>[] = [
    {
      street: [a.street, a.number].filter(Boolean).join(' '),
      city: String(a.city || ''),
      state: String(a.state || ''),
      postalcode: onlyDigits(a.cep),
    },
    { q: addressQuery(a) },
    { postalcode: onlyDigits(a.cep), country: 'Brasil' },
    { city: String(a.city || ''), state: String(a.state || ''), country: 'Brasil' },
  ];

  for (const attempt of attempts) {
    const filled = Object.fromEntries(Object.entries(attempt).filter(([, v]) => Boolean(v)));
    if (!Object.keys(filled).length) continue;
    const search = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', ...filled });
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${search}`, {
        signal, headers: { Accept: 'application/json' },
      });
      if (!response.ok) continue;
      const data = await response.json();
      const first = Array.isArray(data) ? data[0] : null;
      const coords = coordsOf(first?.lat, first?.lon);
      if (coords) return coords;
    } catch { /* tenta o próximo */ }
  }
  return null;
}

async function fromPhoton(a: AddressParts, signal?: AbortSignal): Promise<Coords | null> {
  const q = addressQuery(a);
  if (!q) return null;
  try {
    const response = await fetch(
      `https://photon.komoot.io/api/?limit=1&lang=pt&q=${encodeURIComponent(q)}`,
      { signal, headers: { Accept: 'application/json' } },
    );
    if (!response.ok) return null;
    const data = await response.json();
    const point = data?.features?.[0]?.geometry?.coordinates;
    return Array.isArray(point) ? coordsOf(point[1], point[0]) : null;
  } catch { return null; }
}

/**
 * Coordenadas do endereço: CEP na BrasilAPI, depois Nominatim e Photon.
 * Devolve null quando nenhum serviço encontra o lugar.
 */
export async function geocodeAddress(a: AddressParts, signal?: AbortSignal): Promise<Coords | null> {
  const digits = onlyDigits(a.cep);
  let parts: AddressParts = { ...a };

  if (digits.length === 8) {
    const info = await lookupCep(digits, signal);
    if (info) {
      parts = {
        cep: digits,
        street: a.street || info.street,
        number: a.number,
        neighborhood: a.neighborhood || info.neighborhood,
        city: a.city || info.city,
        state: a.state || info.state,
      };
      // O CEP da BrasilAPI já aponta a rua: é a melhor precisão que temos sem chave paga.
      if (info.coords) return info.coords;
    }
  }

  const hasAddress = Boolean(parts.city || parts.street || onlyDigits(parts.cep));
  if (!hasAddress) return null;

  return (await fromNominatim(parts, signal)) || (await fromPhoton(parts, signal));
}
