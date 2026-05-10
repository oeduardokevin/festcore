import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { phoneMask, cnpjMask, cepMask } from '@/lib/masks';
import { AlertCircle } from 'lucide-react';

export function OnboardingStepCompanyInfo({ onComplete }: { onComplete: () => void }) {
  const { tenant, refreshTenant } = useTenant();
  const [form, setForm] = useState({
    name: '', phone: '', email: '', cnpj: '',
    cep: '', street: '', number: '', neighborhood: '', city: '', state: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (tenant) {
      setForm({
        name:         (tenant as any).name ?? '',
        phone:        (tenant as any).phone ? phoneMask((tenant as any).phone) : '',
        email:        (tenant as any).email ?? '',
        cnpj:         (tenant as any).cnpj ? cnpjMask((tenant as any).cnpj) : '',
        cep:          (tenant as any).cep ? cepMask((tenant as any).cep) : '',
        street:       (tenant as any).street ?? '',
        number:       (tenant as any).number ?? '',
        neighborhood: (tenant as any).neighborhood ?? '',
        city:         (tenant as any).city ?? '',
        state:        (tenant as any).state ?? '',
      });
    }
  }, [tenant]);

  const fetchCep = async (raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (clean.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setForm(prev => ({
          ...prev,
          street: data.logradouro ?? prev.street,
          neighborhood: data.bairro ?? prev.neighborhood,
          city: data.localidade ?? prev.city,
          state: data.uf ?? prev.state,
        }));
      }
    } catch {}
  };

  const handleSave = async () => {
    if (!tenant) return;
    setSaveError(null);
    setSaving(true);
    try {
      // Strip masks before saving
      const cleanData = {
        name:         form.name,
        phone:        form.phone.replace(/\D/g, ''),
        email:        form.email,
        cnpj:         form.cnpj.replace(/\D/g, ''),
        cep:          form.cep.replace(/\D/g, ''),
        street:       form.street,
        number:       form.number,
        neighborhood: form.neighborhood,
        city:         form.city,
        state:        form.state,
      };

      const { error } = await (supabase as any)
        .from('tenants')
        .update(cleanData)
        .eq('id', tenant.id);

      if (error) throw new Error(error.message);

      refreshTenant(); // fire and forget — don't await
      onComplete();
    } catch (err: any) {
      console.error('[OnboardingStepCompanyInfo save]', err);
      setSaveError(err?.message ?? 'Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const field = (
    label: string,
    key: keyof typeof form,
    placeholder = '',
    mask?: (v: string) => string,
  ) => (
    <div className="space-y-1">
      <label className="block text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
        {label}
      </label>
      <input
        value={form[key]}
        onChange={e => {
          const val = mask ? mask(e.target.value) : e.target.value;
          setForm(prev => ({ ...prev, [key]: val }));
          if (key === 'cep') fetchCep(val);
        }}
        placeholder={placeholder}
        className="w-full border rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-all"
        style={{ borderColor: '#EAECF0', color: '#0F1117' }}
        onFocus={e => (e.target.style.borderColor = '#5B50F0')}
        onBlur={e => (e.target.style.borderColor = '#EAECF0')}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {field('Nome da empresa', 'name', 'Ex: Espaço das Festas')}
        {field('CNPJ', 'cnpj', '00.000.000/0001-00', cnpjMask)}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {field('Telefone', 'phone', '(31) 99999-9999', phoneMask)}
        {field('E-mail', 'email', 'contato@seuespaco.com.br')}
      </div>

      <div className="pt-2 pb-1">
        <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>Endereço</p>
        <div className="grid grid-cols-3 gap-3">
          {field('CEP', 'cep', '00000-000', cepMask)}
          <div className="col-span-2">{field('Rua / Logradouro', 'street')}</div>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-3">
          {field('Número', 'number')}
          {field('Bairro', 'neighborhood')}
          {field('Cidade', 'city')}
        </div>
        <div className="mt-3 w-24">{field('UF', 'state')}</div>
      </div>

      {saveError && (
        <div className="flex items-center gap-2 p-3 rounded-xl text-sm"
             style={{ background: '#FFF1F3', color: '#E11D48', border: '1px solid #FECDD3' }}>
          <AlertCircle size={15} className="flex-shrink-0" />
          {saveError}
        </div>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 mt-2 disabled:opacity-60"
        style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
      >
        {saving ? 'Salvando...' : 'Salvar e continuar →'}
      </button>
    </div>
  );
}
