import { describe, expect, it, vi, afterEach } from 'vitest';
import { UFS, cepMask, foldText, geocodeAddress, isBrazilCoordinate, lookupCep, ufName } from '@/lib/brazilLocations';

const jsonResponse = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

afterEach(() => { vi.restoreAllMocks(); });

describe('estados', () => {
  it('tem os 27 estados, sem repetir', () => {
    expect(UFS).toHaveLength(27);
    expect(new Set(UFS.map((u) => u.uf)).size).toBe(27);
  });

  it('acha o nome pela sigla', () => {
    expect(ufName('mg')).toBe('Minas Gerais');
    expect(ufName('XX')).toBe('');
  });
});

describe('texto e máscara', () => {
  it('compara cidade sem acento e sem maiúscula', () => {
    expect(foldText('São Paulo')).toBe('sao paulo');
    expect(foldText(' Ribeirão  ').startsWith('ribeirao')).toBe(true);
  });

  it('formata o CEP', () => {
    expect(cepMask('30130010')).toBe('30130-010');
    expect(cepMask('301')).toBe('301');
  });
});

describe('coordenadas', () => {
  it('só aceita ponto dentro do Brasil', () => {
    expect(isBrazilCoordinate(-19.9, -43.9)).toBe(true);
    expect(isBrazilCoordinate(48.8, 2.3)).toBe(false);
    expect(isBrazilCoordinate(Number.NaN, -43.9)).toBe(false);
  });

  it('lê o CEP da BrasilAPI com a localização', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      street: 'Avenida Afonso Pena', neighborhood: 'Centro', city: 'Belo Horizonte', state: 'MG',
      location: { coordinates: { latitude: '-19.9227', longitude: '-43.9451' } },
    })));

    const info = await lookupCep('30130-010');
    expect(info?.city).toBe('Belo Horizonte');
    expect(info?.coords).toEqual({ lat: -19.9227, lng: -43.9451 });
  });

  it('cai no ViaCEP quando a BrasilAPI falha', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({}, false))
      .mockResolvedValueOnce(jsonResponse({ logradouro: 'Rua A', bairro: 'Centro', localidade: 'Serra', uf: 'ES' }));
    vi.stubGlobal('fetch', fetchMock);

    const info = await lookupCep('29182028');
    expect(info?.city).toBe('Serra');
    expect(info?.coords).toBeNull();
  });

  it('busca por endereço quando o CEP não tem localização', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('brasilapi')) return Promise.resolve(jsonResponse({ city: 'Serra', state: 'ES' }));
      if (url.includes('nominatim')) return Promise.resolve(jsonResponse([{ lat: '-20.1286', lon: '-40.3077' }]));
      return Promise.resolve(jsonResponse([], false));
    });
    vi.stubGlobal('fetch', fetchMock);

    const coords = await geocodeAddress({ cep: '29182028', street: 'Travessa Mambrini', number: '60', city: 'Serra', state: 'ES' });
    expect(coords).toEqual({ lat: -20.1286, lng: -40.3077 });
  });

  it('devolve null quando ninguém acha o endereço', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([], false)));
    expect(await geocodeAddress({ city: 'Lugar Nenhum', state: 'ZZ' })).toBeNull();
  });
});
