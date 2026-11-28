// Suporte dentro do sistema (Etapa G): chamadas ao banco, anexos e avisos.
import { supabase } from '@/integrations/supabase/client';

const db = supabase as any;

export type SupportRole = 'tenant' | 'admin';

export interface SupportTicket {
  id: string;
  tenant_id: string;
  status: 'open' | 'closed';
  subject: string | null;
  last_message_at: string;
  last_sender: 'tenant' | 'admin' | 'system' | null;
  last_preview: string | null;
  waiting_since: string | null;
  first_response_at: string | null;
  unread_tenant: number;
  unread_admin: number;
  closed_at: string | null;
  closed_by: 'tenant' | 'admin' | null;
  created_at: string;
  tenants?: { name: string; slug: string; logo_url?: string | null; plan_status?: string; plans?: { display_name?: string } | null } | null;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  tenant_id: string;
  sender_id: string | null;
  sender_role: 'tenant' | 'admin' | 'system';
  sender_name: string | null;
  body: string;
  attachment_path: string | null;
  created_at: string;
}

export const SLA_HOURS = 24;

export async function sendSupportMessage(opts: { tenantId?: string | null; ticketId?: string | null; body: string; attachment?: string | null; asAdmin?: boolean }) {
  const { data, error } = await db.rpc('support_send', {
    p_tenant_id: opts.tenantId ?? null,
    p_body: opts.body,
    p_attachment: opts.attachment ?? null,
    p_ticket_id: opts.ticketId ?? null,
    p_as_admin: !!opts.asAdmin,
  });
  if (error) throw new Error(error.message);
  // Aviso no celular do outro lado (não trava o envio se falhar)
  supabase.functions.invoke('manage-push', { body: { action: 'support-notify', message_id: data.message_id } }).catch(() => undefined);
  return data as { ticket_id: string; message_id: string };
}

export const markSupportRead = (ticketId: string, asAdmin = false) =>
  db.rpc('support_mark_read', { p_ticket_id: ticketId, p_as_admin: asAdmin });

export async function closeSupportTicket(ticketId: string, asAdmin = false) {
  const { error } = await db.rpc('support_close', { p_ticket_id: ticketId, p_as_admin: asAdmin });
  if (error) throw new Error(error.message);
}

export async function loadMessages(ticketId: string): Promise<SupportMessage[]> {
  const { data } = await db.from('support_messages').select('*').eq('ticket_id', ticketId).order('created_at', { ascending: true }).limit(500);
  return data ?? [];
}

/** Envia uma imagem para a pasta privada da empresa e devolve o caminho. */
export async function uploadSupportImage(tenantId: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Envie só imagens (foto ou print da tela).');
  if (file.size > 8 * 1024 * 1024) throw new Error('A imagem precisa ter até 8 MB.');
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const path = `${tenantId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('support').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Não deu para enviar a imagem: ${error.message}`);
  return path;
}

const urlCache = new Map<string, { url: string; at: number }>();
/** Link temporário para ver a imagem (a pasta é privada). */
export async function supportImageUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit && Date.now() - hit.at < 50 * 60 * 1000) return hit.url;
  const { data } = await supabase.storage.from('support').createSignedUrl(path, 3600);
  if (!data?.signedUrl) return null;
  urlCache.set(path, { url: data.signedUrl, at: Date.now() });
  return data.signedUrl;
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? hm : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hm}`;
}

/** Tempo de espera e prazo de 24h (para o painel do administrador). */
export function slaInfo(waitingSince: string | null) {
  if (!waitingSince) return null;
  const ms = Date.now() - new Date(waitingSince).getTime();
  const hours = ms / 3600000;
  const left = SLA_HOURS - hours;
  const fmt = (h: number) => {
    const mins = Math.max(1, Math.round(h * 60));
    return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`;
  };
  return {
    waiting: fmt(hours),
    left: left > 0 ? fmt(left) : null,
    level: left <= 0 ? 'late' : left <= 4 ? 'soon' : 'ok',
  } as const;
}
