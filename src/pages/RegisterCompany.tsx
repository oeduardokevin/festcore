import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { Loader2, ArrowLeft, ArrowRight, Check, AlertTriangle, CheckCircle2, Eye, EyeOff } from "lucide-react";

// ─── Masks ───────────────────────────────────────────────────────────────────

function cnpjMask(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function phoneMask(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function cepMask(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const encoded = encodeURIComponent(address);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1&countrycodes=br`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    const data = await res.json();
    if (data[0]) return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch (err) {
  console.error(
    '[RegisterCompany] geocode error:',
    err instanceof Error
      ? err.message
      : JSON.stringify(err, null, 2)
  );
}
  return null;
}

function validateEmail(email: string): boolean {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!regex.test(email)) return false;
  const blockedDomains = [
    'tempmail.com', '10minutemail.com', 'guerrillamail.com',
    'mailinator.com', 'trashmail.com', 'yopmail.com',
  ];
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return !blockedDomains.includes(domain);
}

async function generateUniqueSlug(baseName: string): Promise<string> {
  const baseSlug = baseName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 40) || `empresa-${Date.now().toString(36)}`;

  const { data: existing } = await (supabase as any)
    .from('tenants')
    .select('slug')
    .like('slug', `${baseSlug}%`)
    .order('slug');

  if (!existing || existing.length === 0) return baseSlug;
  const usedSlugs = new Set(existing.map((t: any) => t.slug));
  if (!usedSlugs.has(baseSlug)) return baseSlug;
  for (let i = 2; i <= 99; i++) {
    const candidate = `${baseSlug}-${i}`;
    if (!usedSlugs.has(candidate)) return candidate;
  }
  return `${baseSlug}-${Date.now().toString(36)}`;
}

// ─── Step indicator ───────────────────────────────────────────────────────────

function StepIndicator({ current, total }: { current: number; total: number }) {
  const LABELS = ["Conta", "Empresa", "Endereço"];
  return (
    <div className="flex items-center mb-8">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="flex items-center" style={{ flex: i < total - 1 ? "1" : "none" }}>
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300"
              style={{
                background: i < current
                  ? "#4F46E5"
                  : i === current
                    ? "linear-gradient(135deg, #5B50F0, #7A5AF8)"
                    : "#F3F4F6",
                color: i <= current ? "#fff" : "#9CA3AF",
                boxShadow: i === current ? "0 0 0 4px rgba(91,80,240,0.14)" : "none",
              }}
            >
              {i < current ? <Check size={14} /> : i + 1}
            </div>
            <span
              className="text-[10px] font-bold mt-1.5 uppercase tracking-wider transition-colors"
              style={{ color: i <= current ? "#5B50F0" : "#9CA3AF" }}
            >
              {LABELS[i]}
            </span>
          </div>
          {i < total - 1 && (
            <div
              className="flex-1 h-0.5 mx-2 mb-5 rounded-full transition-all duration-500"
              style={{ background: i < current ? "#4F46E5" : "#E5E7EB" }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

import React from "react";
export default function RegisterCompany() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false); // BUG-018

  // Auto-skip step 0 if already logged in
  React.useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setError('');
        setStep(1);
      }
      if (user?.email) setEmail(user.email);
      if (user?.user_metadata?.full_name) setName(user.user_metadata.full_name);
    });
  }, []);

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<
  'auth' |
  'tenant' |
  'membership' |
  'onboarding' |
  null
>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [lastSubmitTime, setLastSubmitTime] = useState<number>(0);

  // Step 0 — Account
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 1 — Company
  const [companyName, setCompanyName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [phone, setPhone] = useState("");
  const [companyEmail, setCompanyEmail] = useState("");

  // Step 2 — Address
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  const handleCepChange = async (value: string) => {
    const masked = cepMask(value);
    setCep(masked);
    const digits = masked.replace(/\D/g, "");
    if (digits.length === 8) {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          setStreet(data.logradouro || "");
          setNeighborhood(data.bairro || "");
          setCity(data.localidade || "");
          setState(data.uf || "");
        }
      } catch (err) {
  console.error(
    '[RegisterCompany] CEP lookup error:',
    err instanceof Error
      ? err.message
      : JSON.stringify(err, null, 2)
  );
}
      setCepLoading(false);
    }
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 0) {
      if (!validateEmail(email)) {
        setError('E-mail inválido. Use um e-mail profissional.');
        return;
      }
      if (password !== confirmPassword) {
        toast({ title: "Senhas não coincidem", variant: "destructive" });
        return;
      }
    }
    setError('');
    setStep(s => s + 1);
  };

  const handleBack = () => {
  setError('');
  setStep(s => s - 1);
};
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const now = Date.now();
    if (loading) return;
    if (now - lastSubmitTime < 5000) {
      setError('Aguarde alguns segundos antes de tentar novamente.');
      return;
    }
    setLastSubmitTime(now);

    if (!validateEmail(email)) {
      setError('E-mail inválido. Use um e-mail profissional.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }
    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (!companyName && !name) {
      setError('Informe o nome da empresa.');
      return;
    }

    setLoading(true);
    setError('');
    
    // BUG-012: safety timer with actionable message + timedOut flag to prevent ghost success-navigation
    let timedOut = false;
    const safetyTimer = setTimeout(() => {
      timedOut = true;
      setLoading(false);
      setError('A operação demorou mais que o esperado. Verifique sua conexão e tente novamente. Se o problema persistir, tente recarregar a página.');
      console.error('[RegisterCompany] Timeout de 15 segundos estourou.');
    }, 15000);

    try {
      let userId;
      
      const { data: currentUserData } = await supabase.auth.getUser();
      const currentUser = currentUserData?.user;
      
      if (currentUser) {
         userId = currentUser.id;
      } else {
        setLoadingStep('auth');
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        });

        if (authError) {
          if (authError.message.includes('rate limit') || (authError as any).status === 429) {
            setError('Muitos cadastros em pouco tempo. Aguarde alguns minutos e tente novamente.');
          } else if (authError.message.includes('already registered')) {
            setError('Este e-mail já está cadastrado. Tente fazer login.');
          } else {
            setError(getSafeErrorMessage(authError));
          }
          return;
        }

        if (!authData.user) {
          setError('Erro ao criar usuário. Tente novamente.');
          return;
        }

        userId = authData.user.id;

        if (!authData.session) {
          const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });

          if (signInError || !signInData.session) {
            setLoading(false);
            setLoadingStep(null);
            setSuccess(true);
            return;
          }
          userId = signInData.user.id;
        }
      }

      const slug = await generateUniqueSlug(companyName || name);

      const addressStr = [street, number, neighborhood, city, state, 'Brasil'].filter(Boolean).join(', ');
      const coords = await geocodeAddress(addressStr);

      setLoadingStep('tenant');
      const tenantId = crypto.randomUUID();
      
      const { error: tenantError } = await (supabase as any)
        .from('tenants')
        .insert({
          id: tenantId,
          name: companyName,
          slug,
          cnpj: cnpj.replace(/\D/g, '') || null,
          phone: phone.replace(/\D/g, '') || null,
          email: companyEmail || email,
          cep: cep.replace(/\D/g, '') || null,
          street: street || null,
          number: number || null,
          complement: complement || null,
          neighborhood: neighborhood || null,
          city: city || null,
          state: state || null,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          plan_status: 'trial',
          plan: 'free',
          trial_ends_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          is_active: true,
        });

      if (tenantError) {
        console.error(
  '[RegisterCompany] tenantError:',
  JSON.stringify(tenantError, null, 2)
);
        if ((tenantError as any).code === '23505' || tenantError.message?.includes('conflict') || (tenantError as any).status === 409) {
          setError('Já existe uma empresa com esse nome. Tente um nome diferente ou faça login.');
        } else {
          const message =
  tenantError?.message ||
  'Erro ao criar empresa.';

setError(message);

toast({
  title: 'Erro',
  description: message,
  variant: 'destructive',
});
        }
        return;
      }

      if (!userId) {
        setError('Sessão não encontrada. Tente fazer login manualmente.');
        return;
      }

      setLoadingStep('membership');
      const { error: memberError } = await supabase
        .from('tenant_members' as any)
        .insert({
          tenant_id: tenantId,
          user_id: userId,
          role: 'owner',
          is_active: true,
        });

      if (memberError) {
        console.error(
  '[RegisterCompany] memberError:',
  JSON.stringify(memberError, null, 2)
);
        setError(`Erro crítico ao vincular sua conta à empresa: ${memberError.message || JSON.stringify(memberError)}`);
        return;
      }

      setLoadingStep('onboarding');
      const { error: onboardingError } = await (supabase as any)
        .from('tenant_onboarding')
        .upsert(
          { tenant_id: tenantId, completed: false, completed_steps: [] },
          { onConflict: 'tenant_id', ignoreDuplicates: true }
        );

      if (onboardingError) {
        console.error(
  '[RegisterCompany] onboardingError:',
  JSON.stringify(onboardingError, null, 2)
);
        // Onboarding não é crítico — continua mesmo se falhar
      }

      clearTimeout(safetyTimer);
      if (timedOut) return; // BUG-012: don't navigate if timeout already fired

      // FORÇAR A ATUALIZAÇÃO DO ESTADO GLOBAL!

      localStorage.setItem(
  "tenant_slug",
  slug
);

navigate(`/${slug}/dashboard`);
    } catch (err: any) {
      clearTimeout(safetyTimer);
      console.error(
  '[RegisterCompany] erro completo:',
  err instanceof Error
    ? err.message
    : JSON.stringify(err, null, 2)
);
      setError('Ocorreu um erro inesperado. Tente novamente.');
    } finally {
  setLoading(false);
  setLoadingStep(null);
}
  };

  const FIELD = "w-full h-11 px-3.5 text-sm rounded-xl border border-gray-200 bg-gray-50 text-gray-900 outline-none transition-all focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 placeholder:text-gray-400";
  const LABEL = "block text-[10px] font-bold uppercase tracking-[0.08em] text-gray-400 mb-1.5";
  const BTN   = "linear-gradient(135deg, #4F46E5, #7C3AED)";

  return (
    <>
      <style>{`
        @keyframes reg-enter {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .reg-enter { animation: reg-enter 0.36s cubic-bezier(0.16, 1, 0.3, 1) both; }
      `}</style>

    <div className="min-h-screen flex items-center justify-center px-4 py-10"
         style={{ background: "linear-gradient(145deg, #EEF2FF 0%, #F5F0FF 55%, #FFF0F9 100%)" }}>
      <div className="w-full max-w-[520px]">

        {/* Top bar */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-md"
                 style={{ background: "linear-gradient(135deg, #4F46E5, #7C3AED)" }}>
              <img src="/images/festcore-logo-transparent.png" alt="FestCore" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight" style={{ color: "#111827" }}>FestCore</p>
              <p className="text-[11px] text-gray-400">Trial gratuito · 7 dias sem cobrança</p>
            </div>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              localStorage.removeItem("tenant_slug");
              navigate('/auth');
            }}
            className="text-sm font-semibold text-gray-400 hover:text-gray-700 px-3 py-2 rounded-xl hover:bg-white/70 transition-all"
          >
            Sair
          </button>
        </div>

        {/* Success */}
        {success && (
          <div className="bg-white rounded-3xl shadow-xl border border-white/80 p-10 text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5"
                 style={{ background: "#F0FDF4", border: "1.5px solid #BBF7D0" }}>
              <CheckCircle2 size={32} className="text-green-600" />
            </div>
            <h2 className="text-xl font-extrabold mb-2" style={{ color: "#111827" }}>Empresa cadastrada!</h2>
            <p className="text-sm text-gray-400 mb-7 leading-relaxed max-w-[280px] mx-auto">
              Verifique seu e-mail para confirmar o cadastro e acessar a plataforma.
            </p>
            <a href="/auth"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold text-white"
               style={{ background: BTN, boxShadow: "0 4px 16px rgba(91,80,240,0.28)" }}>
              Ir para o login →
            </a>
          </div>
        )}

        {/* Main card */}
        {!success && (
          <div className="bg-white rounded-3xl shadow-xl border border-white/80 overflow-hidden">
            <div className="px-8 pt-8 pb-2">
              <StepIndicator current={step} total={3} />
            </div>

            <div className="px-8 pb-8">

              {/* ── Step 0: Conta ── */}
              {step === 0 && (
                <form key="s0" onSubmit={handleNext} className="reg-enter space-y-4">
                  <div className="mb-5">
                    <h2 className="text-xl font-extrabold" style={{ color: "#111827" }}>Crie sua conta</h2>
                    <p className="text-sm text-gray-400 mt-0.5">Acesso pessoal ao sistema</p>
                  </div>

                  <div>
                    <label className={LABEL}>Nome completo</label>
                    <input className={FIELD} value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome" required />
                  </div>
                  <div>
                    <label className={LABEL}>E-mail</label>
                    <input type="email" className={FIELD} value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required autoComplete="email" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL}>Senha</label>
                      <div className="relative">
                        <input type={showPassword ? "text" : "password"} className={`${FIELD} pr-10`} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required minLength={6} autoComplete="new-password" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className={LABEL}>Confirmar</label>
                      <div className="relative">
                        <input type={showConfirmPassword ? "text" : "password"} className={`${FIELD} pr-10`} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="••••••••" required autoComplete="new-password" />
                        <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                          {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                  </div>
                  {password && confirmPassword && password !== confirmPassword && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold -mt-1" style={{ color: "#C01048" }}>
                      <AlertTriangle size={13} /> As senhas digitadas não são iguais
                    </div>
                  )}

                  <button type="submit" className="w-full h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 mt-1 transition-opacity active:scale-[0.98]"
                          style={{ background: BTN, boxShadow: "0 4px 14px rgba(91,80,240,0.28)" }}>
                    Próximo <ArrowRight size={15} />
                  </button>
                </form>
              )}

              {/* ── Step 1: Empresa ── */}
              {step === 1 && (
                <form key="s1" onSubmit={handleNext} className="reg-enter space-y-4">
                  <div className="mb-5">
                    <h2 className="text-xl font-extrabold" style={{ color: "#111827" }}>Dados da empresa</h2>
                    <p className="text-sm text-gray-400 mt-0.5">Informações do seu espaço</p>
                  </div>

                  <div>
                    <label className={LABEL}>Nome da empresa</label>
                    <input className={FIELD} value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Espaço Festas Exemplo" required />
                  </div>
                  <div>
                    <label className={LABEL}>CNPJ <span className="normal-case font-normal text-gray-300">(opcional)</span></label>
                    <input className={FIELD} value={cnpj} onChange={e => setCnpj(cnpjMask(e.target.value))} placeholder="00.000.000/0000-00" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL}>Telefone</label>
                      <input className={FIELD} value={phone} onChange={e => setPhone(phoneMask(e.target.value))} placeholder="(00) 00000-0000" />
                    </div>
                    <div>
                      <label className={LABEL}>E-mail comercial</label>
                      <input type="email" className={FIELD} value={companyEmail} onChange={e => setCompanyEmail(e.target.value)} placeholder="contato@empresa.com" />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button type="button" onClick={handleBack}
                            className="flex-1 h-12 rounded-2xl text-sm font-semibold border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2">
                      <ArrowLeft size={14} /> Voltar
                    </button>
                    <button type="submit"
                            className="flex-1 h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity active:scale-[0.98]"
                            style={{ background: BTN, boxShadow: "0 4px 14px rgba(91,80,240,0.28)" }}>
                      Próximo <ArrowRight size={15} />
                    </button>
                  </div>
                </form>
              )}

              {/* ── Step 2: Endereço ── */}
              {step === 2 && (
                <form key="s2" onSubmit={handleSubmit} className="reg-enter space-y-4">
                  <div className="mb-5">
                    <h2 className="text-xl font-extrabold" style={{ color: "#111827" }}>Endereço do espaço</h2>
                    <p className="text-sm text-gray-400 mt-0.5">Para o mapa de visitas e agendamentos</p>
                  </div>

                  <div>
                    <label className={LABEL}>CEP</label>
                    <div className="relative">
                      <input className={`${FIELD} pr-10`} value={cep} onChange={e => handleCepChange(e.target.value)} placeholder="00000-000" required />
                      {cepLoading && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-gray-400" />}
                    </div>
                  </div>
                  <div>
                    <label className={LABEL}>Rua</label>
                    <input className={FIELD} value={street} onChange={e => setStreet(e.target.value)} placeholder="Rua / Avenida" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL}>Número</label>
                      <input className={FIELD} value={number} onChange={e => setNumber(e.target.value)} placeholder="123" />
                    </div>
                    <div>
                      <label className={LABEL}>Complemento</label>
                      <input className={FIELD} value={complement} onChange={e => setComplement(e.target.value)} placeholder="Sala, andar…" />
                    </div>
                  </div>
                  <div>
                    <label className={LABEL}>Bairro</label>
                    <input className={FIELD} value={neighborhood} onChange={e => setNeighborhood(e.target.value)} placeholder="Bairro" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL}>Cidade</label>
                      <input className={FIELD} value={city} onChange={e => setCity(e.target.value)} placeholder="Cidade" required />
                    </div>
                    <div>
                      <label className={LABEL}>Estado</label>
                      <input className={`${FIELD} uppercase`} value={state} onChange={e => setState(e.target.value)} placeholder="UF" maxLength={2} />
                    </div>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl text-sm font-medium"
                         style={{ background: "#FFF1F3", color: "#C01048", border: "1px solid #FECDD6" }}>
                      <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                      {error}
                    </div>
                  )}

                  <div className="flex gap-3 pt-1">
                    <button type="button" onClick={handleBack} disabled={loading}
                            className="flex-1 h-12 rounded-2xl text-sm font-semibold border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
                      <ArrowLeft size={14} /> Voltar
                    </button>
                    <button type="submit" disabled={loading}
                            className="flex-1 h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity disabled:opacity-70 active:scale-[0.98]"
                            style={{ background: BTN, boxShadow: "0 4px 14px rgba(91,80,240,0.28)" }}>
                      {loading ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          {loadingStep === "auth" && "Criando conta..."}
                          {loadingStep === "tenant" && "Criando empresa..."}
                          {loadingStep === "membership" && "Vinculando..."}
                          {loadingStep === "onboarding" && "Preparando painel..."}
                        </>
                      ) : (
                        <><Check size={15} /> Finalizar cadastro</>
                      )}
                    </button>
                  </div>
                </form>
              )}

            </div>
          </div>
        )}

        <p className="text-center text-xs text-gray-400 mt-5">
          Já tem uma conta?{" "}
          <Link to="/auth" className="font-semibold hover:underline" style={{ color: "#4F46E5" }}>
            Fazer login
          </Link>
        </p>
      </div>
    </div>
    </>
  );
}
