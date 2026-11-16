import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, X,
  Calendar, Clock, Users, Phone,
  FileText, MapPin, CheckCircle2,
  CalendarClock, Tag, PartyPopper, Ban, AlertTriangle, CalendarDays
} from 'lucide-react';
import { HolidaysSheet } from '@/components/agenda/HolidaysSheet';
import { holidayMap, holidaysFromSettings } from '@/lib/holidays';
import { BlockDateSheet, blockLabel, type DateBlock } from '@/components/agenda/BlockDateSheet';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Money, PillTabs, Tile } from '@/components/kit/finora';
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
// "18:00:00" → "18:00"; "10h às 15h" → "10h"
const shortTime = (t?: string) => (!t ? '' : /^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : t.split(/\s+(?:às|as|a|-)\s+/i)[0]);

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
  const [view, setView] = useState<'month' | 'list'>('month');
  const [blocks, setBlocks] = useState<DateBlock[]>([]);
  const [blockSheet, setBlockSheet] = useState<{ open: boolean; date?: string | null; editing?: DateBlock | null }>({ open: false });
  const [holidaysOpen, setHolidaysOpen] = useState(false);

  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const loadEvents = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);

    const startDate = new Date(year, month, 1).toISOString().split('T')[0];
    const endDate   = new Date(year, month + 1, 0).toISOString().split('T')[0];

    const [{ data: visits }, { data: contracts }, { data: blockRows }] = await Promise.all([
      supabase.from('visits')
        .select('*, clients(name, phone)')
        .eq('tenant_id', tenant.id)
        .gte('visit_date', startDate)
        .lte('visit_date', endDate),

      // Festas que tocam o mês (inclusive as de várias diárias que começam antes)
      supabase.from('contracts')
        .select('*, clients(name, phone)')
        .eq('tenant_id', tenant.id)
        .lte('event_date', endDate)
        .or(`event_date.gte.${startDate},event_date_end.gte.${startDate}`)
        .not('status', 'in', '(cancelled,expired)')
        .not('event_date', 'is', null),

      (supabase as any).from('date_blocks')
        .select('id, start_date, end_date, kind, note, block_visits')
        .eq('tenant_id', tenant.id)
        .lte('start_date', endDate)
        .gte('end_date', startDate)
        .order('start_date'),
    ]);
    setBlocks((blockRows as DateBlock[] | null) ?? []);

    const allEvents: AgendaEvent[] = [
      ...(visits ?? []).filter((v: any) => !isCancelledStatus(v.status)).map((v: any) => ({
        id: `visit-${v.id}`,
        type: 'visit' as const,
        title: v.clients?.name || v.client_name || 'Visita',
        date: v.visit_date,
        time: v.visit_time,
        clientName: v.clients?.name || v.client_name,
        clientPhone: v.clients?.phone || v.client_phone,
        status: v.status ?? 'agendado',
        notes: v.notes,
        visitId: v.id,
        clientId: v.client_id,
      })),
      // Reserva do site que venceu sem assinatura não ocupa mais o dia; várias diárias aparecem em cada dia
      ...(contracts ?? []).filter((c: any) => !(c.reserved_until && new Date(c.reserved_until) < new Date() && !['signed', 'confirmed'].includes(c.status)))
        .flatMap((c: any) => {
          const out: string[] = [];
          const end = c.event_date_end && c.event_date_end > c.event_date ? c.event_date_end : c.event_date;
          for (let d = new Date(c.event_date + 'T12:00:00'); d <= new Date(end + 'T12:00:00') && out.length < 14; d.setDate(d.getDate() + 1)) {
            const k = d.toISOString().slice(0, 10);
            if (k >= startDate && k <= endDate) out.push(k);
          }
          return out.map((k, i) => ({ c, k, i, n: out.length }));
        })
        .map(({ c, k, i, n }: any) => ({
        id: `contract-${c.id}${i ? `-${i}` : ''}`,
        type: 'contract' as const,
        title: (c.clients?.name ?? 'Evento') + (n > 1 ? ` (dia ${i + 1})` : ''),
        date: k,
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
      const d = new Date(e.date + 'T12:00:00');
      return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
    }).sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  const today = new Date();
  const isToday = (day: number) => day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
  const isPast = (day: number) => new Date(year, month, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const prevMonth = () => { setSelectedDay(null); setCurrentDate(new Date(year, month - 1, 1)); };
  const nextMonth = () => { setSelectedDay(null); setCurrentDate(new Date(year, month + 1, 1)); };

  // Dias de festa configurados no site (para mostrar o que ainda está livre)
  const eventDays: number[] = (() => {
    const raw = (tenant as any)?.settings;
    const st = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw || {};
    const d = st?.public_site?.event_days;
    return Array.isArray(d) && d.length ? d.map(Number) : [5, 6, 0];
  })();
  const settingsObj = useMemo(() => { const raw = (tenant as any)?.settings; return typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw || {}; }, [tenant]);
  const holMap = useMemo(() => holidayMap([year], holidaysFromSettings(settingsObj)), [year, settingsObj]);
  const holidaysOpen_ = settingsObj?.public_site?.holidays_open !== false;
  const contractDays = new Set(events.filter(e => e.type === 'contract').map(e => new Date(e.date + 'T12:00:00').getDate()));
  const isoOf = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const blockOf = (day: number) => { const iso = isoOf(day); return blocks.find(b => b.start_date <= iso && b.end_date >= iso) || null; };
  const holidayOf = (day: number) => holMap.get(isoOf(day)) || null;
  const isFreeDay = (day: number) => (eventDays.includes(new Date(year, month, day).getDay()) || (holidaysOpen_ && !!holidayOf(day))) && !contractDays.has(day) && !isPast(day) && !blockOf(day);
  // Conflitos: duas festas no mesmo dia, festa em dia bloqueado, duas visitas no mesmo horário
  const conflictOf = (day: number): string | null => {
    const evs = getEventsForDay(day);
    const f = evs.filter(e => e.type === 'contract');
    if (f.length >= 2) return `${f.length} festas no mesmo dia`;
    if (f.length && blockOf(day)) return 'Festa em dia bloqueado';
    const times = evs.filter(e => e.type === 'visit' && e.time).map(e => e.time!.slice(0, 5));
    const dup = times.find((t, i) => times.indexOf(t) !== i);
    if (dup) return `2 visitas às ${dup}`;
    return null;
  };
  const conflictDays = Array.from({ length: daysCount }, (_, i) => i + 1).filter(d => !!conflictOf(d));
  const openBlock = (date?: string | null, editing?: DateBlock | null) => setBlockSheet({ open: true, date, editing: editing ?? null });
  const freeDays = Array.from({ length: daysCount }, (_, i) => i + 1).filter(isFreeDay);
  const festas = events.filter((e, i, all) => e.type === 'contract' && all.findIndex(x => x.type === 'contract' && x.contractId === e.contractId) === i);
  const visitas = events.filter(e => e.type === 'visit');
  const totalFestas = festas.reduce((s, e) => s + (e.value || 0), 0);

  const dayEvents = selectedDay ? getEventsForDay(selectedDay) : [];
  const listEvents = [...events].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));

  const selectDay = (day: number) => {
    const next = selectedDay === day ? null : day;
    setSelectedDay(next);
    if (next && window.matchMedia('(max-width: 767px)').matches) {
      window.setTimeout(() => document.getElementById('agenda-dia')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  };

  const tone = (type: AgendaEvent['type']) => type === 'visit'
    ? { bg: 'color-mix(in oklab, var(--fc-receivable) 12%, transparent)', fg: 'var(--fc-receivable)', label: 'Visita' }
    : { bg: 'color-mix(in oklab, var(--fc-contract) 12%, transparent)', fg: 'var(--fc-contract)', label: 'Festa' };

  const EventRow = ({ evt, showDate }: { evt: AgendaEvent; showDate?: boolean }) => {
    const t = tone(evt.type);
    const d = new Date(evt.date + 'T12:00:00');
    return (
      <button type="button" onClick={() => setSelectedEvent(evt)}
              className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-black/[0.03] active:scale-[0.99]">
        {showDate ? (
          <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl" style={{ background: t.bg }}>
            <span className="text-[9.5px] font-extrabold uppercase" style={{ color: t.fg }}>{DAY_NAMES[d.getDay()]}</span>
            <span className="text-[17px] font-extrabold leading-none" style={{ color: 'var(--fc-text-900)' }}>{d.getDate()}</span>
          </span>
        ) : (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: t.bg, color: t.fg }}>
            {evt.type === 'visit' ? <CalendarClock size={18} /> : <PartyPopper size={18} />}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{evt.title}</span>
          <span className="flex items-center gap-1.5 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
            <span className="font-bold" style={{ color: t.fg }}>{t.label}</span>
            {evt.time && <><span aria-hidden>·</span><Clock size={11} /> {shortTime(evt.time)}</>}
            {evt.eventType && <><span aria-hidden>·</span><span className="truncate">{evt.eventType}</span></>}
          </span>
        </span>
        {evt.type === 'contract' && !!evt.value && <Money value={evt.value} className="shrink-0 text-[13.5px] font-extrabold" />}
        <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--fc-text-300)' }} />
      </button>
    );
  };

  return (
    <div className="min-w-0">
      {/* Topo */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Agenda</h1>
          <p className="text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Festas e visitas do mês, e os dias que ainda estão livres.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1 rounded-full border p-1 md:flex-none" style={{ borderColor: 'var(--fc-line)', background: 'var(--fc-surface)' }}>
            <button onClick={prevMonth} aria-label="Mês anterior" className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-black/[0.05]"><ChevronLeft size={18} /></button>
            <span className="min-w-0 flex-1 text-center text-[14.5px] font-extrabold md:min-w-[150px]" style={{ color: 'var(--fc-text-900)' }} aria-live="polite">{MONTH_NAMES[month]} {year}</span>
            <button onClick={nextMonth} aria-label="Próximo mês" className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-black/[0.05]"><ChevronRight size={18} /></button>
          </div>
          <button onClick={() => { setSelectedDay(null); setCurrentDate(new Date()); }} className="fc-chip-btn h-12" style={{ color: 'var(--fc-primary)' }}>Hoje</button>
          <button onClick={() => setHolidaysOpen(true)} className="fc-chip-btn h-12 gap-1.5" style={{ color: 'var(--fc-text-700)' }} aria-label="Feriados">
            <CalendarDays size={16} /> <span className="hidden sm:inline">Feriados</span>
          </button>
          <button onClick={() => openBlock(selectedDay ? isoOf(selectedDay) : null)} className="fc-chip-btn h-12 gap-1.5" style={{ color: 'var(--fc-text-700)' }} aria-label="Bloquear data">
            <Ban size={16} /> <span className="hidden sm:inline">Bloquear data</span>
          </button>
        </div>
      </div>

      {/* Resumo do mês */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile i={0} title="Festas no mês">
          <span className="text-[26px] font-extrabold fc-num" style={{ color: 'var(--fc-contract)' }}>{formatCompactNumber(festas.length)}</span>
        </Tile>
        <Tile i={1} title="Visitas marcadas">
          <span className="text-[26px] font-extrabold fc-num" style={{ color: 'var(--fc-receivable)' }}>{formatCompactNumber(visitas.length)}</span>
        </Tile>
        <Tile i={2} title="Dias de festa livres">
          <span className="text-[26px] font-extrabold fc-num" style={{ color: freeDays.length ? 'var(--fc-income)' : 'var(--fc-text-500)' }}>{freeDays.length}</span>
        </Tile>
        <Tile i={3} title="Valor das festas">
          <Money value={totalFestas} className="text-[22px] font-extrabold" />
        </Tile>
      </div>

      {!loading && conflictDays.length > 0 && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-[20px] border p-3"
             style={{ borderColor: 'color-mix(in oklab, var(--fc-expense) 30%, transparent)', background: 'color-mix(in oklab, var(--fc-expense) 7%, transparent)' }}>
          <AlertTriangle size={18} style={{ color: 'var(--fc-expense)' }} className="shrink-0" />
          <span className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
            {conflictDays.length === 1 ? 'Atenção: 1 conflito na agenda' : `Atenção: ${conflictDays.length} conflitos na agenda`}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {conflictDays.map(d => (
              <button key={d} type="button" onClick={() => { setView('month'); selectDay(d); }}
                      className="rounded-full px-2.5 py-1 text-[12.5px] font-bold" style={{ background: 'var(--fc-surface)', color: 'var(--fc-expense)' }}>
                {d}/{String(month + 1).padStart(2, '0')} · {conflictOf(d)}
              </button>
            ))}
          </span>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <PillTabs<'month' | 'list'> value={view} onChange={setView} options={[{ value: 'month', label: 'Calendário' }, { value: 'list', label: 'Lista do mês' }]} />
        <div className="hidden items-center gap-4 text-[12px] font-semibold sm:flex" style={{ color: 'var(--fc-text-500)' }}>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--fc-contract)' }} />Festa</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--fc-receivable)' }} />Visita</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-dashed" style={{ borderColor: 'var(--fc-income)' }} />Dia livre</span>
          <span className="flex items-center gap-1.5"><i className="fc-blocked h-2.5 w-2.5 rounded-full" />Bloqueado</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--fc-primary)' }} />Feriado</span>
        </div>
      </div>

      {view === 'list' ? (
        <section className="fc-tile fc-rise">
          {loading ? (
            <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/[0.05]" />)}</div>
          ) : listEvents.length ? (
            <div className="-mx-1">{listEvents.map(evt => <EventRow key={evt.id} evt={evt} showDate />)}</div>
          ) : (
            <div className="py-10 text-center">
              <Calendar size={28} className="mx-auto mb-2" style={{ color: 'var(--fc-text-300)' }} />
              <p className="text-[14px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>Nada marcado em {MONTH_NAMES[month].toLowerCase()}.</p>
            </div>
          )}
        </section>
      ) : (
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row">
          {/* Calendário */}
          <section className="fc-tile fc-rise min-w-0 !p-2 sm:!p-3 lg:flex-1" aria-label={`Calendário de ${MONTH_NAMES[month]}`}>
            <div className="grid grid-cols-7">
              {DAY_NAMES.map(d => (
                <div key={d} className="py-2 text-center text-[10.5px] font-bold uppercase tracking-wide" style={{ color: 'var(--fc-text-300)' }}>{d}</div>
              ))}
            </div>
            {loading ? (
              <div className="grid grid-cols-7 gap-1">{Array.from({ length: 35 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-2xl bg-black/[0.04] md:aspect-auto md:h-24" />)}</div>
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, idx) => {
                  if (!day) return <div key={`e-${idx}`} />;
                  const dayEvts = getEventsForDay(day);
                  const sel = selectedDay === day;
                  const td = isToday(day);
                  const free = isFreeDay(day);
                  const hasFesta = dayEvts.some(e => e.type === 'contract');
                  const blk = blockOf(day);
                  const hol = holidayOf(day);
                  const conflict = conflictOf(day);
                  return (
                    <button key={day} type="button" onClick={() => selectDay(day)} aria-pressed={sel}
                            aria-label={`${day} de ${MONTH_NAMES[month]}: ${dayEvts.length ? `${dayEvts.length} compromisso(s)` : blk ? `bloqueado (${blockLabel(blk.kind)})` : free ? 'dia de festa livre' : 'sem compromissos'}${hol ? `, feriado: ${hol}` : ''}${conflict ? `, conflito: ${conflict}` : ''}`}
                            title={[hol, conflict].filter(Boolean).join(' · ') || undefined}
                            className={`relative flex aspect-square min-w-0 flex-col items-stretch rounded-2xl p-1 text-left transition md:aspect-auto md:h-24 md:p-1.5 ${blk ? 'fc-blocked' : ''}`}
                            style={{
                              background: sel ? 'color-mix(in oklab, var(--fc-primary) 12%, transparent)' : hasFesta ? 'color-mix(in oklab, var(--fc-contract) 6%, transparent)' : 'transparent',
                              outline: conflict && !sel ? '2px solid var(--fc-expense)' : free && !sel ? '1.5px dashed color-mix(in oklab, var(--fc-income) 55%, transparent)' : sel ? '2px solid var(--fc-primary)' : 'none',
                              outlineOffset: '-2px',
                              opacity: isPast(day) && !dayEvts.length ? 0.45 : 1,
                            }}>
                      <span className="mx-auto grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold md:mx-0"
                            style={{ background: td ? 'var(--fc-primary)' : 'transparent', color: td ? '#fff' : hol ? 'var(--fc-primary)' : 'var(--fc-text-700)' }}>{day}</span>
                      {conflict && <AlertTriangle size={13} className="absolute right-1 top-1" style={{ color: 'var(--fc-expense)' }} aria-hidden />}
                      {hol && !conflict && <i className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full" style={{ background: 'var(--fc-primary)' }} aria-hidden />}
                      {/* celular: bolinhas · computador: nomes */}
                      <span className="mt-auto flex justify-center gap-0.5 pb-0.5 md:hidden">
                        {dayEvts.slice(0, 3).map(e => <i key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: tone(e.type).fg }} />)}
                        {blk && !dayEvts.length && <Ban size={10} style={{ color: 'var(--fc-text-500)' }} aria-hidden />}
                      </span>
                      <span className="hidden min-w-0 space-y-0.5 md:block">
                        {dayEvts.slice(0, 2).map(e => (
                          <span key={e.id} className="block truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: tone(e.type).bg, color: tone(e.type).fg }}>
                            {e.time ? `${shortTime(e.time)} ` : ''}{e.title}
                          </span>
                        ))}
                        {dayEvts.length > 2 && <span className="block px-1 text-[10.5px] font-semibold" style={{ color: 'var(--fc-text-300)' }}>+{dayEvts.length - 2}</span>}
                        {hol && <span className="block truncate px-1 text-[10.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>{hol}</span>}
                        {!dayEvts.length && free && <span className="block px-1 text-[10.5px] font-bold" style={{ color: 'var(--fc-income)' }}>livre</span>}
                        {blk && <span className="block truncate px-1 text-[10.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>{blockLabel(blk.kind)}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Dia escolhido */}
          <aside id="agenda-dia" className="w-full scroll-mt-24 lg:w-80 lg:shrink-0">
            <section className="fc-tile fc-rise lg:sticky lg:top-24" style={{ ['--i' as string]: 2 }}>
              {selectedDay ? (
                <>
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <p className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--fc-text-300)' }}>{DAY_NAMES[new Date(year, month, selectedDay).getDay()]}</p>
                      <p className="text-[18px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{selectedDay} de {MONTH_NAMES[month]}</p>
                    </div>
                    <button onClick={() => setSelectedDay(null)} aria-label="Fechar dia" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]"><X size={17} /></button>
                  </div>
                  {holidayOf(selectedDay) && (
                    <p className="mb-2 flex items-center gap-2 rounded-2xl px-3 py-2 text-[13px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-primary) 9%, transparent)', color: 'var(--fc-primary)' }}>
                      <CalendarDays size={15} /> Feriado: {holidayOf(selectedDay)}
                    </p>
                  )}
                  {conflictOf(selectedDay) && (
                    <p role="alert" className="mb-2 flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-expense) 9%, transparent)', color: 'var(--fc-expense)' }}>
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                      <span><b>Conflito:</b> {conflictOf(selectedDay)}. Confira os horários com os clientes ou remarque um deles.</span>
                    </p>
                  )}
                  {blockOf(selectedDay) && (() => { const b = blockOf(selectedDay)!; return (
                    <button type="button" onClick={() => openBlock(null, b)}
                            className="fc-blocked mb-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: 'var(--fc-surface)', color: 'var(--fc-text-700)' }}><Ban size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Bloqueado · {blockLabel(b.kind)}</span>
                        <span className="block truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                          {b.start_date === b.end_date ? 'Só este dia' : `${new Date(b.start_date + 'T12:00:00').toLocaleDateString('pt-BR')} a ${new Date(b.end_date + 'T12:00:00').toLocaleDateString('pt-BR')}`}{b.note ? ` · ${b.note}` : ''}
                        </span>
                      </span>
                      <ChevronRight size={16} style={{ color: 'var(--fc-text-300)' }} />
                    </button>
                  ); })()}
                  {dayEvents.length ? (
                    <div className="-mx-1">{dayEvents.map(evt => <EventRow key={evt.id} evt={evt} />)}</div>
                  ) : blockOf(selectedDay) ? null : (
                    <div className="py-6 text-center">
                      <p className="text-[14px] font-semibold" style={{ color: isFreeDay(selectedDay) ? 'var(--fc-income)' : 'var(--fc-text-500)' }}>
                        {isFreeDay(selectedDay) ? 'Dia de festa livre 🎈' : 'Nenhum compromisso neste dia.'}
                      </p>
                      {isFreeDay(selectedDay) && <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Ótimo para oferecer a quem está procurando data.</p>}
                    </div>
                  )}
                  {!blockOf(selectedDay) && !isPast(selectedDay) && (
                    <button type="button" onClick={() => openBlock(isoOf(selectedDay))}
                            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border text-[13.5px] font-bold"
                            style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-700)' }}>
                      <Ban size={15} /> Bloquear este dia
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Próximos do mês</p>
                  {listEvents.filter(e => new Date(e.date + 'T12:00:00') >= new Date(today.toDateString())).length ? (
                    <div className="-mx-1 mt-1">{listEvents.filter(e => new Date(e.date + 'T12:00:00') >= new Date(today.toDateString())).slice(0, 5).map(evt => <EventRow key={evt.id} evt={evt} showDate />)}</div>
                  ) : (
                    <p className="py-4 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>Toque em um dia para ver os compromissos.</p>
                  )}
                  {freeDays.length > 0 && (
                    <p className="mt-3 rounded-2xl p-3 text-[12.5px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-income) 9%, transparent)', color: 'var(--fc-income)' }}>
                      Livres para festa: {freeDays.slice(0, 8).map(d => `${d}/${String(month + 1).padStart(2, '0')}`).join(', ')}{freeDays.length > 8 ? '…' : ''}
                    </p>
                  )}
                </>
              )}
            </section>
          </aside>
        </div>
      )}

      <AnimatePresence>
        {selectedEvent && <EventDetailModal key="evt" event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
      </AnimatePresence>
      <HolidaysSheet open={holidaysOpen} onClose={() => setHolidaysOpen(false)} year={year} onSaved={loadEvents} />
      <BlockDateSheet open={blockSheet.open} initialDate={blockSheet.date} editing={blockSheet.editing}
                      onClose={() => setBlockSheet({ open: false })} onSaved={loadEvents} />
    </div>
  );
}

function EventDetailModal({ event, onClose }: { event: AgendaEvent; onClose: () => void }) {
  const isVisit = event.type === 'visit';
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const go = (path: string) => { onClose(); navigate(`/${(tenant as any)?.slug || localStorage.getItem('tenant_slug') || ''}${path}`); };
  const fg = isVisit ? 'var(--fc-receivable)' : 'var(--fc-contract)';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <motion.button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-black/45 backdrop-blur-[3px]"
                     initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-label={event.title}
                  className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] sm:rounded-[28px]"
                  style={{ background: 'var(--fc-surface)', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}
                  initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-black/10 sm:hidden" />
        <div className="flex items-start gap-3 px-6 pb-4 pt-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${fg} 13%, transparent)`, color: fg }}>
            {isVisit ? <CalendarClock size={22} /> : <PartyPopper size={22} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-extrabold uppercase tracking-wide" style={{ color: fg }}>{isVisit ? 'Visita agendada' : 'Festa contratada'}</p>
            <h3 className="text-[19px] font-extrabold leading-tight" style={{ color: 'var(--fc-text-900)' }}>{event.title}</h3>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/[0.05]"><X size={18} /></button>
        </div>

        <div className="space-y-3 px-6 pb-2">
          <div className="grid grid-cols-2 gap-3">
            <DetailItem icon={Calendar} label="Data" value={new Date(event.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })} />
            {event.time && <DetailItem icon={Clock} label="Horário" value={event.time.substring(0, 5)} />}
          </div>
          {event.clientName && <DetailItem icon={Users} label="Cliente" value={event.clientName} />}
          {event.clientPhone && <DetailItem icon={Phone} label="Telefone" value={event.clientPhone} />}
          {event.eventType && <DetailItem icon={Tag} label="Tipo de evento" value={event.eventType} />}
          {!!event.value && event.value > 0 && <DetailItem icon={FileText} label="Valor do contrato" value={<Money value={event.value} cents className="font-bold" tone="income" />} />}
          {event.notes && <DetailItem icon={FileText} label="Observações" value={event.notes} />}
        </div>

        <div className="flex gap-2 px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-4">
          {event.clientPhone && (
            <a href={`https://wa.me/55${event.clientPhone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer"
               className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white" style={{ background: '#25D366' }}>
              <Phone size={16} /> WhatsApp
            </a>
          )}
          <button onClick={() => go(isVisit ? `/visits?highlight=${event.visitId || event.id.replace('visit-', '')}` : `/contracts?highlight=${event.contractId || ''}`)}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl text-[14px] font-bold text-white" style={{ background: 'var(--fc-text-900)' }}>
            {isVisit ? 'Ver visita' : 'Ver contrato'} <ChevronRight size={16} />
          </button>
        </div>
      </motion.div>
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
