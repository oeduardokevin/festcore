import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
declare const EdgeRuntime: any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID')!;
const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET')!;

async function getValidToken(supabase: ReturnType<typeof createClient>, userId: string, settings: Record<string, unknown>): Promise<string> {
  const expiresAt = settings.token_expires_at ? new Date(settings.token_expires_at as string) : null;
  const now = new Date();
  if (!expiresAt || expiresAt.getTime() - now.getTime() < 5 * 60 * 1000) {
    if (!settings.refresh_token) throw new Error('No refresh token available');
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: settings.refresh_token as string,
        grant_type: 'refresh_token',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) throw new Error('Failed to refresh token');
    const newExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();
    await supabase.from('google_settings').update({
      access_token: tokens.access_token,
      token_expires_at: newExpiry,
    }).eq('user_id', userId);
    return tokens.access_token;
  }
  return settings.access_token as string;
}

// Default available hours: 09:00 to 20:00
const DEFAULT_AVAILABLE_HOURS = Array.from({ length: 12 }, (_, i) => i + 9);
const DEFAULT_ALLOWED_DAYS = [2, 4]; // Tuesday, Thursday

type TenantContext = {
  tenantId: string;
  slug: string;
  name: string;
  ownerUserId: string | null;
  settings: Record<string, any>;
};

function parseSettings(settings: unknown): Record<string, any> {
  if (!settings) return {};
  if (typeof settings === 'string') {
    try {
      return JSON.parse(settings);
    } catch {
      return {};
    }
  }
  return settings as Record<string, any>;
}

async function resolveTenantContext(
  supabase: ReturnType<typeof createClient>,
  tenantSlug: unknown,
): Promise<TenantContext | null> {
  if (typeof tenantSlug !== 'string' || !tenantSlug.trim()) return null;
  if (!/^[a-z0-9-]{1,120}$/i.test(tenantSlug)) return null;

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, slug, name, settings')
    .eq('slug', tenantSlug)
    .eq('is_active', true)
    .maybeSingle();

  if (!tenant) return null;

  const { data: members } = await supabase
    .from('tenant_members')
    .select('user_id, role')
    .eq('tenant_id', tenant.id)
    .eq('is_active', true);

  const owner = (members || []).find((m: any) => m.role === 'owner') || (members || [])[0] || null;

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    ownerUserId: owner?.user_id ?? null,
    settings: parseSettings((tenant as any).settings),
  };
}

async function resolveTenantContextById(
  supabase: ReturnType<typeof createClient>,
  tenantId: unknown,
): Promise<TenantContext | null> {
  if (typeof tenantId !== 'string' || !tenantId) return null;

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, slug, name, settings')
    .eq('id', tenantId)
    .maybeSingle();

  if (!tenant) return null;

  const { data: members } = await supabase
    .from('tenant_members')
    .select('user_id, role')
    .eq('tenant_id', tenant.id)
    .eq('is_active', true);

  const owner = (members || []).find((m: any) => m.role === 'owner') || (members || [])[0] || null;

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    ownerUserId: owner?.user_id ?? null,
    settings: parseSettings((tenant as any).settings),
  };
}

async function getOwnerSettings(supabase: ReturnType<typeof createClient>, tenantCtx: TenantContext | null) {
  if (tenantCtx?.ownerUserId) {
    const { data } = await supabase
      .from('google_settings')
      .select('*')
      .eq('user_id', tenantCtx.ownerUserId)
      .eq('is_connected', true)
      .maybeSingle();
    return data;
  }

  // Sem empresa identificada não usa a agenda Google de ninguém
  return null;
}

