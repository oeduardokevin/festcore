// Configurações → Recebimentos: o que o espaço aceita no site de reservas e nos contratos.
// Pix com a chave do espaço (QR gerado aqui mesmo), cartão pelo Mercado Pago do espaço ("Conectar")
// e dinheiro combinado pelo WhatsApp. O dinheiro vai direto para o espaço; o FestCore não segura valores.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Banknote, Check, CheckCircle2, ChevronDown, CreditCard, ExternalLink, Loader2, Lock, MessageCircle, QrCode, Unplug, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { PIX_KEY_TYPES, guessKeyType, normalizePixKey, pixPayload, useQrDataUrl, validPixKey, type PixKeyType } from '@/lib/pix';

const parse = (s: unknown) => { if (typeof s === 'string') { try { return JSON.parse(s); } catch { return {}; } } return (s as any) || {}; };
const inputCls = 'h-12 w-full rounded-2xl border px-3 text-[15px] outline-none focus:ring-2';
const inputSt = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;

type MpStatus = { connected: boolean; nickname?: string | null; email?: string | null; live_mode?: boolean | null; connected_at?: string | null; via?: string | null };

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
            className="relative h-8 w-[52px] shrink-0 rounded-full transition disabled:opacity-40"
            style={{ background: on ? 'var(--fc-income)' : 'color-mix(in oklab, var(--fc-text-900) 18%, transparent)' }}>
      <span className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 24 : 4 }} />
    </button>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full px-2.5 py-1 text-[11.5px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 6%, transparent)', color: 'var(--fc-text-700)' }}>{children}</span>;
}

