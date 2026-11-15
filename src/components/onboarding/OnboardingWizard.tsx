import { useEffect, useMemo, useState } from 'react';
import { guessKeyType, normalizePixKey } from '@/lib/pix';
import { publicBase } from "@/lib/hosts";
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Bell, Check, Download, Eye, ImagePlus, Loader2, PartyPopper, Share, Smartphone, SquarePlus, X,
  QrCode, CreditCard, Banknote, ExternalLink, Sparkles,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { useInstallApp } from '@/components/pwa/InstallAppPrompt';
import { useNotificationPermission } from '@/hooks/useContractNotifications';
import { ConfettiBurst } from '@/components/billing/PricingTable';
import { WIZARD_STEPS, CORE_STEPS, type WizardStepId } from '@/lib/onboarding';
import { DAY_PRICE_LABELS, EMPTY_DAY_PRICES, minDayPrice, normalizePublicSite, type DayPrices } from '@/lib/publicSite';
import SitePreview from './SitePreview';
import type { useOnboarding } from '@/hooks/useOnboarding';

type Ctl = ReturnType<typeof useOnboarding>;
const db = supabase as any;

const COLORS = ['#1F7A5C', '#5B50F0', '#E11D48', '#F97316', '#0EA5E9', '#7C3AED', '#0F766E', '#B45309', '#111827'];
const WEEK = [{ d: 1, l: 'Seg' }, { d: 2, l: 'Ter' }, { d: 3, l: 'Qua' }, { d: 4, l: 'Qui' }, { d: 5, l: 'Sex' }, { d: 6, l: 'Sáb' }, { d: 0, l: 'Dom' }];

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
  return raw as Record<string, any>;
}
const money = (v: string) => { const n = Number(v.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const moneyStr = (n: number | null) => (n ? String(n).replace('.', ',') : '');

function Field({ label, hint, children, group }: { label: string; hint?: string; children: React.ReactNode; group?: boolean }) {
  // group: o conteúdo tem botões próprios (não pode ficar dentro de <label>)
  const Tag = (group ? 'div' : 'label') as any;
  return (
    <Tag className="block" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</span>}
    </Tag>
  );
}
const inputCls = 'h-12 w-full rounded-xl border bg-white px-3.5 text-[15px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5';
const inputStyle = { borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-900)' };

function ChoiceCard({ on, onClick, icon: Icon, title, text }: { on: boolean; onClick: () => void; icon: any; title: string; text: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
            className="flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all"
            style={{ borderColor: on ? '#5B50F0' : 'var(--fc-border, #E4E7EC)', background: on ? 'rgba(91,80,240,0.06)' : 'transparent' }}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: on ? '#5B50F0' : 'rgba(91,80,240,0.08)', color: on ? '#fff' : '#5B50F0' }}><Icon size={19} /></span>
      <span className="flex-1">
        <span className="block text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{title}</span>
        <span className="mt-0.5 block text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{text}</span>
      </span>
      <span className="mt-1 flex h-5 w-5 items-center justify-center rounded-md border" style={{ borderColor: on ? '#5B50F0' : '#D0D5DD', background: on ? '#5B50F0' : 'transparent' }}>{on && <Check size={13} color="#fff" />}</span>
    </button>
  );
}

