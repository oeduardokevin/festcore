// Prospecção pelo Google Maps: o administrador escolhe região e tipo de espaço, a função hq-places busca
// no Google e a tela mostra só quem tem telefone ou site. O contato é sempre manual (WhatsApp abre com
// mensagem pronta; quem envia é você). "Adicionar ao funil" grava em hq_prospects (módulo Comercial).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Globe, GlobeLock, Loader2, LocateFixed, MapPin, MessageCircle, Phone, Plus, Search, Star } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button, Empty, Field, Input, Pill, Select } from '@/components/hq/ui';
import { suggestScore, todayBR } from '@/lib/hq';

const db = supabase as any;

type Place = {
  place_id: string; name: string; type: string | null; address: string | null; neighborhood: string | null; city: string | null; state: string | null;
  phone: string | null; mobile: boolean; website: string | null; rating: number | null; reviews: number | null; maps_url: string | null;
};

const CATEGORIES = [
  'Espaço de festas', 'Salão de festas', 'Casa de festas', 'Chácara para eventos', 'Buffet infantil', 'Espaço gourmet', 'Salão de casamento', 'Espaço de eventos',
];
const REGIONS = [
  'Justinópolis, Ribeirão das Neves, MG', 'Venda Nova, Belo Horizonte, MG', 'Ribeirão das Neves, MG', 'Santa Luzia, MG', 'Vespasiano, MG', 'Contagem, MG', 'Betim, MG',
];
const KEY = (name: string, city: string | null) => `${name.trim().toLowerCase()}|${(city ?? '').trim().toLowerCase()}`;

const spaceTypeOf = (p: Place) => {
  const t = `${p.name} ${p.type ?? ''}`.toLowerCase();
  if (/chácara|chacara/.test(t)) return 'chacara';
  if (/sítio|sitio/.test(t)) return 'sitio';
  if (/gourmet/.test(t)) return 'gourmet';
  if (/infantil|kids|buffet/.test(t)) return 'infantil';
  if (/casamento|cerimonial/.test(t)) return 'casamento';
  if (/salão|salao/.test(t)) return 'salao';
  if (/recep/.test(t)) return 'recepcao';
  return 'outro';
};

const waText = (p: Place) =>
  `Olá! Tudo bem? Aqui é o Eduardo, do FestCore. Vi o ${p.name} no Google e queria te apresentar um sistema feito para espaços de festas: agenda, contratos e reservas pelo site num só lugar. Dá para testar grátis por 30 dias, sem cartão. Posso te mostrar em 5 minutos? Se não for o momento, é só me avisar que não volto a chamar.`;
const waUrl = (p: Place) => {
  const d = (p.phone ?? '').replace(/\D/g, '').replace(/^55/, '');
  return `https://wa.me/55${d}?text=${encodeURIComponent(waText(p))}`;
};
const telUrl = (p: Place) => `tel:+55${(p.phone ?? '').replace(/\D/g, '').replace(/^55/, '')}`;
const webUrl = (v: string) => (v.startsWith('http') ? v : `https://${v}`);

async function search(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('hq-places', { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as any).context?.json?.(); msg = j?.message || j?.error || msg; } catch { /* mantém */ }
    throw new Error(msg.includes('Failed to send') || msg.includes('404') ? 'A função hq-places ainda não foi publicada no Supabase.' : msg);
  }
  return data as { results: Place[]; fetched: number; next_page_token: string | null };
}

