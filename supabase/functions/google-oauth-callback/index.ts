import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state'); // contains user_id or encoded { user_id, return_to }
  const error = url.searchParams.get('error');

  const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID')!;
  const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET')!;
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const redirectUri = `${SUPABASE_URL}/functions/v1/google-oauth-callback`;

  if (error) {
    return new Response(null, {
      status: 302,
      headers: { Location: `${getAppUrl()}/settings?google=error&reason=${error}` },
    });
  }

  if (!code || !state) {
    return new Response('Missing code or state', { status: 400 });
  }

  try {
    const { userId, returnTo } = parseState(state);
    if (!userId) {
      return new Response('Invalid state', { status: 400 });
    }

    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokens = await tokenRes.json();

    if (!tokenRes.ok || !tokens.access_token) {
      console.error('Token exchange failed:', tokens);
      return new Response(null, {
        status: 302,
        headers: { Location: `${getAppUrl()}/settings?google=error&reason=token_exchange` },
      });
    }

    // Get user info from Google
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = await userInfoRes.json();

    const expiresAt = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();

    // Save tokens to database
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { error: upsertError } = await supabase
      .from('google_settings')
      .upsert({
        user_id: userId,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || null,
        token_expires_at: expiresAt,
        is_connected: true,
        connected_at: new Date().toISOString(),
        connected_email: userInfo.email || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (upsertError) {
      console.error('DB upsert error:', upsertError);
      return new Response(null, {
        status: 302,
        headers: { Location: `${getAppUrl()}/settings?google=error&reason=db` },
      });
    }

    return new Response(null, {
      status: 302,
      headers: { Location: addGoogleStatus(returnTo || `${getAppUrl()}/settings`, 'connected') },
    });
  } catch (err) {
    console.error('OAuth callback error:', err);
    return new Response(null, {
      status: 302,
      headers: { Location: `${getAppUrl()}/settings?google=error&reason=unknown` },
    });
  }
});

function getAppUrl(): string {
  return Deno.env.get('APP_URL') || Deno.env.get('SITE_URL') || Deno.env.get('PUBLIC_SITE_URL') || 'http://localhost:5173';
}

function parseState(state: string): { userId: string; returnTo: string | null } {
  try {
    const parsed = JSON.parse(atob(state));
    return {
      userId: parsed.user_id || parsed.userId || '',
      returnTo: typeof parsed.return_to === 'string' ? parsed.return_to : null,
    };
  } catch {
    return { userId: state, returnTo: null };
  }
}

function addGoogleStatus(baseUrl: string, status: string): string {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('google', status);
    return url.toString();
  } catch {
    const separator = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${separator}google=${status}`;
  }
}
