// Topo da aba "Site e visitas": os dois links públicos do espaço, prontos para copiar, enviar e abrir.
// (O construtor completo do site, com modelos e fotos, é a Etapa K.)
import { useState } from 'react';
import { CalendarClock, CalendarDays, Check, Copy, ExternalLink, MessageCircle } from 'lucide-react';

export default function SiteLinksCard({ tenant }: { tenant: any }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!tenant?.slug) return null;
  const base = `${window.location.origin}/p/${tenant.slug}`;
  const links = [
    { key: 'site', title: 'Site de reservas', text: 'Datas livres, valores e reserva com Pix do sinal', url: `${base}/datas-eventos`, icon: CalendarDays, tone: 'var(--fc-primary)',
      share: `Veja as datas livres e reserve a sua festa no ${tenant.name || 'nosso espaço'}: ${base}/datas-eventos` },
    { key: 'visit', title: 'Agendar visita', text: 'O cliente escolhe o dia e o horário para conhecer', url: `${base}/agendar-visita`, icon: CalendarClock, tone: 'var(--fc-receivable)',
      share: `Agende sua visita ao ${tenant.name || 'nosso espaço'} por aqui: ${base}/agendar-visita` },
  ];
  const copy = async (key: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(key); setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800); } catch { /* sem área de transferência */ }
  };

  return (
    <section className="fc-tile fc-rise mb-4 space-y-3" aria-label="Links do seu site">
      <div className="flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: 'var(--fc-income)' }} />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: 'var(--fc-income)' }} />
        </span>
        <p className="text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Seu site está no ar. Mande estes links no WhatsApp, no Instagram e nos anúncios.</p>
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {links.map((l) => (
          <li key={l.key} className="min-w-0 rounded-2xl border p-3.5" style={{ borderColor: 'var(--fc-line)' }}>
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${l.tone} 12%, transparent)`, color: l.tone }}><l.icon size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{l.title}</p>
                <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{l.text}</p>
                <p className="mt-1 truncate text-[12.5px] font-semibold" style={{ color: l.tone }}>{l.url.replace(/^https?:\/\//, '')}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button type="button" onClick={() => copy(l.key, l.url)} className="fc-chip-btn !min-h-11 min-w-0 justify-center !px-2">
                {copied === l.key ? <><Check size={15} style={{ color: 'var(--fc-income)' }} /> Copiado</> : <><Copy size={15} /> Copiar</>}
              </button>
              <button type="button" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(l.share)}`, '_blank', 'noopener')} className="fc-chip-btn !min-h-11 min-w-0 justify-center !px-2" style={{ color: '#12B76A' }}>
                <MessageCircle size={15} /> Enviar
              </button>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="fc-chip-btn !min-h-11 min-w-0 justify-center !px-2"><ExternalLink size={15} /> Abrir</a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
