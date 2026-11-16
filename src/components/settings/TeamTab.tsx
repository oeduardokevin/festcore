// Equipe: quem usa o sistema, convites por link e limite de usuários do plano.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Crown, Link2, Loader2, MessageCircle, Shield, SlidersHorizontal, Trash2, UserPlus, X } from 'lucide-react';
import { Sheet } from '@/components/kit/Sheet';
import { ACCESS_PRESETS, SCREENS } from '@/lib/navigation';
import { supabase } from '@/integrations/supabase/client';
import { Tile } from '@/components/kit/finora';

type Member = { id: string; user_id: string; role: string; email: string; name: string; joined_at: string; permissions: string[] | null };
type Invite = { id: string; email: string; role: string; token: string; expires_at: string; permissions: string[] | null };
type Access = { role: 'member' | 'admin'; screens: string[] | null };
type TeamData = { limit: number; can_manage: boolean; me: string; members: Member[]; invites: Invite[] };

const ROLE_LABEL: Record<string, string> = { owner: 'Dono', admin: 'Administrador', member: 'Membro' };
const inviteUrl = (token: string) => `${window.location.origin}/convite/${token}`;
const shortDate = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

/** Resumo do acesso em palavras: "Tudo", "Atendimento", "Agenda, Clientes e mais 2". */
export function accessSummary(role: string, screens: string[] | null) {
  if (role === 'owner') return 'Dono · tudo';
  if (role === 'admin') return 'Administrador · tudo e a equipe';
  if (!screens) return 'Tudo, menos a equipe';
  const preset = ACCESS_PRESETS.find((p) => p.screens && p.screens.length === screens.length && p.screens.every((x) => screens.includes(x)));
  if (preset) return preset.label;
  if (!screens.length) return 'Só o Início';
  const names = SCREENS.filter((x) => screens.includes(x.key)).map((x) => x.label);
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}` : names.join(' e ');
}

/** Escolha do acesso: modelo pronto ou telas uma a uma. */
function AccessPicker({ value, onChange }: { value: Access; onChange: (v: Access) => void }) {
  const presetKey = value.role === 'admin' ? 'admin'
    : ACCESS_PRESETS.find((p) => (p.screens === null && value.screens === null) || (p.screens && value.screens && p.screens.length === value.screens.length && p.screens.every((x) => value.screens!.includes(x))))?.key || 'custom';
  const options = [
    ...ACCESS_PRESETS.map((p) => ({ key: p.key, label: p.label, hint: p.hint, pick: () => onChange({ role: 'member', screens: p.screens ? [...p.screens] : null }) })),
    { key: 'admin', label: 'Administrador', hint: 'Tudo, e também convida e remove pessoas.', pick: () => onChange({ role: 'admin', screens: null }) },
    { key: 'custom', label: 'Escolher as telas', hint: 'Marque uma a uma o que a pessoa pode ver.', pick: () => onChange({ role: 'member', screens: value.screens ?? SCREENS.map((x) => x.key) }) },
  ];
  const toggle = (k: string) => {
    const cur = value.screens ?? SCREENS.map((x) => x.key);
    onChange({ role: 'member', screens: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  };
  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = presetKey === o.key;
          return (
            <button key={o.key} type="button" onClick={o.pick} aria-pressed={on}
                    className="min-h-[60px] rounded-xl border px-3 py-2.5 text-left transition-colors"
                    style={on ? { borderColor: 'var(--fc-primary)', background: 'rgba(91,80,240,0.06)', boxShadow: 'inset 0 0 0 1px var(--fc-primary)' }
                              : { borderColor: 'var(--fc-border-md, #D0D5DD)', background: 'var(--fc-surface, #fff)' }}>
              <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{o.label}</span>
              <span className="block text-[12.5px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{o.hint}</span>
            </button>
          );
        })}
      </div>
      {presetKey === 'custom' && (
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {SCREENS.map((sc) => {
            const on = (value.screens ?? []).includes(sc.key);
            return (
              <li key={sc.key}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(sc.key)}
                        className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left"
                        style={{ borderColor: on ? 'var(--fc-primary)' : 'var(--fc-border, #EAECF0)', background: on ? 'rgba(91,80,240,0.04)' : 'transparent' }}>
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2" style={{ borderColor: on ? 'var(--fc-primary)' : '#D0D5DD', background: on ? 'var(--fc-primary)' : 'transparent' }}>
                    {on && <Check size={13} color="#fff" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0"><span className="block text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{sc.label}</span>
                    <span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{sc.hint}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>O Início e os avisos ficam sempre liberados. Sem “Financeiro”, os valores do Início aparecem escondidos.</p>
    </div>
  );
}

function errText(e: any) {
  const m = String(e?.message || '');
  return m.replace(/^.*?ERROR:\s*/, '') || 'Não foi possível concluir. Tente de novo.';
}

export default function TeamTab({ tenant, showToast }: { tenant: any; showToast: (m: string, t?: string) => void }) {
  const [data, setData] = useState<TeamData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [email, setEmail] = useState('');
  const [access, setAccess] = useState<Access>({ role: 'member', screens: [...ACCESS_PRESETS[0].screens!] });
  const [editing, setEditing] = useState<Member | null>(null);
  const [editAccess, setEditAccess] = useState<Access>({ role: 'member', screens: null });
  const [savingAccess, setSavingAccess] = useState(false);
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
    const { data: token, error } = await (supabase as any).rpc('team_invite', { p_tenant: tenant.id, p_email: v, p_role: access.role, p_perms: access.role === 'admin' ? null : access.screens });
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

  const openEdit = (m: Member) => { setEditing(m); setEditAccess({ role: m.role === 'admin' ? 'admin' : 'member', screens: m.permissions }); };
  const saveAccess = async () => {
    if (!editing) return;
    setSavingAccess(true);
    const { error } = await (supabase as any).rpc('team_set_access', { p_member: editing.id, p_role: editAccess.role, p_perms: editAccess.role === 'admin' ? null : editAccess.screens });
    setSavingAccess(false);
    if (error) { showToast(errText(error), 'error'); return; }
    showToast(`Acesso de ${editing.name} atualizado. Vale na próxima vez que a pessoa abrir o app.`);
    setEditing(null);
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
                <legend className="mb-1.5 text-[13px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>O que ela pode ver e fazer</legend>
                <AccessPicker value={access} onChange={setAccess} />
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
                  <p className="mt-0.5 flex items-center gap-1 text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-600, #475467)' }}>
                    {m.role === 'owner' ? <Crown size={13} style={{ color: '#F79009' }} /> : m.role === 'admin' ? <Shield size={13} style={{ color: 'var(--fc-primary)' }} /> : null}
                    {accessSummary(m.role, m.permissions)}
                  </p>
                </div>
                {canRemove && (
                  <button type="button" onClick={() => openEdit(m)} aria-label={`Mudar o acesso de ${m.name}`}
                          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-bold"
                          style={{ borderColor: 'var(--fc-border-md, #D0D5DD)', color: 'var(--fc-text-700)' }}>
                    <SlidersHorizontal size={15} /> <span className="hidden sm:inline">Acesso</span>
                  </button>
                )}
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
                  <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{accessSummary(inv.role, inv.permissions)} · vale até {shortDate(inv.expires_at)}</p>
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

      <Sheet open={!!editing} onClose={() => setEditing(null)} wide title={editing ? `Acesso de ${editing.name}` : ''} subtitle="Escolha o que essa pessoa pode ver no sistema"
             icon={<SlidersHorizontal size={20} />}
             footer={<div className="flex gap-2">
               <button type="button" onClick={() => setEditing(null)} className="h-12 flex-1 rounded-xl border text-[15px] font-bold" style={{ borderColor: 'var(--fc-border-md, #D0D5DD)', color: 'var(--fc-text-700)' }}>Cancelar</button>
               <button type="button" onClick={saveAccess} disabled={savingAccess} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-[15px] font-bold text-white disabled:opacity-60" style={{ background: 'var(--fc-primary)' }}>
                 {savingAccess && <Loader2 size={17} className="animate-spin" />} Salvar acesso
               </button>
             </div>}>
        <AccessPicker value={editAccess} onChange={setEditAccess} />
      </Sheet>

      {!data.can_manage && (
        <p className="px-1 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Só o dono ou um administrador pode convidar e remover pessoas.</p>
      )}
    </div>
  );
}
