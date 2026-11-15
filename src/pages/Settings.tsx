import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2, Link2, CreditCard, Users,
  Save, CheckCircle2, AlertTriangle,
  Calendar, Wallet, Eye, EyeOff,
  ExternalLink, Unlink, Upload, Zap,
  ArrowRight, Lock, Palette, Instagram,
  Globe, MessageCircle, Facebook, Youtube,
  Image, Sparkles, MapPin, Phone, Mail,
  Clock, Copy, Plus, Trash2, FileText, Package,
  RefreshCw, Bell,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useGoogleCalendar } from '@/hooks/useGoogleCalendar';
import { cnpjMask, phoneMask, cepMask } from '@/lib/masks';
import { DEFAULT_CONTRACT_RULES, DEFAULT_CONTRACT_TEMPLATE, type ContractRule } from '@/lib/contractSettings';
import CatalogSettingsTab from '@/components/CatalogSettingsTab';
import PublicSiteSettingsCard from '@/components/PublicSiteSettingsCard';
import NotificationSettings from '@/components/settings/NotificationSettings';
import MercadoPagoSettingsTab from '@/components/MercadoPagoSettingsTab';

type SettingsTab = 'company' | 'branding' | 'booking' | 'contract' | 'catalog' | 'integrations' | 'team' | 'notifications' | 'plan';
type BookingSettings = {
  allowed_days: number[];
  available_hours: string[];
  headline: string;
  description: string;
  card_color: string;
  duration_minutes: number;
  is_free: boolean;
};

type ContractEventTime = {
  start: string;
  end: string;
};

const DAY_OPTIONS = [
  { value: 0, label: 'Domingo', short: 'Dom' },
  { value: 1, label: 'Segunda', short: 'Seg' },
  { value: 2, label: 'Terça', short: 'Ter' },
  { value: 3, label: 'Quarta', short: 'Qua' },
  { value: 4, label: 'Quinta', short: 'Qui' },
  { value: 5, label: 'Sexta', short: 'Sex' },
  { value: 6, label: 'Sábado', short: 'Sáb' },
];

const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  allowed_days: [2, 4],
  available_hours: ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'],
  headline: 'Conheça nosso espaço pessoalmente',
  description: 'Visitas às terças e quintas, das 9h às 20h. Escolha o melhor horário para você.',
  card_color: '#1F4D3A',
  duration_minutes: 60,
  is_free: true,
};

const DEFAULT_CONTRACT_EVENT_TIMES: ContractEventTime[] = [
  { start: '08:00', end: '20:00' },
  { start: '09:00', end: '21:00' },
  { start: '10:00', end: '22:00' },
  { start: '11:00', end: '23:00' },
];

function parseTenantSettings(settings: any): Record<string, any> {
  if (!settings) return {};
  if (typeof settings === 'string') {
    try { return JSON.parse(settings); } catch { return {}; }
  }
  return settings;
}

function normalizeHour(value: string) {
  const match = value.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = match[2] ? Number(match[2]) : 0;
  if (Number.isNaN(hour) || Number.isNaN(minute) || minute < 0 || minute > 59) return null;
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

function normalizeBookingSettings(settings: any): BookingSettings {
  const booking = parseTenantSettings(settings).booking || {};
  const availableHours = Array.isArray(booking.available_hours)
    ? booking.available_hours.map((hour: unknown) => normalizeHour(String(hour))).filter(Boolean)
    : DEFAULT_BOOKING_SETTINGS.available_hours;

  return {
    allowed_days: Array.isArray(booking.allowed_days) && booking.allowed_days.length
      ? booking.allowed_days.map(Number).filter((day: number) => day >= 0 && day <= 6)
      : DEFAULT_BOOKING_SETTINGS.allowed_days,
    available_hours: Array.from(new Set(availableHours as string[])).sort(),
    headline: booking.headline || DEFAULT_BOOKING_SETTINGS.headline,
    description: booking.description || DEFAULT_BOOKING_SETTINGS.description,
    card_color: booking.card_color || parseTenantSettings(settings).primary_color || DEFAULT_BOOKING_SETTINGS.card_color,
    duration_minutes: Number(booking.duration_minutes) || DEFAULT_BOOKING_SETTINGS.duration_minutes,
    is_free: booking.is_free ?? DEFAULT_BOOKING_SETTINGS.is_free,
  };
}

// ── Utilitário de toast simples ────────────────────────────
function useSimpleToast() {
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const show = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };
  return { toast, show };
}

