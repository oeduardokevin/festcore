// Peças da apresentação usadas na landing, nas páginas por tipo de espaço e na página de segurança.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { trackDemoClick, trackLead } from '@/lib/tracking';
import { PLATFORM, platformWhatsApp } from '@/lib/legal';
import { SEGMENTS } from './segments';
import { PoweredByFestCore } from '@/components/site/PublicShell';

export const SIGNUP = '/cadastro';
export const EASE = [0.22, 1, 0.36, 1] as const;

export function CTA({ children = 'Testar grátis por 14 dias', variant = 'primary', className = '', where, to = SIGNUP }: { children?: ReactNode; variant?: 'primary' | 'light'; className?: string; where: string; to?: string }) {
  return (
    <Link to={to} onClick={() => trackLead(where)}
          className={`group inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-7 text-[16px] font-extrabold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.98] ${className}`}
          style={variant === 'primary'
            ? { background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', color: '#FFFFFF', boxShadow: '0 16px 32px -14px rgba(91,80,240,0.75), inset 0 1px 0 rgba(255,255,255,0.2)' }
            : { background: '#FFFFFF', color: '#1E1B4B', boxShadow: '0 16px 32px -14px rgba(0,0,0,0.4)' }}>
      {children} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

/** "Agendar demonstração" pelo WhatsApp do FestCore. Some sozinho enquanto o número não estiver cadastrado. */
export function DemoButton({ dark = false, className = '', where }: { dark?: boolean; className?: string; where: string }) {
  const href = platformWhatsApp();
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => trackDemoClick(where)}
       className={`inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-bold transition-colors ${className}`}
       style={dark ? { color: '#FFFFFF', border: '1.5px solid rgba(255,255,255,0.35)' } : { color: '#344054', border: '1.5px solid #EAECF0', background: '#FFFFFF' }}>
      <MessageCircle size={18} style={{ color: dark ? '#FFFFFF' : '#16A34A' }} /> Agendar demonstração
    </a>
  );
}

export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: '#5B50F0' }}>{children}</p>;
}

/** Topo simples das páginas internas da apresentação. */
export function SimpleHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-2">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between rounded-2xl bg-white/90 px-4 shadow-[0_8px_30px_-12px_rgba(16,24,40,0.18)] backdrop-blur-md sm:px-5"
           style={{ border: '1px solid rgba(16,24,40,0.06)' }}>
        <Link to="/" className="flex items-center gap-2">
          <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
          <span className="text-[17px] font-extrabold tracking-tight">FestCore</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <Link to="/auth" className="rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-black/[0.04]" style={{ color: '#344054' }}>Entrar</Link>
          <Link to={SIGNUP} onClick={() => trackLead('topo-interno')} className="rounded-xl px-4 py-2.5 text-[14px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>Testar grátis</Link>
        </div>
      </div>
    </header>
  );
}

/** Rodapé completo: tipos de espaço, produto, empresa e legal. */
export function SiteFooter() {
  const col = (title: string, links: { to: string; label: string; ext?: boolean }[]) => (
    <div>
      <p className="text-[12px] font-extrabold uppercase tracking-[0.12em]" style={{ color: '#101828' }}>{title}</p>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.to}>{l.ext ? <a href={l.to} className="hover:underline">{l.label}</a> : <Link to={l.to} className="hover:underline">{l.label}</Link>}</li>
        ))}
      </ul>
    </div>
  );
  return (
    <footer className="px-5 pb-28 sm:pb-12" style={{ borderTop: '1px solid #EAECF0' }}>
      <div className="mx-auto max-w-6xl pt-10 text-[13.5px]" style={{ color: '#667085' }}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2">
              <img src="/brand/festcore-mark-160.png" alt="" className="h-7 w-7 object-contain" />
              <span className="text-[16px] font-extrabold" style={{ color: '#101828' }}>FestCore</span>
            </div>
            <p className="mt-3 max-w-xs leading-relaxed">Site de reservas e sistema para espaços de festas: agenda, contratos, Pix e financeiro num só lugar.</p>
          </div>
          {col('Para o seu espaço', SEGMENTS.map((s) => ({ to: `/para/${s.slug}`, label: s.name })))}
          {col('Produto', [{ to: '/#como-funciona', label: 'Como funciona', ext: true }, { to: '/planos', label: 'Planos e preços' }, { to: '/seguranca', label: 'Segurança dos dados' }, { to: '/auth', label: 'Entrar' }])}
          {col('Empresa', [{ to: `mailto:${PLATFORM.email}`, label: PLATFORM.email, ext: true }, { to: '/termos', label: 'Termos de Uso' }, { to: '/privacidade', label: 'Privacidade' }])}
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t pt-6 text-[12.5px] sm:flex-row" style={{ borderColor: '#EAECF0' }}>
          <span>© {new Date().getFullYear()} FestCore{PLATFORM.legalName ? ` · ${PLATFORM.legalName}` : ''}{PLATFORM.document ? ` · CNPJ ${PLATFORM.document}` : ''}</span>
          <PoweredByFestCore source="landing_footer" />
        </div>
      </div>
    </footer>
  );
}
