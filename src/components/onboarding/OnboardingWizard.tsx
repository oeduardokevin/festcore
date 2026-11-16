// Assistente do primeiro acesso (Etapa T, refeito): mostra o que o FestCore faz, como o cliente reserva
// e deixa o site pronto em poucos passos. Cada passo salva na hora; dá para pular e terminar depois.
import { useEffect, useMemo, useState } from 'react';
import { guessKeyType, normalizePixKey } from '@/lib/pix';
import { publicBase } from '@/lib/hosts';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Bell, Check, CheckCircle2, Copy, Download, Eye, FileSignature, Globe, ImagePlus, Loader2, MessageCircle,
  PartyPopper, QrCode, CreditCard, Banknote, ExternalLink, Share, Smartphone, SquarePlus, Sparkles, Wallet, CalendarDays, Users, Palette, X,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useAuth } from '@/hooks/useAuth';
import { useInstallApp } from '@/components/pwa/InstallAppPrompt';
import { useNotificationPermission } from '@/hooks/useContractNotifications';
import { ConfettiBurst } from '@/components/billing/PricingTable';
import { WIZARD_STEPS, CORE_STEPS, type WizardStepId } from '@/lib/onboarding';
import { DAY_PRICE_LABELS, EMPTY_DAY_PRICES, minDayPrice, normalizePublicSite, type DayPrices } from '@/lib/publicSite';
import { brandColorsFrom, removeSolidBackground } from '@/lib/logoTools';
import { TenantLogo } from '@/components/ui/TenantLogo';
import { readContractWithAI } from '@/lib/contractAi';
import { DEFAULT_CONTRACT_RULES, normalizeContractHighlights, normalizeContractRules, type ContractHighlight, type ContractRule } from '@/lib/contractSettings';
import PhoneMock from '@/pages/landing/PhoneMock';
import { CityCombobox, StateSelect } from '@/components/form/RegionFields';
import { cepMask, geocodeAddress, lookupCep, onlyDigits, type Coords } from '@/lib/brazilLocations';
import SitePreview from './SitePreview';
import type { useOnboarding } from '@/hooks/useOnboarding';

type Ctl = ReturnType<typeof useOnboarding>;
const db = supabase as any;
const EASE = [0.22, 1, 0.36, 1] as const;

const COLORS = ['#1F7A5C', '#5B50F0', '#E11D48', '#F97316', '#0EA5E9', '#7C3AED', '#0F766E', '#B45309', '#111827'];
const WEEK = [{ d: 1, l: 'Seg' }, { d: 2, l: 'Ter' }, { d: 3, l: 'Qua' }, { d: 4, l: 'Qui' }, { d: 5, l: 'Sex' }, { d: 6, l: 'Sáb' }, { d: 0, l: 'Dom' }];
const STEP_ICON: Record<WizardStepId, any> = {
  welcome: Sparkles, tour: Eye, brand: Palette, space: CalendarDays, prices: Wallet, payments: QrCode, contract: FileSignature, app: Smartphone, done: PartyPopper,
};
const FEATURES = [
  { icon: Globe, title: 'Site de reservas', text: 'O cliente vê as datas livres e o valor, sem te chamar.', tone: '#5B50F0' },
  { icon: FileSignature, title: 'Contrato no celular', text: 'Sai pronto e é assinado com o dedo.', tone: '#7A5AF8' },
  { icon: QrCode, title: 'Pix do sinal', text: 'Cai direto na sua conta e a data fica sua.', tone: '#12B76A' },
  { icon: CalendarDays, title: 'Agenda sem erro', text: 'Festas, visitas e bloqueios num calendário.', tone: '#2E90FA' },
  { icon: Wallet, title: 'Financeiro', text: 'Entradas, despesas e o que falta receber.', tone: '#F79009' },
  { icon: Bell, title: 'Avisos no celular', text: 'Reserva, contrato e pagamento na hora.', tone: '#EC4899' },
];
const TOUR = [
  { title: 'O cliente escolhe a data', text: 'Ele abre o link do seu espaço e vê os dias livres.', panel: 'A data aparece reservada na sua Agenda.' },
  { title: 'Vê o valor e o sinal', text: 'O preço do dia, o sinal e o restante, sem perguntar.', panel: 'O cliente entra sozinho em Clientes.' },
  { title: 'Assina o contrato', text: 'O contrato sai com os dados dele e é assinado pelo celular.', panel: 'O contrato assinado fica em Contratos.' },
  { title: 'Paga o sinal no Pix', text: 'O dinheiro vai para a sua conta e a data é bloqueada.', panel: 'Você recebe o aviso e o valor entra no Financeiro.' },
];

