// Leitura do contrato do espaço com IA (função contract-ai).
import { supabase } from '@/integrations/supabase/client';
import type { ContractHighlight, ContractRule } from '@/lib/contractSettings';

export type ContractAiResult = {
  template: string;
  rules: ContractRule[];
  highlights: ContractHighlight[];
  notes: string[];
};

const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result || '').replace(/^data:[^,]+,/, ''));
  r.onerror = () => reject(new Error('Não foi possível abrir o arquivo.'));
  r.readAsDataURL(file);
});

export async function readContractWithAI(tenantId: string, input: { file?: File | null; text?: string }): Promise<ContractAiResult> {
  const body: Record<string, unknown> = { tenant_id: tenantId };
  if (input.file) {
    if (!/pdf$/i.test(input.file.type) && !/\.pdf$/i.test(input.file.name)) throw new Error('Envie o contrato em PDF.');
    if (input.file.size > 10 * 1024 * 1024) throw new Error('O PDF é muito grande (máximo 10 MB).');
    body.pdf_base64 = await toBase64(input.file);
  } else {
    body.text = input.text || '';
  }
  const { data, error } = await supabase.functions.invoke('contract-ai', { body });
  if (error) {
    let msg = '';
    try { msg = (await (error as any).context?.json())?.error || ''; } catch { /* sem corpo */ }
    throw new Error(msg || 'Não foi possível ler o contrato agora.');
  }
  if (!data?.ok) throw new Error(data?.error || 'Não foi possível ler o contrato agora.');
  return { template: data.template || '', rules: data.rules || [], highlights: data.highlights || [], notes: data.notes || [] };
}
