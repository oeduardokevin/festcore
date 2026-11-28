// Pix "copia e cola" (BR Code) e QR Code gerados no próprio aparelho, sem site externo.
import { useEffect, useState } from 'react';

function clean(value: string, max: number) {
  return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '').trim().toUpperCase().slice(0, max);
}
const field = (id: string, value: string) => `${id}${value.length.toString().padStart(2, '0')}${value}`;

function crc16(str: string) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) { crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1; crc &= 0xffff; }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Chave no formato que o Pix espera (telefone com +55, CPF/CNPJ só números). */
export function normalizePixKey(raw: string, type?: string) {
  const k = String(raw || '').trim();
  const digits = k.replace(/\D/g, '');
  if (type === 'telefone' || (!type && /^\+?\d[\d\s().-]{9,}$/.test(k) && digits.length >= 10 && digits.length <= 13 && !/^\d{11}$/.test(k))) {
    return digits.startsWith('55') && digits.length >= 12 ? `+${digits}` : `+55${digits}`;
  }
  if (type === 'cpf' || type === 'cnpj') return digits;
  if (type === 'email') return k.toLowerCase();
  return k;
}

export function pixPayload({ key, name, city, amount, txid }: { key: string; name: string; city: string; amount?: number | null; txid?: string }) {
  const account = field('00', 'br.gov.bcb.pix') + field('01', key.trim());
  let p = field('00', '01') + field('26', account) + field('52', '0000') + field('53', '986');
  if (amount && amount > 0) p += field('54', amount.toFixed(2));
  p += field('58', 'BR') + field('59', clean(name, 25) || 'RECEBEDOR') + field('60', clean(city, 15) || 'BRASIL');
  p += field('62', field('05', (txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'));
  p += '6304';
  return p + crc16(p);
}

/** Imagem do QR Code (data URL) gerada no navegador. */
export function useQrDataUrl(text: string | null, size = 240) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!text) { setUrl(null); return; }
    import('qrcode').then((QR) => QR.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M' }))
      .then((u) => { if (alive) setUrl(u); })
      .catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [text, size]);
  return url;
}

export const PIX_KEY_TYPES = [
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'cpf', label: 'CPF' },
  { value: 'telefone', label: 'Celular' },
  { value: 'email', label: 'E-mail' },
  { value: 'aleatoria', label: 'Chave aleatória' },
] as const;
export type PixKeyType = typeof PIX_KEY_TYPES[number]['value'];

export function guessKeyType(k: string): PixKeyType {
  const s = k.trim(); const d = s.replace(/\D/g, '');
  if (s.includes('@')) return 'email';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) return 'aleatoria';
  if (d.length === 14) return 'cnpj';
  if (d.length === 11 && !s.startsWith('+') && !/^\(?\d{2}\)?\s?9/.test(s)) return 'cpf';
  if (d.length >= 10) return 'telefone';
  return 'aleatoria';
}

export function validPixKey(k: string, type: PixKeyType) {
  const s = k.trim(); const d = s.replace(/\D/g, '');
  if (!s) return false;
  if (type === 'cnpj') return d.length === 14;
  if (type === 'cpf') return d.length === 11;
  if (type === 'telefone') return d.length >= 10 && d.length <= 13;
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  return s.length >= 20;
}