function parseSettings(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
  return raw as Record<string, any>;
}
const money = (v: string) => { const n = Number(v.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const moneyStr = (n: number | null) => (n ? String(n).replace('.', ',') : '');

function Field({ label, hint, children, group }: { label: string; hint?: string; children: React.ReactNode; group?: boolean }) {
  const Tag = (group ? 'div' : 'label') as any;
  return (
    <Tag className="block" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{hint}</span>}
    </Tag>
  );
}
const inputCls = 'h-12 w-full rounded-xl border bg-white px-3.5 text-[16px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5';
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

function Title({ eyebrow, title, text }: { eyebrow?: string; title: string; text?: string }) {
  return (
    <div>
      {eyebrow && <p className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[0.14em]" style={{ color: '#5B50F0' }}>{eyebrow}</p>}
      <h2 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]" style={{ color: 'var(--fc-text-900)' }}>{title}</h2>
      {text && <p className="mt-2 max-w-lg text-[15.5px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>{text}</p>}
    </div>
  );
}

export function OnboardingWizard({ ctl }: { ctl: Ctl }) {
  const { tenant, refreshTenant } = useTenant();
  const { user } = useAuth();
  const install = useInstallApp();
  const push = useNotificationPermission();
  const reduce = useReducedMotion();
  const t = tenant as any;
  const settings = useMemo(() => parseSettings(t?.settings), [t?.settings]);
  const site = useMemo(() => normalizePublicSite(settings), [settings]);

  const startAt = (ctl.row?.current_step as WizardStepId) || 'welcome';
  const [step, setStep] = useState<WizardStepId>(WIZARD_STEPS.some((s) => s.id === startAt) && startAt !== 'done' ? startAt : 'welcome');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [fire, setFire] = useState(0);
  const [tourStep, setTourStep] = useState(0);
  const [tourPaused, setTourPaused] = useState(false);
  const [copied, setCopied] = useState(false);

  // Formulário (começa com o que já existe)
  const [logoUrl, setLogoUrl] = useState<string | null>(t?.logo_url || null);
  const [uploading, setUploading] = useState(false);
  const [logoNote, setLogoNote] = useState<string | null>(null);
  const [logoColors, setLogoColors] = useState<string[]>([]);
  const [color, setColor] = useState<string>(settings.primary_color || '#1F7A5C');
  const [slogan, setSlogan] = useState<string>(settings.slogan || '');
  const [cep, setCep] = useState<string>(t?.cep || '');
  const [cepBusy, setCepBusy] = useState(false);
  const [city, setCity] = useState<string>(t?.city || '');
  const [uf, setUf] = useState<string>(t?.state || '');
  const [street, setStreet] = useState<string>(t?.street || '');
  const [number, setNumber] = useState<string>(t?.number || '');
  const [neighborhood, setNeighborhood] = useState<string>(t?.neighborhood || '');
  const [complement, setComplement] = useState<string>(t?.complement || '');
  const [coords, setCoords] = useState<Coords | null>(null);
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
  const [pixKey, setPixKey] = useState<string>(pay.pix_info?.key || '');
  const [pixBank, setPixBank] = useState<string>(pay.pix_info?.bank || '');
  const [pixName, setPixName] = useState<string>(pay.pix_info?.beneficiary || '');
  // Contrato e regras: lidos do PDF do espaço pela IA ou escritos à mão
  const hasOwnRules = Array.isArray(settings.contract_rules) && settings.contract_rules.length > 0;
  const [cRules, setCRules] = useState<ContractRule[]>(() => (hasOwnRules ? normalizeContractRules(settings) : []));
  const [cHighlights, setCHighlights] = useState<ContractHighlight[]>(() => normalizeContractHighlights(settings));
  const [cNotes, setCNotes] = useState<string[]>(() => (Array.isArray(settings.contract_notes) ? settings.contract_notes : []));
  const [cTemplate, setCTemplate] = useState<string>('');
  const [cFileName, setCFileName] = useState<string>('');
  const [cReading, setCReading] = useState(false);
  const [newRule, setNewRule] = useState({ title: '', description: '' });

  useEffect(() => {
    if (!user?.id || pixKey) return;
    db.from('pix_settings').select('pix_key, bank, beneficiary_name').eq('user_id', user.id).maybeSingle().then(({ data }: any) => {
      if (data) { setPixKey(data.pix_key || ''); setPixBank(data.bank || ''); setPixName(data.beneficiary_name || ''); }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  // Cores da logo que já existe
  useEffect(() => { if (t?.logo_url) brandColorsFrom(t.logo_url).then(setLogoColors); }, [t?.logo_url]);
  // "Como funciona": os passos trocam sozinhos
  useEffect(() => {
    if (step !== 'tour' || reduce || tourPaused) return;
    const id = window.setTimeout(() => setTourStep((s) => (s + 1) % TOUR.length), 3800);
    return () => window.clearTimeout(id);
  }, [step, tourStep, tourPaused, reduce]);

  const dayPrices: DayPrices = { weekday: money(prices.weekday), friday: money(prices.friday), saturday: money(prices.saturday), sunday: money(prices.sunday) };
  const preview = {
    name: t?.name || '', logoUrl, color, slogan, city: [city, uf].filter(Boolean).join(' / '),
    capacity: Number(capacity) || null, days, hours: hourFrom && hourTo ? `Das ${hourFrom} às ${hourTo}` : '',
    prices: dayPrices, pix: usePix, card: useCard, cash: useCash,
  };

  const idx = WIZARD_STEPS.findIndex((s) => s.id === step);
  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] || '';
  const next = (id?: WizardStepId) => { setError(null); const n = id || WIZARD_STEPS[idx + 1]?.id; if (n) { setStep(n); ctl.goTo(n); document.getElementById('fc-ob-scroll')?.scrollTo({ top: 0, behavior: 'smooth' }); } };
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

  // Logo: tira o fundo liso, envia e sugere a cor a partir dela
  const uploadLogo = async (file?: File) => {
    if (!file || !t?.id) return;
    if (file.size > 5 * 1024 * 1024) { setError('A imagem precisa ter até 5 MB.'); return; }
    setUploading(true); setError(null); setLogoNote(null);
    try {
      const clean = await removeSolidBackground(file);
      const f = clean.file;
      const ext = (f.name.split('.').pop() || 'png').toLowerCase();
      const path = `${t.id}/logo.${ext}`;
      const up = await supabase.storage.from('tenant-assets').upload(path, f, { upsert: true, contentType: f.type });
      if (up.error) throw new Error(up.error.message);
      const { data } = supabase.storage.from('tenant-assets').getPublicUrl(path);
      setLogoUrl(`${data.publicUrl}?t=${Date.now()}`);
      if (clean.removed) setLogoNote('Tiramos o fundo da sua logo para ela ficar bonita em qualquer cor.');
      const cols = await brandColorsFrom(clean.url);
      setLogoColors(cols);
      if (cols[0]) setColor(cols[0]);
    } catch (e: any) { setError(`Não deu para enviar a logo: ${e?.message || 'tente outra imagem'}`); }
    finally { setUploading(false); }
  };

  // CEP → endereço (ViaCEP)
  // CEP preenche rua, bairro, cidade e estado — e já traz a localização para o mapa.
  const fillFromCep = async (v: string) => {
    const d = onlyDigits(v);
    if (d.length !== 8) return;
    setCepBusy(true);
    try {
      const info = await lookupCep(d);
      if (info) {
        if (info.street) setStreet(info.street);
        if (info.neighborhood) setNeighborhood(info.neighborhood);
        if (info.state) setUf(info.state.toUpperCase());
        if (info.city) setCity(info.city);
        setCoords(info.coords);
      }
    } catch { /* sem internet: preenche à mão */ }
    finally { setCepBusy(false); }
  };

  const readContract = async (file?: File) => {
    if (!file || !t?.id) return;
    setCReading(true); setError(null); setCFileName(file.name);
    try {
      const r = await readContractWithAI(t.id, { file });
      if (r.rules.length) setCRules(r.rules);
      if (r.highlights.length) setCHighlights(r.highlights);
      if (r.notes.length) setCNotes(r.notes);
      if (r.template && r.template.length > 200) setCTemplate(r.template);
    } catch (e: any) { setError(e?.message || 'Não deu para ler o contrato. Você pode escrever as regras abaixo.'); }
    finally { setCReading(false); }
  };
  const addOwnRule = () => {
    if (!newRule.title.trim() || !newRule.description.trim()) return;
    setCRules((r) => [...r, { id: `rule-${Date.now()}`, title: newRule.title.trim(), description: newRule.description.trim() }]);
    setNewRule({ title: '', description: '' });
  };

  const siteUrl = t?.slug ? publicBase(t.slug) : '';
  const copyLink = async () => { try { await navigator.clipboard.writeText(siteUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* */ } };

  const steps: Record<WizardStepId, { body: React.ReactNode; onNext?: () => void; nextLabel?: string; skippable?: boolean; highlight?: any; preview?: boolean }> = {
    welcome: {
      nextLabel: 'Vamos começar',
      body: (
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-bold" style={{ background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}>
            <Sparkles size={14} /> Uns 3 minutos · dá para pular qualquer passo
          </span>
          <h2 className="mt-5 text-[30px] font-extrabold leading-[1.08] tracking-tight sm:text-[38px]" style={{ color: 'var(--fc-text-900)' }}>
            {firstName ? `Olá, ${firstName}!` : 'Olá!'} Vamos deixar o {t?.name || 'seu espaço'} recebendo reservas.
          </h2>
          <p className="mt-3 max-w-lg text-[16px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
            Veja o que você passa a ter. Nos próximos passos você coloca a logo, os valores e como recebe — e o site já fica no ar.
          </p>
          <ul className="mt-7 grid gap-2.5 sm:grid-cols-2">
            {FEATURES.map((f, i) => (
              <motion.li key={f.title} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.05, duration: 0.4, ease: EASE }}
                         className="flex items-start gap-3 rounded-2xl border p-3.5" style={{ borderColor: 'var(--fc-border, #EAECF0)', background: 'var(--fc-surface, #fff)' }}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${f.tone}14`, color: f.tone }}><f.icon size={19} /></span>
                <span><span className="block text-[14.5px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{f.title}</span><span className="block text-[13px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{f.text}</span></span>
              </motion.li>
            ))}
          </ul>
          <button type="button" onClick={() => next('tour')} className="mt-5 inline-flex h-11 items-center gap-1.5 text-[14.5px] font-bold" style={{ color: '#5B50F0' }}>
            <Eye size={16} /> Ver como o cliente reserva
          </button>
        </div>
      ),
    },
    tour: {
      nextLabel: 'Configurar meu espaço',
      body: (
        <div>
          <Title eyebrow="Como funciona" title="Assim o seu cliente reserva" text="Você manda o link do seu espaço no WhatsApp ou no Instagram. O resto acontece sozinho." />
          <div className="mt-6 grid items-center gap-6 sm:grid-cols-[260px_1fr]">
            <div className="mx-auto"><PhoneMock step={tourStep} /></div>
            <div>
              <ol className="space-y-2">
                {TOUR.map((s, i) => {
                  const on = i === tourStep;
                  return (
                    <li key={s.title}>
                      <button type="button" onClick={() => { setTourStep(i); setTourPaused(true); }} aria-current={on ? 'step' : undefined}
                              className="flex w-full gap-3 rounded-2xl p-3 text-left transition-colors"
                              style={{ background: on ? 'var(--fc-surface, #fff)' : 'transparent', boxShadow: on ? '0 12px 30px -20px rgba(49,46,129,0.45)' : 'none' }}>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[13px] font-extrabold"
                              style={{ background: on ? 'linear-gradient(135deg, #5B50F0, #7A5AF8)' : 'rgba(91,80,240,0.1)', color: on ? '#fff' : '#5B50F0' }}>{i + 1}</span>
                        <span className="min-w-0">
                          <span className="block text-[15px] font-extrabold" style={{ color: on ? 'var(--fc-text-900)' : 'var(--fc-text-700)' }}>{s.title}</span>
                          {on && <span className="block text-[13.5px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{s.text}</span>}
                          {on && <span className="mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ background: 'rgba(18,183,106,0.1)', color: '#027A48' }}><CheckCircle2 size={12} /> {s.panel}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      ),
    },
    brand: {
      skippable: true, highlight: 'brand', preview: true,
      onNext: () => run('brand', () => saveTenant(logoUrl ? { logo_url: logoUrl.split('?')[0] } : {}, { primary_color: color, slogan: slogan.trim() })),
      body: (
        <div>
          <Title title="A cara do seu espaço" text="A logo e a cor aparecem no site de reservas, nos contratos e no seu painel." />
          <div className="mt-6 space-y-5">
            <Field group label="Logo" hint="PNG ou JPG até 5 MB. Se tiver fundo branco, a gente tira para você.">
              <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-4 transition hover:bg-black/[0.02]" style={{ borderColor: '#C7C3FF' }}>
                <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl"
                      style={{ backgroundColor: '#fff', backgroundImage: 'linear-gradient(45deg,#F2F4F7 25%,transparent 25%,transparent 75%,#F2F4F7 75%),linear-gradient(45deg,#F2F4F7 25%,transparent 25%,transparent 75%,#F2F4F7 75%)', backgroundSize: '12px 12px', backgroundPosition: '0 0,6px 6px', border: '1px solid #EAECF0' }}>
                  {uploading ? <Loader2 size={22} className="animate-spin text-[#5B50F0]" /> : logoUrl ? <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-1" /> : <ImagePlus size={24} className="text-[#5B50F0]" />}
                </span>
                <span>
                  <span className="block text-[15px] font-bold" style={{ color: '#5B50F0' }}>{uploading ? 'Preparando a logo…' : logoUrl ? 'Trocar logo' : 'Escolher imagem'}</span>
                  <span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Do celular ou do computador</span>
                </span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => uploadLogo(e.target.files?.[0])} disabled={uploading} />
              </label>
              {logoNote && <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#027A48' }}><Check size={14} /> {logoNote}</p>}
            </Field>
            <Field group label="Cor principal">
              {logoColors.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Da sua logo:</span>
                  {logoColors.map((c) => (
                    <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c}
                            className="inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold"
                            style={{ borderColor: color === c ? c : 'var(--fc-border, #E4E7EC)', boxShadow: color === c ? `0 0 0 3px ${c}26` : 'none', color: 'var(--fc-text-700)' }}>
                      <i className="h-5 w-5 rounded-full" style={{ background: c }} /> {color === c ? 'Escolhida' : 'Usar'}
                    </button>
                  ))}
                </div>
              )}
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
      skippable: true, highlight: 'space', preview: true,
      onNext: () => run('space', async () => {
        if (!uf) throw new Error('escolha o estado do seu espaço');
        if (city.trim().length < 2) throw new Error('escolha a cidade do seu espaço');
        if (!street.trim() || !number.trim()) throw new Error('preencha a rua e o número do seu espaço');
        if (!days.length) throw new Error('escolha pelo menos um dia de festa');
        const address = {
          cep: onlyDigits(cep) || null,
          city: city.trim(),
          state: uf.trim().toUpperCase(),
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim() || null,
          neighborhood: neighborhood.trim() || null,
        };
        // Guarda a localização junto do endereço: é o que coloca o espaço no mapa.
        const point = coords || (await geocodeAddress(address).catch(() => null));
        await saveTenant(
          { ...address, ...(point ? { latitude: point.lat, longitude: point.lng } : {}) },
          { public_site: { event_days: days, event_hours: hourFrom && hourTo ? [`${hourFrom} às ${hourTo}`] : [], capacity: Number(capacity) || null } },
        );
      }),
      body: (
        <div>
          <Title title="Onde e quando" text="Endereço completo do espaço: vai nos contratos, no seu site e ajuda o cliente a chegar." />
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-[150px_1fr] gap-3">
              <Field label="CEP" hint="Preenche o resto sozinho.">
                <div className="relative">
                  <input value={cep} inputMode="numeric" maxLength={9} placeholder="00000-000"
                         onChange={(e) => { const v = cepMask(e.target.value); setCep(v); setCoords(null); if (onlyDigits(v).length === 8) fillFromCep(v); }}
                         className={inputCls} style={inputStyle} />
                  {cepBusy && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#5B50F0]" />}
                </div>
              </Field>
              <Field label="Rua"><input value={street} onChange={(e) => { setStreet(e.target.value); setCoords(null); }} className={inputCls} style={inputStyle} placeholder="Rua ou avenida" /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Número"><input value={number} onChange={(e) => { setNumber(e.target.value); setCoords(null); }} className={inputCls} style={inputStyle} placeholder="Nº" /></Field>
              <Field label="Complemento" hint="Opcional."><input value={complement} onChange={(e) => setComplement(e.target.value)} className={inputCls} style={inputStyle} placeholder="Galpão, bloco…" /></Field>
              <Field label="Bairro"><input value={neighborhood} onChange={(e) => { setNeighborhood(e.target.value); setCoords(null); }} className={inputCls} style={inputStyle} /></Field>
            </div>
            <div className="grid grid-cols-[104px_1fr] gap-3">
              <StateSelect tone="app" value={uf} onChange={(v) => { setUf(v); setCity(''); setCoords(null); }} />
              <CityCombobox tone="app" uf={uf} value={city} onChange={(v) => { setCity(v); setCoords(null); }} />
            </div>
            <Field label="Capacidade" hint="Máximo de convidados.">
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
      skippable: true, highlight: 'prices', preview: true,
      onNext: () => run('prices', () => saveTenant({}, { public_site: { day_prices: dayPrices, price_from: minDayPrice(dayPrices) } })),
      body: (
        <div>
          <Title title="Quanto custa cada dia" text="Preencha só os dias em que você faz festa. Datas especiais, feriados e pacotes (Réveillon, Natal) dá para colocar depois em Site de reservas." />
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
      skippable: true, highlight: 'payments', preview: true,
      onNext: () => run('payments', async () => {
        if (usePix && !pixKey.trim()) throw new Error('coloque a chave Pix ou desmarque o Pix');
        if (usePix && user?.id) {
          const { error: e } = await db.from('pix_settings').upsert({ user_id: user.id, tenant_id: t.id, pix_key: pixKey.trim(), bank: pixBank.trim(), beneficiary_name: pixName.trim() || t.name }, { onConflict: 'user_id' });
          if (e) throw new Error(e.message);
        }
        await saveTenant({}, { payments: {
          ...(settings.payments || {}), pix: usePix, card: useCard, cash: useCash,
          ...(usePix && pixKey.trim() ? { pix_info: { ...((settings.payments || {}).pix_info || {}), key_type: guessKeyType(pixKey), key: normalizePixKey(pixKey, guessKeyType(pixKey)), bank: pixBank.trim(), beneficiary: pixName.trim() || t.name, city: (settings.payments?.pix_info?.city) || city || t?.city || '' } } : {}),
        } });
      }),
      body: (
        <div>
          <Title title="Como você recebe" text="O dinheiro das reservas vai direto para você. O FestCore não segura valores." />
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
            <ChoiceCard on={useCard} onClick={() => setUseCard((v) => !v)} icon={CreditCard} title="Cartão (Mercado Pago)" text="Crédito e débito pela sua conta do Mercado Pago. Você conecta depois em Configurações → Recebimentos." />
            <ChoiceCard on={useCash} onClick={() => setUseCash((v) => !v)} icon={Banknote} title="Dinheiro" text="Combinado pelo WhatsApp; você lança o valor no contrato do cliente." />
          </div>
        </div>
      ),
    },
    contract: {
      skippable: true,
      nextLabel: cRules.length ? 'Salvar contrato e regras' : 'Continuar',
      onNext: () => run('contract', () => saveTenant({}, {
        contract_rules: cRules.length ? cRules : DEFAULT_CONTRACT_RULES,
        contract_highlights: cHighlights,
        contract_notes: cNotes,
        ...(cTemplate ? { contract_template: cTemplate, contract_template_file_name: cFileName, contract_template_updated_at: new Date().toISOString() } : {}),
      })),
      body: (
        <div>
          <Title eyebrow="Contrato" title="Seu contrato e as regras do espaço"
                 text="Envie o contrato que você já usa. A IA monta o seu modelo e separa as regras — na assinatura, o cliente lê e marca “Li e concordo” em cada uma." />
          <div className="mt-6 space-y-5">
            <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-4 transition hover:bg-black/[0.02]" style={{ borderColor: '#C7C3FF' }}>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl" style={{ background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}>
                {cReading ? <Loader2 size={22} className="animate-spin" /> : <FileSignature size={24} />}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold" style={{ color: '#5B50F0' }}>
                  {cReading ? 'Lendo o seu contrato… (até 1 minuto)' : cFileName ? 'Enviar outro contrato' : 'Importar meu contrato (PDF)'}
                </span>
                <span className="block truncate text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>
                  {cFileName && !cReading ? cFileName : 'O PDF que você manda hoje para os clientes assinarem'}
                </span>
              </span>
              <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={cReading} onChange={(e) => readContract(e.target.files?.[0])} />
            </label>
            {cTemplate && (
              <p className="flex items-start gap-1.5 text-[13px] font-semibold" style={{ color: '#027A48' }}>
                <Check size={15} className="mt-0.5 shrink-0" /> Modelo do contrato pronto: os dados do cliente, a data e os valores entram sozinhos em cada novo contrato.
              </p>
            )}

            {cHighlights.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Avisos em destaque</p>
                {cHighlights.map((h) => (
                  <div key={h.id} className="flex items-start gap-3 rounded-2xl border p-3"
                       style={h.tone === 'warning' ? { borderColor: '#FECDCA', background: '#FEF3F2' } : { borderColor: 'var(--fc-border, #EAECF0)', background: 'var(--fc-surface, #fff)' }}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-bold" style={{ color: h.tone === 'warning' ? '#B42318' : 'var(--fc-text-900)' }}>{h.title}</p>
                      <p className="text-[13px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{h.description}</p>
                    </div>
                    <button type="button" aria-label={`Tirar o aviso ${h.title}`} onClick={() => setCHighlights((x) => x.filter((y) => y.id !== h.id))}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-300)' }}><X size={16} /></button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[13.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>
                Regras do espaço {cRules.length > 0 && <span style={{ color: 'var(--fc-text-500)' }}>· {cRules.length}</span>}
              </p>
              {!cRules.length && (
                <p className="rounded-2xl border p-3 text-[13px]" style={{ borderColor: 'var(--fc-border, #EAECF0)', color: 'var(--fc-text-500)' }}>
                  Importe o contrato ou escreva as regras abaixo (ex.: horário, som, limpeza, decoração). Se pular, usamos regras gerais que você muda depois em Configurações → Contrato e regras.
                </p>
              )}
              {cRules.map((r, i) => (
                <div key={r.id} className="flex items-start gap-3 rounded-2xl border p-3" style={{ borderColor: 'var(--fc-border, #EAECF0)', background: 'var(--fc-surface, #fff)' }}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] font-extrabold" style={{ background: 'rgba(91,80,240,0.1)', color: '#5B50F0' }}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{r.title}</p>
                    <p className="text-[13px] leading-snug" style={{ color: 'var(--fc-text-500)' }}>{r.description}</p>
                  </div>
                  <button type="button" aria-label={`Tirar a regra ${r.title}`} onClick={() => setCRules((x) => x.filter((y) => y.id !== r.id))}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-black/[0.05]" style={{ color: 'var(--fc-text-300)' }}><X size={16} /></button>
                </div>
              ))}
              <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--fc-border, #EAECF0)' }}>
                <input value={newRule.title} onChange={(e) => setNewRule((n) => ({ ...n, title: e.target.value }))} placeholder="Nova regra (ex.: Som e ruído)" className={inputCls} style={inputStyle} />
                <textarea value={newRule.description} onChange={(e) => setNewRule((n) => ({ ...n, description: e.target.value }))} rows={2}
                          placeholder="O que o cliente precisa saber e aceitar" className={`${inputCls} mt-2 h-auto resize-y py-2.5`} style={inputStyle} />
                <button type="button" onClick={addOwnRule} disabled={!newRule.title.trim() || !newRule.description.trim()}
                        className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-white disabled:opacity-40" style={{ background: '#5B50F0' }}>
                  <Check size={16} /> Adicionar regra
                </button>
              </div>
            </div>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Tudo isso dá para mudar depois em Configurações → Contrato e regras.</p>
          </div>
        </div>
      ),
    },
    app: {
      skippable: true,
      onNext: () => { ctl.markStep('app', push.isSubscribed || install.installed ? 'done' : 'skip'); next(); },
      body: (
        <div>
          <Title title="O FestCore no seu bolso" text="Abra com um toque e fique sabendo na hora de cada reserva, contrato assinado e pagamento." />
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
                    : <>No celular, abra <b>app.festcore.com.br</b> no Chrome e toque em <b>Instalar app</b> (ou no menu ⋮ → <b>Adicionar à tela inicial</b>).</>}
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
    done: {
      nextLabel: 'Conhecer o sistema',
      onNext: () => ctl.finishWizard(true),
      body: (
        <div className="relative">
          <ConfettiBurst fire={fire} count={60} spread={640} />
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'linear-gradient(135deg, #12B76A, #0BA5EC)', color: '#fff' }}><PartyPopper size={26} /></span>
          <h2 className="mt-5 text-[30px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Seu site de reservas está no ar!</h2>
          <p className="mt-2 max-w-md text-[15.5px] leading-relaxed" style={{ color: 'var(--fc-text-500)' }}>
            Mande o link para os clientes no WhatsApp, no Instagram e nos anúncios.
            {ctl.row && CORE_STEPS.some((s) => !ctl.row!.completed_steps.includes(s)) && ' O que você pulou fica em "Primeiros passos", no Início.'}
          </p>
          {siteUrl && (
            <div className="mt-6 rounded-2xl border p-4" style={{ borderColor: '#C7C3FF', background: 'rgba(91,80,240,0.04)' }}>
              <div className="flex items-center gap-3">
                <TenantLogo logo={logoUrl} name={t?.name} color={color} size={44} />
                <span className="min-w-0"><span className="block text-[12px] font-bold uppercase tracking-wide" style={{ color: '#5B50F0' }}>Seu link</span>
                  <span className="block truncate text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{siteUrl.replace(/^https?:\/\//, '')}</span></span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button type="button" onClick={copyLink} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border bg-white text-[13.5px] font-bold" style={{ borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-900)' }}>
                  {copied ? <><Check size={15} className="text-[#12B76A]" /> Copiado</> : <><Copy size={15} /> Copiar</>}
                </button>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Veja as datas livres e reserve sua festa no ${t?.name || 'nosso espaço'}: ${siteUrl}`)}`} target="_blank" rel="noopener noreferrer"
                   className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold text-white" style={{ background: '#16A34A' }}><MessageCircle size={15} /> WhatsApp</a>
                <a href={siteUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border bg-white text-[13.5px] font-bold" style={{ borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-text-900)' }}><ExternalLink size={15} /> Abrir</a>
              </div>
            </div>
          )}
          <p className="mt-6 text-[13px] font-extrabold uppercase tracking-[0.12em]" style={{ color: 'var(--fc-text-500)' }}>Próximos passos</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[
              { icon: Users, t: 'Cadastrar um cliente', d: 'Ou espere a primeira reserva pelo site.', to: '/clients?new=1' },
              { icon: Globe, t: 'Deixar o site do seu jeito', d: 'Fotos, modelos e textos com IA.', to: '/site' },
            ].map((a) => (
              <a key={a.t} href={`/${t?.slug}${a.to}`} onClick={() => ctl.finishWizard(false)}
                 className="flex items-start gap-3 rounded-2xl border p-3.5 transition-colors hover:bg-black/[0.02]" style={{ borderColor: 'var(--fc-border, #E4E7EC)' }}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}><a.icon size={18} /></span>
                <span><span className="block text-[14.5px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{a.t}</span><span className="block text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>{a.d}</span></span>
              </a>
            ))}
          </div>
        </div>
      ),
    },
  };

  const cur = steps[step];
  const coreIdx = CORE_STEPS.indexOf(step);
  const doneCount = ctl.row ? CORE_STEPS.filter((s) => ctl.row!.completed_steps.includes(s)).length : 0;
  const buttons = (<>
    {idx > 0 && step !== 'done' && (
      <button type="button" onClick={back} className="flex h-12 w-12 items-center justify-center rounded-xl hover:bg-black/[0.04]" aria-label="Voltar" style={{ color: 'var(--fc-text-700)' }}><ArrowLeft size={20} /></button>
    )}
    {cur.preview && (
      <button type="button" onClick={() => setShowPreview((v) => !v)} className="flex h-12 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold xl:hidden" style={{ color: '#5B50F0' }}>
        <Eye size={17} /> Prévia
      </button>
    )}
    <div className="flex-1" />
    {cur.skippable && <button type="button" onClick={skip} className="h-12 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}><span className="sm:hidden">Pular</span><span className="hidden sm:inline">Pular por agora</span></button>}
    <button type="button" disabled={saving || uploading || cReading} onClick={cur.onNext || (() => next())}
            className="inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-extrabold text-white transition hover:-translate-y-0.5 disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)', boxShadow: '0 12px 24px -12px rgba(91,80,240,0.8)' }}>
      {saving ? <Loader2 size={17} className="animate-spin" /> : null}
      {cur.nextLabel || 'Continuar'} {!saving && <ArrowRight size={17} />}
    </button>
  </>);

  return (
    <motion.div className="fixed inset-0 z-[80] flex" role="dialog" aria-modal="true" aria-label="Configurar o FestCore"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: 'var(--fc-bg, #F6F5FB)' }}>
      <div className="fc-aurora" aria-hidden="true"><span /></div>

      {/* Lista de passos (computador) */}
      <aside className="relative hidden w-[290px] shrink-0 flex-col border-r px-5 py-6 lg:flex" style={{ borderColor: 'var(--fc-border, #EAECF0)', background: 'var(--fc-surface, #fff)' }}>
        <div className="flex items-center gap-3">
          <TenantLogo logo={logoUrl} name={t?.name} color={color} size={42} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{t?.name || 'Seu espaço'}</span>
            <span className="block text-[12px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>Configuração · {doneCount} de {CORE_STEPS.length}</span>
          </span>
        </div>
        <div className="fc-track mt-4 h-1.5"><i style={{ width: `${(doneCount / CORE_STEPS.length) * 100}%`, background: '#5B50F0' }} /></div>
        <nav className="mt-6 flex-1 space-y-1 overflow-y-auto" aria-label="Passos">
          {WIZARD_STEPS.map((s, i) => {
            const Icon = STEP_ICON[s.id];
            const active = s.id === step;
            const done = ctl.row?.completed_steps.includes(s.id) || (i < idx && !CORE_STEPS.includes(s.id));
            return (
              <button key={s.id} type="button" onClick={() => { setStep(s.id); ctl.goTo(s.id); }} aria-current={active ? 'step' : undefined}
                      className="relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-black/[0.03]"
                      style={active ? { background: 'rgba(91,80,240,0.08)' } : undefined}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                      style={{ background: done ? 'rgba(18,183,106,0.12)' : active ? '#5B50F0' : 'rgba(16,24,40,0.05)', color: done ? '#12B76A' : active ? '#fff' : 'var(--fc-text-500)' }}>
                  {done && !active ? <Check size={15} strokeWidth={3} /> : <Icon size={15} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-bold" style={{ color: active ? 'var(--fc-text-900)' : 'var(--fc-text-700)' }}>{s.title}</span>
                  <span className="block truncate text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{s.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <button type="button" onClick={() => ctl.closeWizard()} className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-semibold hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-500)' }}>
          Fazer depois <X size={15} />
        </button>
      </aside>

      <div id="fc-ob-scroll" className="relative flex-1 overflow-y-auto">
        {/* Topo (celular e tablet) */}
        <div className="sticky top-0 z-10 flex items-center gap-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] lg:hidden" style={{ background: 'var(--fc-bg, #F6F5FB)' }}>
          <TenantLogo logo={logoUrl} name={t?.name} color={color} size={34} rounded={11} />
          <div className="flex flex-1 items-center gap-1" aria-label={`Passo ${idx + 1} de ${WIZARD_STEPS.length}`}>
            {WIZARD_STEPS.map((s, i) => (
              <span key={s.id} className="h-1.5 flex-1 rounded-full transition-all duration-500"
                    style={{ background: i === idx ? '#5B50F0' : i < idx || ctl.row?.completed_steps.includes(s.id) ? '#A5A0FF' : 'rgba(91,80,240,0.14)' }} />
            ))}
          </div>
          <button type="button" onClick={() => ctl.closeWizard()} className="flex h-10 items-center gap-1 rounded-xl px-2 text-[13px] font-semibold" style={{ color: 'var(--fc-text-500)' }}>
            Depois <X size={15} />
          </button>
        </div>

        <div className={`mx-auto grid w-full gap-8 px-4 pb-32 pt-2 sm:px-8 lg:pb-12 lg:pt-12 ${cur.preview ? 'max-w-5xl xl:grid-cols-[1fr_280px]' : 'max-w-3xl'}`}>
          <div>
            <div className="mb-3 flex items-center gap-2 text-[12.5px] font-bold lg:hidden" style={{ color: 'var(--fc-text-500)' }}>
              {(() => { const Icon = STEP_ICON[step]; return <Icon size={14} style={{ color: '#5B50F0' }} />; })()}
              {WIZARD_STEPS[idx].title}{coreIdx >= 0 && ` · passo ${coreIdx + 1} de ${CORE_STEPS.length}`}
            </div>
            <div className="glass-strong rounded-[28px] p-6 sm:p-9">
              <AnimatePresence mode="wait">
                <motion.div key={step} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.28, ease: EASE }}>
                  {cur.body}
                </motion.div>
              </AnimatePresence>
              {error && <p role="alert" className="mt-5 rounded-xl px-4 py-3 text-[14px] font-semibold" style={{ background: '#FEF3F2', color: '#B42318' }}>{error}</p>}
              <div className="mt-8 hidden items-center gap-2 lg:flex">{buttons}</div>
            </div>
          </div>

          {cur.preview && (
            <div id="fc-ob-preview" className={`${showPreview ? 'block' : 'hidden'} xl:sticky xl:top-12 xl:block xl:self-start`}>
              <p className="mb-3 text-center text-[12.5px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--fc-text-500)' }}>Prévia do seu site</p>
              <SitePreview data={preview} highlight={cur.highlight} />
            </div>
          )}
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 flex items-center gap-1.5 border-t px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 lg:hidden"
           style={{ background: 'var(--fc-bg, #F6F5FB)', borderColor: 'var(--fc-border, #EAECF0)' }}>{buttons}</div>
    </motion.div>
  );
}
