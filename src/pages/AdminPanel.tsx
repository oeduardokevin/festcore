import { useState, useEffect } from 'react';
import Payments from './admin/Payments';
import { useNavigate } from 'react-router-dom';
import { useTenant } from '@/contexts/TenantContext';
import { supabase } from '@/integrations/supabase/client';
import {
  LayoutDashboard, Map, Building2, CreditCard,
  Settings, LogOut, TrendingUp, Users, Zap,
  DollarSign, Plus, Trash2, ChevronDown,
  CheckCircle2, AlertTriangle, XCircle,
  Edit2, Eye, X, Save, ArrowLeft
} from 'lucide-react';
import { FestCoreLogo } from '@/components/ui/fc-components';

// ── Tipos ─────────────────────────────────────────────────
interface Tenant {
  id: string;
  name: string;
  slug: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  email?: string;
  phone?: string;
  logo_url?: string;
  plan_status: string;
  trial_ends_at?: string;
  created_at: string;
  latitude?: number;
  longitude?: number;
  is_active: boolean;
  plan_id?: string;
  plans?: { display_name: string; color: string };
}

interface Plan {
  id: string;
  name: string;
  display_name: string;
  price_monthly: number;
  feature_ids: string[];
  max_users_count: number;
  color: string;
  description: string;
  is_active: boolean;
  sort_order: number;
}

interface SystemFeature {
  id: string;
  name: string;
  description: string;
  category: string;
  sort_order: number;
}

type AdminTab =
  | 'overview'
  | 'map'
  | 'companies'
  | 'plans'
  | 'payments'
  | 'settings';

// ── Componente principal ───────────────────────────────────
export default function AdminPanel() {
  const { isPlatformAdmin, loading: tenantLoading } = useTenant();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [features, setFeatures] = useState<SystemFeature[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tenantLoading && !isPlatformAdmin) navigate('/');
  }, [isPlatformAdmin, tenantLoading]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    const [
      { data: tenantsData, error: tenantsError },
      { data: plansData },
      { data: featuresData },
    ] = await Promise.all([
      (supabase as any).from('tenants')
        .select('*, plans(display_name, color)')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      (supabase as any).from('plans').select('*').eq('is_active', true).order('sort_order'),
      (supabase as any).from('system_features').select('*').order('sort_order'),
    ]);
    if (tenantsError) console.error('[AdminPanel] Erro ao carregar tenants:', tenantsError);
    console.log('[AdminPanel] Tenants carregados:', tenantsData?.length ?? 0);
    if (tenantsData) setTenants(tenantsData as any);
    if (plansData) setPlans(plansData as any);
    if (featuresData) {
      // BUG #1: filter out Meta/Facebook Pixel features from system_features
      const filtered = (featuresData as any[]).filter(f => {
        const text = `${f.id ?? ''} ${f.name ?? ''} ${f.description ?? ''}`.toLowerCase();
        return !text.includes('pixel') && !text.includes('facebook pixel') && !text.includes('meta_pixel');
      });
      setFeatures(filtered as any);
    }
    setLoading(false);
  };

  // Silent refresh — updates data without showing the full-page loading spinner
  const refreshData = () => loadData(true);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  const handleBackToCrm = () => {
    const storedSlug = localStorage.getItem('tenant_slug');
    const storedTenant = storedSlug
      ? tenants.find((tenant) => tenant.slug === storedSlug && tenant.is_active !== false)
      : null;
    const targetTenant =
      storedTenant ||
      tenants.find((tenant) => tenant.plan_status === 'active' && tenant.is_active !== false) ||
      tenants.find((tenant) => tenant.is_active !== false) ||
      tenants[0];

    if (!targetTenant?.slug) {
      navigate('/auth', { replace: true });
      return;
    }

    localStorage.setItem('tenant_slug', targetTenant.slug);
    navigate(`/${targetTenant.slug}/dashboard`);
  };

