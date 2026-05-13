import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Plus, Users, CalendarClock,
  FileText, Receipt, DollarSign
} from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { toast } from 'sonner';

interface QuickAction {
  label: string;
  icon: any;
  color: string;
  bg: string;
  feature?: string;
  onClick: () => void;
}

export function QuickActionButton() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const { tenant } = useTenant();
  const isMobile = useIsMobile();
  const { canAccess } = usePlanFeatures();
  const tenantPath = (path: string) => {
    const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
    return slug ? `/${slug}${path}` : path;
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => { setOpen(false); }, [location.pathname]);

  const actions: QuickAction[] = [
    {
      label: 'Novo Cliente',
      icon: Users,
      color: '#5B50F0',
      bg: '#EEF0FD',
      feature: 'tab_clients',
      onClick: () => navigate(tenantPath('/clients?new=1')),
    },
    {
      label: 'Agendar Visita',
      icon: CalendarClock,
      color: '#2E90FA',
      bg: '#EFF8FF',
      feature: 'tab_visits',
      onClick: () => navigate(tenantPath('/visits?new=1')),
    },
    {
      label: 'Novo Contrato',
      icon: FileText,
      color: '#16A34A',
      bg: '#ECFDF3',
      feature: 'tab_contracts',
      onClick: () => navigate(tenantPath('/contracts?new=1')),
    },
    {
      label: 'Novo Orçamento',
      icon: Receipt,
      color: '#F79009',
      bg: '#FFFAEB',
      feature: 'tab_budgets',
      onClick: () => navigate(tenantPath('/budgets?new=1')),
    },
    {
      label: 'Lançamento Financeiro',
      icon: DollarSign,
      color: '#EF6820',
      bg: '#FFF6ED',
      feature: 'tab_financial',
      onClick: () => navigate(tenantPath('/financial?action=new')),
    },
  ];

  const currentSection = `/${location.pathname.split('/')[2] || 'dashboard'}`;
  const primaryByRoute: Record<string, string> = {
    '/clients': 'Novo Cliente',
    '/visits': 'Agendar Visita',
    '/contracts': 'Novo Contrato',
    '/budgets': 'Novo Orçamento',
    '/financial': 'Lançamento Financeiro',
  };
  const mobilePrimary = actions.find((action) => action.label === primaryByRoute[currentSection]);
  const visibleActions = actions.filter((action) => !action.feature || canAccess(action.feature));
  const shouldShowFab = !isMobile || !!mobilePrimary;

  if (!shouldShowFab) return null;

  const handlePrimaryClick = () => {
    if (isMobile && mobilePrimary) {
      if (mobilePrimary.feature && !canAccess(mobilePrimary.feature)) {
        toast.error('Disponível no plano superior');
        return;
      }
      mobilePrimary.onClick();
      return;
    }
    setOpen(p => !p);
  };

  return (
    <div ref={ref} className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3">
      {/* Menu de ações */}
      {open && (
        <div className="flex flex-col gap-2 mb-1">
          {visibleActions.map((action, i) => {
            const Icon = action.icon;
            return (
              <div
                key={action.label}
                className="flex items-center gap-3 cursor-pointer group"
                style={{
                  animation: `slideInRight 0.15s ease ${i * 0.04}s both`,
                }}
                onClick={() => { action.onClick(); setOpen(false); }}
              >
                {/* Label */}
                <span
                  className="px-3 py-1.5 rounded-xl text-xs font-bold shadow-md whitespace-nowrap"
                  style={{
                    background: 'white',
                    color: '#344054',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                  }}
                >
                  {action.label}
                </span>

                {/* Ícone */}
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-md transition-transform group-hover:scale-110"
                  style={{
                    background: action.bg,
                    boxShadow: `0 4px 12px ${action.color}30`,
                  }}
                >
                  <Icon size={20} color={action.color} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Botão principal */}
      <button
        onClick={handlePrimaryClick}
        className="w-14 h-14 rounded-2xl flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95"
        style={{
          position: isMobile ? 'fixed' : undefined,
          right: isMobile ? 16 : undefined,
          bottom: isMobile ? 'calc(var(--safe-bottom) + var(--mobile-bottom-h) + 16px)' : undefined,
          background: open
            ? '#344054'
            : 'linear-gradient(135deg, #5B50F0, #7A5AF8)',
          boxShadow: open
            ? '0 4px 20px rgba(52,64,84,0.35)'
            : '0 4px 20px rgba(91,80,240,0.45)',
          transition: 'all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
        title="Ações rápidas"
      >
        <div style={{
          transform: open ? 'rotate(45deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s ease',
        }}>
          <Plus size={24} strokeWidth={2.5} />
        </div>
      </button>

      {/* Overlay de fundo */}
      {open && (
        <div
          className="fixed inset-0 -z-10"
          style={{ background: 'rgba(0,0,0,0.15)', backdropFilter: 'blur(2px)' }}
          onClick={() => setOpen(false)}
        />
      )}

      <style>{`
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(20px) scale(0.9); }
          to   { opacity: 1; transform: translateX(0) scale(1); }
        }
      `}</style>
    </div>
  );
}