// ── Componente principal ───────────────────────────────────
export default function Settings() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('company');
  const [searchParams, setSearchParams] = useSearchParams();
  const { tenant, plan, isTrialing, trialDaysLeft, refreshTenant } = useTenant();
  const { canAccess } = usePlanFeatures();
  const { toast, show: showToast } = useSimpleToast();

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const tabMap: Record<string, SettingsTab> = {
      'plano':        'plan',
      'plan':         'plan',
      'empresa':      'company',
      'company':      'company',
      'branding':     'branding',
      'marca':        'branding',
      'agendamento':  'booking',
      'booking':      'booking',
      'visitas':      'booking',
      'contrato':     'contract',
      'contratos':    'contract',
      'contract':     'contract',
      'catalogo':     'catalog',
      'catálogo':     'catalog',
      'catalog':      'catalog',
      'integracoes':  'integrations',
      'integrations': 'integrations',
      'equipe':       'team',
      'notificacoes': 'notifications',
      'notifications': 'notifications',
      'team':         'team',
    };
    if (tabParam && tabMap[tabParam]) {
      setActiveTab(tabMap[tabParam]);
    }
  }, [searchParams]);

  const tabs: { id: SettingsTab; label: string; icon: any }[] = [
    { id: 'company',      label: 'Empresa',    icon: Building2 },
    { id: 'branding',     label: 'Branding',   icon: Palette },
    { id: 'booking',      label: 'Agendamento', icon: Calendar },
    { id: 'contract',     label: 'Contrato',    icon: FileText },
    { id: 'catalog',      label: 'Catálogo',    icon: Package },
    { id: 'integrations', label: 'Integrações', icon: Link2 },
    { id: 'team',         label: 'Equipe',      icon: Users },
    { id: 'notifications', label: 'Notificações', icon: Bell },
    { id: 'plan',         label: 'Plano',       icon: CreditCard },
  ];

  return (
    <div className="max-w-3xl mx-auto">
      {/* Toast */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-lg"
             style={{ background: toast.type === 'success' ? '#16A34A' : '#E11D48' }}>
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold" style={{ color: '#0F1117', letterSpacing: '-0.4px' }}>
          Configurações
        </h1>
        <p className="text-sm mt-1" style={{ color: '#667085' }}>
          Gerencie as configurações do {tenant?.name ?? 'seu espaço'}
        </p>
      </div>

      {/* Abas */}
      <div className="mb-6 rounded-2xl overflow-hidden" style={{ background: '#F7F8FA', border: '1px solid #EAECF0' }}>
        <div className="grid grid-cols-2 gap-1 p-1 sm:flex sm:overflow-x-auto sm:overflow-y-hidden">
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => { setActiveTab(tab.id); setSearchParams({ tab: tab.id }); }}
                  className="min-h-11 sm:flex-1 sm:min-w-fit flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap"
                  style={{
                    background: activeTab === tab.id ? 'white' : 'transparent',
                    color: activeTab === tab.id ? '#5B50F0' : '#667085',
                    boxShadow: activeTab === tab.id ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}>
            <tab.icon size={15} />
            {tab.label}
          </button>
        ))}
        </div>
      </div>

      {/* Conteúdo */}
      {activeTab === 'company'      && <CompanyTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Dados salvos com sucesso!'); }} />}
      {activeTab === 'branding'     && <BrandingTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Branding atualizado!'); }} />}
      {activeTab === 'booking'      && (
        <>
          <BookingTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Agendamento atualizado!'); }} showToast={showToast} />
          <PublicSiteSettingsCard tenant={tenant} onSave={() => { refreshTenant(); showToast('Página pública atualizada!'); }} showToast={showToast} />
        </>
      )}
      {activeTab === 'contract'     && <ContractTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Contrato atualizado!'); }} showToast={showToast} />}
      {activeTab === 'catalog'      && <CatalogSettingsTab />}
      {activeTab === 'integrations' && <IntegrationsTab tenant={tenant} canAccess={canAccess} onSave={() => { refreshTenant(); showToast('Integração atualizada!'); }} showToast={showToast} />}
      {activeTab === 'team'         && <TeamTab tenant={tenant} plan={plan} showToast={showToast} />}
      {activeTab === 'notifications' && <NotificationSettings showToast={showToast} />}
      {activeTab === 'plan'         && <PlanTab plan={plan} isTrialing={isTrialing} trialDaysLeft={trialDaysLeft} />}
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: DADOS DA EMPRESA
// ══════════════════════════════════════════════════════════
function CompanyTab({ tenant, onSave }: { tenant: any; onSave: () => void }) {
  const [form, setForm] = useState({
    name: '', cnpj: '', phone: '', email: '',
    cep: '', street: '', number: '', complement: '',
    neighborhood: '', city: '', state: '',
    reservationHours: '24',
    pixKey: '', pixBank: '', pixBeneficiary: '',
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

useEffect(() => {
      if (!tenant) return;
      const parsedSettings = typeof tenant.settings === 'string' ? JSON.parse(tenant.settings) : (tenant.settings || {});
      
      setForm({
        name:         tenant.name ?? '',
        cnpj:         tenant.cnpj ? cnpjMask(tenant.cnpj) : '',
        phone:        tenant.phone ? phoneMask(tenant.phone) : '',
        email:        tenant.email ?? '',
        cep:          tenant.cep ? cepMask(tenant.cep) : '',
        street:       tenant.street ?? '',
        number:       tenant.number ?? '',
        complement:   tenant.complement ?? '',
        neighborhood: tenant.neighborhood ?? '',
        city:         tenant.city ?? '',
        state:        tenant.state ?? '',
        reservationHours: parsedSettings.reservation_hours?.toString() ?? '24',
        pixKey: '',
        pixBank: '',
        pixBeneficiary: '',
      });
    if (tenant.logo_url) setLogoPreview(tenant.logo_url);
  }, [tenant?.id, tenant?.settings, tenant?.logo_url]);

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;

    const loadPixSettings = async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user || cancelled) return;

      const [{ data: pix }, { data: company }] = await Promise.all([
        supabase
          .from('pix_settings' as any)
          .select('pix_key, bank, beneficiary_name')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('company_settings' as any)
          .select('default_pix_key, default_bank, company_name')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      setForm(prev => ({
        ...prev,
        pixKey: (pix as any)?.pix_key || (company as any)?.default_pix_key || '',
        pixBank: (pix as any)?.bank || (company as any)?.default_bank || '',
        pixBeneficiary: (pix as any)?.beneficiary_name || (company as any)?.company_name || tenant.name || '',
      }));
    };

    loadPixSettings().catch(console.error);
    return () => { cancelled = true; };
  }, [tenant?.id]);

  const fetchCep = async (cep: string) => {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setForm(prev => ({
          ...prev,
          street: data.logradouro || prev.street,
          neighborhood: data.bairro || prev.neighborhood,
          city: data.localidade || prev.city,
          state: data.uf || prev.state,
        }));
      }
    } catch {}
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validTypes = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
];

if (!validTypes.includes(file.type)) {
  alert('Formato inválido. Use PNG, JPG, WEBP ou SVG.');
  return;
}

if (file.size > 5 * 1024 * 1024) {
  alert('A imagem deve ter no máximo 5MB.');
  return;
}
    setLogoFile(file);
    const previewUrl = URL.createObjectURL(file);

setLogoPreview(previewUrl);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!tenant) return;
    setSaving(true);
    try {
      let logo_url = tenant.logo_url;
      if (logoFile) {
        const ext = logoFile.name.split('.').pop();
        const path = `${tenant.id}/logo.${ext}`;
        const { error: storageErr } = await supabase.storage
          .from('tenant-assets')
          .upload(path, logoFile, { upsert: true, contentType: logoFile.type });
        if (storageErr) throw new Error(`Upload de logo falhou: ${storageErr.message}`);
        const { data: urlData } = supabase.storage.from('tenant-assets').getPublicUrl(path);
        logo_url = urlData.publicUrl;
      }
      const { reservationHours, pixKey, pixBank, pixBeneficiary, ...rest } = form;
      
      // Garante que o objeto settings seja corretamente formatado
      const parsedSettings = typeof tenant.settings === 'string' 
        ? JSON.parse(tenant.settings) 
        : (tenant.settings || {});
        
      const updatedSettings = {
        ...parsedSettings,
        reservation_hours: parseInt(reservationHours, 10) || 24
      };
      
      const { data, error } = await (supabase as any).from('tenants').update({ 
        ...rest, 
        logo_url, 
        settings: updatedSettings 
      }).eq('id', tenant.id).select();
      
      if (!error && (!data || data.length === 0)) {
        alert('Falha de permissão (RLS): O banco não autorizou a gravação deste usuário nesta empresa.');
        setSaving(false);
        return;
      }
      
      if (error) {
        console.error('[Settings] Erro ao salvar:', error);
        throw new Error(error.message || 'Erro ao salvar as configurações.');
      }

      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (user) {
        const pixPayload = {
          user_id: user.id,
          pix_key: pixKey.trim(),
          bank: pixBank.trim(),
          beneficiary_name: pixBeneficiary.trim() || form.name.trim(),
        };
        const companyPayload = {
          user_id: user.id,
          tenant_id: tenant.id,
          company_name: form.name.trim(),
          cnpj: form.cnpj.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          address: [form.street, form.number, form.neighborhood, form.city, form.state].filter(Boolean).join(', '),
          default_pix_key: pixKey.trim(),
          default_bank: pixBank.trim(),
        };
        const { error: pixError } = await supabase
          .from('pix_settings' as any)
          .upsert(pixPayload, { onConflict: 'user_id' });
        if (pixError) throw new Error(`Erro ao salvar Pix: ${pixError.message}`);

        await supabase
          .from('company_settings' as any)
          .upsert(companyPayload, { onConflict: 'user_id' });
      }
      
      onSave();
    } catch (err: any) {
      console.error(err);
      alert('Erro ao salvar: ' + (err.message || 'Erro desconhecido. Verifique o console.'));
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all";
  const inputStyle = { borderColor: '#EAECF0', color: '#0F1117' };
  const labelClass = "block text-xs font-bold uppercase tracking-wide mb-1.5";
  const labelStyle = { color: '#667085' };

  const field = (label: string, key: keyof typeof form, type = 'text', placeholder = '', maskFn?: (v: string) => string, onBlurCb?: (v: string) => void) => (
    <div>
      <label className={labelClass} style={labelStyle}>{label}</label>
      <input
        type={type}
        value={form[key]}
        placeholder={placeholder}
        onChange={e => {
          const val = maskFn ? maskFn(e.target.value) : e.target.value;
          setForm(prev => ({ ...prev, [key]: val }));
        }}
        className={inputClass}
        style={inputStyle}
        onFocus={e => e.target.style.borderColor = '#5B50F0'}
        onBlur={e => {
          e.target.style.borderColor = '#EAECF0';
          onBlurCb?.(e.target.value);
        }}
      />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Logo */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Logo da Empresa
        </p>
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl border-2 flex items-center justify-center overflow-hidden flex-shrink-0"
               style={{ borderColor: logoPreview ? '#C7D2FE' : '#EAECF0', background: '#F7F8FA' }}>
            {logoPreview
              ? <img src={logoPreview} alt="Logo" className="w-full h-full object-contain" />
              : <Building2 size={28} color="#D0D5DD" />
            }
          </div>
          <div>
            <p className="text-sm font-semibold mb-1" style={{ color: '#344054' }}>
              {logoPreview ? 'Alterar logo' : 'Adicionar logo'}
            </p>
            <p className="text-xs mb-3" style={{ color: '#98A2B3' }}>
              PNG, JPG ou SVG. Recomendado 200×200px.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition-all hover:opacity-90"
                   style={{ background: '#EEF0FD', color: '#5B50F0' }}>
              <Upload size={14} /> Escolher arquivo
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
            </label>
          </div>
        </div>
      </div>

      {/* Informações básicas */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Informações Básicas
        </p>
        <div className="space-y-4">
          {field('Nome da empresa *', 'name', 'text', 'Ex: Espaço das Festas')}
          <div className="grid grid-cols-2 gap-4">
            {field('CNPJ', 'cnpj', 'text', '00.000.000/0001-00', cnpjMask)}
            {field('Telefone / WhatsApp', 'phone', 'tel', '(31) 99999-9999', phoneMask)}
          </div>
          {field('E-mail comercial', 'email', 'email', 'contato@seuespaco.com.br')}
          <div className="border-t border-gray-100 pt-4 mt-4">
            {field('Tempo de Reserva Temporária de Contratos (Horas)', 'reservationHours', 'number', '24')}
            <p className="text-xs text-gray-400 mt-1">Tempo limite que o cliente tem para assinar e pagar o sinal antes que a data seja liberada para outros.</p>
          </div>
        </div>
      </div>

      {/* Pix */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Pagamento por Pix
        </p>
        <div className="space-y-4">
          {field('Chave Pix da empresa', 'pixKey', 'text', 'CPF, CNPJ, e-mail, telefone ou chave aleatória')}
          <div className="grid grid-cols-2 gap-4">
            {field('Banco / instituição', 'pixBank', 'text', 'Ex: Nubank, Inter, Itaú')}
            {field('Favorecido', 'pixBeneficiary', 'text', 'Nome que receberá o Pix')}
          </div>
          <p className="text-xs text-gray-400">
            Essa chave aparecerá para o cliente após a assinatura do contrato, com QR Code Pix e botão para copiar.
          </p>
        </div>
      </div>

      {/* Endereço */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Endereço
        </p>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            {field('CEP', 'cep', 'text', '00000-000', cepMask, (v) => fetchCep(v))}
            <div className="col-span-2">{field('Logradouro', 'street', 'text', 'Rua, Avenida...')}</div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {field('Número', 'number', 'text', 'Nº')}
            {field('Complemento', 'complement', 'text', 'Apto, bloco... (opcional)')}
            {field('Bairro', 'neighborhood')}
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">{field('Cidade', 'city')}</div>
            {field('UF', 'state', 'text', 'MG')}
          </div>
        </div>
      </div>

      {/* Botão salvar */}
      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar alterações'}
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: AGENDAMENTO
// ══════════════════════════════════════════════════════════
function BookingTab({
  tenant, onSave, showToast,
}: {
  tenant: any;
  onSave: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [form, setForm] = useState<BookingSettings>(DEFAULT_BOOKING_SETTINGS);
  const [newTime, setNewTime] = useState('09:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(normalizeBookingSettings(tenant?.settings));
  }, [tenant?.id, tenant?.settings]);

  const publicUrl = tenant?.slug
    ? `${window.location.origin}/p/${tenant.slug}/agendar-visita`
    : '';

  const selectedDaysText = DAY_OPTIONS
    .filter(day => form.allowed_days.includes(day.value))
    .map(day => day.label.toLowerCase())
    .join(', ');
  const previewAccentColor = form.card_color;
  const previewAccentSoft = `${form.card_color}14`;

  const toggleDay = (day: number) => {
    setForm(prev => {
      const nextDays = prev.allowed_days.includes(day)
        ? prev.allowed_days.filter(value => value !== day)
        : [...prev.allowed_days, day].sort();
      const next = { ...prev, allowed_days: nextDays };
      if (next.allowed_days.length) void saveBookingSettings(next);
      return next;
    });
  };

  const saveBookingSettings = async (nextForm: BookingSettings) => {
    if (!tenant || saving) return;
    if (!nextForm.allowed_days.length || !nextForm.available_hours.length) return;

    setSaving(true);
    try {
      const currentSettings = parseTenantSettings(tenant.settings);
      const booking = {
        ...nextForm,
        allowed_days: [...nextForm.allowed_days].sort(),
        available_hours: nextForm.available_hours.map(normalizeHour).filter(Boolean).sort(),
      };
      const { error } = await (supabase as any)
        .from('tenants')
        .update({ settings: { ...currentSettings, booking } })
        .eq('id', tenant.id);
      if (error) throw error;
      onSave();
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar agendamento', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addTime = () => {
    const normalized = normalizeHour(newTime);
    if (!normalized) {
      showToast('Informe um horário válido', 'error');
      return;
    }
    setForm(prev => ({
      ...prev,
      available_hours: Array.from(new Set([...prev.available_hours, normalized])).sort(),
    }));
    const next = {
      ...form,
      available_hours: Array.from(new Set([...form.available_hours, normalized])).sort(),
    };
    void saveBookingSettings(next);
  };

  const removeTime = (time: string) => {
    const next = {
      ...form,
      available_hours: form.available_hours.filter(item => item !== time),
    };
    setForm(next);
    void saveBookingSettings(next);
  };

  const applyPreset = (start: number, end: number) => {
    const hours = Array.from(
      { length: end - start + 1 },
      (_, index) => `${(start + index).toString().padStart(2, '0')}:00`,
    );
    const next = { ...form, available_hours: hours };
    setForm(next);
    void saveBookingSettings(next);
  };

  const copyLink = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    showToast('Link de agendamento copiado!');
  };

  const handleSave = async () => {
    if (!form.allowed_days.length) {
      showToast('Selecione ao menos um dia de visita', 'error');
      return;
    }
    if (!form.available_hours.length) {
      showToast('Adicione ao menos um horário', 'error');
      return;
    }
    await saveBookingSettings(form);
  };

  const inputClass = 'w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all';
  const labelClass = 'block text-xs font-bold uppercase tracking-wide mb-1.5';

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: '#98A2B3' }}>
              Link público de visitas
            </p>
            <h3 className="text-base font-bold" style={{ color: '#0F1117' }}>Personalize a página de agendamento</h3>
            <p className="text-sm mt-1" style={{ color: '#667085' }}>
              Defina os dias, horários e textos que aparecem para o cliente.
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={copyLink} disabled={!publicUrl}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all disabled:opacity-50"
                    style={{ background: '#EEF0FD', color: '#5B50F0' }}>
              <Copy size={14} /> Copiar
            </button>
            {publicUrl && (
              <a href={publicUrl} target="_blank" rel="noopener noreferrer"
                 className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all"
                 style={{ background: '#1F4D3A' }}>
                <ExternalLink size={14} /> Abrir
              </a>
            )}
          </div>
        </div>
        {publicUrl && (
          <div className="mt-4 rounded-xl border px-4 py-3 text-sm truncate" style={{ borderColor: '#EAECF0', background: '#F7F8FA', color: '#667085' }}>
            {publicUrl}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Dias disponíveis
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DAY_OPTIONS.map(day => {
            const selected = form.allowed_days.includes(day.value);
            return (
              <button key={day.value} onClick={() => toggleDay(day.value)}
                      className="rounded-xl border px-3 py-3 text-sm font-semibold transition-all"
                      style={{
                        borderColor: selected ? '#1F4D3A' : '#EAECF0',
                        background: selected ? '#EAF8F1' : '#FFFFFF',
                        color: selected ? '#1F4D3A' : '#667085',
                      }}>
                {day.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs mt-3" style={{ color: '#98A2B3' }}>
          Esses dias serão os únicos habilitados no calendário público.
        </p>
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-4">
          <div className="flex-1">
            <label className={labelClass} style={{ color: '#667085' }}>Adicionar horário</label>
            <input type="time" value={newTime} onChange={e => setNewTime(e.target.value)}
                   className={inputClass} style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
          </div>
          <button onClick={addTime}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white"
                  style={{ background: '#1F4D3A' }}>
            <Plus size={15} /> Adicionar
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <button onClick={() => applyPreset(9, 20)} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: '#F0FDF4', color: '#166534' }}>
            09h às 20h
          </button>
          <button onClick={() => applyPreset(8, 18)} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: '#F7F8FA', color: '#667085' }}>
            08h às 18h
          </button>
          <button onClick={() => setForm(prev => ({ ...prev, available_hours: [] }))} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: '#FFF1F3', color: '#E11D48' }}>
            Limpar
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {form.available_hours.map(time => (
            <div key={time} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5" style={{ borderColor: '#EAECF0' }}>
              <span className="text-sm font-bold" style={{ color: '#0F1117' }}>{time}</span>
              <button onClick={() => removeTime(time)} className="p-1 rounded-lg hover:bg-red-50" aria-label={`Remover ${time}`}>
                <Trash2 size={14} color="#E11D48" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Texto do convite
        </p>
        <div className="space-y-4">
          <div>
            <label className={labelClass} style={{ color: '#667085' }}>Título do card</label>
            <input value={form.headline} onChange={e => setForm(prev => ({ ...prev, headline: e.target.value }))}
                   className={inputClass} style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
          </div>
          <div>
            <label className={labelClass} style={{ color: '#667085' }}>Descrição</label>
            <textarea value={form.description} rows={3} onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                      className={`${inputClass} resize-none`} style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
          </div>
          <div>
            <label className={labelClass} style={{ color: '#667085' }}>Cor do card de agendamento</label>
            <div className="flex flex-wrap items-center gap-3">
              <input type="color" value={form.card_color}
                     onChange={e => setForm(prev => ({ ...prev, card_color: e.target.value }))}
                     onBlur={() => void saveBookingSettings(form)}
                     className="h-10 w-12 rounded-xl border p-1 cursor-pointer" style={{ borderColor: '#EAECF0' }} />
              <input type="text" value={form.card_color}
                     onChange={e => setForm(prev => ({ ...prev, card_color: e.target.value }))}
                     onBlur={() => void saveBookingSettings(form)}
                     className="border rounded-xl px-4 py-2.5 text-sm font-medium outline-none w-32"
                     style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
              {['#1F4D3A', '#10B981', '#0EA5E9', '#5B50F0', '#8B5CF6', '#EC4899', '#F59E0B', '#0F172A'].map(color => (
                <button key={color} onClick={() => { const next = { ...form, card_color: color }; setForm(next); void saveBookingSettings(next); }}
                        className="h-8 w-8 rounded-full border-2 transition-transform hover:scale-105"
                        style={{ background: color, borderColor: form.card_color === color ? '#0F1117' : 'white' }}
                        aria-label={`Usar cor ${color}`} />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass} style={{ color: '#667085' }}>Duração aproximada</label>
              <input type="number" min={15} step={15} value={form.duration_minutes}
                     onChange={e => setForm(prev => ({ ...prev, duration_minutes: Number(e.target.value) || 60 }))}
                     className={inputClass} style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
            </div>
            <label className="flex items-center gap-3 rounded-xl border px-4 py-3 mt-5 cursor-pointer" style={{ borderColor: '#EAECF0' }}>
              <input type="checkbox" checked={form.is_free} onChange={e => setForm(prev => ({ ...prev, is_free: e.target.checked }))}
                     className="h-4 w-4 accent-[#1F4D3A]" />
              <span className="text-sm font-semibold" style={{ color: '#344054' }}>Mostrar como gratuito</span>
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: '#EAECF0' }}>
        <div className="px-5 py-3 border-b flex items-center gap-2" style={{ borderColor: '#EAECF0', background: '#F7F8FA' }}>
          <Sparkles size={14} color="#1F4D3A" />
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
            Preview do link
          </span>
        </div>
        <div className="p-5 max-w-md mx-auto space-y-4">
          <div className="rounded-3xl p-5 text-white relative overflow-hidden"
               style={{ background: `linear-gradient(135deg, ${form.card_color}, ${form.card_color}dd)` }}>
            <div className="absolute -right-6 -top-6 w-28 h-28 bg-white/5 rounded-full" />
            <div className="absolute -right-2 -bottom-8 w-20 h-20 bg-white/5 rounded-full" />
            <div className="relative">
              <div className="flex items-center gap-1.5 text-white/75 text-[11px] font-semibold uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                Agendamento online
              </div>
              <h2 className="text-lg font-bold leading-snug">{form.headline}</h2>
              <p className="text-white/80 text-xs mt-1.5 leading-relaxed">{form.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 bg-white rounded-2xl p-2 shadow-sm border border-stone-100">
            {['Data', 'Horário', 'Dados'].map((label, index) => (
              <div key={label} className="flex-1 py-2 rounded-xl text-xs font-semibold text-center"
                   style={{
                     background: index === 1 ? previewAccentColor : previewAccentSoft,
                     color: index === 1 ? '#FFFFFF' : previewAccentColor,
                   }}>
                {label}
              </div>
            ))}
          </div>
          <div className="bg-white rounded-3xl shadow-sm border border-stone-100 p-5">
            <h2 className="text-base font-bold text-stone-800 text-center">Escolha o horário</h2>
            <p className="text-xs text-stone-400 mt-0.5 text-center">
              {selectedDaysText ? `Disponível: ${selectedDaysText}` : 'Nenhum dia selecionado'}
            </p>
            <div className="grid grid-cols-3 gap-2 mt-4">
              {form.available_hours.slice(0, 9).map((time, index) => (
                <div key={time} className="py-3 rounded-xl text-sm font-semibold text-center border-2"
                     style={{
                       borderColor: index === 1 ? previewAccentColor : '#F2F4F7',
                       background: index === 1 ? previewAccentColor : '#FFFFFF',
                       color: index === 1 ? '#FFFFFF' : '#344054',
                     }}>
                  {time}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-center gap-4 pt-4">
              <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-400"><MapPin className="w-3 h-3" /> Presencial</span>
              <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-400"><Clock className="w-3 h-3" /> ~{Math.round(form.duration_minutes / 60) || 1} hora</span>
              {form.is_free && <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-400"><CheckCircle2 className="w-3 h-3" /> Gratuito</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #1F4D3A, #2a6b50)' }}>
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar agendamento'}
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: INTEGRAÇÕES
// ══════════════════════════════════════════════════════════
function IntegrationsTab({
  tenant, canAccess, onSave, showToast,
}: {
  tenant: any;
  canAccess: (f: string) => boolean;
  onSave: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  return (
    <div className="space-y-4">
      <GoogleCalendarCard
        tenant={tenant}
        locked={!canAccess('integration_google_calendar')}
        onSave={onSave}
        showToast={showToast}
      />
      {!canAccess('integration_mercadopago') ? (
        <IntegrationCard
          icon={<Wallet size={22} color="#EF6820" />}
          iconBg="#FFF6ED"
          title="Mercado Pago"
          description="Receba pagamentos online diretamente nos contratos enviados aos clientes"
          connected={false}
          locked
          planRequired="Pro"
          connectedLabel="Conectado — pagamentos online habilitados"
        >
          <span />
        </IntegrationCard>
      ) : (
        <MercadoPagoSettingsTab />
      )}
    </div>
  );
}

// Card: Google Agenda
function GoogleCalendarCard({ tenant, locked, onSave, showToast }: any) {
  const {
    settings,
    loading,
    fetchSettings,
    getAuthUrl,
    disconnect,
    getCalendars,
    setCalendar,
    syncAllVisits,
  } = useGoogleCalendar();
  const [calendars, setCalendars] = useState<any[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [syncingAgenda, setSyncingAgenda] = useState(false);
  const connected = Boolean(settings?.is_connected);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!connected) {
      setCalendars([]);
      return;
    }

    setCalendarLoading(true);
    getCalendars()
      .then(setCalendars)
      .catch(() => setCalendars([]))
      .finally(() => setCalendarLoading(false));
  }, [connected, getCalendars]);

  const handleConnect = async () => {
    try {
      const returnTo = tenant?.slug
        ? `${window.location.origin}/${tenant.slug}/settings?tab=integrations`
        : `${window.location.origin}/auth`;
      const url = await getAuthUrl(returnTo);
      window.location.href = url;
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível iniciar a conexão com Google', 'error');
    }
  };

  const handleDisconnect = async () => {
    if (!tenant || !confirm('Desconectar o Google Agenda?')) return;
    await disconnect();
    onSave();
    showToast('Google Agenda desconectado');
  };

  const handleCalendarChange = async (calendarId: string) => {
    const calendar = calendars.find(item => item.id === calendarId);
    try {
      await setCalendar(calendarId, calendar?.summary || calendarId);
      await fetchSettings();
      showToast('Calendário do Google atualizado');
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível atualizar o calendário', 'error');
    }
  };

  const handleSyncAgenda = async () => {
    setSyncingAgenda(true);
    try {
      await syncAllVisits();
      onSave();
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível sincronizar a agenda', 'error');
    } finally {
      setSyncingAgenda(false);
    }
  };

  return (
    <IntegrationCard
      icon={<Calendar size={22} color={connected ? '#16A34A' : '#2E90FA'} />}
      iconBg={connected ? '#ECFDF3' : '#EFF8FF'}
      title="Google Agenda"
      description="Sincronize eventos criados no CRM automaticamente com seu Google Calendar"
      connected={connected}
      locked={locked}
      planRequired="Pro"
      connectedLabel="Conectado — eventos sincronizando automaticamente"
    >
      {connected ? (
        <div className="min-w-0 space-y-3">
          <div className="min-w-0 rounded-xl border p-3" style={{ borderColor: '#EAECF0', background: '#F9FAFB' }}>
            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: '#667085' }}>
              Calendário usado pelo CRM
            </p>
            <select
              value={settings?.calendar_id || 'primary'}
              onChange={e => handleCalendarChange(e.target.value)}
              disabled={calendarLoading || calendars.length === 0}
              className="block h-11 w-full min-w-0 max-w-full appearance-none truncate border rounded-xl bg-white px-3 pr-9 py-2 text-sm leading-6 outline-none"
              style={{ borderColor: '#EAECF0' }}
            >
              {calendars.length === 0 ? (
                <option value={settings?.calendar_id || 'primary'}>
                  {calendarLoading ? 'Carregando calendários...' : settings?.calendar_name || 'Calendário principal'}
                </option>
              ) : (
                calendars.map(calendar => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.summary}{calendar.primary ? ' (principal)' : ''}
                  </option>
                ))
              )}
            </select>
            {settings?.connected_email && (
              <p className="mt-2 max-w-full truncate text-xs" style={{ color: '#667085' }}>
                Conta conectada: <strong>{settings.connected_email}</strong>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={handleSyncAgenda}
                    disabled={syncingAgenda}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-60"
                    style={{ background: '#16A34A' }}>
              <RefreshCw size={14} className={syncingAgenda ? 'animate-spin' : ''} />
              {syncingAgenda ? 'Sincronizando...' : 'Sincronizar agenda'}
            </button>
            <button onClick={handleDisconnect}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                    style={{ background: '#FFF1F3', color: '#E11D48' }}>
              <Unlink size={14} /> Desconectar
            </button>
          </div>
        </div>
      ) : (
        <button onClick={handleConnect} disabled={loading}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                style={{ background: '#2E90FA' }}>
          <ExternalLink size={14} /> {loading ? 'Conectando...' : 'Entrar com Google'}
        </button>
      )}
    </IntegrationCard>
  );
}

// Card: Mercado Pago
function MercadoPagoCard({ tenant, locked, onSave, showToast }: any) {
  const [accessToken, setAccessToken] = useState(tenant?.mercadopago_access_token ?? '');
  const [publicKey, setPublicKey] = useState(tenant?.mercadopago_public_key ?? '');
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const connected = tenant?.mercadopago_enabled;

  const handleSave = async () => {
    if (!tenant || !accessToken || !publicKey) {
      showToast('Preencha Access Token e Public Key', 'error');
      return;
    }
    setSaving(true);
    await (supabase as any).from('tenants').update({
      mercadopago_access_token: accessToken,
      mercadopago_public_key: publicKey,
      mercadopago_enabled: true,
    }).eq('id', tenant.id);
    setSaving(false);
    onSave();
  };

  const handleDisconnect = async () => {
    if (!tenant || !confirm('Desconectar o Mercado Pago?')) return;
    await (supabase as any).from('tenants').update({
      mercadopago_access_token: null,
      mercadopago_public_key: null,
      mercadopago_enabled: false,
    }).eq('id', tenant.id);
    setAccessToken('');
    setPublicKey('');
    onSave();
    showToast('Mercado Pago desconectado');
  };

  return (
    <IntegrationCard
      icon={<Wallet size={22} color={connected ? '#16A34A' : '#EF6820'} />}
      iconBg={connected ? '#ECFDF3' : '#FFF6ED'}
      title="Mercado Pago"
      description="Receba pagamentos online diretamente nos contratos enviados aos clientes"
      connected={connected}
      locked={locked}
      planRequired="Pro"
      connectedLabel="Conectado — pagamentos online habilitados"
    >
      {!connected ? (
        <div className="w-full space-y-3 mt-1">
          {/* Tutorial rápido */}
          <div className="p-3 rounded-xl text-xs space-y-1.5"
               style={{ background: '#FFF6ED', border: '1px solid #FED7AA' }}>
            <p className="font-bold" style={{ color: '#EA580C' }}>Como obter suas credenciais:</p>
            <ol className="space-y-1 list-decimal list-inside" style={{ color: '#9A3412' }}>
              <li>Acesse <a href="https://mercadopago.com.br" target="_blank" rel="noopener noreferrer" className="underline font-semibold">mercadopago.com.br</a></li>
              <li>Vá em Seu negócio → Configurações → Credenciais</li>
              <li>Selecione o modo <strong>Produção</strong></li>
              <li>Copie o <strong>Access Token</strong> e a <strong>Public Key</strong></li>
            </ol>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
              Access Token (Produção)
            </label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={accessToken}
                onChange={e => setAccessToken(e.target.value)}
                placeholder="APP_USR-..."
                className="w-full border rounded-xl px-4 py-2.5 text-sm pr-10 outline-none font-mono"
                style={{ borderColor: '#EAECF0' }}
              />
              <button onClick={() => setShowToken(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
              Public Key (Produção)
            </label>
            <input
              type="text"
              value={publicKey}
              onChange={e => setPublicKey(e.target.value)}
              placeholder="APP_USR-..."
              className="w-full border rounded-xl px-4 py-2.5 text-sm outline-none font-mono"
              style={{ borderColor: '#EAECF0' }}
            />
          </div>

          <button onClick={handleSave} disabled={saving || !accessToken || !publicKey}
                  className="w-full py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg, #EF6820, #DC6803)' }}>
            {saving ? 'Salvando...' : '✓ Conectar Mercado Pago'}
          </button>
        </div>
      ) : (
        <button onClick={handleDisconnect}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{ background: '#FFF1F3', color: '#E11D48' }}>
          <Unlink size={14} /> Desconectar
        </button>
      )}
    </IntegrationCard>
  );
}

// Card genérico de integração
function IntegrationCard({
  icon, iconBg, title, description, connected, locked,
  planRequired, connectedLabel, children,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  description: string;
  connected: boolean;
  locked: boolean;
  planRequired: string;
  connectedLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border p-4 transition-all sm:p-5"
         style={{
           borderColor: connected ? '#ABEFC6' : '#EAECF0',
           boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
           opacity: locked ? 0.7 : 1,
         }}>
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
             style={{ background: iconBg }}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="mb-0.5 flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="font-bold text-sm" style={{ color: '#0F1117' }}>{title}</h3>
            {connected && (
              <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#ECFDF3', color: '#16A34A' }}>
                <CheckCircle2 size={11} /> Conectado
              </span>
            )}
            {locked && (
              <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#F4F3FF', color: '#5925DC' }}>
                <Lock size={11} /> Plano {planRequired}
              </span>
            )}
          </div>
          <p className="text-xs mb-3" style={{ color: '#667085' }}>
            {connected ? connectedLabel : description}
          </p>
          {locked ? (
            <a href="/planos"
               className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
               style={{ color: '#5B50F0' }}>
              Fazer upgrade para desbloquear <ArrowRight size={13} />
            </a>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: EQUIPE
// ══════════════════════════════════════════════════════════
function TeamTab({ tenant, plan, showToast }: { tenant: any; plan: any; showToast: any }) {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  const maxUsers = (plan as any)?.max_users_count ?? 1;
  const canInvite = members.length < maxUsers;

  const loadMembers = async () => {
    if (!tenant) return;
    setLoading(true);
    const { data } = await (supabase as any)
      .from('tenant_members')
      .select('*, user:user_id(email, raw_user_meta_data)')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true);
    if (data) setMembers(data);
    setLoading(false);
  };

  const handleRemove = async (memberId: string) => {
    if (!confirm('Remover este membro da equipe?')) return;
    await (supabase as any).from('tenant_members').update({ is_active: false }).eq('id', memberId);
    loadMembers();
    showToast('Membro removido');
  };

  return (
    <div className="space-y-4">
      {/* Limite de usuários */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: '#98A2B3' }}>
              Membros da Equipe
            </p>
            <p className="text-sm" style={{ color: '#667085' }}>
              {members.length} de {maxUsers === 999 ? 'ilimitados' : maxUsers} usuários
            </p>
          </div>
          {!canInvite && (
            <span className="text-xs font-semibold px-3 py-1.5 rounded-full"
                  style={{ background: '#FFFAEB', color: '#B54708' }}>
              Limite atingido
            </span>
          )}
        </div>

        {/* Barra de uso */}
        {maxUsers !== 999 && (
          <div className="h-2 rounded-full mb-5" style={{ background: '#F3F4F6' }}>
            <div className="h-2 rounded-full transition-all"
                 style={{
                   width: `${Math.min((members.length / maxUsers) * 100, 100)}%`,
                   background: members.length >= maxUsers ? '#F63D68' : '#5B50F0',
                 }} />
          </div>
        )}

        {/* Lista de membros */}
        {loading ? (
          <div className="py-8 text-center text-sm" style={{ color: '#98A2B3' }}>Carregando...</div>
        ) : (
          <div className="space-y-2">
            {members.map(member => {
              const email = member.user?.email ?? '—';
              const name = member.user?.raw_user_meta_data?.name ?? email.split('@')[0];
              const initials = name.substring(0, 2).toUpperCase();
              return (
                <div key={member.id} className="flex items-center gap-3 p-3 rounded-xl"
                     style={{ background: '#F7F8FA' }}>
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                       style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                    {initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: '#0F1117' }}>{name}</p>
                    <p className="text-xs truncate" style={{ color: '#98A2B3' }}>{email}</p>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          background: member.role === 'owner' ? '#EEF0FD' : '#F7F8FA',
                          color: member.role === 'owner' ? '#5B50F0' : '#667085',
                        }}>
                    {member.role === 'owner' ? 'Proprietário' : member.role === 'admin' ? 'Admin' : 'Membro'}
                  </span>
                  {member.role !== 'owner' && (
                    <button onClick={() => handleRemove(member.id)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-red-50 transition-colors ml-1">
                      <Unlink size={13} color="#F63D68" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Convidar membro */}
      {canInvite ? (
        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>
            Convidar Membro
          </p>
          <div className="flex gap-3">
            <input
              type="email"
              value={inviteEmail}
              onChange={e => setInviteEmail(e.target.value)}
              placeholder="email@funcionario.com"
              className="flex-1 border rounded-xl px-4 py-2.5 text-sm outline-none"
              style={{ borderColor: '#EAECF0' }}
            />
            <button
              disabled={inviting || !inviteEmail}
              onClick={async () => {
                setInviting(true);
                await new Promise(r => setTimeout(r, 800));
                setInviteEmail('');
                setInviting(false);
                showToast('Convite enviado! (implemente o envio via Edge Function)');
              }}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-40"
              style={{ background: '#5B50F0' }}>
              {inviting ? 'Enviando...' : 'Convidar'}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border p-5 text-center" style={{ borderColor: '#EAECF0' }}>
          <Lock size={24} color="#D0D5DD" className="mx-auto mb-2" />
          <p className="text-sm font-semibold mb-1" style={{ color: '#344054' }}>
            Limite de usuários atingido
          </p>
          <p className="text-xs mb-3" style={{ color: '#98A2B3' }}>
            Faça upgrade para adicionar mais membros à equipe
          </p>
          <a href="/planos"
             className="inline-flex items-center gap-1.5 text-sm font-semibold transition-colors"
             style={{ color: '#5B50F0' }}>
            Ver planos <ArrowRight size={14} />
          </a>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: PLANO
// ══════════════════════════════════════════════════════════
function PlanTab({ plan, isTrialing, trialDaysLeft }: {
  plan: any; isTrialing: boolean; trialDaysLeft: number;
}) {
  return (
    <div className="space-y-4">
      {/* Status atual */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
          Plano Atual
        </p>

        {isTrialing ? (
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                 style={{ background: '#FFFAEB' }}>
              <Zap size={22} color="#F79009" />
            </div>
            <div className="flex-1">
              <p className="font-extrabold text-lg" style={{ color: '#0F1117' }}>Trial Gratuito</p>
              <p className="text-sm mt-0.5" style={{ color: '#667085' }}>
                {trialDaysLeft > 0
                  ? `${trialDaysLeft} dia${trialDaysLeft > 1 ? 's' : ''} restante${trialDaysLeft > 1 ? 's' : ''} — acesso completo à plataforma`
                  : 'Seu trial expirou. Escolha um plano para continuar.'
                }
              </p>
              {trialDaysLeft <= 2 && trialDaysLeft > 0 && (
                <p className="text-xs mt-1 font-semibold" style={{ color: '#E11D48' }}>
                  ⚠️ Seu trial expira em breve!
                </p>
              )}
            </div>
          </div>
        ) : plan ? (
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                 style={{ background: `${plan.color ?? '#5B50F0'}22` }}>
              <CreditCard size={22} color={plan.color ?? '#5B50F0'} />
            </div>
            <div className="flex-1">
              <p className="font-extrabold text-lg" style={{ color: '#0F1117' }}>{plan.display_name}</p>
              <p className="text-sm mt-0.5" style={{ color: '#667085' }}>
                {plan.price_monthly === 0 ? 'Gratuito' : `R$ ${plan.price_monthly.toLocaleString('pt-BR')}/mês`}
                {' · '}{plan.max_users_count === 999 ? 'Usuários ilimitados' : `até ${plan.max_users_count} usuários`}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm" style={{ color: '#667085' }}>Nenhum plano ativo</p>
        )}
      </div>

      {/* Features do plano */}
      {plan?.features && (
        <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
          <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>
            Incluído no seu plano
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(plan.features as string[]).map((f: string) => (
              <div key={f} className="flex items-center gap-2 text-sm" style={{ color: '#344054' }}>
                <CheckCircle2 size={15} color="#16A34A" className="flex-shrink-0" />
                {f}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CTA upgrade */}
      <div className="rounded-2xl p-5 text-center"
           style={{ background: 'linear-gradient(135deg, #EEF0FD, #F4F3FF)' }}>
        <p className="font-bold mb-1" style={{ color: '#0F1117' }}>
          {plan ? 'Fazer upgrade do plano' : 'Escolher um plano'}
        </p>
        <p className="text-sm mb-4" style={{ color: '#667085' }}>
          Desbloqueie mais funcionalidades para o seu espaço
        </p>
        <a href="/planos"
           className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90"
           style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          Ver planos disponíveis <ArrowRight size={15} />
        </a>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: CONTRATO
// ══════════════════════════════════════════════════════════
function ContractTab({
  tenant,
  onSave,
  showToast,
}: {
  tenant: any;
  onSave: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [template, setTemplate] = useState(DEFAULT_CONTRACT_TEMPLATE);
  const [footer, setFooter] = useState('');
  const [rules, setRules] = useState<ContractRule[]>(DEFAULT_CONTRACT_RULES);
  const [eventTimes, setEventTimes] = useState<ContractEventTime[]>(DEFAULT_CONTRACT_EVENT_TIMES);
  const [eventStart, setEventStart] = useState('09:00');
  const [eventEnd, setEventEnd] = useState('21:00');
  const [contractFile, setContractFile] = useState<File | null>(null);
  const [uploadedName, setUploadedName] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const currentSettings = parseTenantSettings(tenant?.settings);
    setTemplate(currentSettings.contract_template || DEFAULT_CONTRACT_TEMPLATE);
    setFooter(currentSettings.contract_footer || '');
    setRules(Array.isArray(currentSettings.contract_rules) && currentSettings.contract_rules.length
      ? currentSettings.contract_rules.map((rule: any, index: number) => ({
          id: String(rule.id || `rule-${index + 1}`),
          title: String(rule.title || ''),
          description: String(rule.description || ''),
        }))
      : DEFAULT_CONTRACT_RULES);
    setEventTimes(Array.isArray(currentSettings.contract_event_times) && currentSettings.contract_event_times.length
      ? currentSettings.contract_event_times
          .map((item: any) => ({
            start: normalizeHour(String(item?.start || '')),
            end: normalizeHour(String(item?.end || '')),
          }))
          .filter((item: ContractEventTime) => item.start && item.end)
      : DEFAULT_CONTRACT_EVENT_TIMES);
    setUploadedName(currentSettings.contract_template_file_name || '');
  }, [tenant?.id, tenant?.settings]);

  const updateRule = (index: number, key: keyof ContractRule, value: string) => {
    setRules(prev => prev.map((rule, i) => i === index ? { ...rule, [key]: value } : rule));
  };

  const addRule = () => setRules(prev => [...prev, { id: `rule-${Date.now()}`, title: '', description: '' }]);
  const removeRule = (index: number) => setRules(prev => prev.filter((_, i) => i !== index));

  const addEventTime = () => {
    const start = normalizeHour(eventStart);
    const end = normalizeHour(eventEnd);
    if (!start || !end) {
      showToast('Informe início e fim válidos.', 'error');
      return;
    }
    if (start >= end) {
      showToast('O horário final precisa ser depois do início.', 'error');
      return;
    }
    setEventTimes(prev => {
      const exists = prev.some(item => item.start === start && item.end === end);
      return exists ? prev : [...prev, { start, end }].sort((a, b) => a.start.localeCompare(b.start));
    });
  };

  const removeEventTime = (index: number) => {
    setEventTimes(prev => prev.filter((_, i) => i !== index));
  };

  const handleAnalyzeContract = async () => {
    if (!tenant || !contractFile) {
      showToast('Escolha um arquivo de contrato primeiro.', 'error');
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append('file', contractFile);
      formData.append('tenant_id', tenant.id);

      const { data, error } = await supabase.functions.invoke('parse-contract-pdf', { body: formData });
      if (error) throw error;

      const extractedText = data?.contract_text || data?.text || data?.summary || '';
      if (typeof extractedText === 'string' && extractedText.trim()) {
        setTemplate(extractedText.trim());
        showToast('Contrato lido pela IA e aplicado como modelo.');
      } else {
        showToast('Arquivo importado. Ajuste o modelo no campo abaixo antes de salvar.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível ler o contrato automaticamente. Você ainda pode editar o modelo manualmente.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!tenant) return;
    setSaving(true);
    try {
      const currentSettings = parseTenantSettings(tenant.settings);
      let contractFileUrl = currentSettings.contract_template_file_url || '';
      let contractFileName = currentSettings.contract_template_file_name || '';

      if (contractFile) {
        const ext = contractFile.name.split('.').pop() || 'pdf';
        const path = `${tenant.id}/contracts/template-${Date.now()}.${ext}`;
        const { error: storageError } = await supabase.storage
          .from('tenant-assets')
          .upload(path, contractFile, { upsert: true, contentType: contractFile.type || 'application/pdf' });
        if (storageError) throw storageError;

        const { data: urlData } = supabase.storage.from('tenant-assets').getPublicUrl(path);
        contractFileUrl = urlData.publicUrl;
        contractFileName = contractFile.name;
      }

      const cleanRules = rules
        .map(rule => ({
          id: rule.id || `rule-${Date.now()}`,
          title: rule.title.trim(),
          description: rule.description.trim(),
        }))
        .filter(rule => rule.title && rule.description);

      if (!eventTimes.length) {
        showToast('Adicione pelo menos uma faixa de horário do evento.', 'error');
        return;
      }

      const updatedSettings = {
        ...currentSettings,
        contract_template: template || DEFAULT_CONTRACT_TEMPLATE,
        contract_footer: footer,
        contract_rules: cleanRules.length ? cleanRules : DEFAULT_CONTRACT_RULES,
        contract_event_times: eventTimes.length ? eventTimes : DEFAULT_CONTRACT_EVENT_TIMES,
        contract_template_file_url: contractFileUrl,
        contract_template_file_name: contractFileName,
        contract_template_updated_at: new Date().toISOString(),
      };

      const { error } = await (supabase as any)
        .from('tenants')
        .update({ settings: updatedSettings })
        .eq('id', tenant.id);
      if (error) throw error;

      setContractFile(null);
      setUploadedName(contractFileName);
      onSave();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao salvar configurações do contrato.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide mb-1.5';
  const labelStyle = { color: '#667085' };
  const inputClass = 'w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all';

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className={labelClass} style={{ ...labelStyle, marginBottom: 4 }}>Modelo de contrato</p>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F1117' }}>Contrato padrão do espaço</h2>
            <p className="text-sm mt-1" style={{ color: '#667085' }}>
              Importe o seu contrato de locação ou edite o texto usado nos próximos contratos.
            </p>
          </div>
          <FileText size={22} style={{ color: '#5B50F0' }} />
        </div>

        <div className="rounded-2xl border p-4 mb-4" style={{ borderColor: '#EAECF0', background: '#F9FAFB' }}>
          <label className={labelClass} style={labelStyle}>Importar contrato existente</label>
          <div className="flex flex-col sm:flex-row gap-3">
            <label className="flex-1 inline-flex items-center gap-2 px-4 py-3 rounded-xl border bg-white text-sm font-semibold cursor-pointer"
                   style={{ borderColor: '#EAECF0', color: '#344054' }}>
              <Upload size={15} />
              {contractFile?.name || uploadedName || 'Escolher PDF, DOC ou DOCX'}
              <input
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={e => setContractFile(e.target.files?.[0] || null)}
              />
            </label>
            <button
              type="button"
              onClick={handleAnalyzeContract}
              disabled={analyzing || !contractFile}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{ background: '#1F4D3A' }}
            >
              <Sparkles size={15} />
              {analyzing ? 'Lendo...' : 'Ler com IA'}
            </button>
          </div>
          <p className="text-xs mt-2" style={{ color: '#98A2B3' }}>
            A IA tenta transformar o arquivo importado em um modelo editável. Revise o texto antes de salvar.
          </p>
        </div>

        <label className={labelClass} style={labelStyle}>Texto do contrato padrão</label>
        <textarea
          value={template}
          onChange={e => setTemplate(e.target.value)}
          rows={16}
          className={`${inputClass} resize-y font-mono leading-relaxed`}
          style={{ borderColor: '#EAECF0', color: '#0F1117' }}
        />
        <p className="text-xs mt-2" style={{ color: '#98A2B3' }}>
          Variáveis disponíveis: {'{{tenant_name}}'}, {'{{client_name}}'}, {'{{event_date_clause}}'}, {'{{event_time}}'}, {'{{total_value}}'}, {'{{deposit_value}}'}.
        </p>
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className={labelClass} style={{ ...labelStyle, marginBottom: 4 }}>Horários de evento</p>
            <p className="text-sm" style={{ color: '#667085' }}>
              Essas faixas aparecem no campo “Horário do evento” ao criar um novo contrato.
            </p>
          </div>
          <Clock size={20} style={{ color: '#1F4D3A' }} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 mb-4">
          <div>
            <label className={labelClass} style={labelStyle}>Início</label>
            <input
              type="time"
              value={eventStart}
              onChange={e => setEventStart(e.target.value)}
              className={inputClass}
              style={{ borderColor: '#EAECF0', color: '#0F1117' }}
            />
          </div>
          <div>
            <label className={labelClass} style={labelStyle}>Fim</label>
            <input
              type="time"
              value={eventEnd}
              onChange={e => setEventEnd(e.target.value)}
              className={inputClass}
              style={{ borderColor: '#EAECF0', color: '#0F1117' }}
            />
          </div>
          <button
            type="button"
            onClick={addEventTime}
            className="self-end inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: '#1F4D3A' }}
          >
            <Plus size={15} /> Adicionar
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            onClick={() => setEventTimes([{ start: '09:00', end: '20:00' }])}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: '#ECFDF3', color: '#047857' }}
          >
            09h às 20h
          </button>
          <button
            type="button"
            onClick={() => setEventTimes([{ start: '08:00', end: '18:00' }])}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: '#F2F4F7', color: '#475467' }}
          >
            08h às 18h
          </button>
          <button
            type="button"
            onClick={() => setEventTimes([])}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: '#FFF1F3', color: '#E11D48' }}
          >
            Limpar
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {eventTimes.map((item, index) => (
            <div
              key={`${item.start}-${item.end}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
              style={{ borderColor: '#EAECF0' }}
            >
              <span className="text-sm font-bold" style={{ color: '#0F1117' }}>
                {item.start} às {item.end}
              </span>
              <button
                type="button"
                onClick={() => removeEventTime(index)}
                className="h-8 w-8 rounded-lg flex items-center justify-center"
                style={{ color: '#E11D48' }}
                aria-label="Remover horário de evento"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        {!eventTimes.length && (
          <p className="text-sm mt-3" style={{ color: '#E11D48' }}>
            Adicione pelo menos uma faixa antes de salvar.
          </p>
        )}
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className={labelClass} style={{ ...labelStyle, marginBottom: 4 }}>Regras do espaço</p>
            <p className="text-sm" style={{ color: '#667085' }}>
              Essas regras aparecem no link público de assinatura antes da pessoa assinar.
            </p>
          </div>
          <button type="button" onClick={addRule}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-white"
                  style={{ background: '#1F4D3A' }}>
            <Plus size={15} /> Adicionar
          </button>
        </div>

        <div className="space-y-3">
          {rules.map((rule, index) => (
            <div key={rule.id || index} className="grid grid-cols-1 sm:grid-cols-[0.75fr_1.25fr_auto] gap-3 rounded-2xl border p-3"
                 style={{ borderColor: '#EAECF0' }}>
              <input
                value={rule.title}
                onChange={e => updateRule(index, 'title', e.target.value)}
                placeholder="Título da regra"
                className={inputClass}
                style={{ borderColor: '#EAECF0', color: '#0F1117' }}
              />
              <input
                value={rule.description}
                onChange={e => updateRule(index, 'description', e.target.value)}
                placeholder="Descrição que o cliente precisa aceitar"
                className={inputClass}
                style={{ borderColor: '#EAECF0', color: '#0F1117' }}
              />
              <button
                type="button"
                onClick={() => removeRule(index)}
                className="h-11 w-11 rounded-xl border flex items-center justify-center"
                style={{ borderColor: '#FEE2E2', color: '#E11D48' }}
                aria-label="Remover regra"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className={labelClass} style={{ ...labelStyle, marginBottom: 16 }}>Documentos</p>
        <label className={labelClass} style={labelStyle}>Rodapé personalizado do contrato</label>
        <textarea
          value={footer}
          onChange={e => setFooter(e.target.value)}
          placeholder="Texto adicional no rodapé do PDF do contrato..."
          rows={3}
          className={`${inputClass} resize-none`}
          style={{ borderColor: '#EAECF0', color: '#0F1117' }}
        />
        <p className="text-xs mt-1.5" style={{ color: '#98A2B3' }}>
          Aparece abaixo das assinaturas no PDF do contrato.
        </p>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
          style={{ background: '#1F4D3A' }}
        >
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar contrato'}
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ABA: BRANDING
// ══════════════════════════════════════════════════════════
function BrandingTab({ tenant, onSave }: { tenant: any; onSave: () => void }) {
  const getParsedSettings = (): Record<string, any> => {
    if (!tenant?.settings) return {};
    if (typeof tenant.settings === 'string') { try { return JSON.parse(tenant.settings); } catch { return {}; } }
    return tenant.settings || {};
  };

  const [form, setForm] = useState({
    slogan: '',
    description: '',
    instagram: '',
    facebook: '',
    tiktok: '',
    youtube: '',
    website: '',
    whatsapp: '',
    primary_color: '#5B50F0',
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {

  const s = getParsedSettings();

  setForm({
    slogan:          s.slogan          || '',
    description:     s.description     || '',
    instagram:       s.instagram       || '',
    facebook:        s.facebook        || '',
    tiktok:          s.tiktok          || '',
    youtube:         s.youtube         || '',
    website:         s.website         || '',
    whatsapp:        s.whatsapp        || tenant?.phone || '',
    primary_color:   s.primary_color   || '#5B50F0',
  });

  if (tenant?.logo_url) {
    setLogoPreview(tenant.logo_url);
  }

}, [tenant?.id, tenant?.settings, tenant?.logo_url]);

  useEffect(() => {
  return () => {
    if (
      logoPreview &&
      logoPreview.startsWith('blob:')
    ) {
      URL.revokeObjectURL(logoPreview);
    }
  };
}, [logoPreview]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validTypes = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
];

if (!validTypes.includes(file.type)) {
  alert('Formato inválido. Use PNG, JPG, WEBP ou SVG.');
  return;
}

if (file.size > 5 * 1024 * 1024) {
  alert('A imagem deve ter no máximo 5MB.');
  return;
}
    setLogoFile(file);
    
    const previewUrl = URL.createObjectURL(file);

setLogoPreview(previewUrl);
  };

  const setField = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!tenant) return;
    setSaving(true);
    try {
      let logo_url = tenant.logo_url;
      if (logoFile) {
        const ext = logoFile.name.split('.').pop();
        const path = `${tenant.id}/logo.${ext}`;
        const { error: storageErr } = await supabase.storage
          .from('tenant-assets')
          .upload(path, logoFile, { upsert: true, contentType: logoFile.type });
        if (storageErr) throw new Error(`Upload de logo falhou: ${storageErr.message}`);
        const { data: urlData } = supabase.storage.from('tenant-assets').getPublicUrl(path);
        logo_url = urlData.publicUrl;
      }
      const existing = getParsedSettings();
      const updatedSettings = { ...existing, ...form };
      const { error } = await (supabase as any)
        .from('tenants').update({ logo_url, settings: updatedSettings }).eq('id', tenant.id);
      if (error) throw error;
      onSave();
    } catch (err: any) {
      alert('Erro ao salvar branding: ' + (err.message || 'Erro desconhecido'));
    } finally {
      setSaving(false);
    }
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide mb-1.5';
  const labelStyle = { color: '#667085' };
  const inputBase = 'w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all';
  const accentColor = form.primary_color || '#5B50F0';
  const tenantName = tenant?.name || 'Sua Empresa';

  const textField = (label: string, key: keyof typeof form, placeholder = '', prefix?: string) => (
    <div>
      <label className={labelClass} style={labelStyle}>{label}</label>
      {prefix ? (
        <div className="flex rounded-xl overflow-hidden border" style={{ borderColor: '#EAECF0' }}>
          <span className="px-3 flex items-center text-sm border-r"
                style={{ background: '#F7F8FA', color: '#98A2B3', borderColor: '#EAECF0', fontWeight: 500 }}>
            {prefix}
          </span>
          <input type="text" value={form[key]} placeholder={placeholder}
                 onChange={e => setField(key, e.target.value)}
                 className="flex-1 px-3 py-2.5 text-sm outline-none" style={{ color: '#0F1117' }} />
        </div>
      ) : (
        <input type="text" value={form[key]} placeholder={placeholder}
               onChange={e => setField(key, e.target.value)}
               className={inputBase} style={{ borderColor: '#EAECF0', color: '#0F1117' }}
               onFocus={e => (e.target.style.borderColor = accentColor)}
               onBlur={e => (e.target.style.borderColor = '#EAECF0')} />
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Live Preview */}
      <div className="rounded-2xl border overflow-hidden" style={{ borderColor: '#EAECF0' }}>
        <div className="px-5 py-3 border-b flex items-center gap-2"
             style={{ borderColor: '#EAECF0', background: '#F7F8FA' }}>
          <Sparkles size={14} style={{ color: accentColor }} />
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
            Preview — como clientes veem sua marca
          </span>
        </div>
        <div className="bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {logoPreview ? (
                <img src={logoPreview} alt={tenantName}
                     className="h-12 w-auto object-contain rounded-xl flex-shrink-0" style={{ maxWidth: 120 }} />
              ) : (
                <div className="h-12 w-12 rounded-xl flex items-center justify-center text-white font-bold text-lg flex-shrink-0"
                     style={{ background: `linear-gradient(135deg, ${accentColor}, ${accentColor}bb)` }}>
                  {tenantName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-extrabold text-base" style={{ color: '#0F1117' }}>{tenantName}</p>
                {form.slogan
                  ? <p className="text-xs mt-0.5" style={{ color: '#667085' }}>{form.slogan}</p>
                  : <p className="text-xs mt-0.5" style={{ color: '#D0D5DD' }}>Slogan aparece aqui</p>}
              </div>
            </div>
            <div className="hidden sm:flex flex-col items-end gap-1">
              {form.instagram && (
                <span className="text-xs flex items-center gap-1" style={{ color: '#E1306C' }}>
                  <Instagram size={11} /> @{form.instagram}
                </span>
              )}
              {form.whatsapp && (
                <span className="text-xs flex items-center gap-1" style={{ color: '#25D366' }}>
                  <MessageCircle size={11} /> WhatsApp
                </span>
              )}
            </div>
          </div>
          {form.description && (
            <p className="text-xs mt-3 leading-relaxed" style={{ color: '#667085' }}>{form.description}</p>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            {form.instagram && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: '#FEE2F0', color: '#E1306C' }}>
                <Instagram size={10} /> @{form.instagram}
              </span>
            )}
            {form.whatsapp && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: '#DCFCE7', color: '#16A34A' }}>
                <MessageCircle size={10} /> WhatsApp
              </span>
            )}
            {form.facebook && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: '#EFF6FF', color: '#1877F2' }}>
                <Facebook size={10} /> Facebook
              </span>
            )}
            {form.website && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: '#F0F4FF', color: '#4F46E5' }}>
                <Globe size={10} /> {form.website.replace(/^https?:\/\//, '')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Identidade Visual */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className={labelClass} style={{ ...labelStyle, marginBottom: 16 }}>Identidade Visual</p>
        <div className="flex items-center gap-5 mb-5 pb-5 border-b" style={{ borderColor: '#F0F2F5' }}>
          <div className="w-20 h-20 rounded-2xl border-2 flex items-center justify-center overflow-hidden flex-shrink-0"
               style={{ borderColor: logoPreview ? accentColor + '55' : '#EAECF0', background: '#F7F8FA' }}>
            {logoPreview
              ? <img src={logoPreview} alt="Logo" className="w-full h-full object-contain" />
              : <Image size={28} color="#D0D5DD" />}
          </div>
          <div>
            <p className="text-sm font-semibold mb-1" style={{ color: '#344054' }}>
              {logoPreview ? 'Trocar logo' : 'Adicionar logo'}
            </p>
            <p className="text-xs mb-3" style={{ color: '#98A2B3' }}>
              PNG, JPG ou SVG — mínimo 200x200px, recomendado 512x512px.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition-all hover:opacity-90"
                   style={{ background: '#EEF0FD', color: '#5B50F0' }}>
              <Upload size={14} /> Escolher arquivo
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
            </label>
          </div>
        </div>
        <div>
          <label className={labelClass} style={labelStyle}>Cor principal da marca</label>
          <div className="flex flex-wrap items-center gap-3">
            <input type="color" value={form.primary_color}
                   onChange={e => setField('primary_color', e.target.value)}
                   className="w-12 h-10 rounded-xl border cursor-pointer"
                   style={{ borderColor: '#EAECF0', padding: 2 }} />
            <input type="text" value={form.primary_color}
                   onChange={e => setField('primary_color', e.target.value)}
                   className="w-28 border rounded-xl px-3 py-2 text-sm font-mono outline-none"
                   style={{ borderColor: '#EAECF0', color: '#0F1117' }} />
            <div className="flex gap-1.5 flex-wrap">
              {['#5B50F0','#0EA5E9','#10B981','#F59E0B','#EF4444','#8B5CF6','#EC4899','#1F4D3A','#0F172A'].map(c => (
                <button key={c} onClick={() => setField('primary_color', c)}
                        className="w-7 h-7 rounded-lg border-2 transition-all hover:scale-110"
                        style={{ background: c, borderColor: form.primary_color === c ? '#0F1117' : 'transparent' }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Texto da Marca */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className={labelClass} style={{ ...labelStyle, marginBottom: 16 }}>Texto da Marca</p>
        <div className="space-y-4">
          {textField('Slogan', 'slogan', 'Ex: O espaco perfeito para o seu evento especial')}
          <div>
            <label className={labelClass} style={labelStyle}>Descricao curta</label>
            <textarea value={form.description} onChange={e => setField('description', e.target.value)}
                      placeholder="Descreva brevemente seu espaco para os clientes..."
                      rows={3}
                      className="w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all resize-none"
                      style={{ borderColor: '#EAECF0', color: '#0F1117' }}
                      onFocus={e => (e.target.style.borderColor = accentColor)}
                      onBlur={e => (e.target.style.borderColor = '#EAECF0')} />
          </div>
        </div>
      </div>

      {/* Redes Sociais */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className={labelClass} style={{ ...labelStyle, marginBottom: 16 }}>Redes Sociais e Contato Publico</p>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {textField('Instagram', 'instagram', 'seuespaco', '@')}
            {textField('WhatsApp (numeros, com DDI+DDD)', 'whatsapp', '5531999999999')}
            {textField('Facebook', 'facebook', 'seuespaco', 'fb.com/')}
            {textField('TikTok', 'tiktok', 'seuespaco', '@')}
            {textField('YouTube', 'youtube', 'link do canal')}
          </div>
          {textField('Site da empresa', 'website', 'https://seusite.com.br')}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${accentColor}, ${accentColor}bb)` }}>
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar branding'}
        </button>
      </div>
    </div>
  );
}
