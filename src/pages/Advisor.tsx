// Consultor com IA (Etapa I). Elite e teste grátis: conversa completa.
// Essencial e Impulso: explicação com um exemplo de conversa e o caminho para o Elite.
import { lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, CalendarDays, Lock, MessageSquareText, Sparkles, Wallet } from 'lucide-react';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { useTenant } from '@/contexts/TenantContext';

const ChatPanel = lazy(() => import('@/components/advisor/ChatPanel'));

export default function Advisor() {
  const { canAccess } = usePlanFeatures();
  if (canAccess('tab_financial_ai')) {
    return (
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <ChatPanel variant="page" />
      </Suspense>
    );
  }
  return <AdvisorLocked />;
}

function AdvisorLocked() {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const slug = (tenant as any)?.slug || localStorage.getItem('tenant_slug') || '';
  const features = [
    { icon: Wallet, title: 'Seu caixa em uma pergunta', text: 'Quanto entrou, quanto saiu e quanto ainda vai entrar das festas.' },
    { icon: CalendarDays, title: 'Datas livres e ocupação', text: 'Quais fins de semana ainda estão livres e como está cada mês.' },
    { icon: BarChart3, title: 'O que dá mais dinheiro', text: 'Ticket médio por tipo de festa e de onde vêm os clientes que fecham.' },
    { icon: MessageSquareText, title: 'Conselhos práticos', text: 'Onde cortar despesas e como preencher as datas paradas.' },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-[1.4rem] text-white" style={{ background: 'var(--fc-primary)', boxShadow: '0 0 48px -8px var(--fc-primary)' }}><Sparkles size={28} /></span>
        <h1 className="mt-4 text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Consultor financeiro com IA</h1>
        <p className="mx-auto mt-1 max-w-lg text-[14.5px]" style={{ color: 'var(--fc-text-500)' }}>Pergunte do seu jeito e ele responde com os números reais do seu espaço: contratos, pagamentos, despesas, agenda e visitas.</p>
      </div>

      {/* Exemplo ilustrativo */}
      <section className="fc-tile space-y-3" aria-label="Exemplo de conversa">
        <p className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--fc-text-300)' }}>Exemplo de conversa</p>
        <div className="ml-auto w-fit max-w-[85%] rounded-[1.4rem] rounded-br-lg px-4 py-2.5 text-[15px]" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, var(--fc-surface))', color: 'var(--fc-text-900)' }}>
          Quais sábados de dezembro ainda estão livres?
        </div>
        <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Olhando a agenda dos próximos 60 dias…</p>
        <div className="space-y-2 text-[15px] leading-relaxed" style={{ color: 'var(--fc-text-700)' }}>
          <p>Em dezembro você ainda tem <b style={{ color: 'var(--fc-text-900)' }}>2 sábados livres</b>: dia 13 e dia 27. Os outros já têm festa marcada.</p>
          <p>Dica: o dia 27 costuma ser procurado para confraternização. Vale postar hoje no Instagram com o link de datas.</p>
        </div>
      </section>

      <div className="grid gap-2 sm:grid-cols-2">
        {features.map((f, i) => (
          <div key={f.title} className="fc-tile fc-rise flex gap-3" style={{ ['--i' as string]: i }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)' }}><f.icon size={20} /></span>
            <div>
              <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{f.title}</p>
              <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>{f.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="fc-tile flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: '#FFFAEB', color: '#B54708' }}><Lock size={19} /></span>
        <div className="flex-1">
          <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Disponível no plano Elite</p>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Junto com suporte prioritário e você + 10 colaboradores.</p>
        </div>
        <button type="button" onClick={() => navigate(`/${slug}/settings?tab=plan`)} className="h-12 w-full rounded-full px-6 text-[15px] font-bold text-white sm:w-auto" style={{ background: 'var(--fc-primary)' }}>Ver o plano Elite</button>
      </div>
    </div>
  );
}
