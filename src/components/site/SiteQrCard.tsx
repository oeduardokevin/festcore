// Aba "Link": o endereço curto do site (festcore.com.br/nome-do-espaco) com QR code para baixar
// e imprimir (balcão, panfleto, cartão). Os links antigos continuam funcionando.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Link2, MessageCircle, Share2 } from 'lucide-react';
import { publicBase } from '@/lib/hosts';

export default function SiteQrCard({ tenant }: { tenant: any }) {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const url = tenant?.slug ? publicBase(tenant.slug) : '';
  const short = url.replace(/^https?:\/\//, '');
  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { width: 720, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } }).then(setQr).catch(() => setQr(''));
  }, [url]);
  if (!url) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* */ } };
  const share = async () => {
    const text = `Veja as datas livres e reserve a sua festa no ${tenant?.name || 'nosso espaço'}`;
    if (navigator.share) { try { await navigator.share({ title: tenant?.name, text, url }); return; } catch { /* cancelado */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`, '_blank', 'noopener');
  };

  return (
    <section className="fc-tile fc-rise" aria-label="Endereço e QR code do site">
      <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0 space-y-3">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><Link2 size={20} /></span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Endereço do seu site</h2>
              <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Curto e fácil de falar. Coloque na bio do Instagram, no status e nos anúncios.</p>
            </div>
          </div>
          <div className="flex min-h-[52px] items-center gap-2 rounded-2xl border px-3.5" style={{ borderColor: 'color-mix(in oklab, var(--fc-primary) 30%, var(--fc-line))', background: 'color-mix(in oklab, var(--fc-primary) 5%, transparent)' }}>
            <span className="min-w-0 flex-1 truncate text-[15.5px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{short}</span>
            <button type="button" onClick={copy} className="fc-chip-btn !min-h-10 shrink-0">{copied ? <><Check size={15} style={{ color: 'var(--fc-income)' }} />Copiado</> : <><Copy size={15} />Copiar</>}</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={share} className="fc-chip-btn !min-h-11 justify-center"><Share2 size={15} /> Compartilhar</button>
            <button type="button" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Veja as datas livres: ${url}`)}`, '_blank', 'noopener')} className="fc-chip-btn !min-h-11 justify-center" style={{ color: '#12B76A' }}><MessageCircle size={15} /> WhatsApp</button>
          </div>
        </div>
        {qr && (
          <div className="flex flex-col items-center gap-2">
            <img src={qr} alt={`QR code que abre ${short}`} className="h-40 w-40 rounded-2xl border bg-white p-1" style={{ borderColor: 'var(--fc-line)' }} />
            <a href={qr} download={`qrcode-${tenant.slug}.png`} className="fc-chip-btn !min-h-10"><Download size={15} /> Baixar QR code</a>
          </div>
        )}
      </div>
    </section>
  );
}