const navItems: {
  id: AdminTab;
  label: string;
  icon: any;
}[] = [

  {
    id: 'overview',
    label: 'Visão Geral',
    icon: LayoutDashboard,
  },

  {
    id: 'map',
    label: 'Mapa',
    icon: Map,
  },

  {
    id: 'companies',
    label: 'Empresas',
    icon: Building2,
  },

  {
    id: 'plans',
    label: 'Planos',
    icon: CreditCard,
  },

  {
    id: 'payments',
    label: 'Pagamentos',
    icon: DollarSign,
  },

  {
    id: 'settings',
    label: 'Configurações',
    icon: Settings,
  },

];

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#F7F8FA' }}>
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 flex flex-col py-6 px-3"
             style={{ background: 'white', borderRight: '1px solid #EAECF0' }}>
        <div className="px-2 mb-6">
          <FestCoreLogo />
          <span className="mt-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold"
                style={{ background: '#EEF0FD', color: '#5B50F0' }}>
            Admin Global
          </span>
        </div>

        <nav className="flex-1 space-y-0.5">
          {navItems.map(item => {
            const active = activeTab === item.id;
            return (
              <button key={item.id} onClick={() => setActiveTab(item.id)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all"
                      style={{
                        background: active ? '#EEF0FD' : 'transparent',
                        color: active ? '#5B50F0' : '#667085',
                        fontWeight: active ? 600 : 400,
                      }}>
                <item.icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>
        
<button
  onClick={handleBackToCrm}
  className="mt-2 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all w-full hover:bg-gray-100"
  style={{ color: '#667085' }}
>
  <ArrowLeft size={17} />
  Voltar ao CRM
</button>

        <button onClick={handleSignOut}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all w-full"
                style={{ color: '#F63D68' }}>
          <LogOut size={17} /> Sair
        </button>
      </aside>

      {/* Conteúdo */}
      <main className="flex-1 overflow-y-auto p-8">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
                 style={{ borderColor: '#5B50F0', borderTopColor: 'transparent' }} />
          </div>
        ) : (
          <>
            {activeTab === 'overview'  && <AdminOverview tenants={tenants} plans={plans} />}
            {activeTab === 'map'       && <AdminMap tenants={tenants} onRefresh={refreshData} />}
            {activeTab === 'companies' && <AdminCompanies tenants={tenants} plans={plans} onRefresh={refreshData} />}
            {activeTab === 'plans'     && <AdminPlans plans={plans} features={features} onRefresh={refreshData} />}
            {activeTab === 'payments' && <Payments />}
            {activeTab === 'settings'  && <AdminSettings />}
          </>
        )}
      </main>
    </div>
  );
}

// ── ABA: Visão Geral ───────────────────────────────────────
function AdminOverview({ tenants, plans }: { tenants: Tenant[]; plans: Plan[] }) {
  const active   = tenants.filter(t => t.plan_status === 'active').length;
  const trialing = tenants.filter(t => t.plan_status === 'trial').length;
  const mrr      = tenants
    .filter(t => t.plan_status === 'active')
    .reduce((sum, t) => {
      const plan = plans.find(p => p.id === t.plan_id);
      return sum + (plan?.price_monthly ?? 0);
    }, 0);

  const kpis = [
    { label: 'Total de empresas', value: tenants.length.toString(), icon: Building2, bg: '#EEF0FD', color: '#5B50F0' },
    { label: 'Empresas ativas',   value: active.toString(),         icon: CheckCircle2, bg: '#ECFDF3', color: '#16A34A' },
    { label: 'Em trial',          value: trialing.toString(),       icon: Zap, bg: '#FFFAEB', color: '#F79009' },
    { label: 'MRR estimado',      value: `R$ ${mrr.toLocaleString('pt-BR')}`, icon: DollarSign, bg: '#FFF6ED', color: '#EF6820' },
  ];

  return (
    <div>
      <div className="mb-7">
        <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
          Visão Geral da Plataforma
        </h1>
        <p className="text-sm mt-1" style={{ color: '#667085' }}>
          Métricas consolidadas de todas as empresas
        </p>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-8">
        {kpis.map(k => (
          <div key={k.label} className="bg-white rounded-2xl border p-5 flex items-center gap-4"
               style={{ borderColor: '#EAECF0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
            <div className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
                 style={{ background: k.bg }}>
              <k.icon size={20} color={k.color} />
            </div>
            <div>
              <p className="text-2xl font-extrabold" style={{ color: '#0F1117' }}>{k.value}</p>
              <p className="text-xs mt-0.5" style={{ color: '#667085' }}>{k.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Distribuição por plano */}
      <div className="bg-white rounded-2xl border p-6" style={{ borderColor: '#EAECF0' }}>
        <h3 className="font-bold text-sm mb-4" style={{ color: '#0F1117' }}>Distribuição por Plano</h3>
        <div className="space-y-3">
          {plans.map(plan => {
            const count = tenants.filter(t => t.plan_id === plan.id).length;
            const pct   = tenants.length > 0 ? (count / tenants.length) * 100 : 0;
            return (
              <div key={plan.id} className="flex items-center gap-3">
                <span className="text-sm font-semibold w-24 flex-shrink-0" style={{ color: '#344054' }}>
                  {plan.display_name}
                </span>
                <div className="flex-1 h-2 rounded-full" style={{ background: '#F3F4F6' }}>
                  <div className="h-2 rounded-full transition-all"
                       style={{ width: `${pct}%`, background: plan.color || '#5B50F0' }} />
                </div>
                <span className="text-sm font-bold w-8 text-right" style={{ color: '#667085' }}>{count}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const normalizeCep = (cep?: string) => (cep || '').replace(/\D/g, '');

const isBrazilCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -34.2 &&
  lat <= 6.0 &&
  lng >= -74.0 &&
  lng <= -32.0;

const hasCoordinates = (tenant: Tenant) => {
  const lat = Number(tenant.latitude);
  const lng = Number(tenant.longitude);
  return isBrazilCoordinate(lat, lng);
};

const getTenantAddressParts = (tenant: Tenant) => [
  tenant.street,
  tenant.number,
  tenant.neighborhood,
  tenant.city,
  tenant.state,
  tenant.cep,
].filter(Boolean).map(String);

const getTenantAddressText = (tenant: Tenant) => getTenantAddressParts(tenant).join(', ');

const hasGeocodableAddress = (tenant: Tenant) =>
  Boolean(tenant.cep || (tenant.street && tenant.number && tenant.city && tenant.state));

const parseCoordinate = (value: unknown) => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value.replace(',', '.'));
  return Number.NaN;
};

declare global {
  interface Window {
    google?: any;
    __festcoreGoogleMapsPromise?: Promise<any>;
  }
}

const loadGoogleMaps = (apiKey: string) => {
  if (!apiKey) return Promise.resolve(null);
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__festcoreGoogleMapsPromise) return window.__festcoreGoogleMapsPromise;

  window.__festcoreGoogleMapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-festcore-google-maps="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.maps ?? null), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&language=pt-BR&region=BR`;
    script.async = true;
    script.defer = true;
    script.dataset.festcoreGoogleMaps = 'true';
    script.onload = () => resolve(window.google?.maps ?? null);
    script.onerror = reject;
    document.head.appendChild(script);
  });

  return window.__festcoreGoogleMapsPromise;
};

const fromGoogleMaps = async (tenant: Tenant, apiKey: string) => {
  const maps = await loadGoogleMaps(apiKey);
  if (!maps?.Geocoder) return null;

  const address = [
    tenant.street && tenant.number ? `${tenant.street}, ${tenant.number}` : tenant.street,
    tenant.neighborhood,
    tenant.city,
    tenant.state,
    normalizeCep(tenant.cep),
    'Brasil',
  ].filter(Boolean).join(', ');

  if (!address.trim()) return null;

  const geocoder = new maps.Geocoder();
  const result = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
    geocoder.geocode(
      {
        address,
        componentRestrictions: { country: 'BR' },
        region: 'br',
      },
      (results: any[], status: string) => {
        if (status !== 'OK' || !results?.[0]?.geometry?.location) {
          resolve(null);
          return;
        }

        const location = results[0].geometry.location;
        const lat = typeof location.lat === 'function' ? location.lat() : Number(location.lat);
        const lng = typeof location.lng === 'function' ? location.lng() : Number(location.lng);
        resolve(isBrazilCoordinate(lat, lng) ? { lat, lng } : null);
      },
    );
  });

  return result;
};

const fromBrazilApiCep = async (cep: string) => {
  const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return null;

  const data = await response.json();
  const lat = parseCoordinate(data?.location?.coordinates?.latitude);
  const lng = parseCoordinate(data?.location?.coordinates?.longitude);

  if (isBrazilCoordinate(lat, lng)) return { lat, lng };
  return null;
};

const fromNominatim = async (tenant: Tenant, addressOverride?: Partial<Tenant>) => {
  const source = { ...tenant, ...addressOverride };
  const postalcode = normalizeCep(source.cep);
  const street = [source.street, source.number].filter(Boolean).join(' ');
  const city = source.city || 'Ribeirão das Neves';
  const state = source.state || 'MG';

  const structuredAttempts = [
    { street, city, state, postalcode, country: 'Brasil' },
    { postalcode, country: 'Brasil' },
  ].filter(params => Object.values(params).some(Boolean));

  for (const params of structuredAttempts) {
    const search = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      countrycodes: 'br',
      addressdetails: '1',
      ...Object.fromEntries(Object.entries(params).filter(([, value]) => Boolean(value))),
    });

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${search.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) continue;

      const data = await response.json();
      const first = Array.isArray(data) ? data[0] : null;
      const lat = parseCoordinate(first?.lat);
      const lng = parseCoordinate(first?.lon);

      if (isBrazilCoordinate(lat, lng)) return { lat, lng };
    } catch (error) {
      console.warn('[AdminMap] Nominatim geocoding failed:', error);
    }
  }

  return null;
};

async function geocodeTenantAddress(tenant: Tenant, googleMapsApiKey?: string): Promise<{ lat: number; lng: number } | null> {
  const cep = normalizeCep(tenant.cep);

  if (googleMapsApiKey) {
    try {
      const coords = await fromGoogleMaps(tenant, googleMapsApiKey);
      if (coords) return coords;
    } catch (error) {
      console.warn('[AdminMap] Google Maps geocoding failed:', error);
    }
  }

  if (cep.length === 8) {
    try {
      const coords = await fromBrazilApiCep(cep);
      if (coords) return coords;
    } catch (error) {
      console.warn('[AdminMap] BrasilAPI geocoding failed:', error);
    }

    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const viaCep = await response.json();
        if (!viaCep?.erro) {
          const coords = await fromNominatim(tenant, {
            cep,
            street: viaCep.logradouro || tenant.street,
            neighborhood: viaCep.bairro || tenant.neighborhood,
            city: viaCep.localidade || tenant.city,
            state: viaCep.uf || tenant.state,
          });
          if (coords) return coords;
        }
      }
    } catch (error) {
      console.warn('[AdminMap] ViaCEP geocoding failed:', error);
    }
  }

  return fromNominatim(tenant);
}

