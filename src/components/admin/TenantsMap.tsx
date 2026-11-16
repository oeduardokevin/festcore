import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Mapa das empresas (Leaflet). O CSS e a biblioteca entram no bundle do painel:
// import dinâmico já deixou o mapa em branco quando o chunk não carregava.

export type MapPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color: string;
  badge: string;
  subtitle?: string;
  logoUrl?: string | null;
  href?: string;
};

const TILES = [
  { url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', subdomains: 'abcd', attribution: '© OpenStreetMap · © CARTO' },
  { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', subdomains: 'abc', attribution: '© OpenStreetMap' },
];

const esc = (v?: string | null) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const pinHtml = (p: MapPoint) => `
  <div style="position:relative;width:38px;height:46px">
    <div style="width:38px;height:38px;border-radius:50%;background:#fff;box-shadow:0 6px 16px -4px rgba(16,24,40,.35);display:grid;place-items:center;border:2.5px solid ${p.color};overflow:hidden">
      ${p.logoUrl
        ? `<img src="${esc(p.logoUrl)}" alt="" style="width:100%;height:100%;object-fit:contain;padding:3px"/>`
        : `<span style="font:800 15px 'Plus Jakarta Sans',sans-serif;color:${p.color}">${esc(p.name.trim().charAt(0).toUpperCase())}</span>`}
    </div>
    <div style="position:absolute;left:50%;bottom:0;width:10px;height:10px;transform:translateX(-50%) rotate(45deg);background:${p.color};border-radius:2px"></div>
  </div>`;

const popupHtml = (p: MapPoint) => `
  <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:190px">
    <p style="font-weight:800;font-size:14px;color:#101828;margin:0">${esc(p.name)}</p>
    <p style="font-size:12px;color:#667085;margin:2px 0 8px">${esc(p.subtitle || '')}</p>
    <span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${p.color}22;color:${p.color}">${esc(p.badge)}</span>
    ${p.href ? `<a href="${esc(p.href)}" target="_blank" rel="noopener" style="display:block;margin-top:10px;font-size:12.5px;font-weight:700;color:#5B50F0;text-decoration:none">Ver site →</a>` : ''}
  </div>`;

export type TenantsMapHandle = { focus: (id: string) => void };

export default function TenantsMap({ points, onSelect, onReady, className }: {
  points: MapPoint[];
  onSelect?: (id: string | null) => void;
  onReady?: (handle: TenantsMapHandle) => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const marks = useRef<Record<string, L.Marker>>({});
  const tileIndex = useRef(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Cria o mapa uma única vez, já com o tamanho certo do container.
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || map.current) return;

    try {
      const instance = L.map(el, {
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom: false,
        // O Brasil inteiro enquanto não há pontos.
      }).setView([-15.78, -47.93], 4);

      L.control.zoom({ position: 'bottomright' }).addTo(instance);
      addTiles(instance);
      instance.on('click', () => onSelect?.(null));
      map.current = instance;
      layer.current = L.layerGroup().addTo(instance);
      setReady(true);
    } catch (err) {
      console.error('[TenantsMap] não deu para iniciar o mapa:', err);
      setFailed(true);
      return;
    }

    // Container que nasce com altura 0 (aba escondida, animação) deixa o mapa cinza:
    // o invalidateSize redesenha assim que ele ganha tamanho.
    const fix = () => map.current?.invalidateSize();
    const ro = new ResizeObserver(fix);
    ro.observe(el);
    const timers = [60, 300, 900].map((ms) => window.setTimeout(fix, ms));
    window.addEventListener('resize', fix);

    return () => {
      ro.disconnect();
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', fix);
      const instance = map.current;
      if (instance) {
        // O Leaflet termina a animação de zoom por setTimeout: se o mapa sair da tela
        // no meio dela, esse retorno quebra a página. Desligar a flag evita isso.
        (instance as unknown as { _animatingZoom: boolean })._animatingZoom = false;
        instance.remove();
      }
      map.current = null;
      layer.current = null;
      marks.current = {};
      setReady(false);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Se o servidor de tiles falhar, troca para o OpenStreetMap antes de desistir.
  function addTiles(instance: L.Map) {
    const conf = TILES[tileIndex.current];
    let errors = 0;
    const tiles = L.tileLayer(conf.url, { attribution: conf.attribution, subdomains: conf.subdomains, maxZoom: 19 });
    tiles.on('tileerror', () => {
      errors += 1;
      if (errors < 4 || tileIndex.current >= TILES.length - 1) return;
      tileIndex.current += 1;
      instance.removeLayer(tiles);
      addTiles(instance);
    });
    tiles.addTo(instance);
  }

  // Marcadores
  useEffect(() => {
    const instance = map.current;
    const group = layer.current;
    if (!ready || !instance || !group) return;

    group.clearLayers();
    marks.current = {};

    points.forEach((p) => {
      const marker = L.marker([p.lat, p.lng], {
        title: p.name,
        icon: L.divIcon({ className: '', html: pinHtml(p), iconSize: [38, 46], iconAnchor: [19, 46], popupAnchor: [0, -44] }),
      })
        .bindPopup(popupHtml(p), { closeButton: false, maxWidth: 260 })
        .on('click', () => onSelect?.(p.id))
        .addTo(group);
      marks.current[p.id] = marker;
    });

    // Sem animação no enquadramento: é instantâneo e não deixa animação solta ao trocar de aba.
    if (points.length === 1) {
      instance.setView([points[0].lat, points[0].lng], 13, { animate: false });
    } else if (points.length > 1) {
      instance.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])).pad(0.25), { maxZoom: 12, animate: false });
    } else {
      instance.setView([-15.78, -47.93], 4, { animate: false });
    }
    instance.invalidateSize();
  }, [ready, points]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dá para a lista ao lado pedir o foco em uma empresa.
  useEffect(() => {
    if (!ready) return;
    onReady?.({
      focus: (id: string) => {
        const instance = map.current;
        const marker = marks.current[id];
        if (!instance || !marker) return;
        instance.flyTo(marker.getLatLng(), Math.max(instance.getZoom(), 13), { duration: 0.6 });
        window.setTimeout(() => marker.openPopup(), 650);
      },
    });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={className} style={{ position: 'relative' }}>
      <div ref={host} role="region" aria-label="Mapa das empresas" style={{ width: '100%', height: '100%', minHeight: 'inherit', background: '#EAF0F6' }} />
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center" style={{ background: 'rgba(255,255,255,0.92)' }}>
          <p className="text-[13.5px] font-semibold" style={{ color: '#475467' }}>
            Não deu para abrir o mapa neste navegador. Atualize a página; se continuar, veja a lista de empresas ao lado.
          </p>
        </div>
      )}
    </div>
  );
}