export function OnboardingWizard({ ctl }: { ctl: Ctl }) {
  const { tenant, refreshTenant } = useTenant();
  const { user } = useAuth();
  const install = useInstallApp();
  const push = useNotificationPermission();
  const t = tenant as any;
  const settings = useMemo(() => parseSettings(t?.settings), [t?.settings]);
  const site = useMemo(() => normalizePublicSite(settings), [settings]);

  const startAt = (ctl.row?.current_step as WizardStepId) || 'welcome';
  const [step, setStep] = useState<WizardStepId>(WIZARD_STEPS.some((s) => s.id === startAt) && startAt !== 'done' ? startAt : 'welcome');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [fire, setFire] = useState(0);

  // Formulário (começa com o que já existe)
  const [logoUrl, setLogoUrl] = useState<string | null>(t?.logo_url || null);
  const [uploading, setUploading] = useState(false);
  const [color, setColor] = useState<string>(settings.primary_color || '#1F7A5C');
  const [slogan, setSlogan] = useState<string>(settings.slogan || '');
  const [city, setCity] = useState<string>(t?.city || '');
  const [uf, setUf] = useState<string>(t?.state || '');
  const [street, setStreet] = useState<string>(t?.street || '');
  const [capacity, setCapacity] = useState<string>(site.capacity ? String(site.capacity) : '');
  const [days, setDays] = useState<number[]>(site.event_days.length === 7 ? [5, 6, 0] : site.event_days);
  const [hourFrom, setHourFrom] = useState(() => (site.event_hours[0]?.match(/(\d{1,2}:\d{2})/g) || [])[0] || '12:00');
  const [hourTo, setHourTo] = useState(() => (site.event_hours[0]?.match(/(\d{1,2}:\d{2})/g) || [])[1] || '22:00');
  const [prices, setPrices] = useState<Record<keyof DayPrices, string>>(() => {
    const p = site.day_prices || EMPTY_DAY_PRICES;
    return { weekday: moneyStr(p.weekday), friday: moneyStr(p.friday), saturday: moneyStr(p.saturday), sunday: moneyStr(p.sunday) };
  });
  const pay = settings.payments || {};
  const [usePix, setUsePix] = useState<boolean>(pay.pix ?? true);
  const [useCard, setUseCard] = useState<boolean>(!!pay.card);
  const [useCash, setUseCash] = useState<boolean>(!!pay.cash);
  const [pixKey, setPixKey] = useState('');
  const [pixBank, setPixBank] = useState('');
  const [pixName, setPixName] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    db.from('pix_settings').select('pix_key, bank, beneficiary_name').eq('user_id', user.id).maybeSingle().then(({ data }: any) => {
      if (data) { setPixKey(data.pix_key || ''); setPixBank(data.bank || ''); setPixName(data.beneficiary_name || ''); }
    });
  }, [user?.id]);

  const dayPrices: DayPrices = { weekday: money(prices.weekday), friday: money(prices.friday), saturday: money(prices.saturday), sunday: money(prices.sunday) };
  const preview = {
    name: t?.name || '', logoUrl, color, slogan, city: [city, uf].filter(Boolean).join(' / '),
    capacity: Number(capacity) || null, days, hours: hourFrom && hourTo ? `Das ${hourFrom} às ${hourTo}` : '',
    prices: dayPrices, pix: usePix, card: useCard, cash: useCash,
  };

  const idx = WIZARD_STEPS.findIndex((s) => s.id === step);
  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] || '';
  const next = (id?: WizardStepId) => { setError(null); const n = id || WIZARD_STEPS[idx + 1]?.id; if (n) { setStep(n); ctl.goTo(n); } };
  const back = () => { setError(null); const p = WIZARD_STEPS[idx - 1]?.id; if (p) setStep(p); };

  useEffect(() => { if (showPreview) window.setTimeout(() => document.getElementById('fc-ob-preview')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }, [showPreview]);
  useEffect(() => { if (step === 'done') window.setTimeout(() => setFire((f) => f + 1), 250); }, [step]);

  const saveTenant = async (fields: Record<string, unknown>, settingsPatch: Record<string, unknown>) => {
    const fresh = await db.from('tenants').select('settings').eq('id', t.id).maybeSingle();
    const current = parseSettings(fresh.data?.settings);
    const merged = { ...current, ...settingsPatch };
    if (settingsPatch.public_site) merged.public_site = { ...(current.public_site || {}), ...(settingsPatch.public_site as object) };
    const { error: e } = await db.from('tenants').update({ ...fields, settings: merged }).eq('id', t.id);
    if (e) throw new Error(e.message);
  };

  const run = async (id: WizardStepId, fn: () => Promise<void>) => {
    setSaving(true); setError(null);
    try { await fn(); ctl.markStep(id, 'done'); refreshTenant(); next(); }
    catch (e: any) { setError(e?.message ? `Não deu para salvar: ${e.message}` : 'Não deu para salvar. Tente de novo.'); }
    finally { setSaving(false); }
  };
  const skip = () => { ctl.markStep(step, 'skip'); next(); };

  const uploadLogo = async (file?: File) => {
    if (!file || !t?.id) return;
    if (file.size > 5 * 1024 * 1024) { setError('A imagem precisa ter até 5 MB.'); return; }
    setUploading(true); setError(null);
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const path = `${t.id}/logo.${ext}`;
      const up = await supabase.storage.from('tenant-assets').upload(path, file, { upsert: true, contentType: file.type });
      if (up.error) throw new Error(up.error.message);
      const { data } = supabase.storage.from('tenant-assets').getPublicUrl(path);
      setLogoUrl(`${data.publicUrl}?t=${Date.now()}`);
    } catch (e: any) { setError(`Não deu para enviar a logo: ${e?.message || 'tente outra imagem'}`); }
    finally { setUploading(false); }
  };

  const steps: Record<WizardStepId, { body: React.ReactNode; onNext?: () => void; nextLabel?: string; skippable?: boolean; highlight?: any }> = {
    welcome: {
      nextLabel: 'Começar',
      body: (
        <div>
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', color: '#fff' }}><Sparkles size={26} /></span>
          <h2 className="mt-5 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]" style={{ color: 'var(--fc-text-900)' }}>
            {firstName ? `Olá, ${firstName}!` : 'Olá!'} Vamos deixar o site do {t?.name || 'seu espaço'} pronto.
          </h2>
          <p className="mt-3 max-w-md text-[16px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
            São 5 passos curtos, uns 3 minutos. Ao lado você vê o seu site de reservas mudando enquanto preenche. Dá para pular qualquer passo e terminar depois.
          </p>
          <ul className="mt-6 space-y-2.5">
            {['Instalar no celular e ligar os avisos', 'Logo e cor do seu espaço', 'Dados, dias de festa e valores', 'Como você quer receber'].map((x) => (
              <li key={x} className="flex items-center gap-2.5 text-[14.5px] font-semibold" style={{ color: 'var(--fc-text-700)' }}>
                <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: 'rgba(18,183,106,0.12)', color: '#12B76A' }}><Check size={14} /></span>{x}
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    app: {
      skippable: true,
      onNext: () => { ctl.markStep('app', push.isSubscribed || install.installed ? 'done' : 'skip'); next(); },
      body: (
        <div>
          <h2 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>FestCore no seu celular</h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>Abra com um toque e fique sabendo na hora de cada visita, contrato assinado e pagamento.</p>
          <div className="mt-6 space-y-3">
            <div className="rounded-2xl border p-4" style={{ borderColor: 'var(--fc-border, #E4E7EC)' }}>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}><Smartphone size={19} /></span>
                <div className="flex-1"><p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Instalar o app</p><p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Fica na tela inicial, como um aplicativo.</p></div>
                {install.installed ? <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#12B76A]"><Check size={15} /> Instalado</span>
                  : install.canInstall ? <button type="button" onClick={() => install.install()} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-white" style={{ background: '#5B50F0' }}><Download size={15} /> Instalar</button> : null}
              </div>
              {!install.installed && !install.canInstall && (
                <div className="mt-3 rounded-xl p-3 text-[13px] leading-relaxed" style={{ background: 'rgba(91,80,240,0.05)', color: 'var(--fc-text-700)' }}>
                  {install.ios
                    ? <>No iPhone, abra no <b>Safari</b>, toque em <Share size={13} className="inline -mt-0.5" /> <b>Compartilhar</b> e depois em <SquarePlus size={13} className="inline -mt-0.5" /> <b>Adicionar à Tela de Início</b>.</>
                    : <>No celular, abra <b>www.festcore.com.br</b> no Chrome e toque em <b>Instalar app</b> (ou no menu ⋮ → <b>Adicionar à tela inicial</b>).</>}
                </div>
              )}
            </div>
            <div className="rounded-2xl border p-4" style={{ borderColor: 'var(--fc-border, #E4E7EC)' }}>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'rgba(236,72,153,0.08)', color: '#EC4899' }}><Bell size={19} /></span>
                <div className="flex-1"><p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Ligar os avisos</p><p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Notificações neste aparelho.</p></div>
                {push.isSubscribed ? <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#12B76A]"><Check size={15} /> Ligados</span>
                  : push.support === 'ok' && push.permission !== 'denied'
                    ? <button type="button" disabled={push.busy} onClick={() => push.subscribeToPush()} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-white disabled:opacity-60" style={{ background: '#EC4899' }}>{push.busy ? <Loader2 size={15} className="animate-spin" /> : <Bell size={15} />} Ligar</button> : null}
              </div>
              {!push.isSubscribed && push.support === 'ios-needs-install' && <p className="mt-3 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>No iPhone, os avisos funcionam depois de instalar o app (passo acima).</p>}
              {!push.isSubscribed && push.permission === 'denied' && <p className="mt-3 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Os avisos estão bloqueados neste navegador. Libere nas configurações do site (cadeado ao lado do endereço).</p>}
              {!push.isSubscribed && push.support === 'unsupported' && <p className="mt-3 text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Este navegador não aceita avisos. Use o Chrome, o Edge ou o app instalado.</p>}
            </div>
          </div>
        </div>
      ),
    },
    brand: {
      skippable: true, highlight: 'brand',
      onNext: () => run('brand', () => saveTenant(logoUrl ? { logo_url: logoUrl.split('?')[0] } : {}, { primary_color: color, slogan: slogan.trim() })),
      body: (
        <div>
          <h2 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>A cara do seu espaço</h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>Logo e cor aparecem no site de reservas e nos contratos.</p>
          <div className="mt-6 space-y-5">
            <Field group label="Logo" hint="PNG ou JPG, até 5 MB. Fundo transparente fica melhor.">
              <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-4 transition hover:bg-black/[0.02]" style={{ borderColor: '#C7C3FF' }}>
                {logoUrl ? <img src={logoUrl} alt="Logo" className="h-16 w-16 rounded-xl bg-white object-contain p-1" style={{ border: '1px solid #EAECF0' }} />
                  : <span className="flex h-16 w-16 items-center justify-center rounded-xl" style={{ background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}><ImagePlus size={24} /></span>}
                <span className="text-[14.5px] font-bold" style={{ color: '#5B50F0' }}>{uploading ? 'Enviando...' : logoUrl ? 'Trocar logo' : 'Escolher imagem'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => uploadLogo(e.target.files?.[0])} disabled={uploading} />
              </label>
            </Field>
            <Field group label="Cor principal">
              <div className="flex flex-wrap items-center gap-2.5">
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Cor ${c}`} className="h-10 w-10 rounded-full transition-transform hover:scale-110"
                          style={{ background: c, boxShadow: color === c ? `0 0 0 3px #fff, 0 0 0 5px ${c}` : 'none' }} />
                ))}
                <label className="relative flex h-10 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold" style={{ borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-700)' }}>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0" /> Outra
                </label>
              </div>
            </Field>
            <Field label="Frase curta (opcional)" hint="Ex.: Sua festa com piscina e área verde">
              <input value={slogan} maxLength={60} onChange={(e) => setSlogan(e.target.value)} className={inputCls} style={inputStyle} placeholder="Uma frase que resume o seu espaço" />
            </Field>
          </div>
        </div>
      ),
    },
    space: {
      skippable: true, highlight: 'space',
      onNext: () => run('space', async () => {
        if (!days.length) throw new Error('escolha pelo menos um dia de festa');
        await saveTenant({ city: city.trim(), state: uf.trim().toUpperCase(), street: street.trim() },
          { public_site: { event_days: days, event_hours: hourFrom && hourTo ? [`${hourFrom} às ${hourTo}`] : [], capacity: Number(capacity) || null } });
      }),
      body: (
        <div>
          <h2 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Dados do espaço</h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>O que o cliente precisa saber antes de reservar.</p>
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-[1fr_88px] gap-3">
              <Field label="Cidade"><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} style={inputStyle} /></Field>
              <Field label="UF"><input value={uf} maxLength={2} onChange={(e) => setUf(e.target.value.toUpperCase())} className={`${inputCls} uppercase`} style={inputStyle} /></Field>
            </div>
            <Field label="Endereço (opcional)" hint="Rua e número. Aparece nos contratos.">
              <input value={street} onChange={(e) => setStreet(e.target.value)} className={inputCls} style={inputStyle} placeholder="Rua, número, bairro" />
            </Field>
            <Field label="Capacidade" hint="Número máximo de convidados.">
              <input value={capacity} inputMode="numeric" onChange={(e) => setCapacity(e.target.value.replace(/\D/g, ''))} className={inputCls} style={inputStyle} placeholder="Ex.: 120" />
            </Field>
            <Field group label="Dias de festa">
              <div className="flex flex-wrap gap-2">
                {WEEK.map(({ d, l }) => {
                  const on = days.includes(d);
                  return <button key={d} type="button" aria-pressed={on} onClick={() => setDays((x) => (on ? x.filter((y) => y !== d) : [...x, d]))}
                                 className="h-11 min-w-[52px] rounded-xl px-3 text-[14px] font-bold transition"
                                 style={on ? { background: '#5B50F0', color: '#fff' } : { background: 'rgba(91,80,240,0.06)', color: '#5B50F0' }}>{l}</button>;
                })}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Das"><input type="time" value={hourFrom} onChange={(e) => setHourFrom(e.target.value)} className={inputCls} style={inputStyle} /></Field>
              <Field label="Até"><input type="time" value={hourTo} onChange={(e) => setHourTo(e.target.value)} className={inputCls} style={inputStyle} /></Field>
            </div>
          </div>
        </div>
      ),
    },
    prices: {
      skippable: true, highlight: 'prices',
      onNext: () => run('prices', () => saveTenant({}, { public_site: { day_prices: dayPrices, price_from: minDayPrice(dayPrices) } })),
      body: (
        <div>
          <h2 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Valores da diária</h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>Preencha só os dias em que você faz festa. Deixe vazio para não mostrar.</p>
          <div className="mt-6 space-y-3">
            {DAY_PRICE_LABELS.map(({ key, label, hint }) => (
              <div key={key} className="flex items-center gap-3 rounded-2xl border p-3 pl-4" style={{ borderColor: 'var(--fc-border, #E4E7EC)' }}>
                <div className="flex-1">
                  <p className="text-[15px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{label}</p>
                  {hint && <p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</p>}
                </div>
                <div className="relative w-36">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>R$</span>
                  <input value={prices[key]} inputMode="decimal" aria-label={`Valor ${label}`} placeholder="0"
                         onChange={(e) => setPrices((p) => ({ ...p, [key]: e.target.value.replace(/[^\d,]/g, '') }))}
                         className={`${inputCls} pl-10 text-right font-bold`} style={inputStyle} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    payments: {
      skippable: true, highlight: 'payments',
      onNext: () => run('payments', async () => {
        if (usePix && !pixKey.trim()) throw new Error('coloque a chave Pix ou desmarque o Pix');
        if (usePix && user?.id) {
          const { error: e } = await db.from('pix_settings').upsert({ user_id: user.id, tenant_id: t.id, pix_key: pixKey.trim(), bank: pixBank.trim(), beneficiary_name: pixName.trim() || t.name }, { onConflict: 'user_id' });
          if (e) throw new Error(e.message);
        }
        await saveTenant({}, { payments: {
          ...(settings.payments || {}), pix: usePix, card: useCard, cash: useCash,
          ...(usePix && pixKey.trim() ? { pix_info: { ...((settings.payments || {}).pix_info || {}), key_type: guessKeyType(pixKey), key: normalizePixKey(pixKey, guessKeyType(pixKey)), bank: pixBank.trim(), beneficiary: pixName.trim() || t.name, city: (settings.payments?.pix_info?.city) || t?.city || '' } } : {}),
        } });
      }),
      body: (
        <div>
          <h2 className="text-[26px] font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Como você recebe</h2>
          <p className="mt-2 text-[15px]" style={{ color: 'var(--fc-text-500)' }}>O dinheiro das reservas vai direto para você. O FestCore não segura valores.</p>
          <div className="mt-6 space-y-3">
            <ChoiceCard on={usePix} onClick={() => setUsePix((v) => !v)} icon={QrCode} title="Pix" text="O cliente paga o sinal com o QR Code da sua chave." />
            <AnimatePresence initial={false}>
              {usePix && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="space-y-3 rounded-2xl p-4" style={{ background: 'rgba(91,80,240,0.04)' }}>
                    <Field label="Chave Pix"><input value={pixKey} onChange={(e) => setPixKey(e.target.value)} className={inputCls} style={inputStyle} placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória" /></Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Banco (opcional)"><input value={pixBank} onChange={(e) => setPixBank(e.target.value)} className={inputCls} style={inputStyle} /></Field>
                      <Field label="Nome de quem recebe"><input value={pixName} onChange={(e) => setPixName(e.target.value)} className={inputCls} style={inputStyle} placeholder={t?.name || ''} /></Field>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <ChoiceCard on={useCard} onClick={() => setUseCard((v) => !v)} icon={CreditCard} title="Cartão (Mercado Pago)" text="Crédito e débito pela sua conta do Mercado Pago. Você conecta a conta em Configurações → Integrações." />
            <ChoiceCard on={useCash} onClick={() => setUseCash((v) => !v)} icon={Banknote} title="Dinheiro" text="Combinado pelo WhatsApp; você lança o valor no contrato do cliente." />
          </div>
        </div>
      ),
    },
    done: {
      nextLabel: 'Conhecer o sistema',
      onNext: () => ctl.finishWizard(true),
      body: (
        <div className="relative">
          <ConfettiBurst fire={fire} count={60} spread={640} />
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'linear-gradient(135deg, #12B76A, #0BA5EC)', color: '#fff' }}><PartyPopper size={26} /></span>
          <h2 className="mt-5 text-[30px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Seu site de reservas está no ar!</h2>
          <p className="mt-3 max-w-md text-[16px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
            Mande o link para os clientes no WhatsApp, no Instagram e nos anúncios.
            {ctl.row && CORE_STEPS.some((s) => !ctl.row!.completed_steps.includes(s)) && ' Os passos que você pulou ficam na lista "Primeiros passos" do Início.'}
          </p>
          {t?.slug && (
            <a href={publicBase(t.slug)} target="_blank" rel="noreferrer"
               className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl border px-4 text-[15px] font-bold" style={{ borderColor: '#C7C3FF', color: '#5B50F0' }}>
              <ExternalLink size={16} /> Abrir meu site
            </a>
          )}
        </div>
      ),
    },
  };

  const cur = steps[step];
  const coreIdx = CORE_STEPS.indexOf(step);
  const buttons = (<>
              {idx > 0 && step !== 'done' && (
                <button type="button" onClick={back} className="flex h-12 w-12 items-center justify-center rounded-xl hover:bg-black/[0.04]" aria-label="Voltar" style={{ color: 'var(--fc-text-700)' }}><ArrowLeft size={20} /></button>
              )}
              {coreIdx >= 0 && (
                <button type="button" onClick={() => setShowPreview((v) => !v)} className="flex h-12 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold lg:hidden" style={{ color: '#5B50F0' }}>
                  <Eye size={17} /> Prévia
                </button>
              )}
              <div className="flex-1" />
              {cur.skippable && <button type="button" onClick={skip} className="h-12 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}><span className="sm:hidden">Pular</span><span className="hidden sm:inline">Pular por agora</span></button>}
              <button type="button" disabled={saving || uploading} onClick={cur.onNext || (() => next())}
                      className="inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-extrabold text-white transition hover:-translate-y-0.5 disabled:opacity-60"
                      style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 12px 24px -12px rgba(91,80,240,0.8)' }}>
                {saving ? <Loader2 size={17} className="animate-spin" /> : null}
                {cur.nextLabel || (step === 'payments' ? 'Concluir' : 'Continuar')} {!saving && <ArrowRight size={17} />}
              </button>
            </>);

  return (
    <motion.div className="fixed inset-0 z-[80] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Configurar o FestCore"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                style={{ background: 'var(--fc-bg, #F6F5FB)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>
      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col px-4 pb-28 pt-4 sm:px-6 lg:pb-10">
        {/* Topo: marca, progresso e fechar */}
        <div className="flex items-center gap-3">
          <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
          <div className="flex flex-1 items-center gap-1.5" aria-label={`Passo ${Math.max(coreIdx + 1, 0)} de ${CORE_STEPS.length}`}>
            {CORE_STEPS.map((s, i) => {
              const done = ctl.row?.completed_steps.includes(s);
              const active = s === step;
              return <span key={s} className="h-1.5 flex-1 rounded-full transition-all duration-500"
                           style={{ background: active ? '#5B50F0' : done ? '#A5A0FF' : 'rgba(91,80,240,0.14)', opacity: i <= coreIdx || done ? 1 : 0.9 }} />;
            })}
          </div>
          <button type="button" onClick={() => ctl.closeWizard()} className="flex h-10 items-center gap-1 rounded-xl px-3 text-[13.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>
            Fazer depois <X size={16} />
          </button>
        </div>

        <div className="mt-6 grid flex-1 items-start gap-10 lg:mt-10 lg:grid-cols-[1fr_300px]">
          <div className="glass-strong rounded-[28px] p-6 sm:p-9">
            {coreIdx >= 0 && <p className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[0.14em]" style={{ color: '#5B50F0' }}>Passo {coreIdx + 1} de {CORE_STEPS.length}</p>}
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.25 }}>
                {cur.body}
              </motion.div>
            </AnimatePresence>
            {error && <p role="alert" className="mt-5 rounded-xl px-4 py-3 text-[14px] font-semibold" style={{ background: '#FEF3F2', color: '#B42318' }}>{error}</p>}

            <div className="mt-8 hidden items-center gap-2 lg:flex">{buttons}</div>
          </div>

          {/* Prévia ao vivo */}
          <div id="fc-ob-preview" className={`${showPreview ? 'block' : 'hidden'} lg:sticky lg:top-10 lg:block`}>
            <p className="mb-3 text-center text-[12.5px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--fc-text-500)' }}>Prévia do seu site</p>
            <SitePreview data={preview} highlight={cur.highlight} />
          </div>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 flex items-center gap-1.5 border-t px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 lg:hidden"
           style={{ background: 'var(--fc-bg, #F6F5FB)', borderColor: 'var(--fc-border, #EAECF0)' }}>{buttons}</div>
    </motion.div>
  );
}
