import { CheckCircle2, Users, CalendarClock, FileText, DollarSign, BarChart3, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';

interface GuideStep {
  icon: React.ElementType;
  color: string;
  bg: string;
  title: string;
  desc: string;
  tourPath: string;
  buttonLabel: string;
  tourId: string;
  featureId: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    icon: Users,
    color: '#5B50F0',
    bg: '#EEF0FD',
    title: 'Cadastre um cliente',
    desc: 'Vá em Clientes → + Novo Cliente. Preencha nome, telefone e origem do lead.',
    tourPath: '/clients?tour=clients',
    buttonLabel: 'Ir para Clientes',
    tourId: 'clients',
    featureId: 'tab_clients',
  },
  {
    icon: CalendarClock,
    color: '#12B76A',
    bg: '#ECFDF3',
    title: 'Agende uma visita',
    desc: 'Em Visitas → + Agendar Visita. Escolha o cliente, data e horário.',
    tourPath: '/visits?tour=visits',
    buttonLabel: 'Ir para Visitas',
    tourId: 'visits',
    featureId: 'tab_visits',
  },
  {
    icon: FileText,
    color: '#F79009',
    bg: '#FFFAEB',
    title: 'Gere um orçamento',
    desc: 'Em Orçamentos → + Novo Orçamento. Selecione o cliente e os itens do evento.',
    tourPath: '/budgets?tour=budgets',
    buttonLabel: 'Ir para Orçamentos',
    tourId: 'budgets',
    featureId: 'tab_budgets',
  },
  {
    icon: FileText,
    color: '#7A5AF8',
    bg: '#F4F3FF',
    title: 'Crie o contrato',
    desc: 'Em Contratos → + Novo Contrato. Vincule ao orçamento aprovado e defina as parcelas.',
    tourPath: '/contracts?tour=contracts',
    buttonLabel: 'Ir para Contratos',
    tourId: 'contracts',
    featureId: 'tab_contracts',
  },
  {
    icon: DollarSign,
    color: '#EF6820',
    bg: '#FFF6ED',
    title: 'Gerencie o financeiro',
    desc: 'Em Financeiro, acompanhe entradas, saídas e o saldo em tempo real.',
    tourPath: '/financial?tour=financial',
    buttonLabel: 'Ir para Financeiro',
    tourId: 'financial',
    featureId: 'tab_financial',
  },
  {
    icon: BarChart3,
    color: '#2E90FA',
    bg: '#EFF8FF',
    title: 'Acompanhe relatórios',
    desc: 'Em Relatórios, veja métricas de conversão, receita e performance da equipe.',
    tourPath: '/reports?tour=reports',
    buttonLabel: 'Ir para Relatórios',
    tourId: 'reports',
    featureId: 'tab_reports',
  },
];

interface Props {
  onComplete: () => void;
  onNavigateTo?: (path: string) => void;
}

export function OnboardingStepGuide({ onComplete, onNavigateTo }: Props) {
  const navigate = useNavigate();
  const { canAccess } = usePlanFeatures();
  const availableSteps = GUIDE_STEPS.filter(step => canAccess(step.featureId));

  const handleNavigate = (path: string) => {
    if (onNavigateTo) {
      onNavigateTo(path);
    } else {
      navigate(path);
    }
  };

  return (
    <div className="space-y-2.5">
      <p className="text-xs font-medium mb-3" style={{ color: '#667085' }}>
        Clique em qualquer etapa para abrir a página e explorar de verdade — o tour vai te guiar.
      </p>

      {availableSteps.map((step, i) => (
        <div
          key={i}
          className="flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer group transition-all hover:shadow-md"
          style={{ background: 'white', borderColor: '#F3F4F6' }}
          onClick={() => handleNavigate(step.tourPath)}
        >
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
            style={{ background: step.bg }}
          >
            <step.icon size={18} color={step.color} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm" style={{ color: '#0F1117' }}>
              {i + 1}. {step.title}
            </p>
            <p className="text-xs mt-0.5 truncate" style={{ color: '#667085' }}>{step.desc}</p>
          </div>
          <div
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
            style={{ background: step.bg, color: step.color }}
          >
            {step.buttonLabel} <ArrowRight size={12} />
          </div>
        </div>
      ))}

      <button
        onClick={onComplete}
        className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 mt-2"
        style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
      >
        Entendi, vamos começar! →
      </button>
    </div>
  );
}