function MethodCard({ icon, tone, title, text, chips, on, onToggle, toggleDisabled, children, i }: {
  icon: ReactNode; tone: string; title: string; text: string; chips: ReactNode; on: boolean; onToggle: (v: boolean) => void; toggleDisabled?: boolean; children?: ReactNode; i: number;
}) {
  return (
    <section className="fc-tile fc-rise space-y-4" style={{ ['--i' as string]: i }} aria-label={title}>
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${tone} 13%, transparent)`, color: tone }}>{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
          <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{text}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div>
        </div>
        <Toggle on={on} onChange={onToggle} label={`Aceitar ${title}`} disabled={toggleDisabled} />
      </div>
      {children}
    </section>
  );
}

function Steps({ items }: { items: { t: string; d: string }[] }) {
  return (
    <ol className="space-y-2.5">
      {items.map((s, i) => (
        <li key={s.t} className="flex gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: 'var(--fc-text-900)' }}>{i + 1}</span>
          <span className="min-w-0">
            <span className="block text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{s.t}</span>
            <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function PaymentsTab() {
  const { tenant, refreshTenant } = useTenant();
  const { user } = useAuth();
  const { canAccess } = usePlanFeatures();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const settings = useMemo(() => parse((tenant as any)?.settings), [tenant]);
  const pay = settings.payments || {};
  const info = pay.pix_info || {};
  const cardAllowed = canAccess('integration_mercadopago');

  const [pixOn, setPixOn] = useState<boolean>(pay.pix ?? true);
  const [cardOn, setCardOn] = useState<boolean>(pay.card ?? false);
  const [cashOn, setCashOn] = useState<boolean>(!!pay.cash);
  const [keyType, setKeyType] = useState<PixKeyType>(info.key_type || 'cnpj');
  const [pixKey, setPixKey] = useState<string>(info.key || '');
  const [beneficiary, setBeneficiary] = useState<string>(info.beneficiary || tenant?.name || '');
  const [city, setCity] = useState<string>(info.city || (tenant as any)?.city || '');
  const [bank, setBank] = useState<string>(info.bank || '');
  const [cashNote, setCashNote] = useState<string>(pay.cash_note || '');
  const [mp, setMp] = useState<MpStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const whatsapp = String(settings.whatsapp || (tenant as any)?.phone || '').replace(/\D/g, '');

  const loadStatus = () => {
    if (!tenant?.id) return;
    (supabase as any).rpc('payments_status', { p_tenant: tenant.id }).then(({ data }: { data: any }) => {
      setMp(data?.mp || { connected: false });
      if (!info.key && data?.legacy_pix_key) { setPixKey(data.legacy_pix_key); setKeyType(guessKeyType(data.legacy_pix_key)); }
    });
  };
  useEffect(loadStatus, [tenant?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Volta do Mercado Pago
  useEffect(() => {
    const r = params.get('mp');
    if (!r) return;
    const msg: Record<string, [string, 'success' | 'error']> = {
      conectado: ['Mercado Pago conectado! O cartão já aparece para os seus clientes.', 'success'],
      cancelado: ['Você cancelou a conexão com o Mercado Pago.', 'error'],
      expirado: ['A conexão demorou demais. Tente de novo.', 'error'],
      erro: ['Não foi possível conectar o Mercado Pago. Tente de novo.', 'error'],
    };
    const [m, t] = msg[r] || msg.erro;
    t === 'success' ? toast.success(m) : toast.error(m);
    if (r === 'conectado') { setCardOn(true); refreshTenant(); }
    const n = new URLSearchParams(params); n.delete('mp'); setParams(n, { replace: true });
    loadStatus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const normalizedKey = pixKey.trim() ? normalizePixKey(pixKey, keyType) : '';
  const keyOk = !pixOn || validPixKey(pixKey, keyType);
  const sample = normalizedKey && keyOk ? pixPayload({ key: normalizedKey, name: beneficiary || tenant?.name || '', city: city || 'BRASIL', amount: 1 }) : null;
  const qr = useQrDataUrl(sample, 200);

  const save = async () => {
    if (!tenant?.id) return;
    if (pixOn && !validPixKey(pixKey, keyType)) { toast.error('Confira a chave Pix: ela não parece um(a) ' + PIX_KEY_TYPES.find((k) => k.value === keyType)?.label + ' válido(a).'); return; }
    if (!pixOn && !cardOn && !cashOn) { toast.error('Ligue pelo menos uma forma de receber.'); return; }
    if (cashOn && !whatsapp) { toast.error('Para dinheiro, cadastre o WhatsApp do espaço em Dados do espaço.'); return; }
    setSaving(true);
    const current = parse((tenant as any).settings);
    const payments = {
      ...(current.payments || {}),
      pix: pixOn, card: cardOn && !!mp?.connected, cash: cashOn, cash_note: cashNote.trim() || null,
      pix_info: { key_type: keyType, key: normalizedKey, beneficiary: beneficiary.trim() || tenant.name, city: city.trim(), bank: bank.trim() },
    };
    const { error } = await (supabase as any).from('tenants').update({ settings: { ...current, payments } }).eq('id', tenant.id);
    // Mantém a chave também no lugar antigo, usado pelos contratos já enviados
    if (!error && user?.id && normalizedKey) {
      await (supabase as any).from('pix_settings').upsert({ user_id: user.id, tenant_id: tenant.id, pix_key: normalizedKey, bank: bank.trim(), beneficiary_name: beneficiary.trim() || tenant.name }, { onConflict: 'user_id' });
    }
    setSaving(false);
    if (error) { toast.error('Não foi possível salvar agora.'); return; }
    toast.success('Formas de recebimento salvas');
    refreshTenant();
  };

  const connect = async () => {
    if (!tenant?.id) return;
    setBusy('connect');
    const { data, error } = await supabase.functions.invoke('mp-oauth', { body: { action: 'start', tenant_id: tenant.id, return_to: `${window.location.origin}/${tenant.slug}/settings?tab=recebimentos` } });
    setBusy(null);
    if (data?.url) { window.location.href = data.url; return; }
    let msg = 'Não foi possível abrir o Mercado Pago agora.';
    try { const p = await (error as any)?.context?.json?.(); if (p?.error) msg = p.error; } catch { /* mantém */ }
    toast.error(msg);
  };
  const disconnect = async () => {
    if (!tenant?.id || !window.confirm('Desconectar o Mercado Pago? Seus clientes deixam de ver a opção de cartão.')) return;
    setBusy('disconnect');
    const { error } = await (supabase as any).rpc('mp_disconnect', { p_tenant: tenant.id });
    setBusy(null);
    if (error) { toast.error(error.message || 'Não foi possível desconectar.'); return; }
    setCardOn(false);
    const current = parse((tenant as any).settings);
    await (supabase as any).from('tenants').update({ settings: { ...current, payments: { ...(current.payments || {}), card: false } } }).eq('id', tenant.id);
    toast.success('Mercado Pago desconectado');
    loadStatus(); refreshTenant();
  };
  const testPayment = async () => {
    if (!tenant?.id) return;
    setBusy('test');
    const { data, error } = await supabase.functions.invoke('mp-oauth', { body: { action: 'test', tenant_id: tenant.id } });
    setBusy(null);
    if (data?.url) { window.open(data.url, '_blank', 'noopener'); toast.success('Abrimos um pagamento de teste de R$ 1,00. Não precisa pagar: é só para ver que está funcionando.'); return; }
    toast.error((error as any)?.message || 'O teste não funcionou.');
  };

  const cashMessage = `Olá! Quero pagar em dinheiro o sinal da reserva do dia [data da festa]. Como combinamos a entrega?${cashNote.trim() ? `\n\n${cashNote.trim()}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="rounded-[22px] p-4 text-[13.5px]" style={{ background: 'color-mix(in oklab, var(--fc-income) 8%, var(--fc-surface))', color: 'var(--fc-text-700)' }}>
        <b>O dinheiro vai direto para você.</b> O FestCore não segura nem cobra nada sobre os pagamentos dos seus clientes. Ligue as formas que você aceita: elas aparecem no site de reservas e na hora em que o cliente assina o contrato.
      </div>

      <MethodCard i={0} icon={<QrCode size={22} />} tone="var(--fc-income)" title="Pix" text="O cliente paga pelo QR Code ou pelo Pix copia e cola, com o valor já preenchido, e envia o comprovante."
                  chips={<><Chip>Sem taxa</Chip><Chip>Cai na hora</Chip><Chip>Todos os planos</Chip></>} on={pixOn} onToggle={setPixOn}>
        {pixOn && (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="space-y-3">
              <div>
                <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Tipo de chave</span>
                <div className="flex flex-wrap gap-2">
                  {PIX_KEY_TYPES.map((k) => (
                    <button key={k.value} type="button" onClick={() => setKeyType(k.value)} aria-pressed={keyType === k.value}
                            className="min-h-[44px] rounded-2xl border px-3 text-[13.5px] font-bold"
                            style={{ borderColor: keyType === k.value ? 'var(--fc-income)' : 'var(--fc-line)', background: keyType === k.value ? 'color-mix(in oklab, var(--fc-income) 9%, transparent)' : 'transparent', color: 'var(--fc-text-900)' }}>{k.label}</button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Chave Pix</span>
                <input value={pixKey} onChange={(e) => setPixKey(e.target.value)} onBlur={() => !pixKey || setKeyType((t) => (validPixKey(pixKey, t) ? t : guessKeyType(pixKey)))}
                       inputMode={keyType === 'cpf' || keyType === 'cnpj' || keyType === 'telefone' ? 'numeric' : keyType === 'email' ? 'email' : 'text'}
                       placeholder={keyType === 'cnpj' ? '00.000.000/0000-00' : keyType === 'cpf' ? '000.000.000-00' : keyType === 'telefone' ? '(00) 90000-0000' : keyType === 'email' ? 'pix@seuespaco.com.br' : 'Cole a chave aleatória'}
                       className={inputCls} style={{ ...inputSt, borderColor: pixKey && !keyOk ? 'var(--fc-expense)' : inputSt.borderColor }} aria-invalid={!!pixKey && !keyOk} />
                {pixKey && !keyOk && <span className="mt-1 block text-[12px] font-semibold" style={{ color: 'var(--fc-expense)' }}>Essa chave não parece um(a) {PIX_KEY_TYPES.find((k) => k.value === keyType)?.label}. Confira o tipo e os números.</span>}
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Nome de quem recebe</span>
                  <input value={beneficiary} maxLength={60} onChange={(e) => setBeneficiary(e.target.value)} className={inputCls} style={inputSt} /></label>
                <label className="block"><span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Cidade</span>
                  <input value={city} maxLength={40} onChange={(e) => setCity(e.target.value)} className={inputCls} style={inputSt} /></label>
              </div>
              <label className="block"><span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Banco (opcional)</span>
                <input value={bank} maxLength={40} onChange={(e) => setBank(e.target.value)} placeholder="Ex.: Nubank, Itaú, Sicoob" className={inputCls} style={inputSt} /></label>
            </div>
            <div className="flex flex-col items-center justify-center rounded-2xl p-3 text-center" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)' }}>
              {qr ? <img src={qr} alt="QR Code Pix de exemplo, R$ 1,00" className="h-[170px] w-[170px] rounded-xl bg-white p-1.5" /> : <div className="grid h-[170px] w-[170px] place-items-center rounded-xl bg-white/60 text-[12px]" style={{ color: 'var(--fc-text-300)' }}>QR aparece aqui</div>}
              <p className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Prévia com R$ 1,00. Teste lendo com o app do seu banco: deve aparecer o seu nome.</p>
            </div>
          </div>
        )}
      </MethodCard>

      {/* Cartão pelo Mercado Pago saiu dos planos; o bloco só aparece para quem já tinha conectado, para poder desconectar. */}
      {mp?.connected && (
      <MethodCard i={1} icon={<CreditCard size={22} />} tone="var(--fc-receivable)" title="Cartão de crédito e débito"
                  text="Pelo Mercado Pago do seu espaço. O cliente pode parcelar e o dinheiro cai na sua conta Mercado Pago."
                  chips={<><Chip>Taxa e prazo da sua conta Mercado Pago</Chip><Chip>Plano Elite</Chip></>}
                  on={cardOn && !!mp?.connected} onToggle={setCardOn} toggleDisabled={!cardAllowed || !mp?.connected}>
        {!cardAllowed ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)' }}>
            <span className="flex items-center gap-2 text-[13.5px] font-semibold" style={{ color: 'var(--fc-text-700)' }}><Lock size={16} /> Cartão no sinal está no plano Elite.</span>
            <button type="button" onClick={() => navigate(`/${tenant?.slug}/settings?tab=plan`)} className="h-11 rounded-full px-4 text-[13.5px] font-bold text-white" style={{ background: 'var(--fc-primary)' }}>Ver planos</button>
          </div>
        ) : mp === null ? (
          <div className="h-14 animate-pulse rounded-2xl bg-black/[0.05]" />
        ) : mp.connected ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl p-3.5" style={{ background: 'color-mix(in oklab, var(--fc-income) 8%, transparent)' }}>
              <CheckCircle2 size={20} style={{ color: 'var(--fc-income)' }} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Conectado{mp.nickname ? ` como ${mp.nickname}` : ''}</p>
                <p className="truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{[mp.email, mp.via === 'oauth' ? null : 'conectado pelo jeito antigo (token)', mp.live_mode === false ? 'modo de teste' : null].filter(Boolean).join(' · ') || 'Conta Mercado Pago do espaço'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={testPayment} disabled={!!busy} className="flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-[13.5px] font-bold disabled:opacity-50" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-900)' }}>
                {busy === 'test' ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />} Testar pagamento
              </button>
              <button type="button" onClick={disconnect} disabled={!!busy} className="flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-[13.5px] font-bold disabled:opacity-50" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-expense)' }}>
                {busy === 'disconnect' ? <Loader2 size={16} className="animate-spin" /> : <Unplug size={16} />} Desconectar
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <button type="button" onClick={connect} disabled={!!busy}
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold disabled:opacity-60 sm:w-auto sm:px-6"
                    style={{ background: '#00B1EA', color: '#fff' }}>
              {busy === 'connect' ? <Loader2 size={18} className="animate-spin" /> : <Wallet size={18} />} Conectar Mercado Pago
            </button>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Você entra na sua conta do Mercado Pago, autoriza o FestCore e volta para cá já conectado. Não precisa copiar nenhuma chave.</p>
            <button type="button" onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp} className="flex min-h-[44px] items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>
              Ainda não tem conta no Mercado Pago? <ChevronDown size={16} className={`transition-transform ${showHelp ? 'rotate-180' : ''}`} />
            </button>
            {showHelp && (
              <Steps items={[
                { t: 'Baixe o app Mercado Pago', d: 'Na loja do seu celular, ou entre em mercadopago.com.br.' },
                { t: 'Crie a conta com o CPF ou o CNPJ do espaço', d: 'Use o mesmo documento que aparece nos seus contratos.' },
                { t: 'Volte aqui e toque em "Conectar Mercado Pago"', d: 'Pronto: o cartão aparece para os seus clientes.' },
              ]} />
            )}
          </div>
        )}
      </MethodCard>
      )}

      <MethodCard i={2} icon={<Banknote size={22} />} tone="var(--fc-contract)" title="Dinheiro"
                  text="O site abre o seu WhatsApp com a mensagem pronta para combinar a entrega. Depois você registra o valor no contrato."
                  chips={<><Chip>Sem taxa</Chip><Chip>Na mão</Chip><Chip>Todos os planos</Chip></>} on={cashOn} onToggle={setCashOn}>
        {cashOn && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              {!whatsapp && <p className="rounded-2xl p-3 text-[13px] font-semibold" style={{ background: 'color-mix(in oklab, var(--fc-expense) 9%, transparent)', color: 'var(--fc-expense)' }}>Cadastre o WhatsApp do espaço em Dados do espaço para usar esta opção.</p>}
              <label className="block"><span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Recado no fim da mensagem (opcional)</span>
                <textarea value={cashNote} onChange={(e) => setCashNote(e.target.value)} rows={2} maxLength={200} placeholder="Ex.: atendo no espaço de segunda a sexta, das 9h às 17h."
                          className="w-full rounded-2xl border px-3 py-2.5 text-[14.5px] outline-none focus:ring-2" style={inputSt} /></label>
              <div className="rounded-2xl p-3" style={{ background: '#E7FBEF' }}>
                <p className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide" style={{ color: '#128C4B' }}><MessageCircle size={13} /> Mensagem que o cliente envia</p>
                <p className="whitespace-pre-line text-[13px]" style={{ color: '#14301F' }}>{cashMessage}</p>
              </div>
            </div>
            <div className="rounded-2xl p-4" style={{ background: 'color-mix(in oklab, var(--fc-text-900) 4%, transparent)' }}>
              <p className="mb-3 text-[14px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Recebeu o dinheiro? Registre assim:</p>
              <Steps items={[
                { t: 'Abra Contratos', d: 'Toque no contrato do cliente e vá na aba Pagamentos.' },
                { t: 'Em "Registrar pagamento"', d: 'Escolha Dinheiro, coloque o valor e a data e toque em Adicionar.' },
                { t: 'Pronto', d: 'O que falta receber e o Financeiro se atualizam sozinhos.' },
              ]} />
            </div>
          </div>
        )}
      </MethodCard>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+88px)] z-10 lg:bottom-4">
        <button type="button" onClick={save} disabled={saving}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-lg disabled:opacity-60" style={{ background: 'var(--fc-text-900)' }}>
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} {saving ? 'Salvando…' : 'Salvar formas de recebimento'}
        </button>
      </div>
    </div>
  );
}
