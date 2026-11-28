import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText, Check } from 'lucide-react';
import { LEGAL_UPDATED_AT, LEGAL_VERSION, PLATFORM, PRIVACY, TERMS, type LegalDocument } from '@/lib/legal';

const BRAND = '#5B50F0';

export function LegalDocumentBody({ doc }: { doc: LegalDocument }) {
  return (
    <div className="space-y-8">
      {doc.sections.map((s) => (
        <section key={s.id} id={s.id} className="scroll-mt-24">
          <h2 className="text-lg font-bold tracking-tight" style={{ color: '#0F1117' }}>{s.title}</h2>
          {s.paragraphs?.map((p, i) => (
            <p key={i} className="mt-3 text-[15px] leading-relaxed" style={{ color: '#475467' }}>{p}</p>
          ))}
          {s.items && (
            <ul className="mt-3 space-y-2.5">
              {s.items.map((it, i) => (
                <li key={i} className="flex gap-2.5 text-[15px] leading-relaxed" style={{ color: '#475467' }}>
                  <span className="mt-[9px] h-1.5 w-1.5 rounded-full shrink-0" style={{ background: BRAND }} />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export default function LegalPage({ kind }: { kind: 'termos' | 'privacidade' }) {
  const doc = kind === 'termos' ? TERMS : PRIVACY;
  const other = kind === 'termos' ? PRIVACY : TERMS;
  const Icon = kind === 'termos' ? FileText : ShieldCheck;

  useEffect(() => {
    document.title = `${doc.title} — ${PLATFORM.name}`;
    window.scrollTo(0, 0);
  }, [doc.title]);

  return (
    <div className="min-h-screen" style={{ background: '#F7F8FA' }}>
      {/* Topo */}
      <header className="sticky top-0 z-20 backdrop-blur-md" style={{ background: 'rgba(255,255,255,0.85)', borderBottom: '1px solid #EAECF0' }}>
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${BRAND}, #7A5AF8)` }}>
              <img src="/images/festcore-logo-transparent.png" alt="" className="h-6 w-6 object-contain" />
            </span>
            <span className="font-extrabold tracking-tight" style={{ color: '#0F1117' }}>{PLATFORM.name}</span>
          </Link>
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = '/'))}
            className="flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-xl hover:bg-gray-100 transition-colors"
            style={{ color: '#475467' }}
          >
            <ArrowLeft size={15} /> Voltar
          </button>
        </div>
      </header>

      {/* Título */}
      <div style={{ background: `linear-gradient(180deg, ${BRAND}10, transparent)` }}>
        <div className="max-w-5xl mx-auto px-5 pt-10 pb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full" style={{ background: `${BRAND}14`, color: BRAND }}>
            <Icon size={13} /> Documento legal
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: '#0F1117' }}>{doc.title}</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed" style={{ color: '#475467' }}>{doc.summary}</p>
          <p className="mt-3 text-xs font-medium" style={{ color: '#98A2B3' }}>
            Última atualização: {LEGAL_UPDATED_AT} · versão {LEGAL_VERSION}
          </p>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {doc.highlights.map((h) => (
              <div key={h.title} className="rounded-2xl p-4 bg-white" style={{ border: '1px solid #EAECF0', boxShadow: '0 1px 2px rgba(16,24,40,0.04)' }}>
                <span className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${BRAND}14` }}>
                  <Check size={15} color={BRAND} />
                </span>
                <p className="mt-2.5 text-sm font-bold" style={{ color: '#0F1117' }}>{h.title}</p>
                <p className="mt-1 text-[13px] leading-snug" style={{ color: '#667085' }}>{h.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="max-w-5xl mx-auto px-5 pb-16 grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-8">
        <nav className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: '#98A2B3' }}>Nesta página</p>
            <ul className="space-y-1">
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="block text-[13px] leading-snug py-1.5 px-2 rounded-lg hover:bg-white transition-colors" style={{ color: '#475467' }}>
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <article className="bg-white rounded-3xl p-6 sm:p-10" style={{ border: '1px solid #EAECF0' }}>
          <LegalDocumentBody doc={doc} />

          <div className="mt-12 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderTop: '1px solid #EAECF0' }}>
            <p className="text-sm" style={{ color: '#667085' }}>
              Leia também: <Link to={`/${other.slug}`} className="font-semibold underline-offset-2 hover:underline" style={{ color: BRAND }}>{other.title}</Link>
            </p>
            <a href={`mailto:${PLATFORM.email}`} className="text-sm font-semibold" style={{ color: BRAND }}>{PLATFORM.email}</a>
          </div>
        </article>
      </div>

      <footer className="pb-10 text-center text-xs" style={{ color: '#98A2B3' }}>
        © {new Date().getFullYear()} {PLATFORM.name} ·{' '}
        <Link to="/termos" className="hover:underline">Termos de Uso</Link> ·{' '}
        <Link to="/privacidade" className="hover:underline">Privacidade</Link>
      </footer>
    </div>
  );
}
