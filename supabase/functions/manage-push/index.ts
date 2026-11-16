import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// ─── Base64URL helpers ───
function b64UrlEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlDecode(s: string): Uint8Array {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const len = arrays.reduce((a, b) => a + b.length, 0);
  const result = new Uint8Array(len);
  let offset = 0;
  for (const arr of arrays) { result.set(arr, offset); offset += arr.length; }
  return result;
}

// ─── VAPID key management ───
async function getOrCreateVapidKeys(supabase: ReturnType<typeof createClient>) {
  const { data } = await supabase.from('push_config').select('*').eq('id', 'default').single();
  if (data) return data;

  console.log('[manage-push] Generating new VAPID keys...');
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );

  const publicKeyRaw = await crypto.subtle.exportKey("raw", keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);

  const config = {
    id: 'default',
    vapid_public_key: b64UrlEncode(publicKeyRaw),
    vapid_private_key_jwk: JSON.stringify(privateKeyJwk),
  };

  const { error } = await supabase.from('push_config').upsert(config);
  if (error) console.error('[manage-push] Error saving VAPID keys:', error);
  return config;
}

// ─── VAPID JWT ───
async function createVapidJwt(audience: string, subject: string, privateKeyJwk: JsonWebKey): Promise<string> {
  const key = await crypto.subtle.importKey(
    "jwk", privateKeyJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false, ["sign"]
  );

  const enc = (obj: unknown) => b64UrlEncode(new TextEncoder().encode(JSON.stringify(obj)));
  const header = enc({ typ: "JWT", alg: "ES256" });
  const payload = enc({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 43200,
    sub: subject,
  });

  const token = `${header}.${payload}`;
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(token)
  );

  return `${token}.${b64UrlEncode(sig)}`;
}

// ─── HKDF ───
async function hkdfDerive(ikm: ArrayBuffer, salt: ArrayBuffer | Uint8Array, info: Uint8Array, bits: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bits);
}

// ─── RFC 8291 Web Push Encryption ───
async function encryptPayload(p256dh: string, auth: string, data: string): Promise<Uint8Array> {
  const clientPubBytes = b64UrlDecode(p256dh);
  const authBytes = b64UrlDecode(auth);
  const plaintext = new TextEncoder().encode(data);

  // Generate ephemeral ECDH key pair
  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true, ["deriveBits"]
  );
  const ephPubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));

  // Import client's public key
  const clientPub = await crypto.subtle.importKey(
    "raw", clientPubBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false, []
  );

  // ECDH shared secret
  const sharedSecret = await crypto.subtle.deriveBits(
    { name: "ECDH", public: clientPub },
    ephemeral.privateKey, 256
  );

  // Derive IKM using auth secret
  const infoAuth = concatBytes(
    new TextEncoder().encode("WebPush: info\0"),
    clientPubBytes,
    ephPubRaw
  );
  const ikm = await hkdfDerive(sharedSecret, authBytes, infoAuth, 256);

  // Generate salt
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // Derive content encryption key and nonce
  const cek = await hkdfDerive(ikm, salt, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 128);
  const nonce = await hkdfDerive(ikm, salt, new TextEncoder().encode("Content-Encoding: nonce\0"), 96);

  // Pad plaintext (RFC 8188: delimiter byte 0x02)
  const padded = concatBytes(plaintext, new Uint8Array([2]));

  // AES-128-GCM encrypt
  const cekKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cekKey, padded)
  );

  // Build aes128gcm content encoding body:
  // salt (16) | record size (4) | key ID length (1) | key ID (65) | encrypted data
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);

  return concatBytes(
    salt,
    rs,
    new Uint8Array([ephPubRaw.length]),
    ephPubRaw,
    encrypted
  );
}

