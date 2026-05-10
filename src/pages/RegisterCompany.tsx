import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { Sparkles, Loader2, ArrowLeft, ArrowRight, Check, AlertTriangle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";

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
    <div className="flex items-center gap-0 mb-8">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="flex items-center flex-1 last:flex-none">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-all duration-300"
            style={{
              background: i < current ? "#4F46E5" : i === current ? "linear-gradient(135deg, #4F46E5, #7C3AED)" : "#E5E7EB",
              color: i <= current ? "#fff" : "#9CA3AF",
            }}
          >
            {i < current ? <Check size={14} /> : i + 1}
          </div>
          <span className={`ml-2 text-xs font-medium ${i <= current ? "text-indigo-700" : "text-gray-400"}`}>
            {LABELS[i]}
          </span>
          {i < total - 1 && (
            <div
              className="flex-1 h-0.5 mx-3 rounded-full transition-all duration-300"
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
  const { refreshTenant } = useTenant();
  const [step, setStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false); // BUG-018

  // Se o usuário já tem uma empresa vinculada, manda direto pro Dashboard!
  const { tenant } = useTenant();
  React.useEffect(() => {
    if (tenant) {
      navigate('/');
    }
  }, [tenant, navigate]);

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
      console.error('[RegisterCompany] Timeout de 15 segundos estourou!');
    }, 15000);

    try {
      console.log('[RegisterCompany] Iniciando handleSubmit');
      let userId;
      
      console.log('[RegisterCompany] getUser...');
      const { data: currentUserData } = await supabase.auth.getUser();
      const currentUser = currentUserData?.user;
      console.log('[RegisterCompany] getUser concluído:', !!currentUser);
      
      if (currentUser) {
         userId = currentUser.id;
         console.log('[RegisterCompany] Usuário já logado. Pulando signUp.');
      } else {
        setLoadingStep('auth');
        console.log('[RegisterCompany] signUp...');
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        });
        console.log('[RegisterCompany] signUp concluído. Erro:', !!authError);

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
          console.log('[RegisterCompany] signInWithPassword...');
          const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          console.log('[RegisterCompany] signInWithPassword concluído. Erro:', !!signInError);

          if (signInError || !signInData.session) {
            setLoading(false);
            setLoadingStep(null);
            setSuccess(true);
            return;
          }
          userId = signInData.user.id;
        }
      }

      console.log('[RegisterCompany] Gerando slug...');
      const slug = await generateUniqueSlug(companyName || name);
      console.log('[RegisterCompany] Slug gerado:', slug);

      console.log('[RegisterCompany] Geocoding...');
      const addressStr = [street, number, neighborhood, city, state, 'Brasil'].filter(Boolean).join(', ');
      const coords = await geocodeAddress(addressStr);
      console.log('[RegisterCompany] Geocoding concluído:', coords);

      setLoadingStep('tenant');
      console.log('[RegisterCompany] Criando tenant...');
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
      console.log('[RegisterCompany] Criar tenant concluído. Erro:', !!tenantError);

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

      console.log('[RegisterCompany] Usando userId:', userId);

      if (!userId) {
        setError('Sessão não encontrada. Tente fazer login manualmente.');
        return;
      }

      setLoadingStep('membership');
      console.log('[RegisterCompany] Criando membership...');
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
      console.log('[RegisterCompany] Criando onboarding...');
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

      console.log('[RegisterCompany] Cadastro 100% finalizado. Redirecionando...');
      clearTimeout(safetyTimer);
      if (timedOut) return; // BUG-012: don't navigate if timeout already fired

      // FORÇAR A ATUALIZAÇÃO DO ESTADO GLOBAL!
      await refreshTenant();

      navigate('/');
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

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12"
      style={{ background: "linear-gradient(135deg, #F0F0FF 0%, #FAF5FF 50%, #FFF0F5 100%)" }}>
      <div className="w-full max-w-[500px]">

        {/* Logo */}
        {/* Header with Logout */}
        <div className="flex items-center justify-between mb-8 w-full">
          <div className="flex flex-col items-start">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mb-2 shadow-lg"
              style={{ background: "linear-gradient(135deg, #4F46E5, #9333EA)" }}
            >
              <Sparkles size={24} className="text-white" strokeWidth={1.5} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight" style={{ color: "#111827" }}>
              FestCore
            </h1>
            <p className="text-sm text-gray-500 mt-1">Cadastre sua empresa e comece o trial gratuito</p>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = '/auth';
            }}
            className="px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-900 transition-colors"
          >
            Sair
          </button>
        </div>

        {/* Success screen */}
        {success && (
          <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={32} color="#16A34A" />
            </div>
            <h2 className="text-xl font-extrabold mb-2" style={{ color: '#0F1117' }}>
              Empresa cadastrada!
            </h2>
            <p className="text-sm mb-5" style={{ color: '#667085' }}>
              Verifique seu e-mail para confirmar o cadastro e acessar a plataforma.
            </p>
            <a
              href="/auth"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white"
              style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
            >
              Ir para o login →
            </a>
          </div>
        )}

        {/* Card */}
        {!success && (
        <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-8">
          <StepIndicator current={step} total={3} />

          {/* Step 0 — Account */}
          {step === 0 && (
            <form onSubmit={handleNext} className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900 mb-4">Crie sua conta</h2>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Nome completo</Label>
                <Input value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome" required className="h-11 rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">E-mail</Label>
                <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required className="h-11 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3 relative">
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Senha</Label>
                  <div className="relative">
                    <Input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required minLength={6} className="h-11 rounded-xl pr-10" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Confirmar</Label>
                  <div className="relative">
                    <Input type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="••••••••" required className="h-11 rounded-xl pr-10" />
                    {/* BUG-018: eye toggle for confirm password */}
                    <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                {password && confirmPassword && password !== confirmPassword && (
                  <div className="col-span-2 text-xs font-semibold mt-1 flex items-center gap-1.5" style={{ color: '#C01048' }}>
                    <AlertTriangle size={14} /> As senhas digitadas não são iguais
                  </div>
                )}
              </div>
              <Button type="submit" className="w-full h-11 rounded-xl gap-2 text-white border-0" style={{ background: "linear-gradient(135deg, #4F46E5, #7C3AED)" }}>
                Próximo <ArrowRight size={15} />
              </Button>
            </form>
          )}

          {/* Step 1 — Company */}
          {step === 1 && (
            <form onSubmit={handleNext} className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900 mb-4">Dados da empresa</h2>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Nome da empresa</Label>
                <Input value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Espaço Festas Exemplo" required className="h-11 rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">CNPJ</Label>
                <Input value={cnpj} onChange={e => setCnpj(cnpjMask(e.target.value))} placeholder="00.000.000/0000-00" className="h-11 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Telefone</Label>
                  <Input value={phone} onChange={e => setPhone(phoneMask(e.target.value))} placeholder="(00) 00000-0000" className="h-11 rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">E-mail comercial</Label>
                  <Input type="email" value={companyEmail} onChange={e => setCompanyEmail(e.target.value)} placeholder="contato@empresa.com" className="h-11 rounded-xl" />
                </div>
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="outline" onClick={handleBack} className="flex-1 h-11 rounded-xl gap-2">
                  <ArrowLeft size={15} /> Voltar
                </Button>
                <Button type="submit" className="flex-1 h-11 rounded-xl gap-2 text-white border-0" style={{ background: "linear-gradient(135deg, #4F46E5, #7C3AED)" }}>
                  Próximo <ArrowRight size={15} />
                </Button>
              </div>
            </form>
          )}

          {/* Step 2 — Address */}
          {step === 2 && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900 mb-4">Endereço do espaço</h2>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">CEP</Label>
                <div className="relative">
                  <Input
                    value={cep}
                    onChange={e => handleCepChange(e.target.value)}
                    placeholder="00000-000"
                    required
                    className="h-11 rounded-xl pr-10"
                  />
                  {cepLoading && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-gray-400" />}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Rua</Label>
                <Input value={street} onChange={e => setStreet(e.target.value)} placeholder="Rua / Avenida" className="h-11 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Número</Label>
                  <Input value={number} onChange={e => setNumber(e.target.value)} placeholder="123" className="h-11 rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Complemento</Label>
                  <Input value={complement} onChange={e => setComplement(e.target.value)} placeholder="Sala, andar…" className="h-11 rounded-xl" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Bairro</Label>
                <Input value={neighborhood} onChange={e => setNeighborhood(e.target.value)} placeholder="Bairro" className="h-11 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Cidade</Label>
                  <Input value={city} onChange={e => setCity(e.target.value)} placeholder="Cidade" required className="h-11 rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Estado</Label>
                  <Input value={state} onChange={e => setState(e.target.value)} placeholder="UF" maxLength={2} className="h-11 rounded-xl uppercase" />
                </div>
              </div>
              {error && (
                <div className="flex items-center gap-2 p-3 rounded-xl text-sm font-medium"
                     style={{ background: '#FFF1F3', color: '#C01048', border: '1px solid #FECDD6' }}>
                  <AlertTriangle size={15} />
                  {error}
                </div>
              )}
              <div className="flex gap-3">
                <Button type="button" variant="outline" onClick={handleBack} className="flex-1 h-11 rounded-xl gap-2" disabled={loading}>
                  <ArrowLeft size={15} /> Voltar
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-11 rounded-xl gap-2 text-white border-0"
                  style={{ background: loading ? "#6366F1" : "linear-gradient(135deg, #4F46E5, #7C3AED)" }}
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {
  loadingStep === 'auth' && 'Criando conta...'
}

{
  loadingStep === 'tenant' && 'Criando empresa...'
}

{
  loadingStep === 'membership' && 'Vinculando usuário...'
}

{
  loadingStep === 'onboarding' && 'Preparando painel...'
}
                    </span>
                  ) : <><Check size={15} /> Finalizar cadastro</>}
                </Button>
              </div>
            </form>
          )}
        </div>
        )}

        <p className="text-center text-xs text-gray-400 mt-6">
          Já tem uma conta?{" "}
          <Link to="/auth" className="font-semibold hover:underline" style={{ color: "#4F46E5" }}>
            Fazer login
          </Link>
        </p>
      </div>
    </div>
  );
}
