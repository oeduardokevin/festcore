import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Loader2 } from 'lucide-react';
import { useTenantPublic } from '@/hooks/useTenantPublic';
import { tenantWhatsapp } from '@/lib/publicSite';
import { LEGAL_UPDATED_AT } from '@/lib/legal';

// Aviso de privacidade do site de reservas de cada espaço.
// O espaço é o controlador dos dados dos clientes dele; o FestCore é o operador.
export default function TenantPrivacy() {
  const { tenantSlug } = useParams<{ tenantSlug: string }>();
  const { tenant, loading, notFound } = useTenantPublic(tenantSlug);
  const color = tenant?.settings?.primary_color || '#5B50F0';
  const whatsapp = tenantWhatsapp(tenant);

  useEffect(() => {
    if (tenant) document.title = `Privacidade — ${tenant.name}`;
  }, [tenant]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-gray-400" /></div>;
  }
  if (notFound || !tenant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-bold text-gray-800">Espaço não encontrado</p>
        <Link to="/privacidade" className="text-sm font-semibold" style={{ color: '#5B50F0' }}>Ver a política de privacidade do FestCore</Link>
      </div>
    );
  }

  const address = [tenant.street && `${tenant.street}${tenant.number ? `, ${tenant.number}` : ''}`, tenant.neighborhood, tenant.city && `${tenant.city}${tenant.state ? `/${tenant.state}` : ''}`]
    .filter(Boolean).join(' · ');

  const blocks: { title: string; items: string[] }[] = [
    {
      title: 'Quem cuida dos seus dados',
      items: [
        `${tenant.name} é o responsável (controlador) pelos dados que você informa neste site e nos atendimentos.`,
        'Este site funciona na plataforma FestCore, que guarda e processa os dados em nome do espaço (operador), seguindo as instruções dele.',
      ],
    },
    {
      title: 'Quais dados podemos pedir',
      items: [
        'Nome, telefone e e-mail, para agendar visitas e responder orçamentos.',
        'CPF e endereço, somente se você fechar contrato.',
        'Dados do evento (data, tipo, número de convidados) e comprovantes de pagamento.',
      ],
    },
    {
      title: 'Para que usamos',
      items: [
        'Agendar e confirmar visitas, enviar orçamentos e tirar dúvidas.',
        'Fazer, assinar e cumprir o contrato da sua reserva, receber pagamentos e emitir recibos.',
        'Enviar avisos sobre a sua reserva e o seu evento.',
      ],
    },
    {
      title: 'Com quem compartilhamos',
      items: [
        'Com a plataforma FestCore e os provedores dela (hospedagem e banco de dados), apenas para o site funcionar.',
        'Com a empresa de pagamentos, se você pagar on-line.',
        'Não vendemos seus dados.',
      ],
    },
    {
      title: 'Por quanto tempo',
      items: ['Pelo tempo necessário para o atendimento, o contrato e o evento, e depois pelo prazo exigido por lei (por exemplo, obrigações fiscais).'],
    },
    {
      title: 'Seus direitos (LGPD)',
      items: [
        'Você pode pedir para ver, corrigir, exportar ou excluir seus dados, e saber com quem foram compartilhados.',
        'Para isso, fale diretamente com o espaço pelos contatos abaixo.',
      ],
    },
  ];

  return (
    <div className="min-h-screen" style={{ background: '#F7F8FA' }}>
      <header className="bg-white" style={{ borderBottom: '1px solid #EAECF0' }}>
        <div className="max-w-2xl mx-auto px-5 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {tenant.logo_url && <img src={tenant.logo_url} alt="" className="h-9 w-9 rounded-xl object-cover" />}
            <span className="font-bold truncate" style={{ color: '#0F1117' }}>{tenant.name}</span>
          </div>
          <button type="button" onClick={() => window.history.back()} className="flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-xl hover:bg-gray-100" style={{ color: '#475467' }}>
            <ArrowLeft size={15} /> Voltar
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-8">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full" style={{ background: `${color}14`, color }}>
          <ShieldCheck size={13} /> Privacidade
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight" style={{ color: '#0F1117' }}>Como {tenant.name} cuida dos seus dados</h1>
        <p className="mt-2 text-xs" style={{ color: '#98A2B3' }}>Atualizado em {LEGAL_UPDATED_AT}</p>

        <div className="mt-6 space-y-4">
          {blocks.map((b) => (
            <section key={b.title} className="bg-white rounded-2xl p-5" style={{ border: '1px solid #EAECF0' }}>
              <h2 className="text-[15px] font-bold" style={{ color: '#0F1117' }}>{b.title}</h2>
              <ul className="mt-2.5 space-y-2">
                {b.items.map((it, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-relaxed" style={{ color: '#475467' }}>
                    <span className="mt-[8px] h-1.5 w-1.5 rounded-full shrink-0" style={{ background: color }} />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="bg-white rounded-2xl p-5" style={{ border: '1px solid #EAECF0' }}>
            <h2 className="text-[15px] font-bold" style={{ color: '#0F1117' }}>Contato do espaço</h2>
            <div className="mt-2.5 space-y-1.5 text-sm" style={{ color: '#475467' }}>
              {tenant.email && <p>E-mail: <a href={`mailto:${tenant.email}`} className="font-semibold" style={{ color }}>{tenant.email}</a></p>}
              {whatsapp && <p>WhatsApp: <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="font-semibold" style={{ color }}>{tenant.settings?.whatsapp || tenant.phone}</a></p>}
              {address && <p>Endereço: {address}</p>}
              {!tenant.email && !whatsapp && !address && <p>Use os canais de contato informados pelo espaço.</p>}
            </div>
          </section>
        </div>

        <p className="mt-8 text-center text-xs" style={{ color: '#98A2B3' }}>
          {tenant.settings?.hide_branding ? 'Plataforma do site: FestCore' : 'Site de reservas criado com FestCore'} ·{' '}
          <Link to="/privacidade" className="hover:underline">Política de privacidade da plataforma</Link>
        </p>
      </main>
    </div>
  );
}
