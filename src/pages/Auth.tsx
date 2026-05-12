import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { Eye, EyeOff, Mail, Lock, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    const safetyTimer = setTimeout(() => {
      setLoading(false);
      toast({
        title: "Tempo esgotado",
        description: "O servidor demorou muito para responder. Verifique sua conexão ou tente limpar o cache do navegador.",
        variant: "destructive",
      });
    }, 10000);

    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const user = authData?.user;
      clearTimeout(safetyTimer);

      if (!user) {
        navigate("/cadastro");
        return;
      }

      const { data: adminData } = await (supabase as any)
        .from("platform_admins")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (adminData) {
        navigate("/admin");
        return;
      }

      const { data: membership } =
  await (supabase as any)
    .from("tenant_members")
    .select(`
      tenant_id,
      tenants (
        slug
      )
    `)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

const tenantSlug =
  (membership as any)?.tenants?.slug;

if (!tenantSlug) {

  navigate("/cadastro");

  return;

}

localStorage.setItem(
  "tenant_slug",
  tenantSlug
);

navigate(`/${tenantSlug}/dashboard`);
    } catch (error: any) {
      clearTimeout(safetyTimer);
      setShowPassword(false); // BUG-017: hide password after failed login attempt
      toast({
        title: "Erro ao entrar",
        description: getSafeErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetEmail) return;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: `${window.location.origin}/auth?mode=update-password`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (error: any) {
      toast({ title: "Erro", description: getSafeErrorMessage(error), variant: "destructive" });
    }
  };

  if (mode === 'reset') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-6">
        <div className="w-full max-w-[400px]">
          {resetSent ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 size={28} color="#16A34A" />
              </div>
              <h2 className="text-xl font-extrabold mb-2" style={{ color: '#0F1117' }}>E-mail enviado!</h2>
              <p className="text-sm mb-5" style={{ color: '#667085' }}>
                Verifique sua caixa de entrada e clique no link para redefinir sua senha.
              </p>
              <button
                onClick={() => { setMode('login'); setResetSent(false); }}
                className="text-sm font-semibold"
                style={{ color: '#5B50F0' }}
              >
                ← Voltar ao login
              </button>
            </div>
          ) : (
            <div>
              <button
                onClick={() => setMode('login')}
                className="text-sm mb-5 flex items-center gap-1"
                style={{ color: '#667085' }}
              >
                ← Voltar
              </button>
              <h2 className="text-xl font-extrabold mb-1" style={{ color: '#0F1117' }}>Redefinir senha</h2>
              <p className="text-sm mb-5" style={{ color: '#667085' }}>
                Digite seu e-mail e enviaremos um link de redefinição.
              </p>
              <input
                type="email"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full border rounded-xl px-4 py-3 text-sm outline-none mb-3"
                style={{ borderColor: '#EAECF0' }}
              />
              <button
                onClick={handleResetPassword}
                disabled={!resetEmail}
                className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}
              >
                Enviar link de redefinição
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @keyframes festaFloatA {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-24px) rotate(12deg); }
        }
        @keyframes festaFloatB {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-36px) rotate(-10deg); }
        }
        @keyframes festaFloatC {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-18px) scale(1.06); }
        }
        @keyframes festaPulse {
          0%, 100% { opacity: 0.12; }
          50% { opacity: 0.28; }
        }
        .festa-a { animation: festaFloatA 9s ease-in-out infinite; }
        .festa-b { animation: festaFloatB 12s ease-in-out infinite 1.5s; }
        .festa-c { animation: festaFloatC 8s ease-in-out infinite 3s; }
        .festa-d { animation: festaFloatB 11s ease-in-out infinite 0.5s; }
        .festa-pulse { animation: festaPulse 6s ease-in-out infinite; }
      `}</style>

      <div className="flex min-h-screen bg-white">

        {/* ─── Left animated art panel (desktop only) ─── */}
        <div
          className="hidden lg:flex lg:w-1/2 xl:w-[52%] relative overflow-hidden items-center justify-center"
          style={{ background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 55%, #9333EA 100%)" }}
        >
          {/* Floating shapes */}
          <div className="absolute inset-0 pointer-events-none select-none">
            {/* Large ring — top right */}
            <div
              className="festa-a absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full"
              style={{ border: "48px solid rgba(255,255,255,0.08)" }}
            />
            {/* Medium filled circle — lower left */}
            <div
              className="festa-b absolute bottom-16 -left-20 w-72 h-72 rounded-full"
              style={{ background: "rgba(255,255,255,0.07)" }}
            />
            {/* Small filled circle — center */}
            <div
              className="festa-c absolute top-1/3 left-16 w-28 h-28 rounded-full"
              style={{ background: "rgba(255,255,255,0.10)" }}
            />
            {/* Rotated square — center right */}
            <div
              className="festa-a absolute top-28 right-20 w-20 h-20 rounded-2xl rotate-[18deg]"
              style={{ background: "rgba(255,255,255,0.10)" }}
            />
            {/* Small square — bottom right */}
            <div
              className="festa-d absolute bottom-28 right-14 w-12 h-12 rounded-xl rotate-45"
              style={{ background: "rgba(255,255,255,0.14)" }}
            />
            {/* Tiny dots */}
            <div className="festa-pulse absolute top-1/2 left-1/3 w-3.5 h-3.5 rounded-full bg-white/40" />
            <div className="festa-pulse absolute top-1/4 right-1/3 w-2.5 h-2.5 rounded-full bg-white/50" style={{ animationDelay: "2s" }} />
            <div className="festa-pulse absolute bottom-1/3 left-1/2 w-2 h-2 rounded-full bg-white/35" style={{ animationDelay: "4s" }} />
            {/* Radial glow */}
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full pointer-events-none"
              style={{ background: "radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%)" }}
            />
          </div>

          {/* Center branding content */}
          <div className="relative z-10 flex flex-col items-center text-center px-16">
            <div
              className="w-24 h-24 rounded-3xl flex items-center justify-center mb-8 shadow-2xl overflow-hidden"
              style={{
                background: "linear-gradient(145deg, rgba(139,92,246,0.96), rgba(91,80,240,0.88) 48%, rgba(79,70,229,0.98))",
                boxShadow: "0 22px 60px rgba(60, 47, 180, 0.34), inset 0 1px 0 rgba(255,255,255,0.24)",
              }}
            >
              <div
                className="w-[72px] h-[72px] rounded-2xl flex items-center justify-center"
                style={{ background: "radial-gradient(circle at 45% 42%, rgba(255,255,255,0.26), rgba(255,255,255,0.06) 52%, transparent 72%)" }}
              >
                <img
                  src="/images/festcore-logo-transparent.png"
                  alt="FestCore CRM"
                  className="w-[58px] h-[58px] object-contain drop-shadow-lg"
                />
              </div>
            </div>
            <h1 className="text-[42px] font-bold text-white tracking-tight leading-none">
              FestCore
            </h1>
            <p className="mt-4 text-white/60 text-base leading-relaxed max-w-[260px]">
              Gestão inteligente para espaços de festas
            </p>

            <div className="mt-10 flex flex-col gap-3 w-full max-w-[240px]">
              {["Contratos & Orçamentos", "Agenda & Visitas", "Financeiro com IA"].map((feat) => (
                <div
                  key={feat}
                  className="flex items-center gap-3 rounded-full px-4 py-2.5"
                  style={{ background: "rgba(255,255,255,0.10)" }}
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-white/70 shrink-0" />
                  <span className="text-white/80 text-sm font-medium">{feat}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ─── Right form panel ─── */}
        <div className="flex-1 flex items-center justify-center px-6 py-12 bg-white">
          <div className="w-full max-w-[400px]">

            {/* Mobile logo */}
            <div className="flex flex-col items-center mb-10 lg:hidden">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-lg overflow-hidden"
                style={{
                  background: "linear-gradient(145deg, rgba(139,92,246,0.96), rgba(91,80,240,0.9) 48%, rgba(79,70,229,0.98))",
                  boxShadow: "0 14px 34px rgba(60, 47, 180, 0.24), inset 0 1px 0 rgba(255,255,255,0.22)",
                }}
              >
                <img
                  src="/images/festcore-logo-transparent.png"
                  alt="FestCore CRM"
                  className="w-11 h-11 object-contain drop-shadow-md"
                />
              </div>
              <h1 className="text-2xl font-bold tracking-tight" style={{ color: "#111827" }}>
                FestCore
              </h1>
            </div>

            {/* Heading */}
            <div className="mb-8">
              <h2 className="text-[28px] font-bold tracking-tight leading-snug" style={{ color: "#111827" }}>
                Bem-vindo de volta 👋
              </h2>
              <p className="text-gray-500 text-sm mt-1.5">
                Entre na sua conta para continuar
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email */}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">
                  E-mail
                </Label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="pl-10 h-11 text-sm rounded-xl border-gray-200"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">
                  Senha
                </Label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="pl-10 pr-10 h-11 text-sm rounded-xl border-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Forgot password */}
              <div className="flex justify-end -mt-1">
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="text-xs font-semibold hover:underline transition-colors"
                  style={{ color: "#4F46E5" }}
                >
                  Esqueci minha senha
                </button>
              </div>

              {/* Submit */}
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 text-sm font-semibold rounded-xl border-0 text-white mt-1"
                style={{
                  background: loading
                    ? "#6366F1"
                    : "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
                }}
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin" />
                    Entrando...
                  </span>
                ) : (
                  "Entrar"
                )}
              </Button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-6">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-xs text-gray-400 font-medium">ou</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* Register link */}
            <Link
              to="/cadastro"
              className="flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold transition-all duration-200 hover:bg-indigo-50"
              style={{ border: "2px solid #4F46E5", color: "#4F46E5" }}
            >
              Cadastrar minha empresa
              <ArrowRight size={15} />
            </Link>

          </div>
        </div>
      </div>
    </>
  );
}
