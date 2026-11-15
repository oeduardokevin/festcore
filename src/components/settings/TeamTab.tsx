// Equipe: quem usa o sistema, convites por link e limite de usuários do plano.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Crown, Link2, Loader2, MessageCircle, Shield, Trash2, UserPlus, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tile } from '@/components/kit/finora';

type Member = { id: string; user_id: string; role: string; email: string; name: string; joined_at: string };
type Invite = { id: string; email: string; role: string; token: string; expires_at: string };
type TeamData = { limit: number; can_manage: boolean; me: string; members: Member[]; invites: Invite[] };

const ROLE_LABEL: Record<string, string> = { owner: 'Dono', admin: 'Administrador', member: 'Membro' };
const inviteUrl = (token: string) => `${window.location.origin}/convite/${token}`;
const shortDate = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

function errText(e: any) {
  const m = String(e?.message || '');
  return m.replace(/^.*?ERROR:\s*/, '') || 'Não foi possível concluir. Tente de novo.';
}

export default function TeamTab({ tenant, showToast }: { tenant: any; showToast: (m: string, t?: string) => void }) {
  const [data, setData] = useState<TeamData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const [fresh, setFresh] = useState<{ email: string; token: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tenant?.id) return;
    const { data: res, error } = await (supabase as any).rpc('team_list', { p_tenant: tenant.id });
    if (error) { setLoadError('Não foi possível carregar a equipe.'); return; }
    setLoadError('');
    setData(res as TeamData);
  }, [tenant?.id]);

  useEffect(() => { load(); }, [load]);

  const used = (data?.members.length ?? 0) + (data?.invites.length ?? 0);
  const limit = data?.limit ?? 1;
  const full = used >= limit;

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      setCopied(token);
      setTimeout(() => setCopied((c) => (c === token ? null : c)), 1800);
    } catch {
      showToast('Não foi possível copiar. Segure o link para copiar.', 'error');
    }
  };

  const whatsapp = (token: string) => {
    const text = `Oi! Te convidei para a equipe do ${tenant?.name || 'nosso espaço'} no FestCore. Entre por este link: ${inviteUrl(token)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const v = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { setFormError('Digite um e-mail válido, ex.: nome@gmail.com'); return; }
    setSending(true);
    const { data: token, error } = await (supabase as any).rpc('team_invite', { p_tenant: tenant.id, p_email: v, p_role: role });
    setSending(false);
    if (error) { setFormError(errText(error)); return; }
    setFresh({ email: v, token });
    setEmail('');
    load();
  };

  const cancelInvite = async (inv: Invite) => {
    setBusyId(inv.id);
    const { error } = await (supabase as any).rpc('team_invite_cancel', { p_invite: inv.id });
    setBusyId(null);
    if (error) { showToast(errText(error), 'error'); return; }
    if (fresh?.token === inv.token) setFresh(null);
    showToast('Convite cancelado');
    load();
  };

  const remove = async (m: Member) => {
    if (!confirm(`Remover ${m.name} da equipe? A pessoa perde o acesso na hora.`)) return;
    setBusyId(m.id);
    const { error } = await (supabase as any).rpc('team_remove', { p_member: m.id });
    setBusyId(null);
    if (error) { showToast(errText(error), 'error'); return; }
    showToast(`${m.name} foi removido da equipe`);
    load();
  };

  if (loadError) {
    return (
      <Tile className="text-center">
        <p className="text-[14px]" style={{ color: 'var(--fc-text-700)' }}>{loadError}</p>
        <button type="button" onClick={load} className="fc-chip-btn mx-auto mt-3">Tentar de novo</button>
      </Tile>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1].map((i) => <div key={i} className="fc-tile h-28 animate-pulse" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Uso do limite */}
      <Tile i={0} title="Usuários do plano">
        <div className="flex items-end justify-between gap-3">
          <p className="fc-num text-[28px] font-extrabold leading-none" style={{ color: 'var(--fc-text-900)' }}>
            {used}<span className="text-[16px] font-bold" style={{ color: 'var(--fc-text-400, #98A2B3)' }}> de {limit}</span>
          </p>
          {full && (
            <Link to="?tab=plan" className="text-[13px] font-bold" style={{ color: 'var(--fc-primary)' }}>Precisa de mais? Ver planos</Link>
          )}
        </div>
        <div className="fc-track mt-3 h-2 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}
             aria-label={`${used} de ${limit} usuários`}>
          <div className="h-full rounded-full transition-[width] duration-500"
               style={{ width: `${Math.min(100, (used / Math.max(limit, 1)) * 100)}%`, background: full ? 'var(--fc-expense)' : 'var(--fc-primary)' }} />
        </div>
        <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Convites ainda não aceitos também ocupam uma vaga.</p>
      </Tile>

      {/* Convidar */}
      {data.can_manage && (
        <Tile i={1} title="Convidar alguém">
          {full ? (
            <p className="text-[14px]" style={{ color: 'var(--fc-text-700)' }}>
              Sua equipe chegou ao limite do plano. Remova alguém, cancele um convite ou <Link to="?tab=plan" className="font-bold" style={{ color: 'var(--fc-primary)' }}>troque de plano</Link>.
            </p>
          ) : (
            <form onSubmit={invite} noValidate className="space-y-3">
              <div>
                <label htmlFor="team-email" className="mb-1.5 block text-[13px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>E-mail da pessoa</label>
                <input id="team-email" type="email" inputMode="email" autoComplete="off" value={email}
                       onChange={(e) => { setEmail(e.target.value); setFormError(''); }}
                       placeholder="nome@gmail.com" aria-invalid={!!formError} aria-describedby={formError ? 'team-email-err' : undefined}
                       className="h-12 w-full rounded-xl border bg-white px-4 text-[16px] outline-none transition-colors focus:border-[var(--fc-primary)]"
                       style={{ borderColor: formError ? 'var(--fc-expense)' : 'var(--fc-border-md, #D0D5DD)' }} />
                {formError && <p id="team-email-err" role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--fc-expense)' }}>{formError}</p>}
              </div>

              <fieldset>
                <legend className="mb-1.5 text-[13px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>O que ela pode fazer</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { v: 'member', t: 'Membro', d: 'Usa todo o sistema' },
                    { v: 'admin', t: 'Administrador', d: 'Também convida e remove pessoas' },
                  ] as const).map((o) => (
                    <button key={o.v} type="button" onClick={() => setRole(o.v)} aria-pressed={role === o.v}
                            className="min-h-[56px] rounded-xl border px-3 py-2.5 text-left transition-colors"
                            style={role === o.v
                              ? { borderColor: 'var(--fc-primary)', background: 'rgba(91,80,240,0.06)', boxShadow: 'inset 0 0 0 1px var(--fc-primary)' }
                              : { borderColor: 'var(--fc-border-md, #D0D5DD)', background: '#fff' }}>
                      <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{o.t}</span>
                      <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{o.d}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <button type="submit" disabled={sending}
                      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto"
                      style={{ background: 'var(--fc-primary)' }}>
                {sending ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />}
                {sending ? 'Gerando convite...' : 'Gerar link de convite'}
              </button>
            </form>
          )}

          {fresh && (
            <div className="mt-4 rounded-2xl border p-4" style={{ borderColor: 'rgba(18,183,106,0.35)', background: 'rgba(18,183,106,0.06)' }} role="status">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
                  Convite pronto para {fresh.email}
                </p>
                <button type="button" onClick={() => setFresh(null)} aria-label="Fechar" className="-m-1.5 rounded-lg p-1.5" style={{ color: 'var(--fc-text-500)' }}><X size={16} /></button>
              </div>
              <p className="mt-0.5 text-[13px]" style={{ color: 'var(--fc-text-600, #475467)' }}>
                Envie o link para a pessoa. Ela cria a senha com esse e-mail e já entra na equipe. Vale por 14 dias.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => whatsapp(fresh.token)}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[14px] font-bold text-white" style={{ background: '#12B76A' }}>
                  <MessageCircle size={17} /> Enviar no WhatsApp
                </button>
                <button type="button" onClick={() => copy(fresh.token)}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border bg-white text-[14px] font-bold"
                        style={{ borderColor: 'var(--fc-border-md, #D0D5DD)', color: 'var(--fc-text-900)' }}>
                  {copied === fresh.token ? <><Check size={17} style={{ color: '#12B76A' }} /> Copiado</> : <><Copy size={17} /> Copiar link</>}
                </button>
              </div>
            </div>
          )}
        </Tile>
      )}

      {/* Membros */}
      <Tile i={2} title={`Equipe (${data.members.length})`}>
        <ul className="-mx-1 divide-y" style={{ borderColor: 'var(--fc-border)' }}>
          {data.members.map((m) => {
            const isMe = m.user_id === data.me;
            const canRemove = data.can_manage && m.role !== 'owner' && !isMe;
            return (
              <li key={m.id} className="flex items-center gap-3 px-1 py-3" style={{ borderColor: 'var(--fc-border)' }}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold uppercase"
                      style={{ background: 'rgba(91,80,240,0.1)', color: 'var(--fc-primary)' }} aria-hidden>
                  {(m.name || m.email).charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
                    <span className="truncate">{m.name}</span>
                    {isMe && <span className="shrink-0 rounded-full px-1.5 text-[11px] font-bold" style={{ background: 'var(--fc-track, #F2F4F7)', color: 'var(--fc-text-500)' }}>você</span>}
                  </p>
                  <p className="truncate text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{m.email}</p>
                </div>
                <span className="hidden shrink-0 items-center gap-1 text-[12.5px] font-semibold sm:inline-flex" style={{ color: 'var(--fc-text-600, #475467)' }}>
                  {m.role === 'owner' ? <Crown size={14} style={{ color: '#F79009' }} /> : m.role === 'admin' ? <Shield size={14} style={{ color: 'var(--fc-primary)' }} /> : null}
                  {ROLE_LABEL[m.role] ?? m.role}
                </span>
                {canRemove && (
                  <button type="button" onClick={() => remove(m)} disabled={busyId === m.id} aria-label={`Remover ${m.name}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[rgba(240,68,56,0.08)]"
                          style={{ color: 'var(--fc-expense)' }}>
                    {busyId === m.id ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Tile>

      {/* Convites pendentes */}
      {data.can_manage && data.invites.length > 0 && (
        <Tile i={3} title={`Convites aguardando (${data.invites.length})`}>
          <ul className="-mx-1 divide-y" style={{ borderColor: 'var(--fc-border)' }}>
            {data.invites.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-1 py-3" style={{ borderColor: 'var(--fc-border)' }}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--fc-track, #F2F4F7)', color: 'var(--fc-text-500)' }} aria-hidden>
                  <Link2 size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{inv.email}</p>
                  <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{ROLE_LABEL[inv.role]} · vale até {shortDate(inv.expires_at)}</p>
                </div>
                <button type="button" onClick={() => copy(inv.token)} aria-label={`Copiar link de ${inv.email}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[var(--fc-track,#F2F4F7)]" style={{ color: 'var(--fc-text-700)' }}>
                  {copied === inv.token ? <Check size={17} style={{ color: '#12B76A' }} /> : <Copy size={17} />}
                </button>
                <button type="button" onClick={() => whatsapp(inv.token)} aria-label={`Enviar convite de ${inv.email} no WhatsApp`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[rgba(18,183,106,0.08)]" style={{ color: '#12B76A' }}>
                  <MessageCircle size={17} />
                </button>
                <button type="button" onClick={() => cancelInvite(inv)} disabled={busyId === inv.id} aria-label={`Cancelar convite de ${inv.email}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[rgba(240,68,56,0.08)]" style={{ color: 'var(--fc-expense)' }}>
                  {busyId === inv.id ? <Loader2 size={17} className="animate-spin" /> : <X size={17} />}
                </button>
              </li>
            ))}
          </ul>
        </Tile>
      )}

      {!data.can_manage && (
        <p className="px-1 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Só o dono ou um administrador pode convidar e remover pessoas.</p>
      )}
    </div>
  );
}
