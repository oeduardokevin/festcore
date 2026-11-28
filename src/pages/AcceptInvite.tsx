// Página do convite da equipe: /convite/:token
// Quem recebe cria a senha (ou entra na conta que já tem) e cai direto no painel do espaço.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, Lock, Mail, MailCheck, User, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AuthField, PasswordField, PrimaryButton } from '@/components/auth/AuthFields';

type Info = { tenant_name: string; logo_url: string | null; email: string; role: string; status: 'pending' | 'accepted' | 'canceled' | 'expired'; invited_by: string | null };
type View = 'loading' | 'invalid' | 'ready' | 'confirm-email';

function rpcMessage(e: any) {
  const m = String(e?.message || '');
  if (/invalid login credentials/i.test(m)) return 'Senha incorreta. Confira e tente de novo.';
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail primeiro: abra o link que enviamos para a sua caixa de entrada.';
  if (/rate limit/i.test(m) || e?.status === 429) return 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';
  if (/password/i.test(m) && /6/.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/failed to fetch|network/i.test(m)) return 'Sem conexão com a internet. Verifique e tente de novo.';
  return m.replace(/^.*?ERROR:\s*/, '') || 'Não foi possível concluir. Tente de novo.';
}

export default function AcceptInvite() {
  const { token = '' } = useParams();
  const [view, setView] = useState<View>('loading');
  const [info, setInfo] = useState<Info | null>(null);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [mode, setMode] = useState<'new' | 'login'>('new');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Convite para a equipe · FestCore';
    (async () => {
      const [{ data }, { data: s }] = await Promise.all([
        (supabase as any).rpc('team_invite_info', { p_token: token }),
        supabase.auth.getSession(),
      ]);
      setSessionEmail(s.session?.user?.email?.toLowerCase() ?? null);
      if (!data) { setView('invalid'); return; }
      setInfo(data as Info);
      setView(data.status === 'pending' || data.status === 'accepted' ? 'ready' : 'invalid');
    })();
  }, [token]);

  const accept = async () => {
    const { data: slug, error: err } = await (supabase as any).rpc('team_invite_accept', { p_token: token });
    if (err || !slug) throw err || new Error('Não foi possível entrar na equipe.');
    localStorage.setItem('tenant_slug', slug);
    window.location.href = `/${slug}/dashboard`;
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(rpcMessage(e)); setBusy(false); }
  };

  const signUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) { setError('Digite o seu nome.'); return; }
    if (password.length < 6) { setError('A senha precisa ter pelo menos 6 caracteres.'); return; }
    run(async () => {
      const { data, error: err } = await supabase.auth.signUp({
        email: info!.email, password,
        options: { data: { full_name: name.trim(), pending_invite: token }, emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (err) throw err;
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setMode('login'); setBusy(false);
        setError('Esse e-mail já tem conta no FestCore. Digite a sua senha para entrar na equipe.');
        return;
      }
      if (!data.session) { setView('confirm-email'); setBusy(false); return; }
      await accept();
    });
  };

  const signIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) { setError('Digite a sua senha.'); return; }
    run(async () => {
      const { error: err } = await supabase.auth.signInWithPassword({ email: info!.email, password });
      if (err) throw err;
      await accept();
    });
  };

  const switchAccount = async () => {
    await supabase.auth.signOut();
    setSessionEmail(null);
    setError('');
  };

  const roleText = info?.role === 'admin' ? 'como administrador' : 'na equipe';
  const loggedAsInvitee = !!sessionEmail && sessionEmail === info?.email.toLowerCase();

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F7F7FC]">
      <header className="flex items-center px-5 pt-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2">
          <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
          <span className="text-[17px] font-extrabold tracking-tight" style={{ color: '#101828' }}>FestCore</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-[420px]">
          {view === 'loading' && (
            <div className="flex flex-col items-center gap-3 py-16" role="status">
              <Loader2 size={28} className="animate-spin" style={{ color: '#5B50F0' }} />
              <p className="text-[14px]" style={{ color: '#667085' }}>Abrindo o convite...</p>
            </div>
          )}

          {view === 'invalid' && (
            <div className="rounded-[28px] bg-white p-7 text-center shadow-[0_1px_2px_rgba(16,24,40,0.05),0_12px_32px_-12px_rgba(16,24,40,0.12)]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: '#FEF3F2', color: '#D92D20' }}><Lock size={24} /></span>
              <h1 className="mt-4 text-[22px] font-extrabold tracking-tight" style={{ color: '#101828' }}>
                {info?.status === 'expired' ? 'Este convite venceu' : info?.status === 'canceled' ? 'Este convite foi cancelado' : 'Convite não encontrado'}
              </h1>
              <p className="mt-2 text-[15px]" style={{ color: '#667085' }}>
                Peça para {info?.tenant_name ? `o responsável pelo ${info.tenant_name}` : 'quem te convidou'} gerar um novo link em Configurações → Equipe.
              </p>
              <Link to="/auth" className="mt-6 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-[14px] font-bold" style={{ color: '#5B50F0' }}>Ir para o login</Link>
            </div>
          )}

          {view === 'confirm-email' && info && (
            <div className="rounded-[28px] bg-white p-7 text-center shadow-[0_1px_2px_rgba(16,24,40,0.05),0_12px_32px_-12px_rgba(16,24,40,0.12)]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: '#ECFDF3', color: '#12B76A' }}><MailCheck size={26} /></span>
              <h1 className="mt-4 text-[22px] font-extrabold tracking-tight" style={{ color: '#101828' }}>Confirme o seu e-mail</h1>
              <p className="mt-2 text-[15px]" style={{ color: '#667085' }}>
                Enviamos um link para <b style={{ color: '#101828' }}>{info.email}</b>. Abra o link e você entra direto na equipe do {info.tenant_name}.
              </p>
            </div>
          )}

          {view === 'ready' && info && (
            <div className="rounded-[28px] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05),0_12px_32px_-12px_rgba(16,24,40,0.12)] sm:p-7">
              <div className="flex items-center gap-3">
                {info.logo_url
                  ? <img src={info.logo_url} alt="" className="h-14 w-14 shrink-0 rounded-2xl border object-contain p-1" style={{ borderColor: '#EAECF0' }} />
                  : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}><Users size={24} /></span>}
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold" style={{ color: '#667085' }}>Convite para a equipe</p>
                  <h1 className="truncate text-[21px] font-extrabold leading-tight tracking-tight" style={{ color: '#101828' }}>{info.tenant_name}</h1>
                </div>
              </div>
              <p className="mt-4 text-[15px]" style={{ color: '#475467' }}>
                {info.invited_by ? <><b style={{ color: '#101828' }}>{info.invited_by}</b> convidou você</> : 'Você foi convidado'} para usar o FestCore {roleText}: agenda, clientes, contratos e financeiro do espaço.
              </p>

              {info.status === 'accepted' && !loggedAsInvitee ? (
                <div className="mt-6">
                  <p className="text-[14px]" style={{ color: '#475467' }}>Este convite já foi aceito. Entre com <b>{info.email}</b>.</p>
                  <Link to="/auth" className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-2xl text-[15px] font-bold text-white" style={{ background: '#5B50F0' }}>Entrar</Link>
                </div>
              ) : loggedAsInvitee ? (
                <div className="mt-6 space-y-3">
                  <PrimaryButton type="button" loading={busy} onClick={() => run(accept)}>Entrar na equipe</PrimaryButton>
                  {error && <p role="alert" className="text-[13px] font-medium" style={{ color: '#D92D20' }}>{error}</p>}
                </div>
              ) : sessionEmail ? (
                <div className="mt-6 rounded-2xl p-4" style={{ background: '#FFFAEB' }}>
                  <p className="text-[14px]" style={{ color: '#93370D' }}>
                    Você está conectado como <b>{sessionEmail}</b>, mas o convite é para <b>{info.email}</b>.
                  </p>
                  <button type="button" onClick={switchAccount} className="mt-3 h-11 rounded-xl bg-white px-4 text-[14px] font-bold" style={{ color: '#101828', border: '1px solid #FEDF89' }}>
                    Sair e usar {info.email}
                  </button>
                </div>
              ) : (
                <form onSubmit={mode === 'new' ? signUp : signIn} noValidate className="mt-6 space-y-4">
                  <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={{ background: '#F2F4F7' }} role="tablist" aria-label="Tipo de acesso">
                    {([['new', 'Sou novo aqui'], ['login', 'Já tenho conta']] as const).map(([m, label]) => (
                      <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); }}
                              className="h-10 rounded-xl text-[14px] font-bold transition-all"
                              style={mode === m ? { background: '#fff', color: '#101828', boxShadow: '0 1px 2px rgba(16,24,40,0.08)' } : { color: '#667085' }}>
                        {label}
                      </button>
                    ))}
                  </div>

                  <AuthField label="E-mail" icon={Mail} type="email" value={info.email} readOnly aria-readonly
                             hint="O convite é para este e-mail." className="bg-[#F9FAFB]" />
                  {mode === 'new' && (
                    <AuthField label="Seu nome" icon={User} autoComplete="name" placeholder="Como você quer ser chamado"
                               value={name} onChange={(e) => { setName(e.target.value); setError(''); }} />
                  )}
                  <PasswordField label={mode === 'new' ? 'Crie uma senha' : 'Sua senha'} icon={Lock}
                                 autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
                                 showStrength={mode === 'new'} value={password}
                                 onChange={(e) => { setPassword(e.target.value); setError(''); }} />
                  {error && <p role="alert" className="text-[13px] font-medium" style={{ color: '#D92D20' }}>{error}</p>}
                  <PrimaryButton type="submit" loading={busy}>{mode === 'new' ? 'Criar acesso e entrar' : 'Entrar na equipe'}</PrimaryButton>
                  {mode === 'new' && (
                    <p className="text-center text-[12px]" style={{ color: '#98A2B3' }}>
                      Ao continuar você concorda com os <Link to="/termos" className="underline">termos</Link> e a <Link to="/privacidade" className="underline">privacidade</Link> do FestCore.
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