export default function PlacesSearch({ onAdded }: { onAdded?: () => void }) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [region, setRegion] = useState(REGIONS[0]);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [radius, setRadius] = useState('10');
  const [onlyContact, setOnlyContact] = useState(true);
  const [minRating, setMinRating] = useState('');
  const [minReviews, setMinReviews] = useState('');
  const [rows, setRows] = useState<Place[] | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const loadExisting = useCallback(async () => {
    const { data } = await db.from('hq_prospects').select('name, city').limit(5000);
    setExisting(new Set((data ?? []).map((r: any) => KEY(r.name, r.city))));
  }, []);
  useEffect(() => { loadExisting(); }, [loadExisting]);

  const run = async (more: boolean) => {
    if (!here && !region.trim()) { toast.error('Escolha uma região ou use a sua localização.'); return; }
    setLoading(true); setError(null);
    try {
      const r = await search({
        category, region: here ? '' : region.trim(), lat: here?.lat, lng: here?.lng, radius_km: Number(radius),
        only_contact: onlyContact, min_rating: Number(minRating) || 0, min_reviews: Number(minReviews) || 0,
        page_token: more ? token : undefined,
      });
      setRows((cur) => {
        const base = more ? cur ?? [] : [];
        const seen = new Set(base.map((x) => x.place_id));
        return [...base, ...r.results.filter((x) => !seen.has(x.place_id))];
      });
      setToken(r.next_page_token);
    } catch (e: any) { setError(e.message || 'Falha na busca.'); if (!more) setRows(null); }
    finally { setLoading(false); }
  };

  const locate = () => {
    if (!navigator.geolocation) { toast.error('Este navegador não informa a localização.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); toast.success('Usando a sua localização.'); },
      () => { setLocating(false); toast.error('Não consegui pegar a localização. Permita o acesso no navegador.'); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const add = async (p: Place) => {
    setBusy(p.place_id);
    const base: any = {
      name: p.name, city: p.city, neighborhood: p.neighborhood, state: p.state || 'MG', space_type: spaceTypeOf(p),
      website: p.website, phone: p.phone, stage: 'identified', created_by: 'ceo',
      digital_presence: p.website ? 'media' : 'limitada', classification: p.website ? 'nao_verificado' : 'presenca_limitada',
      source: p.maps_url ? `Google Maps: ${p.maps_url}` : 'Google Maps', researched_at: todayBR(),
      notes: [p.address, p.rating ? `Nota ${String(p.rating).replace('.', ',')} (${p.reviews ?? 0} avaliações no Google)` : null].filter(Boolean).join(' · '),
    };
    base.score = suggestScore(base).score;
    const { error: err } = await db.from('hq_prospects').insert(base);
    setBusy(null);
    if (err) {
      if (err.code === '23505') { setExisting((s) => new Set(s).add(KEY(p.name, p.city))); toast.info('Esse espaço já está no funil.'); return; }
      toast.error(err.message); return;
    }
    setExisting((s) => new Set(s).add(KEY(p.name, p.city)));
    toast.success('Adicionado ao funil (etapa Identificado)');
    onAdded?.();
  };

  const counts = useMemo(() => ({
    total: rows?.length ?? 0,
    semSite: (rows ?? []).filter((r) => !r.website).length,
    noFunil: (rows ?? []).filter((r) => existing.has(KEY(r.name, r.city))).length,
  }), [rows, existing]);

  return (
    <div className="grid gap-3 sm:gap-4">
      <section className="fc-tile">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tipo de espaço">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
          </Field>
          <div className="sm:col-span-1 lg:col-span-2">
            <Field label="Região" hint={here ? 'Usando a sua localização atual' : 'Bairro, cidade e estado'}>
              <div className="flex gap-2">
                <Input value={here ? 'Perto de mim' : region} onChange={(e) => setRegion(e.target.value)} disabled={!!here} placeholder="Ex.: Venda Nova, Belo Horizonte, MG" aria-label="Região" />
                {here
                  ? <Button variant="ghost" onClick={() => setHere(null)} type="button">Trocar</Button>
                  : <Button variant="ghost" onClick={locate} disabled={locating} type="button" title="Buscar perto de onde estou">{locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />} Perto de mim</Button>}
              </div>
            </Field>
          </div>
          <Field label="Raio (perto de mim)" hint={here ? undefined : 'Ao escolher, usamos a sua localização'}>
            <Select value={radius} onChange={(e) => { setRadius(e.target.value); if (!here && !locating) locate(); }}>{['3', '5', '10', '20', '30'].map((r) => <option key={r} value={r}>{r} km</option>)}</Select>
          </Field>
        </div>

        {!here && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {REGIONS.map((r) => (
              <button key={r} type="button" onClick={() => setRegion(r)} aria-pressed={region === r}
                      className="h-8 rounded-full px-3 text-[12.5px] font-semibold"
                      style={region === r ? { background: 'var(--fc-primary)', color: '#fff' } : { background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}>
                {r.split(',')[0]}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex h-11 cursor-pointer items-center gap-2 text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>
            <input type="checkbox" checked={onlyContact} onChange={(e) => setOnlyContact(e.target.checked)} className="h-4 w-4" /> Só com telefone ou site
          </label>
          <div className="w-28"><Field label="Nota mínima"><Select value={minRating} onChange={(e) => setMinRating(e.target.value)}><option value="">Qualquer</option>{['3', '3.5', '4', '4.5'].map((n) => <option key={n} value={n}>{n.replace('.', ',')}+</option>)}</Select></Field></div>
          <div className="w-32"><Field label="Avaliações"><Select value={minReviews} onChange={(e) => setMinReviews(e.target.value)}><option value="">Qualquer</option>{['5', '20', '50', '100'].map((n) => <option key={n} value={n}>{n}+</option>)}</Select></Field></div>
          <Button onClick={() => run(false)} disabled={loading} className="ml-auto">{loading && !rows ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Buscar no Google</Button>
        </div>
        <p className="mt-2 text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Cada busca consome a sua cota do Google Maps. Traz dados públicos de empresas; o contato é sempre manual, por você.</p>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: '#FEF3F2', color: '#B42318' }}>{error}</div>
      )}

      {rows && (
        <p className="px-1 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>
          <b style={{ color: 'var(--fc-text-900)' }}>{counts.total}</b> encontrados · {counts.semSite} sem site · {counts.noFunil} já no funil
        </p>
      )}

      {rows && !rows.length && !loading && (
        <section className="fc-tile"><Empty icon={<MapPin size={22} />} title="Nenhum espaço com contato nessa busca" text="Tente outro bairro, outro tipo de espaço ou desmarque “Só com telefone ou site”." /></section>
      )}

      {!!rows?.length && (
        <ul className="grid gap-2.5">
          {rows.map((p) => {
            const inFunnel = existing.has(KEY(p.name, p.city));
            return (
              <li key={p.place_id} className="fc-tile !p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-extrabold leading-snug" style={{ color: 'var(--fc-text-900)' }}>{p.name}</p>
                    <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{p.address ?? [p.neighborhood, p.city].filter(Boolean).join(' · ')}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {p.type && <Pill tone="muted">{p.type}</Pill>}
                      {p.rating != null && <Pill tone="info"><span className="inline-flex items-center gap-1"><Star size={11} />{String(p.rating).replace('.', ',')} ({p.reviews ?? 0})</span></Pill>}
                      {p.website ? <Pill tone="good"><span className="inline-flex items-center gap-1"><Globe size={11} />tem site</span></Pill> : <Pill tone="warn"><span className="inline-flex items-center gap-1"><GlobeLock size={11} />sem site</span></Pill>}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {p.phone && p.mobile && (
                    <a href={waUrl(p)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#12B76A] px-3.5 text-[13px] font-semibold text-white hover:brightness-105"><MessageCircle size={15} /> WhatsApp</a>
                  )}
                  {p.phone && (
                    <a href={telUrl(p)} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}><Phone size={15} /> {p.phone}</a>
                  )}
                  {p.website && (
                    <a href={webUrl(p.website)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}><ExternalLink size={15} /> Site</a>
                  )}
                  {p.maps_url && (
                    <a href={p.maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold" style={{ background: 'var(--fc-bg)', color: 'var(--fc-text-700)', border: '1px solid var(--fc-border)' }}><MapPin size={15} /> Mapa</a>
                  )}
                  <span className="ml-auto" />
                  {inFunnel
                    ? <Pill tone="good"><span className="inline-flex items-center gap-1"><Check size={12} />No funil</span></Pill>
                    : <Button variant="ghost" onClick={() => add(p)} disabled={busy === p.place_id}>{busy === p.place_id ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Adicionar ao funil</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!!rows?.length && token && (
        <div className="flex justify-center"><Button variant="ghost" onClick={() => run(true)} disabled={loading}>{loading ? <Loader2 size={16} className="animate-spin" /> : null} Carregar mais do Google</Button></div>
      )}
    </div>
  );
}
