import { memo } from "react";
import {
  CalendarDays,
  Clock,
  DollarSign,
  Eye,
  Phone,
  Users,
  X as XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { format } from "date-fns";

import { formatPhone } from "@/lib/phone";

import type { Visit } from "@/data/visitStore";

type VisitStatus =
  | "Agendada"
  | "Confirmada"
  | "Remarcada"
  | "Cancelada"
  | "Convertida em contrato";

const VISIT_STATUS_COLORS: Record<VisitStatus, string> = {
  Agendada: "bg-primary/15 text-primary border-primary/30",
  Confirmada: "bg-success/15 text-success border-success/30",
  Remarcada: "bg-warning/15 text-warning border-warning/30",
  Cancelada: "bg-danger/15 text-danger border-danger/30",
  "Convertida em contrato":
    "bg-violet-500/15 text-violet-600 border-violet-500/30",
};

const VISIT_STATUS_BG: Record<VisitStatus, string> = {
  Agendada: "border-l-primary",
  Confirmada: "border-l-success",
  Remarcada: "border-l-warning",
  Cancelada: "border-l-danger",
  "Convertida em contrato": "border-l-violet-500",
};

function formatCurrency(v: number): string {
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

type Props = {
  visit: Visit;
  onOpen: (visit: Visit) => void;
  onCancel: (visit: Visit) => void;
};

function VisitCardComponent({
  visit,
  onOpen,
  onCancel,
}: Props) {
  return (
    <div
      className={`rounded-2xl border bg-card p-4 border-l-4 shadow-sm transition-all duration-200 ${
        VISIT_STATUS_BG[visit.status as VisitStatus] || ""
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <p className="font-display font-semibold text-base truncate">
            {visit.clientName}
          </p>

          <a
            href={`tel:${visit.clientPhone.replace(/\D/g, "")}`}
            className="text-sm text-primary flex items-center gap-1.5 mt-0.5"
          >
            <Phone size={13} />
            {formatPhone(visit.clientPhone)}
          </a>
        </div>

        <Badge
          className={`text-[10px] font-semibold border rounded-full px-3 py-1 shrink-0 ${
            VISIT_STATUS_COLORS[
              visit.status as VisitStatus
            ] || ""
          }`}
        >
          {visit.status}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2">
          <CalendarDays
            size={14}
            className="text-muted-foreground shrink-0"
          />

          <span className="text-sm font-medium">
            {format(
              new Date(
                visit.visitDate + "T12:00:00"
              ),
              "dd/MM/yyyy"
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2">
          <Clock
            size={14}
            className="text-muted-foreground shrink-0"
          />

          <span className="text-sm font-medium">
            {visit.visitTime.slice(0, 5)}
          </span>
        </div>
      </div>

      {(visit.eventTypeDesired ||
        visit.guestCount > 0 ||
        visit.eventValue > 0) && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {visit.eventTypeDesired && (
            <span className="text-[11px] bg-accent text-accent-foreground rounded-lg px-2 py-1 font-medium">
              {visit.eventTypeDesired}
            </span>
          )}

          {visit.guestCount > 0 && (
            <span className="text-[11px] bg-muted text-muted-foreground rounded-lg px-2 py-1 flex items-center gap-1">
              <Users size={11} />
              {visit.guestCount} pessoas
            </span>
          )}

          {visit.eventValue > 0 && (
            <span className="text-[11px] bg-success/10 text-success rounded-lg px-2 py-1 font-semibold flex items-center gap-1">
              <DollarSign size={11} />
              {formatCurrency(visit.eventValue)}
            </span>
          )}
        </div>
      )}

      {visit.notes && (
        <p className="text-xs text-muted-foreground bg-muted/40 rounded-xl p-2.5 mb-3 line-clamp-2">
          {visit.notes}
        </p>
      )}

      {visit.status !== "Cancelada" ? (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1.5 h-12 rounded-xl"
            onClick={() => onOpen(visit)}
          >
            <Eye size={16} />
            Detalhes
          </Button>

          <Button
            size="sm"
            variant="destructive"
            className="h-12 px-3.5 rounded-xl"
            onClick={() =>
              onCancel(visit)
            }
          >
            <XIcon size={16} />
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1.5 h-12 rounded-xl"
            onClick={() => onOpen(visit)}
          >
            <Eye size={16} />
            Detalhes
          </Button>
        </div>
      )}
    </div>
  );
}

export const VisitCard = memo(
  VisitCardComponent
);