import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, X, MapPin } from 'lucide-react';

interface TourStep {
  title: string;
  instruction: string;
  emoji: string;
}

const TOUR_STEPS: Record<string, TourStep> = {
  clients: {
    emoji: '👤',
    title: 'Cadastrando seu primeiro cliente',
    instruction: 'Clique no botão "+ Novo Cliente" no canto superior direito para abrir o formulário e preencher os dados do cliente.',
  },
  visits: {
    emoji: '📅',
    title: 'Agendando uma visita',
    instruction: 'Clique em "+ Agendar Visita" para registrar uma visita com um cliente interessado no seu espaço.',
  },
  budgets: {
    emoji: '📋',
    title: 'Gerando um orçamento',
    instruction: 'Clique em "+ Novo Orçamento" para criar uma proposta comercial para um cliente.',
  },
  contracts: {
    emoji: '📝',
    title: 'Criando um contrato',
    instruction: 'Clique em "+ Novo Contrato" para criar e enviar um contrato digital para assinatura do cliente.',
  },
  financial: {
    emoji: '💰',
    title: 'Acompanhando o financeiro',
    instruction: 'Nesta tela você visualiza entradas, saídas e saldo em tempo real. Explore os filtros e os lançamentos.',
  },
  reports: {
    emoji: '📊',
    title: 'Visualizando relatórios',
    instruction: 'Explore os gráficos de conversão, receita e performance da sua equipe nesta tela.',
  },
  'settings-branding': {
    emoji: '🎨',
    title: 'Configurando o branding da marca',
    instruction: 'Ajuste logo, cor principal, redes sociais e contatos públicos. Essas informações aparecem nos links externos e na identidade visual do CRM.',
  },
  'settings-booking': {
    emoji: '📅',
    title: 'Personalizando o link de agendamento',
    instruction: 'Defina os dias de visita, horários disponíveis, texto do convite e cor do card que seus clientes veem no agendamento público.',
  },
  'settings-contract': {
    emoji: '📝',
    title: 'Preparando o contrato padrão',
    instruction: 'Importe o modelo de locação, revise as regras do espaço e deixe o link de assinatura pronto para os próximos contratos.',
  },
};

export function TourOverlay() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tourId = searchParams.get('tour');

  if (!tourId) return null;
  const step = TOUR_STEPS[tourId];
  if (!step) return null;

  const handleDone = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('tour');
    setSearchParams(next, { replace: true });
    window.dispatchEvent(
      new CustomEvent('festcore:tour-complete', { detail: { stepId: tourId } })
    );
  };

  const handleDismiss = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('tour');
    setSearchParams(next, { replace: true });
  };

  return (
    <div
      className="fixed bottom-6 right-6 z-50 w-80 rounded-2xl shadow-2xl"
      style={{
        background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
        border: '1px solid rgba(255,255,255,0.15)',
        animation: 'slideInUp 0.3s ease-out',
      }}
    >
      <style>{`
        @keyframes slideInUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes tourPulse {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 1; }
        }
      `}</style>

      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center text-sm"
               style={{ background: 'rgba(255,255,255,0.15)' }}>
            {step.emoji}
          </div>
          <span className="text-xs font-bold text-white/70 uppercase tracking-wider">Tour interativo</span>
        </div>
        <button
          onClick={handleDismiss}
          className="w-6 h-6 rounded-lg flex items-center justify-center transition-colors hover:bg-white/10"
          style={{ color: 'rgba(255,255,255,0.5)' }}
        >
          <X size={14} />
        </button>
      </div>

      {/* Body */}
      <div className="px-4 pb-4">
        <h3 className="text-sm font-bold text-white mb-1.5">{step.title}</h3>
        <div className="flex items-start gap-2 mb-4">
          <MapPin size={13} className="mt-0.5 flex-shrink-0" style={{ color: '#A78BFA' }} />
          <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.7)' }}>
            {step.instruction}
          </p>
        </div>

        {/* Pulsing indicator */}
        <div className="flex items-center gap-2 mb-4 p-2.5 rounded-xl"
             style={{ background: 'rgba(255,255,255,0.08)' }}>
          <div className="w-2 h-2 rounded-full flex-shrink-0"
               style={{ background: '#4ADE80', animation: 'tourPulse 1.5s ease-in-out infinite' }} />
          <span className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>
            Explore a página e clique quando terminar
          </span>
        </div>

        <button
          onClick={handleDone}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #12B76A, #059669)', color: 'white' }}
        >
          <CheckCircle2 size={15} />
          Concluído — voltar ao tutorial
        </button>
      </div>
    </div>
  );
}
