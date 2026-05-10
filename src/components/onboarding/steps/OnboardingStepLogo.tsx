import { useState } from 'react';
import { Upload, Image, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

export function OnboardingStepLogo({ onComplete }: { onComplete: () => void }) {
  const { tenant, refreshTenant } = useTenant();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(tenant?.logo_url ?? null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tenant) return;

    setUploadError(null);
    setUploading(true);
    // Show instant local preview
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);

    try {
      const ext = file.name.split('.').pop() ?? 'png';
      const path = `${tenant.id}/logo.${ext}`;

      const { error: storageErr } = await supabase.storage
        .from('tenant-assets')
        .upload(path, file, { upsert: true, contentType: file.type });

      if (storageErr) throw new Error(`Upload falhou: ${storageErr.message}`);

      const { data: urlData } = supabase.storage
        .from('tenant-assets')
        .getPublicUrl(path);

      const publicUrl = urlData.publicUrl + `?t=${Date.now()}`;

      const { error: dbErr } = await (supabase as any)
        .from('tenants')
        .update({ logo_url: urlData.publicUrl })
        .eq('id', tenant.id);

      if (dbErr) throw new Error(`Erro ao salvar URL: ${dbErr.message}`);

      setPreview(publicUrl);
      refreshTenant();
    } catch (err: any) {
      console.error('[OnboardingStepLogo]', err);
      setPreview(tenant?.logo_url ?? null); // revert to previous
      setUploadError(err?.message ?? 'Erro ao fazer upload. Verifique sua conexão.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-dashed p-8 text-center transition-colors"
           style={{ borderColor: preview ? '#5B50F0' : '#E5E7EB', background: preview ? '#EEF0FD' : '#F7F8FA' }}>
        {preview ? (
          <div className="flex flex-col items-center gap-4">
            <img src={preview} alt="Logo" className="w-28 h-28 object-contain rounded-2xl"
                 style={{ border: '2px solid #C7D2FE' }} />
            <p className="text-sm font-semibold" style={{ color: '#5B50F0' }}>✓ Logo carregada com sucesso!</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
                 style={{ background: '#EEF0FD' }}>
              <Image size={28} color="#5B50F0" />
            </div>
            <div>
              <p className="font-semibold text-sm" style={{ color: '#344054' }}>
                Arraste sua logo aqui
              </p>
              <p className="text-xs mt-1" style={{ color: '#98A2B3' }}>
                PNG, JPG ou SVG — recomendado 200x200px
              </p>
            </div>
          </div>
        )}
        <label className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-all hover:opacity-90"
               style={{ background: uploading ? '#9CA3AF' : '#5B50F0', color: 'white', cursor: uploading ? 'not-allowed' : 'pointer' }}>
          <Upload size={15} />
          {uploading ? 'Enviando...' : preview ? 'Trocar logo' : 'Escolher arquivo'}
          <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>
      </div>

      {uploadError && (
        <div className="flex items-center gap-2 p-3 rounded-xl text-sm"
             style={{ background: '#FFF1F3', color: '#E11D48', border: '1px solid #FECDD3' }}>
          <AlertCircle size={15} className="flex-shrink-0" />
          {uploadError}
        </div>
      )}

      {preview && !uploading && !uploadError && (
        <button onClick={onComplete}
                className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
          Continuar →
        </button>
      )}
    </div>
  );
}