async function getScheduleSettings(supabase: ReturnType<typeof createClient>, tenantCtx: TenantContext | null) {
  const booking = tenantCtx?.settings?.booking;
  if (booking) {
    const availableHours = Array.isArray(booking.available_hours)
      ? booking.available_hours
        .map((value: unknown) => parseInt(String(value).split(':')[0], 10))
        .filter((hour: number) => Number.isFinite(hour) && hour >= 0 && hour <= 23)
      : DEFAULT_AVAILABLE_HOURS;
    const uniqueHours = Array.from(new Set(availableHours)).sort((a, b) => a - b);
    const startHour = uniqueHours[0] ?? 9;
    const endHour = uniqueHours[uniqueHours.length - 1] ?? 20;
    const blockedHours = Array.from(
      { length: endHour - startHour + 1 },
      (_, index) => index + startHour,
    ).filter(hour => !uniqueHours.includes(hour));

    return {
      allowed_days: Array.isArray(booking.allowed_days) && booking.allowed_days.length
        ? booking.allowed_days.map(Number).filter((day: number) => day >= 0 && day <= 6)
        : DEFAULT_ALLOWED_DAYS,
      start_hour: startHour,
      end_hour: endHour,
      blocked_hours: blockedHours,
    };
  }

  let query = supabase
    .from('booking_schedule_settings')
    .select('*')
    .limit(1);

  if (tenantCtx?.ownerUserId) {
    query = query.eq('user_id', tenantCtx.ownerUserId);
  }

  const { data } = await query.maybeSingle();
  if (data) {
    return {
      allowed_days: data.allowed_days || DEFAULT_ALLOWED_DAYS,
      start_hour: data.start_hour ?? 9,
      end_hour: data.end_hour ?? 20,
      blocked_hours: data.blocked_hours || [],
    };
  }
  return {
    allowed_days: DEFAULT_ALLOWED_DAYS,
    start_hour: 9,
    end_hour: 20,
    blocked_hours: [] as number[],
  };
}

