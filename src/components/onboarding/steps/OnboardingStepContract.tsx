import { useState } from 'react';
import { FileText, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

export function OnboardingStepContract({ onComplete }: { onComplete: () => void }) {
  const { tenant, refreshTenant } = useTenant();
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!tenant || !file) return;
    setSaving(true);
    setError('');

    try {
      const currentSettings = typeof tenant.settings === 'string'
        ? JSON.parse(tenant.settings)
        : tenant.settings || {};
      const ext = file.name.split('.').pop() || 'pdf';
      const path = `${tenant.id}/contracts/template-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('tenant-assets')
        .upload(path, file, { upsert: true, contentType: file.type || 'application/pdf' });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('tenant-assets').getPublicUrl(path);
      const { error: updateError } = await (supabase as any)
        .from('tenants')
        .update({
          settings: {
            ...currentSettings,
            contract_template_file_url: urlData.publicUrl,
            contract_template_file_name: file.name,
            contract_template_updated_at: new Date().toISOString(),
          },
        })
        .eq('id', tenant.id);
      if (updateError) throw updateError;

      setSaved(true);
      refreshTenant();
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar contrato.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border p-5" style={{ borderColor: saved ? '#ABEFC6' : '#EAECF0', background: saved ? '#ECFDF3' : 'white' }}>
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
               style={{ background: saved ? '#DCFCE7' : '#EEF0FD' }}>
            {saved ? <CheckCircle2 size={28} color="#16A34A" /> : <FileText size={28} color="#5B50F0" />}
          </div>
          <div>
            <p className="font-bold" style={{ color: '#0F1117' }}>
              {saved ? 'Contrato importado' : 'Importe seu contrato de locação'}
            </p>
            <p className="text-sm mt-1" style={{ color: '#667085' }}>
              Esse arquivo ficará salvo na aba Contrato para você revisar e transformar no modelo padrão.
            </p>
          </div>
        </div>
      </div>

      <label className="rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:bg-gray-50"
             style={{ borderColor: file ? '#5B50F0' : '#E5E7EB', background: file ? '#EEF0FD' : '#F7F8FA' }}>
        <Upload size={24} color={file ? '#5B50F0' : '#98A2B3'} />
        <p className="text-sm font-semibold mt-3" style={{ color: '#344054' }}>
          {file ? file.name : 'Escolher PDF, DOC ou DOCX'}
        </p>
        <p className="text-xs mt-1" style={{ color: '#98A2B3' }}>
          Você poderá editar as cláusulas depois em Configurações &gt; Contrato.
        </p>
        <input
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={e => {
            setSaved(false);
            setFile(e.target.files?.[0] || null);
          }}
        />
      </label>

      {error && (
        <div className="flex items-center gap-2 rounded-xl p-3 text-sm" style={{ background: '#FFF1F3', color: '#E11D48', border: '1px solid #FECDD3' }}>
          <AlertCircle size={15} /> {error}
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={onComplete}
          className="flex-1 py-2.5 rounded-xl text-sm font-medium border"
          style={{ borderColor: '#EAECF0', color: '#667085' }}
        >
          Fazer depois
        </button>
        {saved ? (
          <button
            onClick={onComplete}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: 'linear-gradient(135deg, #12B76A, #059669)' }}
          >
            Continuar
          </button>
        ) : (
          <button
            onClick={handleSave}
            disabled={!file || saving}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
          >
            {saving ? 'Enviando...' : 'Salvar contrato'}
          </button>
        )}
      </div>
    </div>
  );
}
