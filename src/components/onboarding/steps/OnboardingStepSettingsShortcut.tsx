import { ArrowRight, Calendar, FileText, Palette } from 'lucide-react';

type ShortcutKind = 'branding' | 'booking' | 'contract';

const COPY: Record<ShortcutKind, {
  icon: any;
  title: string;
  description: string;
  button: string;
  color: string;
}> = {
  branding: {
    icon: Palette,
    title: 'Personalize a identidade da sua marca',
    description: 'Configure logo, cor principal, redes sociais e informações que aparecem nos links públicos.',
    button: 'Abrir Branding',
    color: '#5B50F0',
  },
  booking: {
    icon: Calendar,
    title: 'Configure o link de agendamento',
    description: 'Defina dias de visita, horários disponíveis, texto do convite e cor do card público.',
    button: 'Abrir Agendamento',
    color: '#1F4D3A',
  },
  contract: {
    icon: FileText,
    title: 'Prepare o contrato padrão do espaço',
    description: 'Importe seu contrato de locação, revise as regras do espaço e deixe o link de assinatura pronto para usar.',
    button: 'Abrir Contrato',
    color: '#5B50F0',
  },
};

export function OnboardingStepSettingsShortcut({
  kind,
  onComplete,
  onNavigate,
}: {
  kind: ShortcutKind;
  onComplete: () => void;
  onNavigate: () => void;
}) {
  const data = COPY[kind];
  const Icon = data.icon;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border p-5" style={{ borderColor: '#EAECF0', background: 'white' }}>
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
               style={{ background: `${data.color}16` }}>
            <Icon size={28} color={data.color} />
          </div>
          <div>
            <p className="font-bold" style={{ color: '#0F1117' }}>{data.title}</p>
            <p className="text-sm mt-1" style={{ color: '#667085' }}>{data.description}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl p-4" style={{ background: '#F7F8FA' }}>
        <p className="text-sm font-semibold mb-2" style={{ color: '#344054' }}>Como essa etapa funciona</p>
        <p className="text-sm leading-relaxed" style={{ color: '#667085' }}>
          Ao abrir a configuração, o wizard será fechado para você editar com calma. Quando terminar, volte ao painel e abra o onboarding novamente se quiser continuar.
        </p>
      </div>

      <div className="flex gap-3">
        <button
          onClick={onComplete}
          className="flex-1 py-2.5 rounded-xl text-sm font-medium border"
          style={{ borderColor: '#EAECF0', color: '#667085' }}
        >
          Fazer depois
        </button>
        <button
          onClick={() => {
            onComplete();
            onNavigate();
          }}
          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
          style={{ background: data.color }}
        >
          {data.button} <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
