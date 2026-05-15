import { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, X,
  Calendar, Clock, Users, Phone,
  FileText, MapPin, CheckCircle2,
  CalendarClock, Tag
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { formatCompactNumber } from '@/lib/formatCompactNumber';

interface AgendaEvent {
  id: string;
  type: 'visit' | 'contract';
  title: string;
  date: string;
  time?: string;
  clientName?: string;
  clientPhone?: string;
  status: string;
  notes?: string;
  value?: number;
  eventType?: string;
  visitId?: string;
  contractId?: string;
  clientId?: string;
}

const MONTH_NAMES = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
];

const DAY_NAMES = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

const isCancelledStatus = (status?: string | null) => {
  const normalized = String(status ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return ['cancelada', 'cancelado', 'cancelled', 'canceled'].includes(normalized);
};

export default function Agenda() {
  const { tenant } = useTenant();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState<AgendaEvent | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const loadEvents = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);

    const startDate = new Date(year, month, 1).toISOString().split('T')[0];
    const endDate   = new Date(year, month + 1, 0).toISOString().split('T')[0];

    const [{ data: visits }, { data: contracts }] = await Promise.all([
      supabase.from('visits')
        .select('*, clients(name, phone)')
        .eq('tenant_id', tenant.id)
        .gte('visit_date', startDate)
        .lte('visit_date', endDate),

      supabase.from('contracts')
        .select('*, clients(name, phone)')
        .eq('tenant_id', tenant.id)
        .gte('event_date', startDate)
        .lte('event_date', endDate)
        .not('event_date', 'is', null),
    ]);

    const allEvents: AgendaEvent[] = [
      ...(visits ?? []).filter((v: any) => !isCancelledStatus(v.status)).map((v: any) => ({
        id: `visit-${v.id}`,
        type: 'visit' as const,
        title: v.clients?.name ?? 'Visita',
        date: v.visit_date,
        time: v.visit_time,
        clientName: v.clients?.name,
        clientPhone: v.clients?.phone,
        status: v.status ?? 'agendado',
        notes: v.notes,
        visitId: v.id,
        clientId: v.client_id,
      })),
      ...(contracts ?? []).map((c: any) => ({
        id: `contract-${c.id}`,
        type: 'contract' as const,
        title: c.clients?.name ?? 'Evento',
        date: c.event_date,
        time: c.event_time,
        clientName: c.clients?.name,
        clientPhone: c.clients?.phone,
        status: c.status ?? 'active',
        notes: c.notes,
        value: parseFloat(c.total_value) || 0,
        eventType: c.event_type,
        contractId: c.id,
        clientId: c.client_id,
      })),
    ];

    setEvents(allEvents);
    setLoading(false);
  }, [tenant?.id, year, month]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const firstDay  = new Date(year, month, 1).getDay();
  const daysCount = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysCount }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const getEventsForDay = (day: number) =>
    events.filter(e => {
      const d = new Date(e.date + 'T12:00:00').getDate();
      const m = new Date(e.date + 'T12:00:00').getMonth();
      const y = new Date(e.date + 'T12:00:00').getFullYear();
      return d === day && m === month && y === year;
    });

  const today = new Date();
  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  const dayEvents = selectedDay ? getEventsForDay(selectedDay) : [];

  const statusColor = (status: string) => {
    const map: Record<string, { bg: string; text: string }> = {
      agendado:  { bg: '#EFF8FF', text: '#2E90FA' },
      realizado: { bg: '#ECFDF3', text: '#16A34A' },
      cancelado: { bg: '#FFF1F3', text: '#E11D48' },
      active:    { bg: '#EEF0FD', text: '#5B50F0' },
      signed:    { bg: '#EEF0FD', text: '#5B50F0' },
    };
    return map[status?.toLowerCase()] ?? { bg: '#F7F8FA', text: '#667085' };
  };

  return (
    <div className="min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-4 mb-5 md:flex-row md:items-center md:justify-between md:mb-6 fc-reveal">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)', letterSpacing: '-0.4px' }}>
            Agenda
          </h1>
          <p className="text-sm mt-0.5 max-w-[220px] md:max-w-none" style={{ color: 'var(--fc-text-500)' }}>
            Visitas agendadas e eventos confirmados
          </p>
        </div>
        <div className="flex items-center justify-between gap-2 md:gap-3">
          <div className="flex flex-1 items-center justify-between gap-2 md:flex-none">
            <button onClick={prevMonth}
                    className="w-9 h-9 rounded-xl flex items-center justify-center border transition-all hover:bg-gray-50"
                    style={{ borderColor: 'var(--fc-border)' }}>
              <ChevronLeft size={18} color="#667085" />
            </button>
            <span className="font-bold text-sm min-w-0 flex-1 text-center md:min-w-32" style={{ color: 'var(--fc-text-900)' }}>
              {MONTH_NAMES[month]} {year}
            </span>
            <button onClick={nextMonth}
                    className="w-9 h-9 rounded-xl flex items-center justify-center border transition-all hover:bg-gray-50"
                    style={{ borderColor: 'var(--fc-border)' }}>
              <ChevronRight size={18} color="#667085" />
            </button>
          </div>
          <button onClick={() => setCurrentDate(new Date())}
                  className="shrink-0 px-3 py-2 md:px-4 rounded-xl text-sm font-semibold border transition-all hover:bg-gray-50"
                  style={{ borderColor: 'var(--fc-border)', color: '#5B50F0' }}>
            Hoje
          </button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4 md:flex-row md:gap-5">
        {/* Calendário */}
        <div className="w-full min-w-0 rounded-2xl border overflow-hidden md:flex-1"
             style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>

          {/* Header dos dias */}
          <div className="grid grid-cols-7 border-b" style={{ borderColor: '#F3F4F6' }}>
            {DAY_NAMES.map(d => (
              <div key={d} className="py-2.5 text-center text-[10px] font-bold uppercase tracking-wide md:py-3 md:text-xs"
                   style={{ color: 'var(--fc-text-300)' }}>
                {d}
              </div>
            ))}
          </div>

          {/* Células do calendário */}
          {loading ? (
            <div className="py-20 flex items-center justify-center">
              <div className="w-7 h-7 border-2 border-t-transparent rounded-full animate-spin"
                   style={{ borderColor: '#5B50F0', borderTopColor: 'transparent' }} />
            </div>
          ) : (
            <div className="grid grid-cols-7">
              {cells.map((day, idx) => {
                if (!day) return (
                  <div key={`empty-${idx}`} className="min-h-[58px] border-b border-r md:min-h-24"
                       style={{ borderColor: '#F7F8FA', background: '#FAFAFA' }} />
                );

                const dayEvts = getEventsForDay(day);
                const isSelected = selectedDay === day;
                const isTodayDay = isToday(day);

                return (
                  <div
                    key={day}
                    onClick={() => setSelectedDay(isSelected ? null : day)}
                    className="min-h-[58px] min-w-0 border-b border-r p-1 cursor-pointer transition-all md:min-h-24 md:p-2"
                    style={{
                      borderColor: '#F3F4F6',
                      background: isSelected ? '#EEF0FD' : isTodayDay ? '#F0F4FF' : 'white',
                    }}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className="w-6 h-6 md:w-7 md:h-7 flex items-center justify-center rounded-full text-xs md:text-sm font-bold"
                        style={{
                          background: isTodayDay ? '#5B50F0' : 'transparent',
                          color: isTodayDay ? 'white' : isSelected ? '#5B50F0' : '#344054',
                        }}
                      >
                        {day}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      {dayEvts.slice(0, 2).map(evt => (
                        <div
                          key={evt.id}
                          onClick={e => { e.stopPropagation(); setSelectedEvent(evt); }}
                          className="h-1.5 w-1.5 rounded-full text-[0px] cursor-pointer transition-all hover:opacity-80 md:h-auto md:w-auto md:px-1.5 md:py-0.5 md:rounded-md md:text-xs md:font-semibold md:truncate"
                          style={{
                            background: evt.type === 'visit' ? '#EFF8FF' : '#EEF0FD',
                            color: evt.type === 'visit' ? '#2E90FA' : '#5B50F0',
                          }}
                        >
                          {evt.time ? `${evt.time.substring(0,5)} ` : ''}{evt.title}
                        </div>
                      ))}
                      {dayEvts.length > 2 && (
                        <div className="text-[9px] md:text-xs font-medium px-1"
                             style={{ color: 'var(--fc-text-300)' }}>
                          +{dayEvts.length - 2} mais
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Painel lateral */}
        <div className="w-full flex-shrink-0 md:w-72">
          {/* Legenda */}
          <div className="rounded-2xl border p-4 mb-4"
               style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
            <p className="text-xs font-bold uppercase tracking-widest mb-3"
               style={{ color: 'var(--fc-text-300)' }}>Legenda</p>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ background: '#2E90FA' }} />
                <span className="text-xs font-medium" style={{ color: 'var(--fc-text-500)' }}>Visita agendada</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ background: '#5B50F0' }} />
                <span className="text-xs font-medium" style={{ color: 'var(--fc-text-500)' }}>Evento / Contrato</span>
              </div>
            </div>
          </div>

          {/* Eventos do dia */}
          {selectedDay ? (
            <div className="rounded-2xl border overflow-hidden"
                 style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
              <div className="px-4 py-3 border-b flex items-center justify-between"
                   style={{ borderColor: '#F3F4F6' }}>
                <p className="font-bold text-sm" style={{ color: 'var(--fc-text-900)' }}>
                  {selectedDay} de {MONTH_NAMES[month]}
                </p>
                <button onClick={() => setSelectedDay(null)}>
                  <X size={15} color="#98A2B3" />
                </button>
              </div>

              {dayEvents.length === 0 ? (
                <div className="py-8 text-center px-4">
                  <Calendar size={24} color="#E5E7EB" className="mx-auto mb-2" />
                  <p className="text-xs" style={{ color: 'var(--fc-text-300)' }}>
                    Nenhum evento neste dia
                  </p>
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: '#F3F4F6' }}>
                  {dayEvents.map(evt => {
                    const sc = statusColor(evt.status);
                    return (
                      <div key={evt.id}
                           onClick={() => setSelectedEvent(evt)}
                           className="px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
                               style={{
                                 background: evt.type === 'visit' ? '#EFF8FF' : '#EEF0FD',
                               }}>
                            {evt.type === 'visit'
                              ? <CalendarClock size={15} color="#2E90FA" />
                              : <Calendar size={15} color="#5B50F0" />
                            }
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold truncate" style={{ color: 'var(--fc-text-900)' }}>
                              {evt.title}
                            </p>
                            {evt.time && (
                              <p className="text-xs flex items-center gap-1 mt-0.5"
                                 style={{ color: 'var(--fc-text-300)' }}>
                                <Clock size={11} /> {evt.time.substring(0,5)}
                              </p>
                            )}
                            <span className="inline-flex mt-1 px-2 py-0.5 rounded-full text-xs font-semibold"
                                  style={{ background: sc.bg, color: sc.text }}>
                              {evt.type === 'visit' ? 'Visita' : 'Evento'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border p-6 text-center"
                 style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
              <CalendarClock size={28} color="#E5E7EB" className="mx-auto mb-3" />
              <p className="text-sm font-semibold mb-1" style={{ color: 'var(--fc-text-700)' }}>
                Selecione um dia
              </p>
              <p className="text-xs" style={{ color: 'var(--fc-text-300)' }}>
                Clique em qualquer data para ver os eventos
              </p>
            </div>
          )}

          {/* Resumo do mês */}
          <div className="rounded-2xl border p-4 mt-4"
               style={{ background: 'var(--fc-surface)', borderColor: 'var(--fc-border)' }}>
            <p className="text-xs font-bold uppercase tracking-widest mb-3"
               style={{ color: 'var(--fc-text-300)' }}>Resumo do mês</p>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs" style={{ color: 'var(--fc-text-500)' }}>Visitas agendadas</span>
                <span className="text-sm font-bold" style={{ color: '#2E90FA' }}>
                  {formatCompactNumber(events.filter(e => e.type === 'visit').length)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs" style={{ color: 'var(--fc-text-500)' }}>Eventos / Contratos</span>
                <span className="text-sm font-bold" style={{ color: '#5B50F0' }}>
                  {formatCompactNumber(events.filter(e => e.type === 'contract').length)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs" style={{ color: 'var(--fc-text-500)' }}>Total de dias com eventos</span>
                <span className="text-sm font-bold" style={{ color: 'var(--fc-text-900)' }}>
                  {formatCompactNumber(new Set(events.map(e => new Date(e.date + 'T12:00:00').getDate())).size)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de detalhes do evento */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  );
}

function EventDetailModal({ event, onClose }: { event: AgendaEvent; onClose: () => void }) {
  const isVisit = event.type === 'visit';
  const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
         style={{ background: 'rgba(15,17,23,0.55)', backdropFilter: 'blur(6px)' }}>
      <div
        className="w-full max-w-md rounded-3xl overflow-hidden"
        style={{
          background: 'var(--fc-surface)',
          boxShadow: '0 25px 60px rgba(0,0,0,0.2)',
        }}
      >

        {/* Header colorido */}
        <div className="px-6 pt-6 pb-5"
             style={{ background: isVisit ? '#EFF8FF' : '#EEF0FD' }}>
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
                   style={{ background: isVisit ? '#DBEAFE' : '#C7D2FE' }}>
                {isVisit
                  ? <CalendarClock size={24} color="#2E90FA" />
                  : <Calendar size={24} color="#5B50F0" />
                }
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-0.5"
                   style={{ color: isVisit ? '#2E90FA' : '#5B50F0' }}>
                  {isVisit ? 'Visita Agendada' : 'Evento Contratado'}
                </p>
                <h3 className="text-lg font-extrabold" style={{ color: 'var(--fc-text-900)' }}>
                  {event.title}
                </h3>
              </div>
            </div>
            <button onClick={onClose}
                    className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/50 transition-colors">
              <X size={18} color="#667085" />
            </button>
          </div>
        </div>

        {/* Detalhes */}
        <div className="px-6 py-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <DetailItem icon={Calendar} label="Data"
              value={new Date(event.date + 'T12:00:00').toLocaleDateString('pt-BR', {
                weekday: 'long', day: '2-digit', month: 'long'
              })} />
            {event.time && (
              <DetailItem icon={Clock} label="Horário"
                value={event.time.substring(0, 5)} />
            )}
          </div>

          {event.clientName && (
            <DetailItem icon={Users} label="Cliente" value={event.clientName} />
          )}

          {event.clientPhone && (
            <DetailItem icon={Phone} label="Telefone"
              value={
                <a href={`https://wa.me/55${event.clientPhone.replace(/\D/g,'')}`}
                   target="_blank" rel="noopener noreferrer"
                   className="hover:underline"
                   style={{ color: '#25D366' }}>
                  {event.clientPhone}
                </a>
              }
            />
          )}

          {event.eventType && (
            <DetailItem icon={Tag} label="Tipo de evento" value={event.eventType} />
          )}

          {event.value && event.value > 0 && (
            <DetailItem icon={FileText} label="Valor do contrato"
              value={<span style={{ color: '#16A34A', fontWeight: 700 }}>{fmt(event.value)}</span>} />
          )}

          {event.notes && (
            <DetailItem icon={FileText} label="Observações" value={event.notes} />
          )}

          {/* Status */}
          <div className="pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
                  style={{
                    background: event.status === 'realizado' || event.status === 'active' ? '#ECFDF3'
                              : event.status === 'agendado' ? '#EFF8FF' : '#FFF1F3',
                    color: event.status === 'realizado' || event.status === 'active' ? '#16A34A'
                         : event.status === 'agendado' ? '#2E90FA' : '#E11D48',
                  }}>
              <CheckCircle2 size={12} />
              {event.status === 'active' ? 'Contrato ativo'
               : event.status === 'signed' ? 'Assinado'
               : event.status}
            </span>
          </div>
        </div>

        {/* Footer com ações */}
        <div className="px-6 pb-6 flex gap-3">
          {event.clientPhone && (
            <a href={`https://wa.me/55${event.clientPhone.replace(/\D/g,'')}`}
               target="_blank" rel="noopener noreferrer"
               className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white"
               style={{ background: '#25D366' }}>
              <Phone size={15} /> WhatsApp
            </a>
          )}
          <button onClick={onClose}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold border"
                  style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-500)' }}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailItem({
  icon: Icon, label, value,
}: {
  icon: any;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
           style={{ background: '#F7F8FA' }}>
        <Icon size={15} color="#667085" />
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide mb-0.5"
           style={{ color: 'var(--fc-text-300)' }}>{label}</p>
        <div className="text-sm font-medium" style={{ color: 'var(--fc-text-700)' }}>{value}</div>
      </div>
    </div>
  );
}