// ─── Send single push ───
async function sendPush(
  endpoint: string, p256dh: string, auth: string,
  payload: string, vapidConfig: { vapid_public_key: string; vapid_private_key_jwk: string }
) {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const privateKeyJwk = JSON.parse(vapidConfig.vapid_private_key_jwk);

  const jwt = await createVapidJwt(audience, "mailto:contato@festcore.com.br", privateKeyJwk);
  const body = await encryptPayload(p256dh, auth, payload);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `vapid t=${jwt}, k=${vapidConfig.vapid_public_key}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      "TTL": "86400",
      "Urgency": "high",
    },
    body,
  });

  console.log(`[manage-push] Push to ${endpoint.slice(0, 60)}... → ${res.status}`);
  return { status: res.status, ok: res.ok };
}

// ─── Main handler ───
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string;

    // ─── Get VAPID public key (public) ───
    if (action === 'get-vapid-key') {
      const config = await getOrCreateVapidKeys(supabase);
      return new Response(JSON.stringify({ publicKey: config.vapid_public_key }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── Subscribe to push (authenticated) ───
    if (action === 'subscribe' || action === 'unsubscribe' || action === 'send-test') {
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
      }
      const tenantId = typeof body.tenant_id === 'string' ? body.tenant_id : null;
      // Só pode se inscrever / testar em empresa da qual faz parte
      if (tenantId) {
        const { data: member } = await supabase.from('tenant_members').select('tenant_id')
          .eq('tenant_id', tenantId).eq('user_id', user.id).eq('is_active', true).maybeSingle();
        if (!member) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: corsHeaders });
      }

      if (action === 'unsubscribe') {
        const endpoint = body.endpoint as string | undefined;
        if (!endpoint) return new Response(JSON.stringify({ error: 'endpoint obrigatório' }), { status: 400, headers: corsHeaders });
        let q = supabase.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', endpoint);
        if (tenantId) q = q.eq('tenant_id', tenantId);
        await q;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (action === 'send-test') {
        const { data: subs } = await supabase.from('push_subscriptions').select('*')
          .eq('user_id', user.id).eq('tenant_id', tenantId);
        if (!subs || subs.length === 0) {
          return new Response(JSON.stringify({ sent: 0, error: 'Nenhum aparelho com notificações ativas' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const config = await getOrCreateVapidKeys(supabase);
        const { data: t } = await supabase.from('tenants').select('slug, name').eq('id', tenantId).maybeSingle();
        const payload = JSON.stringify({
          title: 'Notificações funcionando! 🎉',
          body: `Você vai receber aqui os avisos de ${(t as any)?.name || 'sua empresa'}: visitas, contratos e pagamentos.`,
          url: (t as any)?.slug ? `/${(t as any).slug}/dashboard` : '/',
          tag: 'fc-test',
        });
        let sent = 0;
        for (const sub of subs) {
          try {
            const r = await sendPush(sub.endpoint, sub.p256dh, sub.auth, payload, config);
            if (r.ok) sent++;
            if (r.status === 404 || r.status === 410) await supabase.from('push_subscriptions').delete().eq('id', sub.id);
          } catch (e) { console.error('[manage-push] test error', e); }
        }
        return new Response(JSON.stringify({ sent }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { subscription } = body;
      if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        return new Response(JSON.stringify({ error: 'Invalid subscription' }), { status: 400, headers: corsHeaders });
      }
      const row = {
        user_id: user.id,
        tenant_id: tenantId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        user_agent: (req.headers.get('user-agent') || '').slice(0, 300),
        last_seen_at: new Date().toISOString(),
      };
      const { error } = tenantId
        ? await supabase.from('push_subscriptions').upsert(row, { onConflict: 'endpoint,tenant_id' })
        : await supabase.from('push_subscriptions').insert(row);
      if (error) {
        console.error('[manage-push] Subscribe error:', error);
        return new Response(JSON.stringify({ error: 'Failed to save subscription' }), { status: 500, headers: corsHeaders });
      }
      // Inscrições antigas (sem empresa) do mesmo aparelho deixam de valer
      if (tenantId) await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint).is('tenant_id', null);
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── Suporte: avisa o outro lado da conversa (autenticado) ───
    if (action === 'support-notify') {
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: { user } } = await supabase.auth.getUser(token);
      if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
      const { data: msg } = await supabase.from('support_messages')
        .select('id, ticket_id, tenant_id, sender_id, sender_role, body, attachment_path, created_at').eq('id', body.message_id).maybeSingle();
      // Só quem escreveu a mensagem pode pedir o aviso, e só logo depois de enviar
      if (!msg || (msg as any).sender_id !== user.id || Date.now() - new Date((msg as any).created_at).getTime() > 120000) {
        return new Response(JSON.stringify({ sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const m = msg as any;
      const preview = (m.body || '').trim().slice(0, 140) || '📷 Imagem';
      const config = await getOrCreateVapidKeys(supabase);
      let subs: any[] = [];
      let payload = '';
      if (m.sender_role === 'tenant') {
        const { data: admins } = await supabase.from('platform_admins').select('user_id');
        const ids = (admins || []).map((a: any) => a.user_id);
        const { data: t } = await supabase.from('tenants').select('name').eq('id', m.tenant_id).maybeSingle();
        if (ids.length) subs = (await supabase.from('push_subscriptions').select('*').in('user_id', ids)).data || [];
        payload = JSON.stringify({ title: `Suporte · ${(t as any)?.name || 'Empresa'}`, body: preview, url: `/admin?tab=support&ticket=${m.ticket_id}`, tag: `support-${m.ticket_id}`, icon: '/icons/icon-192.png' });
      } else if (m.sender_role === 'admin') {
        // Resposta do suporte: avisa a equipe da empresa (mesmas regras de preferência das outras notificações)
        const r = await fetch(`${SUPABASE_URL}/functions/v1/manage-push`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'send-notification', tenant_id: m.tenant_id, title: 'Suporte FestCore respondeu', body: preview, url: `/dashboard?suporte=${m.ticket_id}`, tag: `support-${m.ticket_id}` }),
        });
        return new Response(JSON.stringify(await r.json().catch(() => ({ sent: 0 }))), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      let sent = 0;
      const seen = new Set<string>();
      for (const sub of subs) {
        if (seen.has(sub.endpoint)) continue; // mesmo aparelho inscrito em mais de uma empresa: um aviso só
        seen.add(sub.endpoint);
        try {
          const r = await sendPush(sub.endpoint, sub.p256dh, sub.auth, payload, config);
          if (r.ok) sent++;
          if (r.status === 404 || r.status === 410) await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        } catch (e) { console.error('[manage-push] support error', e); }
      }
      return new Response(JSON.stringify({ sent }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── Avisos para o administrador da plataforma (nova empresa, pagamento de assinatura) ───
    // Chamado pelo banco (gatilhos) com o segredo interno, ou por outra função com a chave do servidor.
    if (action === 'admin-notify' || action === 'admin-test') {
      let adminIds: string[] = [];
      const { data: admins } = await supabase.from('platform_admins').select('user_id');
      adminIds = (admins || []).map((a: any) => a.user_id);
      let title = String(body.title || 'FestCore').slice(0, 80);
      let text = String(body.body || '').slice(0, 200);
      let url = typeof body.url === 'string' && body.url.startsWith('/') ? body.url : '/admin';
      let tag = String(body.tag || 'admin');
      if (action === 'admin-notify') {
        const callerKey = (req.headers.get('Authorization') || '').replace('Bearer ', '');
        const { data: sec } = await supabase.from('platform_settings').select('value').eq('key', 'admin_notify_secret').maybeSingle();
        const okSecret = !!(sec as any)?.value && body.secret === (sec as any).value;
        if (!okSecret && callerKey !== SUPABASE_SERVICE_ROLE_KEY) {
          return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
        }
      } else {
        const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
        const { data: { user } } = await supabase.auth.getUser(token);
        if (!user || !adminIds.includes(user.id)) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
        adminIds = [user.id];
        title = 'Avisos do admin ligados ✅';
        text = 'Você vai receber aqui: nova empresa cadastrada, pagamento de assinatura e mensagens do suporte.';
        url = '/admin'; tag = 'admin-test';
      }
      if (!adminIds.length) return new Response(JSON.stringify({ sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: subs } = await supabase.from('push_subscriptions').select('*').in('user_id', adminIds);
      const config = await getOrCreateVapidKeys(supabase);
      const payload = JSON.stringify({ title, body: text, url, tag, icon: '/icons/icon-192.png' });
      let sent = 0;
      const seen = new Set<string>();
      for (const sub of subs || []) {
        if (seen.has(sub.endpoint)) continue; // mesmo aparelho inscrito em mais de uma empresa: um aviso só
        seen.add(sub.endpoint);
        try {
          const r = await sendPush(sub.endpoint, sub.p256dh, sub.auth, payload, config);
          if (r.ok) sent++;
          if (r.status === 404 || r.status === 410) await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        } catch (e) { console.error('[manage-push] admin error', e); }
      }
      return new Response(JSON.stringify({ sent }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── Send notification to the tenant team (internal) ───
    if (action === 'send-notification') {
      // Só o próprio servidor (outras funções) pode disparar notificações
      const callerKey = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      if (callerKey !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
      }
      const { title, body: notifBody, url: notifUrl, tag, tenant_id: bodyTenantId, user_id: bodyUserId } = body;

      // Notifica só a equipe da empresa dona do evento (nunca outras empresas)
      let tenantIds: string[] = [];
      if (bodyTenantId) {
        tenantIds = [bodyTenantId];
      } else if (bodyUserId) {
        const { data: ms } = await supabase.from('tenant_members').select('tenant_id').eq('user_id', bodyUserId).eq('is_active', true);
        tenantIds = (ms || []).map((m: any) => m.tenant_id);
      }
      if (tenantIds.length === 0) {
        console.warn('[manage-push] send-notification sem tenant_id/user_id — ignorado');
        return new Response(JSON.stringify({ sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const { data: members } = await supabase.from('tenant_members').select('user_id').in('tenant_id', tenantIds).eq('is_active', true);
      const memberIds = [...new Set((members || []).map((m: any) => m.user_id))];

      // Preferências de cada pessoa nesta empresa: desligado ou em horário de silêncio = não envia
      const { data: prefs } = memberIds.length
        ? await supabase.from('notification_preferences').select('user_id, tenant_id, enabled, quiet_start, quiet_end')
            .in('user_id', memberIds).in('tenant_id', tenantIds)
        : { data: [] as any[] };
      const nowSP = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour12: false }).slice(0, 5);
      const inQuiet = (start?: string | null, end?: string | null) => {
        if (!start || !end) return false;
        const s0 = start.slice(0, 5), e0 = end.slice(0, 5);
        return s0 <= e0 ? (nowSP >= s0 && nowSP < e0) : (nowSP >= s0 || nowSP < e0);
      };
      const blocked = new Set((prefs || [])
        .filter((p: any) => p.enabled === false || inQuiet(p.quiet_start, p.quiet_end))
        .map((p: any) => `${p.user_id}:${p.tenant_id}`));

      const config = await getOrCreateVapidKeys(supabase);
      const { data: allSubs } = memberIds.length
        ? await supabase.from('push_subscriptions').select('*').in('user_id', memberIds)
        : { data: [] as any[] };
      // Aparelho inscrito nesta empresa (ou inscrição antiga, sem empresa), respeitando as preferências
      const subscriptions = (allSubs || []).filter((sub: any) => {
        if (sub.tenant_id && !tenantIds.includes(sub.tenant_id)) return false;
        const t = sub.tenant_id || tenantIds[0];
        return !blocked.has(`${sub.user_id}:${t}`);
      });

      if (!subscriptions || subscriptions.length === 0) {
        console.log('[manage-push] No push subscriptions found');
        return new Response(JSON.stringify({ sent: 0 }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Links do CRM ficam em /<slug-do-espaco>/...; prefixa quando vier só "/visits"
      let tenantUrl: string = notifUrl || '/visits';
      if (tenantUrl.startsWith('/') && tenantIds.length === 1) {
        const { data: t } = await supabase.from('tenants').select('slug').eq('id', tenantIds[0]).maybeSingle();
        const slug = (t as any)?.slug;
        if (slug && !tenantUrl.startsWith(`/${slug}/`)) tenantUrl = `/${slug}${tenantUrl}`;
      }
      const payload = JSON.stringify({
        title: title || 'FestCore CRM',
        body: notifBody || '',
        url: tenantUrl,
        tag: tag || 'default',
        icon: '/icons/icon-192.png',
      });

      const results = [];
      for (const sub of subscriptions) {
        try {
          const result = await sendPush(sub.endpoint, sub.p256dh, sub.auth, payload, config);
          results.push({ ok: result.ok, status: result.status });

          // Clean up expired/invalid subscriptions
          if (result.status === 410 || result.status === 404) {
            await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            console.log(`[manage-push] Removed expired subscription ${sub.id}`);
          }
        } catch (e) {
          console.error('[manage-push] Push error:', e);
          results.push({ ok: false, error: String(e) });
        }
      }

      return new Response(JSON.stringify({ sent: results.length, results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400, headers: corsHeaders,
    });
  } catch (err) {
    console.error('[manage-push] Error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: corsHeaders,
    });
  }
});