function isAllowedDay(dateStr: string, allowedDays: number[]): boolean {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  return allowedDays.includes(day);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string;
    const tenantCtx = await resolveTenantContext(supabase, body.tenantSlug);

    if (body.tenantSlug && !tenantCtx) {
      return new Response(JSON.stringify({ error: 'Empresa não encontrada' }), { status: 404, headers: corsHeaders });
    }
    // Cada espaço tem o seu link; sem empresa não dá para saber de quem é a agenda
    if (!tenantCtx && action !== 'reschedule-visit') {
      return new Response(JSON.stringify({ error: 'Empresa não informada' }), { status: 400, headers: corsHeaders });
    }

    // Get busy event dates for a month range (for /datas-eventos page)
    if (action === 'get-busy-event-dates') {
      const { start_date, end_date } = body;
      if (!start_date || !end_date) {
        return new Response(JSON.stringify({ error: 'start_date and end_date required' }), { status: 400, headers: corsHeaders });
      }

      const busyDates: string[] = [];
      const settings = await getOwnerSettings(supabase, tenantCtx);
      if (settings?.is_connected) {
        try {
          const token = await getValidToken(supabase, settings.user_id, settings);
          const calendarId = settings.calendar_id || 'primary';
          const timeMin = `${start_date}T00:00:00-03:00`;
          const timeMax = `${end_date}T23:59:59-03:00`;

          const eventsRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&timeZone=America/Sao_Paulo&maxResults=250`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const eventsData = await eventsRes.json();

          for (const event of (eventsData.items || [])) {
            if (event.status === 'cancelled') continue;

            // All-day events: block the date(s)
            if (event.start?.date && !event.start?.dateTime) {
              const startStr = event.start.date; // "YYYY-MM-DD"
              const endStr = event.end?.date || startStr;
              // Google all-day events: end date is exclusive
              const startD = new Date(startStr + 'T12:00:00');
              const endD = new Date(endStr + 'T12:00:00');
              for (let d = new Date(startD); d < endD; d.setDate(d.getDate() + 1)) {
                const ds = d.toISOString().split('T')[0];
                if (!busyDates.includes(ds)) busyDates.push(ds);
              }
              continue;
            }

            // Timed events that span significant hours also block the date
            if (event.start?.dateTime) {
              const startMatch = event.start.dateTime.match(/(\d{4}-\d{2}-\d{2})T(\d{2}):/);
              const endMatch = (event.end?.dateTime || event.start.dateTime).match(/(\d{4}-\d{2}-\d{2})T(\d{2}):/);
              if (startMatch && endMatch) {
                const startHour = parseInt(startMatch[2], 10);
                const endHour = parseInt(endMatch[2], 10);
                const duration = endHour - startHour;
                // If event is 4+ hours, consider the day busy (it's likely a real event)
                if (duration >= 4) {
                  const ds = startMatch[1];
                  if (!busyDates.includes(ds)) busyDates.push(ds);
                }
              }
            }
          }
        } catch (e) {
          console.error('Error fetching Google Calendar for event dates:', e);
        }
      }

      // Contratos válidos (várias diárias inclusas; reserva vencida ou cancelada libera) + bloqueios da agenda
      const { data: busyRows } = await supabase.rpc('tenant_busy_days', { p_tenant: tenantCtx!.tenantId, p_from: start_date, p_to: end_date });
      for (const r of (busyRows || []) as { day: string }[]) {
        if (r.day && !busyDates.includes(r.day)) busyDates.push(r.day);
      }

      return new Response(JSON.stringify({ busy_dates: busyDates }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Reserva online (Etapa L): o banco trava a data, calcula o valor e cria cliente + contrato + link de assinatura
    if (action === 'reserve-event') {
      const p = (body.reservation && typeof body.reservation === 'object') ? body.reservation : {};
      const { data, error } = await supabase.rpc('reserve_event', { p_slug: tenantCtx!.slug, p });
      if (error) {
        console.error('reserve_event error:', error);
        return new Response(JSON.stringify({ ok: false, error: 'Não foi possível reservar agora. Tente de novo em instantes.' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const r = data as any;
      if (!r?.ok) {
        const status = r?.code === 'taken' ? 409 : 400;
        return new Response(JSON.stringify(r || { ok: false }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const notify = async () => {
        try {
          const dt = String(r.start).split('-').reverse().join('/');
          const brl = Number(r.total).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
          await fetch(`${SUPABASE_URL}/functions/v1/manage-push`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
            body: JSON.stringify({
              action: 'send-notification',
              title: '🎉 Nova reserva pelo site!',
              body: `${r.client_name} reservou ${dt} (${brl}). Aguardando assinatura e sinal.`,
              url: '/contracts',
              tag: `site-reservation-${r.contract_id}`,
              tenant_id: r.tenant_id,
            }),
          });
        } catch (e) { console.error('push reserva:', e); }
      };
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(notify());
      else notify().catch(() => {});
      return new Response(JSON.stringify({
        ok: true, slug: r.slug, reserved_until: r.reserved_until, hours: r.hours, total: r.total, deposit: r.deposit,
        deposit_percent: r.deposit_percent, days: r.days, extras: r.extras, start: r.start, end: r.end,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'get-available-slots') {
      const { date } = body;
      if (!date) {
        return new Response(JSON.stringify({ error: 'date required' }), { status: 400, headers: corsHeaders });
      }

      const schedule = await getScheduleSettings(supabase, tenantCtx);

      if (!isAllowedDay(date, schedule.allowed_days)) {
        return new Response(JSON.stringify({ slots: [], message: 'Este dia da semana não está disponível para visitas' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const today = new Date().toISOString().split('T')[0];
      if (date < today) {
        return new Response(JSON.stringify({ slots: [], message: 'Não é possível agendar em datas passadas' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check existing visits in DB for that date
      let visitsQuery = supabase
        .from('visits')
        .select('visit_time, status')
        .eq('visit_date', date)
        .neq('status', 'Cancelada');
      if (tenantCtx?.tenantId) visitsQuery = visitsQuery.eq('tenant_id', tenantCtx.tenantId);
      const { data: existingVisits } = await visitsQuery;

      const bookedTimes = new Set(
        (existingVisits || []).map((v: any) => {
          // visit_time is "HH:MM:SS" or "HH:MM"
          return parseInt(v.visit_time.split(':')[0], 10);
        })
      );

      // Check Google Calendar for busy times
      let googleBusyHours = new Set<number>();
      const settings = await getOwnerSettings(supabase, tenantCtx);
      if (settings?.is_connected) {
        try {
          const token = await getValidToken(supabase, settings.user_id, settings);
          const calendarId = settings.calendar_id || 'primary';
          const timeMin = `${date}T${schedule.start_hour.toString().padStart(2, '0')}:00:00-03:00`;
          const timeMax = `${date}T${(schedule.end_hour + 1).toString().padStart(2, '0')}:00:00-03:00`;
          
          const eventsRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&timeZone=America/Sao_Paulo`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const eventsData = await eventsRes.json();
          
          for (const event of (eventsData.items || [])) {
            if (event.status === 'cancelled') continue;
            
            // All-day events block nothing for hourly visits (they're contract events)
            if (event.start?.date && !event.start?.dateTime) continue;
            
            if (event.start?.dateTime) {
              // Extract hour from the dateTime string directly to avoid UTC conversion
              // Google returns format like "2026-03-10T14:00:00-03:00"
              const startMatch = event.start.dateTime.match(/T(\d{2}):/);
              const endMatch = (event.end?.dateTime || event.start.dateTime).match(/T(\d{2}):/);
              const startHour = startMatch ? parseInt(startMatch[1], 10) : 0;
              const endHour = endMatch ? parseInt(endMatch[1], 10) : startHour + 1;
              // Block all hours the event spans
              for (let h = startHour; h < Math.max(endHour, startHour + 1); h++) {
                if (h >= schedule.start_hour && h <= schedule.end_hour) googleBusyHours.add(h);
              }
            }
          }
        } catch (e) {
          console.error('Error fetching Google Calendar:', e);
        }
      }

      const AVAILABLE_HOURS = Array.from(
        { length: schedule.end_hour - schedule.start_hour + 1 },
        (_, i) => i + schedule.start_hour
      ).filter(h => !schedule.blocked_hours.includes(h));

      const slots = AVAILABLE_HOURS.map(hour => {
        const timeStr = `${hour.toString().padStart(2, '0')}:00`;
        const isBooked = bookedTimes.has(hour);
        const isGoogleBusy = googleBusyHours.has(hour);
        return {
          time: timeStr,
          available: !isBooked && !isGoogleBusy,
        };
      });

      return new Response(JSON.stringify({ slots }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'book-visit') {
      // Slug helper (no accents, lowercase, hyphenated)
      const makeSlug = (name: string) => name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');

      const { clientName, clientPhone, interestEventDate, guestCount, visitDate, visitTime, notes, eventTypeDesired,
        utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, meta_campaign_id, meta_adset_id, meta_ad_id } = body;

      // Validations
      if (!clientName || !clientPhone || !visitDate || !visitTime) {
        return new Response(JSON.stringify({ error: 'Campos obrigatórios não preenchidos' }), { status: 400, headers: corsHeaders });
      }

      const schedule = await getScheduleSettings(supabase, tenantCtx);

      if (!isAllowedDay(visitDate, schedule.allowed_days)) {
        return new Response(JSON.stringify({ error: 'Este dia da semana não está disponível para visitas' }), { status: 400, headers: corsHeaders });
      }

      const today = new Date().toISOString().split('T')[0];
      if (visitDate < today) {
        return new Response(JSON.stringify({ error: 'Não é possível agendar em datas passadas' }), { status: 400, headers: corsHeaders });
      }

      const hour = parseInt(visitTime.split(':')[0], 10);
      if (hour < schedule.start_hour || hour > schedule.end_hour) {
        return new Response(JSON.stringify({ error: 'Horário fora do permitido' }), { status: 400, headers: corsHeaders });
      }

      if (schedule.blocked_hours.includes(hour)) {
        return new Response(JSON.stringify({ error: 'Este horário está bloqueado' }), { status: 400, headers: corsHeaders });
      }

      // Double-booking check
      let existingVisitQuery = supabase
        .from('visits')
        .select('id')
        .eq('visit_date', visitDate)
        .eq('visit_time', visitTime + ':00')
        .neq('status', 'Cancelada')
        .limit(1);
      if (tenantCtx?.tenantId) existingVisitQuery = existingVisitQuery.eq('tenant_id', tenantCtx.tenantId);
      const { data: existing } = await existingVisitQuery;

      if (existing && existing.length > 0) {
        return new Response(JSON.stringify({ error: 'Este horário acabou de ficar indisponível. Por favor, escolha outro.' }), {
          status: 409, headers: corsHeaders,
        });
      }

      const settings = await getOwnerSettings(supabase, tenantCtx);
      const userId = tenantCtx?.ownerUserId;
      if (!userId) {
        return new Response(JSON.stringify({ error: 'Sistema não configurado' }), { status: 500, headers: corsHeaders });
      }
      let clientId: string | null = null;
      const normalizedPhone = clientPhone.replace(/\D/g, '');
      
      let clientQuery = supabase
        .from('clients')
        .select('id, name, phone')
        .eq('user_id', userId);
      if (tenantCtx?.tenantId) clientQuery = clientQuery.eq('tenant_id', tenantCtx.tenantId);
      const { data: existingClients } = await clientQuery;
      
      const matchingClient = (existingClients || []).find(
        (c: any) => c.phone.replace(/\D/g, '') === normalizedPhone
      );
      
      if (matchingClient) {
        clientId = matchingClient.id;
      } else {
        const { data: newClient } = await supabase
          .from('clients')
          .insert({
            user_id: userId,
            tenant_id: tenantCtx?.tenantId ?? null,
            name: clientName.trim(),
            phone: clientPhone.trim(),
            notes: notes || '',
            utm_source: utm_source || '',
            utm_medium: utm_medium || '',
            utm_campaign: utm_campaign || '',
            utm_content: utm_content || '',
            utm_term: utm_term || '',
            fbclid: fbclid || '',
            meta_campaign_id: meta_campaign_id || '',
            meta_adset_id: meta_adset_id || '',
            meta_ad_id: meta_ad_id || '',
          })
          .select()
          .single();
        if (newClient) clientId = newClient.id;
      }

      // Create visit
      const { data: visit, error: insertError } = await supabase.from('visits').insert({
        user_id: userId,
        tenant_id: tenantCtx?.tenantId ?? null,
        client_name: clientName,
        client_phone: clientPhone,
        interest_event_date: interestEventDate || null,
        guest_count: guestCount || 0,
        visit_date: visitDate,
        visit_time: visitTime + ':00',
        notes: notes || '',
        lead_source: 'Orgânico',
        status: 'Agendada',
        event_type_desired: eventTypeDesired || '',
        client_id: clientId,
        utm_source: utm_source || '',
        utm_medium: utm_medium || '',
        utm_campaign: utm_campaign || '',
        utm_content: utm_content || '',
        utm_term: utm_term || '',
        fbclid: fbclid || '',
        meta_campaign_id: meta_campaign_id || '',
        meta_adset_id: meta_adset_id || '',
        meta_ad_id: meta_ad_id || '',
      }).select().single();

      if (insertError) {
        console.error('Insert error:', insertError);
        // Check if it's a duplicate
        if (insertError.code === '23505') {
          return new Response(JSON.stringify({ error: 'Este horário acabou de ficar indisponível.' }), {
            status: 409, headers: corsHeaders,
          });
        }
        return new Response(JSON.stringify({ error: 'Erro ao agendar visita' }), { status: 500, headers: corsHeaders });
      }

      // Generate unique confirmation slug from client name
      let confirmationSlug = makeSlug(clientName) || `visita-${visit.id.slice(0, 6)}`;
      try {
        const { data: collide } = await supabase
          .from('visits')
          .select('id')
          .eq('confirmation_slug', confirmationSlug)
          .neq('id', visit.id)
          .limit(1);
        if (collide && collide.length > 0) {
          confirmationSlug = `${confirmationSlug}-${visit.id.slice(0, 6)}`;
        }
        await supabase.from('visits').update({ confirmation_slug: confirmationSlug }).eq('id', visit.id);
      } catch (e) {
        console.error('slug generation error:', e);
      }

      // Run Google Calendar sync + push notification in background (non-blocking)
      const backgroundTasks = async () => {
        // Google Calendar
        if (settings?.is_connected) {
          try {
            const token = await getValidToken(supabase, settings.user_id, settings);
            const calendarId = settings.calendar_id || 'primary';

            const startDateTime = `${visitDate}T${visitTime}:00`;
            const endDate = new Date(`${visitDate}T${visitTime}:00`);
            endDate.setHours(endDate.getHours() + 1);
            const endTime = `${endDate.getHours().toString().padStart(2, '0')}:${endDate.getMinutes().toString().padStart(2, '0')}:00`;
            const endDateTime = `${visitDate}T${endTime}`;

            const visitDesc = [
              `👤 Cliente: ${clientName}`,
              `📞 Telefone: ${clientPhone}`,
              eventTypeDesired ? `🎉 Tipo de evento: ${eventTypeDesired}` : '',
              `📅 Data de interesse: ${interestEventDate ? interestEventDate.split('-').reverse().join('/') : '—'}`,
              `👥 Quantidade de pessoas: ${guestCount || '—'}`,
              notes ? `📝 Observações: ${notes}` : '',
              `🌐 Origem: Orgânico (agendamento online)`,
              '',
              '— Criado automaticamente pelo FestCore CRM',
            ].filter(Boolean).join('\n');

            const eventBody = {
              summary: `Visita - ${clientName}`,
              description: visitDesc,
              location: tenantCtx?.name || '',
              start: { dateTime: startDateTime, timeZone: 'America/Sao_Paulo' },
              end: { dateTime: endDateTime, timeZone: 'America/Sao_Paulo' },
              colorId: '7',
              extendedProperties: { private: { visit_id: visit.id, crm: 'festcore' } },
            };

            const googleRes = await fetch(
              `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
              { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(eventBody) }
            );
            const resBody = await googleRes.json();
            let googleEventId: string | null = null;
            if (googleRes.ok && resBody.id) {
              googleEventId = resBody.id;
              await supabase.from('visits').update({ google_event_id: googleEventId }).eq('id', visit.id);
            }

            await supabase.from('google_sync_logs').insert({
              user_id: userId,
              action: 'public-booking-sync',
              status: googleRes.ok ? 'success' : 'error',
              message: googleRes.ok ? `Public booking event: ${googleEventId}` : JSON.stringify(resBody),
              google_event_id: googleEventId,
            });
          } catch (e) {
            console.error('Google Calendar sync error:', e);
          }
        }

        // Push notification
        try {
          await fetch(`${SUPABASE_URL}/functions/v1/manage-push`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
            },
            body: JSON.stringify({
              action: 'send-notification',
              title: '📅 Nova Visita Agendada!',
              body: `${clientName} agendou visita para ${visitDate.split('-').reverse().join('/')} às ${visitTime}h.`,
              url: '/visits',
              tag: `visit-booked-${visit.id}`,
              tenant_id: tenantCtx?.tenantId
            })
          });
        } catch (pushErr) {
          console.error("Error sending push notification:", pushErr);
        }
      };

      // @ts-ignore - EdgeRuntime is available in Supabase Edge Functions
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
        // @ts-ignore
        EdgeRuntime.waitUntil(backgroundTasks());
      } else {
        backgroundTasks().catch((e) => console.error('background error:', e));
      }

      return new Response(JSON.stringify({
        success: true,
        visit: {
          id: visit.id,
          clientName: visit.client_name,
          visitDate: visit.visit_date,
          visitTime: visitTime,
          confirmationSlug,
        },
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'reschedule-visit') {
      const { visitId, confirmationToken, newDate, newTime } = body;

      if (!visitId || !confirmationToken || !newDate || !newTime) {
        return new Response(JSON.stringify({ error: 'Campos obrigatórios não preenchidos' }), { status: 400, headers: corsHeaders });
      }

      // Validate visit exists and token matches
      const { data: visit, error: visitErr } = await supabase
        .from('visits')
        .select('*')
        .eq('id', visitId)
        .eq('confirmation_token', confirmationToken)
        .single();

      if (visitErr || !visit) {
        return new Response(JSON.stringify({ error: 'Visita não encontrada ou token inválido' }), { status: 404, headers: corsHeaders });
      }

      const visitTenantCtx = await resolveTenantContextById(supabase, (visit as any).tenant_id);
      const schedule = await getScheduleSettings(supabase, visitTenantCtx);

      if (!isAllowedDay(newDate, schedule.allowed_days)) {
        return new Response(JSON.stringify({ error: 'Este dia da semana não está disponível para visitas' }), { status: 400, headers: corsHeaders });
      }

      const today = new Date().toISOString().split('T')[0];
      if (newDate < today) {
        return new Response(JSON.stringify({ error: 'Não é possível agendar em datas passadas' }), { status: 400, headers: corsHeaders });
      }

      const hour = parseInt(newTime.split(':')[0], 10);
      if (hour < schedule.start_hour || hour > schedule.end_hour || schedule.blocked_hours.includes(hour)) {
        return new Response(JSON.stringify({ error: 'Horário indisponível' }), { status: 400, headers: corsHeaders });
      }

      // Double-booking check (exclude current visit)
      let rescheduleConflictQuery = supabase
        .from('visits')
        .select('id')
        .eq('visit_date', newDate)
        .eq('visit_time', newTime + ':00')
        .neq('status', 'Cancelada')
        .neq('id', visitId)
        .limit(1);
      if ((visit as any).tenant_id) rescheduleConflictQuery = rescheduleConflictQuery.eq('tenant_id', (visit as any).tenant_id);
      const { data: existing } = await rescheduleConflictQuery;

      if (existing && existing.length > 0) {
        return new Response(JSON.stringify({ error: 'Este horário acabou de ficar indisponível.' }), { status: 409, headers: corsHeaders });
      }

      // Update visit
      const { error: updateErr } = await supabase.from('visits').update({
        visit_date: newDate,
        visit_time: newTime + ':00',
        status: 'Agendada',
        confirmed_at: null,
      }).eq('id', visitId);

      if (updateErr) {
        return new Response(JSON.stringify({ error: 'Erro ao reagendar' }), { status: 500, headers: corsHeaders });
      }

      // Background: Google Calendar update + push (non-blocking)
      const rescheduleBackground = async () => {
        if (visit.google_event_id) {
          const settings = await getOwnerSettings(supabase, visitTenantCtx);
          if (settings?.is_connected) {
            try {
              const token = await getValidToken(supabase, settings.user_id, settings);
              const calendarId = settings.calendar_id || 'primary';
              const startDateTime = `${newDate}T${newTime}:00`;
              const endH = hour + 1;
              const endDateTime = `${newDate}T${endH.toString().padStart(2, '0')}:${newTime.slice(3, 5)}:00`;

              await fetch(
                `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${visit.google_event_id}`,
                {
                  method: 'PATCH',
                  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    start: { dateTime: startDateTime, timeZone: 'America/Sao_Paulo' },
                    end: { dateTime: endDateTime, timeZone: 'America/Sao_Paulo' },
                  }),
                }
              );
            } catch (e) {
              console.error('Google Calendar reschedule error:', e);
            }
          }
        }

        try {
          await fetch(`${SUPABASE_URL}/functions/v1/manage-push`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
            body: JSON.stringify({
              action: 'send-notification',
              title: '🔄 Visita Reagendada!',
              body: `${visit.client_name} reagendou para ${newDate.split('-').reverse().join('/')} às ${newTime}h.`,
              url: '/visits',
              tag: `visit-rescheduled-${visitId}`,
              tenant_id: (visit as any).tenant_id
            })
          });
        } catch {}
      };

      // @ts-ignore - EdgeRuntime is available in Supabase Edge Functions
      if (typeof EdgeRuntime !== 'undefined' && (EdgeRuntime as any).waitUntil) {
        // @ts-ignore
        (EdgeRuntime as any).waitUntil(rescheduleBackground());
      } else {
        rescheduleBackground().catch((e) => console.error('reschedule bg error:', e));
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: corsHeaders });
  } catch (err) {
    console.error('public-booking error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