// ── ABA: Mapa ──────────────────────────────────────────────
function AdminMap({ tenants, onRefresh }: { tenants: Tenant[]; onRefresh: () => void }) {
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocodeMessage, setGeocodeMessage] = useState<string | null>(null);
  const googleMapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const hasGoogleMaps = Boolean(googleMapsApiKey);
  const tenantsWithCoords = tenants.filter(hasCoordinates);
  const tenantsMissingCoords = tenants.filter(t => !hasCoordinates(t) && hasGeocodableAddress(t));
  const tenantsWithAddress = tenants.filter(hasGeocodableAddress);
  const mapKey = tenantsWithCoords
    .map(t => `${t.id}:${Number(t.latitude).toFixed(6)},${Number(t.longitude).toFixed(6)}`)
    .join('|');

  const updateCoordinates = async (forceRefresh = false) => {
    const targets = forceRefresh ? tenantsWithAddress : tenantsMissingCoords;
    if (targets.length === 0 || isGeocoding) return;

    setIsGeocoding(true);
    setGeocodeMessage(`Atualizando ${targets.length} localização${targets.length !== 1 ? 's' : ''}...`);

    let updated = 0;
    for (const tenant of targets) {
      const coords = await geocodeTenantAddress(tenant, googleMapsApiKey);
      if (!coords) continue;

      const { error } = await (supabase as any)
        .from('tenants')
        .update({
          latitude: coords.lat,
          longitude: coords.lng,
        })
        .eq('id', tenant.id);

      if (error) {
        console.error('[AdminMap] Erro ao salvar coordenadas:', error);
        continue;
      }
      updated += 1;
    }

    if (updated > 0) {
      setGeocodeMessage(`${updated} localização${updated !== 1 ? 's' : ''} atualizada${updated !== 1 ? 's' : ''}.`);
      onRefresh();
    } else {
      setGeocodeMessage('Não foi possível encontrar coordenadas para os endereços cadastrados.');
    }

    setIsGeocoding(false);
  };

  useEffect(() => {
    updateCoordinates(false);
  }, [tenantsMissingCoords.map(t => `${t.id}:${getTenantAddressText(t)}`).join('|')]);

  useEffect(() => {
    let map: any = null;
    let L: any = null;

    const initMap = async () => {
      const container = document.getElementById('admin-map');
      if (!container) return;

      if (hasGoogleMaps) {
        const maps = await loadGoogleMaps(googleMapsApiKey);
        if (!maps) return;

        map = new maps.Map(container, {
          center: { lat: -15.7801, lng: -47.9292 },
          zoom: 4,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          clickableIcons: false,
        });

        const bounds = new maps.LatLngBounds();
        const infoWindow = new maps.InfoWindow();

        tenantsWithCoords.forEach(tenant => {
          const color = tenant.plan_status === 'active' ? '#16A34A'
                      : tenant.plan_status === 'trial'  ? '#F79009'
                      : '#F63D68';
          const position = { lat: Number(tenant.latitude), lng: Number(tenant.longitude) };
          const statusLabel = tenant.plan_status === 'active' ? 'Ativo'
                            : tenant.plan_status === 'trial'  ? 'Trial'
                            : 'Suspenso';

          const marker = new maps.Marker({
            map,
            position,
            title: tenant.name,
            label: {
              text: tenant.name.charAt(0),
              color: '#FFFFFF',
              fontWeight: '800',
              fontSize: '14px',
            },
            icon: {
              path: maps.SymbolPath.CIRCLE,
              scale: 16,
              fillColor: color,
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 3,
            },
          });

          marker.addListener('click', () => {
            infoWindow.setContent(`
              <div style="font-family: Plus Jakarta Sans, sans-serif; min-width: 190px; padding: 4px;">
                ${tenant.logo_url
                  ? `<img src="${tenant.logo_url}" style="height:36px;object-fit:contain;margin-bottom:8px;border-radius:6px;"/>`
                  : ''
                }
                <p style="font-weight:800;font-size:14px;color:#0F1117;margin:0 0 2px">${tenant.name}</p>
                <p style="font-size:12px;color:#667085;margin:0 0 6px">${[tenant.city, tenant.state].filter(Boolean).join(', ')}</p>
                <p style="font-size:11px;color:#98A2B3;margin:0 0 8px">${getTenantAddressText(tenant)}</p>
                <span style="
                  display:inline-block;
                  padding:2px 10px;
                  border-radius:20px;
                  font-size:11px;
                  font-weight:600;
                  background:${color}22;
                  color:${color};
                ">${statusLabel}</span>
              </div>
            `);
            infoWindow.open({ anchor: marker, map });
          });

          bounds.extend(position);
        });

        if (tenantsWithCoords.length === 1) {
          map.setCenter(bounds.getCenter());
          map.setZoom(15);
        } else if (tenantsWithCoords.length > 1) {
          map.fitBounds(bounds, 80);
        }

        return;
      }

      L = await import('leaflet');
      await import('leaflet/dist/leaflet.css');

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      if (!container || (container as any)._leaflet_id) return;

      map = L.map('admin-map').setView([-15.7801, -47.9292], 4);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map);

      tenantsWithCoords.forEach(tenant => {
        const color = tenant.plan_status === 'active' ? '#16A34A'
                    : tenant.plan_status === 'trial'  ? '#F79009'
                    : '#F63D68';

        const icon = L.divIcon({
          html: `
            <div style="
              width: 36px; height: 36px;
              background: ${color};
              border-radius: 50% 50% 50% 0;
              transform: rotate(-45deg);
              border: 3px solid white;
              box-shadow: 0 2px 8px rgba(0,0,0,0.25);
              display: flex; align-items: center; justify-content: center;
            ">
              <span style="
                transform: rotate(45deg);
                font-size: 14px;
                font-weight: 800;
                color: white;
                font-family: Plus Jakarta Sans, sans-serif;
              ">${tenant.name.charAt(0)}</span>
            </div>
          `,
          className: '',
          iconSize: [36, 36],
          iconAnchor: [18, 36],
          popupAnchor: [0, -40],
        });

        const statusLabel = tenant.plan_status === 'active' ? 'Ativo'
                          : tenant.plan_status === 'trial'  ? 'Trial'
                          : 'Suspenso';

        L.marker([Number(tenant.latitude), Number(tenant.longitude)], { icon })
          .addTo(map)
          .bindPopup(`
            <div style="font-family: Plus Jakarta Sans, sans-serif; min-width: 180px; padding: 4px;">
              ${tenant.logo_url
                ? `<img src="${tenant.logo_url}" style="height:36px;object-fit:contain;margin-bottom:8px;border-radius:6px;"/>`
                : ''
              }
              <p style="font-weight:800;font-size:14px;color:#0F1117;margin:0 0 2px">${tenant.name}</p>
              <p style="font-size:12px;color:#667085;margin:0 0 6px">${[tenant.city, tenant.state].filter(Boolean).join(', ')}</p>
              <p style="font-size:11px;color:#98A2B3;margin:0 0 8px">${getTenantAddressText(tenant)}</p>
              <span style="
                display:inline-block;
                padding:2px 10px;
                border-radius:20px;
                font-size:11px;
                font-weight:600;
                background:${color}22;
                color:${color};
              ">${statusLabel}</span>
            </div>
          `, { maxWidth: 240 });
      });

      if (tenantsWithCoords.length > 0) {
        const group = L.featureGroup(
          tenantsWithCoords.map((t: Tenant) => L.marker([Number(t.latitude), Number(t.longitude)]))
        );
        map.fitBounds(group.getBounds().pad(0.2));
      }
    };

    initMap();
    return () => {
      if (hasGoogleMaps && map) return;
      if (map) map.remove();
    };
  }, [mapKey, hasGoogleMaps, googleMapsApiKey]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
            Mapa de Empresas
          </h1>
          <p className="text-sm mt-1" style={{ color: '#667085' }}>
            {tenantsWithCoords.length} empresa{tenantsWithCoords.length !== 1 ? 's' : ''} com localização cadastrada
          </p>
          {geocodeMessage && (
            <p className="text-xs mt-1" style={{ color: isGeocoding ? '#5B50F0' : '#667085' }}>
              {geocodeMessage}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => updateCoordinates(true)}
            disabled={isGeocoding || tenantsWithAddress.length === 0}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: '#5B50F0' }}
          >
            {isGeocoding ? 'Atualizando...' : 'Atualizar mapa'}
          </button>

          {/* Legenda */}
          <div className="flex items-center gap-4">
            {[
              { color: '#16A34A', label: 'Ativo' },
              { color: '#F79009', label: 'Trial' },
              { color: '#F63D68', label: 'Suspenso' },
            ].map(item => (
              <div key={item.label} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full" style={{ background: item.color }} />
                <span className="text-xs font-medium" style={{ color: '#667085' }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {tenantsMissingCoords.length > 0 && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border bg-white px-4 py-3" style={{ borderColor: '#EAECF0' }}>
          <div>
            <p className="text-sm font-semibold" style={{ color: '#344054' }}>
              {tenantsMissingCoords.length} empresa{tenantsMissingCoords.length !== 1 ? 's' : ''} com endereço, mas sem coordenadas
            </p>
            <p className="text-xs mt-0.5" style={{ color: '#98A2B3' }}>
              O FestCore tenta localizar automaticamente pelo Google Maps quando configurado, ou pelo CEP e endereço cadastrados.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateCoordinates(false)}
            disabled={isGeocoding}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: '#5B50F0' }}
          >
            {isGeocoding ? 'Atualizando...' : 'Atualizar mapa'}
          </button>
        </div>
      )}

      {tenantsWithCoords.length === 0 ? (
        <div className="bg-white rounded-2xl border p-16 text-center" style={{ borderColor: '#EAECF0' }}>
          <div className="text-4xl mb-3">🗺️</div>
          <p className="font-bold" style={{ color: '#344054' }}>Nenhuma empresa com localização</p>
          <p className="text-sm mt-1" style={{ color: '#98A2B3' }}>
            As empresas precisam cadastrar um endereço completo com CEP para aparecer no mapa
          </p>
        </div>
      ) : (
        <div id="admin-map" className="rounded-2xl border overflow-hidden"
             style={{ height: '560px', borderColor: '#EAECF0', boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }} />
      )}
    </div>
  );
}

