// API de Conversões da Meta — só para a apresentação do FestCore (festcore.com.br).
// O navegador manda o evento (depois do aceite de cookies) com o mesmo event_id do Pixel;
// a Meta junta os dois e não conta em dobro. O token fica só aqui (segredo META_CAPI_TOKEN).
// Sem o token a função responde "not_configured" e não faz nada.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const PIXEL_ID = Deno.env.get('META_PIXEL_ID') || '2086619251973167';
const ALLOWED = new Set(['PageView', 'ViewContent', 'Lead', 'CTA_TesteGratis', 'CTA_Demonstracao', 'CompleteRegistration', 'StartTrial', 'InitiateCheckout', 'Subscribe']);
const HOSTS = new Set(['festcore.com.br', 'www.festcore.com.br', 'app.festcore.com.br']);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const token = Deno.env.get('META_CAPI_TOKEN');
  if (!token) return json({ ok: false, reason: 'not_configured' });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'json' }, 400); }

  const name = String(b.event_name || '');
  const eventId = String(b.event_id || '').slice(0, 80);
  if (!ALLOWED.has(name) || !eventId) return json({ error: 'evento inválido' }, 400);

  let url = '';
  try { const u = new URL(String(b.event_source_url || '')); if (!HOSTS.has(u.hostname)) return json({ ok: false, reason: 'host' }); url = u.origin + u.pathname; } catch { return json({ error: 'url' }, 400); }

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ua = req.headers.get('user-agent') || '';
  const user_data: Record<string, unknown> = { client_user_agent: ua };
  if (ip) user_data.client_ip_address = ip;
  if (typeof b.fbp === 'string') user_data.fbp = b.fbp.slice(0, 120);
  if (typeof b.fbc === 'string') user_data.fbc = b.fbc.slice(0, 200);

  // Só dados simples de contexto (nada de pessoa): texto/número/booleano, poucos campos.
  const custom: Record<string, unknown> = {};
  if (b.custom_data && typeof b.custom_data === 'object') {
    for (const [k, v] of Object.entries(b.custom_data as Record<string, unknown>).slice(0, 10)) {
      if (['string', 'number', 'boolean'].includes(typeof v)) custom[k.slice(0, 40)] = typeof v === 'string' ? v.slice(0, 120) : v;
    }
  }

  const payload: Record<string, unknown> = {
    data: [{
      event_name: name, event_time: Math.floor(Date.now() / 1000), event_id: eventId,
      event_source_url: url, action_source: 'website', user_data, custom_data: custom,
    }],
  };
  const test = Deno.env.get('META_TEST_EVENT_CODE');
  if (test) payload.test_event_code = test;

  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const t = await r.text();
    if (!r.ok) { console.error('fc-capi', r.status, t.slice(0, 300)); return json({ ok: false, status: r.status }, 200); }
    return json({ ok: true });
  } catch (e) {
    console.error('fc-capi', String(e));
    return json({ ok: false }, 200);
  }
});
