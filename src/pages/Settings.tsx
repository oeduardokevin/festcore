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
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { cnpjMask, phoneMask, cepMask } from '@/lib/masks';

type SettingsTab = 'company' | 'branding' | 'integrations' | 'team' | 'plan';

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
      'integracoes':  'integrations',
      'integrations': 'integrations',
      'equipe':       'team',
      'team':         'team',
    };
    if (tabParam && tabMap[tabParam]) {
      setActiveTab(tabMap[tabParam]);
    }
  }, [searchParams]);

  const tabs: { id: SettingsTab; label: string; icon: any }[] = [
    { id: 'company',      label: 'Empresa',    icon: Building2 },
    { id: 'branding',     label: 'Branding',   icon: Palette },
    { id: 'integrations', label: 'Integrações', icon: Link2 },
    { id: 'team',         label: 'Equipe',      icon: Users },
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
      <div className="flex gap-1 mb-6 p-1 rounded-2xl" style={{ background: '#F7F8FA', border: '1px solid #EAECF0' }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => { setActiveTab(tab.id); setSearchParams({ tab: tab.id }); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold transition-all"
                  style={{
                    background: activeTab === tab.id ? 'white' : 'transparent',
                    color: activeTab === tab.id ? '#5B50F0' : '#667085',
                    boxShadow: activeTab === tab.id ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}>
            <tab.icon size={15} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Conteúdo */}
      {activeTab === 'company'      && <CompanyTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Dados salvos com sucesso!'); }} />}
      {activeTab === 'branding'     && <BrandingTab tenant={tenant} onSave={() => { refreshTenant(); showToast('Branding atualizado!'); }} />}
      {activeTab === 'integrations' && <IntegrationsTab tenant={tenant} canAccess={canAccess} onSave={() => { refreshTenant(); showToast('Integração atualizada!'); }} showToast={showToast} />}
      {activeTab === 'team'         && <TeamTab tenant={tenant} plan={plan} showToast={showToast} />}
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
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

useEffect(() => {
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
      });
    if (tenant.logo_url) setLogoPreview(tenant.logo_url);
  }, [tenant?.id, tenant?.settings, tenant?.logo_url]);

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
      const { reservationHours, ...rest } = form;
      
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
      <MercadoPagoCard
        tenant={tenant}
        locked={!canAccess('integration_mercadopago')}
        onSave={onSave}
        showToast={showToast}
      />
    </div>
  );
}

// Card: Google Agenda
function GoogleCalendarCard({ tenant, locked, onSave, showToast }: any) {
  const connected = tenant?.google_calendar_enabled;
  const settingsUrl = tenant?.slug
    ? `${window.location.origin}/${tenant.slug}/settings?tab=integrations`
    : `${window.location.origin}/auth`;

  const handleConnect = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes: 'https://www.googleapis.com/auth/calendar',
        redirectTo: settingsUrl,
      },
    });
  };

  const handleDisconnect = async () => {
    if (!tenant || !confirm('Desconectar o Google Agenda?')) return;
    await (supabase as any).from('tenants').update({
      google_calendar_enabled: false,
      google_calendar_token: null,
    }).eq('id', tenant.id);
    onSave();
    showToast('Google Agenda desconectado');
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
        <button onClick={handleDisconnect}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{ background: '#FFF1F3', color: '#E11D48' }}>
          <Unlink size={14} /> Desconectar
        </button>
      ) : (
        <button onClick={handleConnect}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                style={{ background: '#2E90FA' }}>
          <ExternalLink size={14} /> Entrar com Google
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
    <div className="bg-white rounded-2xl border p-5 transition-all"
         style={{
           borderColor: connected ? '#ABEFC6' : '#EAECF0',
           boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
           opacity: locked ? 0.7 : 1,
         }}>
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
             style={{ background: iconBg }}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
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
    contract_footer: '',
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
    contract_footer: s.contract_footer || '',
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

      {/* Contratos */}
      <div className="bg-white rounded-2xl border p-5" style={{ borderColor: '#EAECF0' }}>
        <p className={labelClass} style={{ ...labelStyle, marginBottom: 16 }}>Contratos e Documentos</p>
        <div>
          <label className={labelClass} style={labelStyle}>Rodape personalizado do contrato</label>
          <textarea value={form.contract_footer} onChange={e => setField('contract_footer', e.target.value)}
                    placeholder="Texto adicional no rodape do PDF do contrato..."
                    rows={3}
                    className="w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all resize-none"
                    style={{ borderColor: '#EAECF0', color: '#0F1117' }}
                    onFocus={e => (e.target.style.borderColor = accentColor)}
                    onBlur={e => (e.target.style.borderColor = '#EAECF0')} />
          <p className="text-xs mt-1.5" style={{ color: '#98A2B3' }}>
            Aparece abaixo das assinaturas no PDF do contrato.
          </p>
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