// ── ABA: Empresas ──────────────────────────────────────────
function AdminCompanies({
  tenants, plans, onRefresh,
}: {
  tenants: Tenant[]; plans: Plan[]; onRefresh: () => void;
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const filtered = tenants.filter(t =>
    t.name.toLowerCase().includes(search.toLowerCase()) ||
    t.city?.toLowerCase().includes(search.toLowerCase()) ||
    t.email?.toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    const deletingTenant = confirmDelete;
    const { data, error } = await supabase.functions.invoke('admin-delete-tenant', {
      body: { tenantId: confirmDelete.id },
    });
    setConfirmDelete(null);
    if (error) {
      alert(`Erro ao excluir empresa: ${error.message}`);
    } else {
      if ((data as any)?.alreadyDeleted) {
        console.info(`[AdminPanel] Empresa ${deletingTenant.name} já não existia mais no Supabase.`);
      }
      onRefresh(); // silent refresh
    }
    setDeletingId(null);
  };

  const handleAssignPlan = async (tenantId: string, planId: string) => {
    setAssigningId(tenantId);

    await (supabase as any).from('tenants').update({
      plan_id: planId || null,
      plan_status: planId ? 'active' : 'trial',
      plan_expires_at: planId
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : null,
      access_blocked: false,
    }).eq('id', tenantId);

    if (planId) {
      const { data: existing } = await (supabase as any)
        .from('tenant_onboarding')
        .select('id')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (existing) {
        await (supabase as any).from('tenant_onboarding').update({
          plan_upgraded_at: new Date().toISOString(),
          upgrade_onboarding_shown: false,
          updated_at: new Date().toISOString(),
        }).eq('tenant_id', tenantId);
      } else {
        await (supabase as any).from('tenant_onboarding').insert({
          tenant_id: tenantId,
          completed: false,
          completed_steps: [],
          plan_upgraded_at: new Date().toISOString(),
          upgrade_onboarding_shown: false,
        });
      }
    }

    onRefresh(); // silent refresh — select updates without spinner
    setAssigningId(null);
  };

  const statusConfig: Record<string, { bg: string; color: string; label: string; icon: any }> = {
    active:    { bg: '#ECFDF3', color: '#16A34A', label: 'Ativo',    icon: CheckCircle2 },
    trial:     { bg: '#FFFAEB', color: '#F79009', label: 'Trial',    icon: Zap },
    suspended: { bg: '#FFF1F3', color: '#F63D68', label: 'Suspenso', icon: XCircle },
    cancelled: { bg: '#F7F8FA', color: '#98A2B3', label: 'Cancelado',icon: XCircle },
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
            Empresas Cadastradas
          </h1>
          <p className="text-sm mt-1" style={{ color: '#667085' }}>
            {tenants.length} empresa{tenants.length !== 1 ? 's' : ''} no total
          </p>
        </div>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar empresa..."
          className="border rounded-xl px-4 py-2.5 text-sm outline-none w-64"
          style={{ borderColor: '#EAECF0' }}
        />
      </div>

      <div className="bg-white rounded-2xl border overflow-hidden"
           style={{ borderColor: '#EAECF0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <table className="w-full">
          <thead className="border-b" style={{ background: '#F7F8FA', borderColor: '#EAECF0' }}>
            <tr>
              {['Empresa', 'Localização', 'Contato', 'Status', 'Plano', 'Cadastro', 'Ações'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide"
                    style={{ color: '#667085' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(tenant => {
              const status = statusConfig[tenant.plan_status] ?? statusConfig.trial;
              const StatusIcon = status.icon;
              const trialDays = tenant.trial_ends_at
                ? Math.max(0, Math.ceil((new Date(tenant.trial_ends_at).getTime() - Date.now()) / 86400000))
                : 0;

              return (
                <tr key={tenant.id} className="border-b transition-colors hover:bg-gray-50"
                    style={{ borderColor: '#F3F4F6' }}>
                  {/* Empresa */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      {tenant.logo_url ? (
                        <img src={tenant.logo_url} alt={tenant.name}
                             className="w-9 h-9 rounded-xl object-contain border"
                             style={{ borderColor: '#EAECF0' }} />
                      ) : (
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                             style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                          {tenant.name.charAt(0)}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-sm" style={{ color: '#0F1117' }}>{tenant.name}</p>
                        <p className="text-xs" style={{ color: '#98A2B3' }}>{tenant.slug}</p>
                      </div>
                    </div>
                  </td>

                  {/* Localização */}
                  <td className="px-4 py-3.5 text-sm" style={{ color: '#667085' }}>
                    {[tenant.city, tenant.state].filter(Boolean).join(', ') || '—'}
                  </td>

                  {/* Contato */}
                  <td className="px-4 py-3.5 text-sm" style={{ color: '#667085' }}>
                    <div>{tenant.email || '—'}</div>
                    {tenant.phone && <div className="text-xs text-gray-400">{tenant.phone}</div>}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full w-fit"
                         style={{ background: status.bg }}>
                      <StatusIcon size={13} color={status.color} />
                      <span className="text-xs font-semibold" style={{ color: status.color }}>
                        {status.label}
                        {tenant.plan_status === 'trial' && trialDays > 0 && ` · ${trialDays}d`}
                      </span>
                    </div>
                  </td>

                  {/* Plano — select para atribuir */}
                  <td className="px-4 py-3.5">
                    <select
                      value={tenant.plan_id ?? ''}
                      onChange={e => handleAssignPlan(tenant.id, e.target.value)}
                      disabled={assigningId === tenant.id}
                      className="border rounded-lg px-2 py-1.5 text-xs font-semibold outline-none transition-all"
                      style={{ borderColor: '#EAECF0', color: '#344054', minWidth: 110 }}>
                      <option value="">Sem plano</option>
                      {plans.map(p => (
                        <option key={p.id} value={p.id}>{p.display_name}</option>
                      ))}
                    </select>
                  </td>

                  {/* Data de cadastro */}
                  <td className="px-4 py-3.5 text-xs" style={{ color: '#98A2B3' }}>
                    {new Date(tenant.created_at).toLocaleDateString('pt-BR')}
                  </td>

                  {/* Ações */}
                  <td className="px-4 py-3.5">
                    <button
                      onClick={() => setConfirmDelete({ id: tenant.id, name: tenant.name })}
                      disabled={deletingId === tenant.id}
                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:bg-red-50 disabled:opacity-40"
                      title="Excluir empresa">
                      <Trash2 size={15} color="#F63D68" />
                    </button>
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm" style={{ color: '#98A2B3' }}>
                  Nenhuma empresa encontrada
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
             style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }}>
          <div className="bg-white rounded-3xl p-7 max-w-sm w-full"
               style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
                 style={{ background: '#FFF1F3' }}>
              <Trash2 size={26} color="#E11D48" />
            </div>
            <h3 className="text-lg font-extrabold text-center mb-1" style={{ color: '#0F1117' }}>
              Excluir empresa?
            </h3>
            <p className="text-sm text-center mb-6" style={{ color: '#667085' }}>
              Tem certeza que deseja excluir <strong>{confirmDelete.name}</strong>?
              Esta ação remove a empresa do Supabase e não pode ser desfeita.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-3 rounded-xl text-sm font-semibold border"
                style={{ borderColor: '#EAECF0', color: '#667085' }}>
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={!!deletingId}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #E11D48, #BE123C)' }}>
                {deletingId ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── ABA: Planos ────────────────────────────────────────────
function AdminPlans({
  plans, features, onRefresh,
}: {
  plans: Plan[]; features: SystemFeature[]; onRefresh: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Excluir o plano "${name}"?`)) return;
    const { error } = await (supabase as any).from('plans').update({ is_active: false }).eq('id', id);
    if (error) { alert(`Erro ao excluir: ${error.message}`); return; }
    onRefresh(); // silent refresh — no loading spinner
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
            Gerenciar Planos
          </h1>
          <p className="text-sm mt-1" style={{ color: '#667085' }}>
            Crie e gerencie planos customizáveis para vender às empresas
          </p>
        </div>
        <button
          onClick={() => { setEditingPlan(null); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          <Plus size={16} /> Criar Plano
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {plans.map(plan => {
          const featureNames = plan.feature_ids
            ?.map(fid => features.find(f => f.id === fid)?.name)
            .filter(Boolean) ?? [];

          return (
            <div key={plan.id} className="bg-white rounded-2xl border p-5"
                 style={{ borderColor: '#EAECF0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                       style={{ background: `${plan.color}22` }}>
                    <CreditCard size={20} color={plan.color || '#5B50F0'} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold" style={{ color: '#0F1117' }}>{plan.display_name}</h3>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full"
                            style={{ background: '#F7F8FA', color: '#667085' }}>
                        {plan.name}
                      </span>
                    </div>
                    <p className="text-sm" style={{ color: '#667085' }}>
                      {plan.price_monthly === 0 ? 'Gratuito' : `R$ ${plan.price_monthly.toLocaleString('pt-BR')}/mês`}
                      {' · '}{plan.max_users_count === 999 ? 'Usuários ilimitados' : `${plan.max_users_count} usuário${plan.max_users_count > 1 ? 's' : ''}`}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setEditingPlan(plan); setShowModal(true); }}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-colors">
                    <Edit2 size={15} color="#667085" />
                  </button>
                  <button onClick={() => handleDelete(plan.id, plan.display_name)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-red-50 transition-colors">
                    <Trash2 size={15} color="#F63D68" />
                  </button>
                </div>
              </div>

              {featureNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {featureNames.slice(0, 10).map(name => (
                    <span key={name} className="px-2 py-0.5 rounded-full text-xs font-medium"
                          style={{ background: '#F7F8FA', color: '#667085', border: '1px solid #EAECF0' }}>
                      {name}
                    </span>
                  ))}
                  {featureNames.length > 10 && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                          style={{ background: '#EEF0FD', color: '#5B50F0' }}>
                      +{featureNames.length - 10} mais
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showModal && (
        <PlanModal
          plan={editingPlan}
          features={features}
          plansCount={plans.length}
          onClose={() => setShowModal(false)}
          onSave={() => { setShowModal(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ── Modal de Criar/Editar Plano ────────────────────────────
function PlanModal({
  plan, features, plansCount, onClose, onSave,
}: {
  plan: Plan | null;
  features: SystemFeature[];
  plansCount: number;
  onClose: () => void;
  onSave: () => void;
}) {
  const isNew = !plan;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name:            plan?.name ?? '',
    display_name:    plan?.display_name ?? '',
    price_monthly:   plan?.price_monthly ?? 0,
    description:     plan?.description ?? '',
    color:           plan?.color ?? '#5B50F0',
    max_users_count: plan?.max_users_count ?? 1,
    feature_ids:     plan?.feature_ids ?? [] as string[],
  });

  const categories = [...new Set(features.map(f => f.category))];

  const toggleFeature = (id: string) => {
    setForm(prev => ({
      ...prev,
      feature_ids: prev.feature_ids.includes(id)
        ? prev.feature_ids.filter(f => f !== id)
        : [...prev.feature_ids, id],
    }));
  };

  const handleSave = async () => {
    if (!form.name || !form.display_name) return;
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        ...form,
        // BUG #2: always include sort_order so NOT NULL constraint is satisfied
        sort_order: plan?.sort_order ?? plansCount + 1,
        features: form.feature_ids
          .map(fid => features.find(f => f.id === fid)?.name)
          .filter(Boolean),
        is_active: true,
      };
      if (isNew) {
        const { error } = await (supabase as any).from('plans').insert(payload);
        if (error) throw new Error(`Erro ao criar plano: ${error.message}`);
      } else {
        const { error } = await (supabase as any).from('plans').update(payload).eq('id', plan!.id);
        if (error) throw new Error(`Erro ao salvar plano: ${error.message}`);
      }
      onSave(); // closes modal + triggers refreshData()
    } catch (err: any) {
      console.error('[PlanModal] save error:', err);
      setSaveError(err?.message ?? 'Erro desconhecido ao salvar plano.');
    } finally {
      setSaving(false);
    }
  };

  const categoryLabels: Record<string, string> = {
    core:        '📋 Módulos Principais',
    integration: '🔗 Integrações',
    advanced:    '⚡ Funcionalidades Avançadas',
    limit:       '👥 Limites',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
         style={{ background: 'rgba(15,17,23,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="w-full max-w-2xl bg-white rounded-3xl overflow-hidden flex flex-col"
           style={{ maxHeight: '90vh', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-7 pt-6 pb-4"
             style={{ borderBottom: '1px solid #EAECF0' }}>
          <div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F1117' }}>
              {isNew ? '+ Criar novo plano' : `Editar plano: ${plan.display_name}`}
            </h2>
            <p className="text-sm mt-0.5" style={{ color: '#667085' }}>
              Defina as funcionalidades que este plano vai incluir
            </p>
          </div>
          <button onClick={onClose}
                  className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-gray-100">
            <X size={18} color="#98A2B3" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-7 py-5 space-y-5">
          {/* Informações básicas */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Nome interno *
              </label>
              <input value={form.name}
                     onChange={e => setForm(p => ({ ...p, name: e.target.value.toLowerCase().replace(/\s+/g, '_') }))}
                     placeholder="ex: starter_plus"
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Nome de exibição *
              </label>
              <input value={form.display_name}
                     onChange={e => setForm(p => ({ ...p, display_name: e.target.value }))}
                     placeholder="ex: Starter Plus"
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Preço mensal (R$)
              </label>
              <input type="number" min={0} value={form.price_monthly}
                     onChange={e => setForm(p => ({ ...p, price_monthly: Number(e.target.value) }))}
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Máx. usuários
              </label>
              <input type="number" min={1} max={999} value={form.max_users_count}
                     onChange={e => setForm(p => ({ ...p, max_users_count: Number(e.target.value) }))}
                     className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                     style={{ borderColor: '#EAECF0' }} />
              <p className="text-xs" style={{ color: '#98A2B3' }}>999 = ilimitado</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                Cor do plano
              </label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.color}
                       onChange={e => setForm(p => ({ ...p, color: e.target.value }))}
                       className="w-10 h-10 rounded-lg border cursor-pointer p-1"
                       style={{ borderColor: '#EAECF0' }} />
                <input value={form.color}
                       onChange={e => setForm(p => ({ ...p, color: e.target.value }))}
                       className="flex-1 border rounded-xl px-3 py-2.5 text-sm outline-none font-mono"
                       style={{ borderColor: '#EAECF0' }} />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
              Descrição
            </label>
            <input value={form.description}
                   onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                   placeholder="ex: Para espaços em crescimento"
                   className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
          </div>

          {/* Seleção de features por categoria */}
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>
              Funcionalidades incluídas ({form.feature_ids.length} selecionadas)
            </p>
            <div className="space-y-4">
              {categories.map(cat => (
                <div key={cat}>
                  <p className="text-sm font-bold mb-2" style={{ color: '#344054' }}>
                    {categoryLabels[cat] ?? cat}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {features.filter(f => f.category === cat).map(feature => {
                      const selected = form.feature_ids.includes(feature.id);
                      return (
                        <label key={feature.id}
                               className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all"
                               style={{
                                 background: selected ? '#EEF0FD' : 'white',
                                 borderColor: selected ? '#C7D2FE' : '#EAECF0',
                               }}>
                          <input type="checkbox" checked={selected}
                                 onChange={() => toggleFeature(feature.id)}
                                 className="mt-0.5 accent-[#5B50F0]" />
                          <div>
                            <p className="text-sm font-semibold" style={{ color: selected ? '#5B50F0' : '#344054' }}>
                              {feature.name}
                            </p>
                            <p className="text-xs" style={{ color: '#98A2B3' }}>
                              {feature.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-7 py-4 space-y-3" style={{ borderTop: '1px solid #EAECF0' }}>
          {saveError && (
            <div className="flex items-center gap-2 p-3 rounded-xl text-sm"
                 style={{ background: '#FFF1F3', color: '#E11D48', border: '1px solid #FECDD3' }}>
              <AlertTriangle size={15} className="flex-shrink-0" />
              {saveError}
            </div>
          )}
          <div className="flex gap-3">
            <button onClick={onClose}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all"
                    style={{ borderColor: '#EAECF0', color: '#667085' }}>
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving || !form.name || !form.display_name}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
              <Save size={16} />
              {saving ? 'Salvando...' : isNew ? 'Criar Plano' : 'Salvar Alterações'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── ABA: Configurações Globais ─────────────────────────────
function AdminSettings() {
  return (
    <div>
      <div className="mb-7">
        <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
          Configurações Globais
        </h1>
        <p className="text-sm mt-1" style={{ color: '#667085' }}>
          Ajustes gerais da plataforma
        </p>
      </div>

      <div className="space-y-4 max-w-lg">
        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <h3 className="font-bold text-sm mb-1" style={{ color: '#0F1117' }}>Duração do Trial</h3>
          <p className="text-xs mb-3" style={{ color: '#667085' }}>
            Período gratuito para novas empresas (atualmente: 7 dias)
          </p>
          <div className="flex items-center gap-3">
            <input type="number" defaultValue={7} min={1} max={30}
                   className="w-24 border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
            <span className="text-sm" style={{ color: '#667085' }}>dias</span>
            <button className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white ml-auto"
                    style={{ background: '#5B50F0' }}>
              Salvar
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <h3 className="font-bold text-sm mb-1" style={{ color: '#0F1117' }}>Nome da Plataforma</h3>
          <p className="text-xs mb-3" style={{ color: '#667085' }}>
            Nome exibido nas páginas públicas e e-mails
          </p>
          <div className="flex items-center gap-3">
            <input type="text" defaultValue="FestCore CRM"
                   className="flex-1 border rounded-xl px-4 py-2.5 text-sm outline-none"
                   style={{ borderColor: '#EAECF0' }} />
            <button className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
                    style={{ background: '#5B50F0' }}>
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
