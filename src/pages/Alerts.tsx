import { useAlerts, type AlertItem, type AlertCategory, type AlertSeverity } from "@/hooks/useAlerts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  TriangleAlert, FileText, Wallet, Calendar, Eye, MessageCircle,
  RefreshCw, CheckCircle2, Clock, CalendarClock, Receipt,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";

const CATEGORY_META: Record<AlertCategory, {
  label: string;
  icon: React.ReactNode;
  description: string;
}> = {
  awaiting_signature: {
    label: "Aguardando Assinatura",
    icon: <FileText size={15} />,
    description: "Contratos pendentes de assinatura",
  },
  sinal_pendente: {
    label: "Sinal Pendente",
    icon: <Wallet size={15} />,
    description: "Contratos com sinal não pago",
  },
  despesa_vencida: {
    label: "Despesas Vencidas",
    icon: <TriangleAlert size={15} />,
    description: "Contas em atraso",
  },
  despesa_proxima: {
    label: "Vencendo em Breve",
    icon: <Clock size={15} />,
    description: "Despesas nos próximos 7 dias",
  },
  evento_proximo: {
    label: "Eventos Próximos",
    icon: <Calendar size={15} />,
    description: "Eventos confirmados nos próximos 7 dias",
  },
  visita_amanha: {
    label: "Visitas Amanhã",
    icon: <CalendarClock size={15} />,
    description: "Visitas agendadas para amanhã",
  },
  orcamento_parado: {
    label: "Orçamentos Sem Resposta",
    icon: <Receipt size={15} />,
    description: "Orçamentos enviados há mais de 7 dias",
  },
};

const SEVERITY_STYLES: Record<AlertSeverity, {
  card: string;
  badge: string;
  dot: string;
}> = {
  danger: {
    card: "border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20",
    badge: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
    dot: "bg-red-500",
  },
  warning: {
    card: "border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20",
    badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    dot: "bg-amber-500",
  },
  info: {
    card: "border-blue-200 bg-blue-50/50 dark:border-blue-900/50 dark:bg-blue-950/20",
    badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    dot: "bg-blue-500",
  },
};

function AlertCard({ alert }: { alert: AlertItem }) {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const slug = tenant?.slug || localStorage.getItem("tenant_slug") || "";
  const styles = SEVERITY_STYLES[alert.severity];

  const go = (url: string) => {
    if (url.startsWith("http")) {
      window.open(url, "_blank");
    } else {
      navigate(`/${slug}${url}`);
    }
  };

  return (
    <div className={`rounded-xl border p-4 flex gap-3 ${styles.card}`}>
      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${styles.dot}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{alert.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{alert.subtitle}</p>
          </div>
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${styles.badge}`}>
            {alert.meta}
          </span>
        </div>
        <div className="flex gap-2 mt-3 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3"
            onClick={() => go(alert.actionUrl)}
          >
            <Eye size={12} className="mr-1" />
            Abrir
          </Button>
          {alert.whatsappUrl && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 border-green-300 text-green-700 hover:bg-green-50 dark:text-green-400 dark:border-green-800"
              onClick={() => go(alert.whatsappUrl!)}
            >
              <MessageCircle size={12} className="mr-1" />
              WhatsApp
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

const CATEGORY_ORDER: AlertCategory[] = [
  "despesa_vencida",
  "sinal_pendente",
  "awaiting_signature",
  "despesa_proxima",
  "evento_proximo",
  "visita_amanha",
  "orcamento_parado",
];

export default function Alerts() {
  const { alerts, loading, totalCount, refresh } = useAlerts();

  const byCategory = CATEGORY_ORDER.reduce<Record<AlertCategory, AlertItem[]>>(
    (acc, cat) => {
      acc[cat] = alerts.filter(a => a.category === cat);
      return acc;
    },
    {} as Record<AlertCategory, AlertItem[]>
  );

  const dangerCount = alerts.filter(a => a.severity === "danger").length;
  const warningCount = alerts.filter(a => a.severity === "warning").length;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
            <TriangleAlert className="h-6 w-6 text-amber-500" />
            Central de Alertas
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Pendências e ações prioritárias do seu espaço.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw size={14} className={`mr-1.5 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {/* Summary pills */}
      {!loading && totalCount > 0 && (
        <div className="flex gap-2 flex-wrap">
          {dangerCount > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
              <TriangleAlert size={12} />
              {dangerCount} crítico{dangerCount !== 1 ? "s" : ""}
            </span>
          )}
          {warningCount > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              <Clock size={12} />
              {warningCount} atenção
            </span>
          )}
          <span className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-muted text-muted-foreground">
            {totalCount} alerta{totalCount !== 1 ? "s" : ""} no total
          </span>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <RefreshCw size={20} className="animate-spin mr-2" />
          Carregando alertas...
        </div>
      )}

      {/* Empty state */}
      {!loading && totalCount === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CheckCircle2 size={48} className="text-green-500 mb-4" />
          <p className="text-lg font-semibold">Tudo em ordem!</p>
          <p className="text-sm text-muted-foreground mt-1">
            Nenhuma pendência encontrada. Bom trabalho!
          </p>
        </div>
      )}

      {/* Sections */}
      {!loading && CATEGORY_ORDER.map(cat => {
        const items = byCategory[cat];
        if (!items || items.length === 0) return null;
        const meta = CATEGORY_META[cat];
        return (
          <section key={cat}>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-muted-foreground">{meta.icon}</span>
              <h2 className="text-sm font-semibold">{meta.label}</h2>
              <Badge variant="secondary" className="text-[11px] h-5 px-1.5">
                {items.length}
              </Badge>
              <p className="text-xs text-muted-foreground hidden sm:block">· {meta.description}</p>
            </div>
            <div className="space-y-2">
              {items.map(alert => (
                <AlertCard key={alert.id} alert={alert} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
