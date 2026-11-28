// Prova social da apresentação: espaços que usam a tecnologia FestCore e depoimentos.
// Regra do FestCore: só entra o que é real. Depoimento só com texto, nome e autorização do dono do espaço.
import { Quote, MapPin } from 'lucide-react';
import { Reveal, Eyebrow } from './shared';

export type Customer = { name: string; place?: string; logo?: string; url?: string };
export type Testimonial = {
  quote: string;        // texto do dono, como ele escreveu (pode ser resumido com a aprovação dele)
  highlight?: string;   // trecho do texto em destaque
  author: string;       // nome de quem falou
  role: string;         // ex.: "Dona do espaço"
  business: string;     // nome do espaço
  photo?: string;       // foto autorizada (opcional)
};

/** Espaços que já reservam com a tecnologia FestCore (o Maljj usa a versão própria, do mesmo criador). */
export const CUSTOMERS: Customer[] = [
  { name: 'Espaço Lamoniê', place: 'Ribeirão das Neves · MG', logo: '/clientes/lamonie.webp' },
  { name: 'Espaço Maljj', place: 'Festas e eventos', logo: '/clientes/maljj.webp' },
];

/** Depoimentos reais. Vazio = a seção não aparece. */
export const TESTIMONIALS: Testimonial[] = [
  {
    highlight: 'Reservas, contratos e atendimentos em um só lugar.',
    quote: 'Com o FestCore, conseguimos organizar melhor nossas reservas, contratos e atendimentos em um só lugar. É muito mais praticidade para administrar o espaço e oferecer uma experiência profissional aos nossos clientes.',
    author: 'Glauce Kelle', role: 'Responsável', business: 'Espaço Lamoniê', photo: '/clientes/lamonie.webp',
  },
  {
    highlight: 'Facilita muito a organização do nosso espaço.',
    quote: 'Ter o FestCore facilita muito a organização do nosso espaço. Conseguimos centralizar informações e tornar a gestão das reservas mais prática, economizando tempo para focar no que realmente importa: nossos clientes e eventos.',
    author: 'Jéssica', role: 'Responsável pelo espaço', business: 'Espaço Maljj', photo: '/clientes/maljj.webp',
  },
];

function Wordmark({ c }: { c: Customer }) {
  const body = (
    <span className="flex items-center gap-3 rounded-2xl bg-white px-5 py-3.5" style={{ border: '1px solid #EAECF0' }}>
      {c.logo
        ? <img src={c.logo} alt={`Logo do ${c.name}`} loading="lazy" className="h-12 w-auto max-w-[124px] rounded-xl object-contain" />
        : <span className="flex h-9 w-9 items-center justify-center rounded-xl text-[15px] font-extrabold text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #A855F7)' }}>{c.name.replace(/^Espaço\s+/i, '').charAt(0)}</span>}
      <span className="text-left">
        <span className="block text-[15.5px] font-extrabold tracking-tight" style={{ color: '#101828' }}>{c.name}</span>
        {c.place && <span className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold" style={{ color: '#667085' }}><MapPin size={12} /> {c.place}</span>}
      </span>
    </span>
  );
  return c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{body}</a> : body;
}

/** Faixa logo abaixo do topo: quem já usa. */
export function CustomerStrip({ className = '' }: { className?: string }) {
  if (!CUSTOMERS.length) return null;
  return (
    <section className={`px-5 ${className}`} aria-label="Espaços que usam a tecnologia FestCore">
      <Reveal className="mx-auto max-w-4xl text-center">
        <p className="text-[13px] font-bold" style={{ color: '#667085' }}>Espaços de festas que já reservam com a tecnologia FestCore</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {CUSTOMERS.map((c) => <Wordmark key={c.name} c={c} />)}
        </div>
      </Reveal>
    </section>
  );
}

/** Depoimentos dos donos de espaço (só aparece quando houver depoimento real). */
export function Testimonials() {
  if (!TESTIMONIALS.length) return null;
  return (
    <section id="clientes" className="scroll-mt-20 px-5 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>Quem usa</Eyebrow>
          <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">O que dizem os donos de espaço</h2>
        </Reveal>
        <div className={`mt-10 grid gap-4 ${TESTIMONIALS.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-2xl'}`}>
          {TESTIMONIALS.map((t, i) => (
            <Reveal key={t.author + t.business} delay={i * 0.06}>
              <figure className="flex h-full flex-col rounded-3xl bg-white p-6 sm:p-7" style={{ border: '1px solid #EAECF0', boxShadow: '0 18px 40px -30px rgba(49,46,129,0.35)' }}>
                <Quote size={26} style={{ color: '#5B50F0' }} />
                {t.highlight && <p className="mt-4 text-[19px] font-extrabold leading-snug tracking-tight" style={{ color: '#101828' }}>“{t.highlight}”</p>}
                <blockquote className="mt-3 flex-1 text-[15.5px] leading-relaxed" style={{ color: '#475467' }}>{t.quote}</blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  {t.photo
                    ? <img src={t.photo} alt="" loading="lazy" className="h-12 w-auto max-w-[112px] rounded-xl object-contain" />
                    : <span className="flex h-11 w-11 items-center justify-center rounded-full text-[15px] font-extrabold" style={{ background: '#F4F3FF', color: '#5B50F0' }}>{t.author.charAt(0)}</span>}
                  <span>
                    <span className="block text-[14.5px] font-extrabold" style={{ color: '#101828' }}>{t.author}</span>
                    <span className="block text-[13px]" style={{ color: '#667085' }}>{t.role} · {t.business}</span>
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
