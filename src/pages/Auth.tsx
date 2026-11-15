import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import {
  Eye, EyeOff, Mail, Lock, Loader2, ArrowRight,
  CheckCircle2, Calendar, FileText, TrendingUp,
} from "lucide-react";

const BTN_BG = "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)";
const PANEL_BG = "linear-gradient(145deg, #3730A3 0%, #5B50F0 58%, #7C3AED 100%)";

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [resetEmail, setResetEmail] = useState("");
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

      if (!user) { navigate("/cadastro"); return; }

      const { data: adminData } = await (supabase as any)
        .from("platform_admins").select("id").eq("user_id", user.id).maybeSingle();
      if (adminData) { navigate("/admin"); return; }

      const { data: membership } = await (supabase as any)
        .from("tenant_members")
        .select("tenant_id, tenants(slug)")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

      const tenantSlug = (membership as any)?.tenants?.slug;
      if (!tenantSlug) { navigate("/cadastro"); return; }
      localStorage.setItem("tenant_slug", tenantSlug);
      navigate(`/${tenantSlug}/dashboard`);
    } catch (error: any) {
      clearTimeout(safetyTimer);
      setShowPassword(false);
      toast({ title: "Erro ao entrar", description: getSafeErrorMessage(error), variant: "destructive" });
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

  return (
    <>
      <style>{`
        @keyframes auth-enter {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .auth-enter { animation: auth-enter 0.42s cubic-bezier(0.16, 1, 0.3, 1) both; }

        @keyframes auth-fa {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50%       { transform: translateY(-26px) rotate(10deg); }
        }
        @keyframes auth-fb {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50%       { transform: translateY(-38px) rotate(-8deg); }
        }
        @keyframes auth-fc {
          0%, 100% { transform: translateY(0) scale(1); }
          50%       { transform: translateY(-18px) scale(1.06); }
        }
        @keyframes auth-fp {
          0%, 100% { opacity: 0.10; }
          50%       { opacity: 0.28; }
        }
        .auth-fa { animation: auth-fa 9s ease-in-out infinite; }
        .auth-fb { animation: auth-fb 13s ease-in-out infinite 1.5s; }
        .auth-fc { animation: auth-fc 8s ease-in-out infinite 3s; }
        .auth-fd { animation: auth-fb 11s ease-in-out infinite 0.5s; }
        .auth-fp { animation: auth-fp 6s ease-in-out infinite; }

        .afield {
          display: block;
          width: 100%;
          height: 48px;
          padding: 0 14px 0 44px;
          background: #F9FAFB;
          border: 1.5px solid #E5E7EB;
          border-radius: 12px;
          font-size: 14px;
          color: #111827;
          outline: none;
          transition: border-color 0.18s, box-shadow 0.18s, background 0.18s;
          box-sizing: border-box;
        }
        .afield:focus {
          background: #fff;
          border-color: #5B50F0;
          box-shadow: 0 0 0 3.5px rgba(91, 80, 240, 0.12);
        }
        .afield::placeholder { color: #9CA3AF; }
        .afield-pr { padding-right: 44px; }
        .afield-plain { padding-left: 14px; }
      `}</style>

      <div className="flex min-h-screen">

        {/* ── Left decorative panel (desktop only) ── */}
        <div
          className="hidden lg:flex lg:w-[46%] xl:w-[48%] relative overflow-hidden flex-col items-center justify-center"
          style={{ background: PANEL_BG }}
        >
          {/* Floating bg shapes */}
          <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
            <div className="auth-fa absolute -top-20 -right-20 w-[420px] h-[420px] rounded-full"
                 style={{ border: "52px solid rgba(255,255,255,0.07)" }} />
            <div className="auth-fb absolute bottom-10 -left-16 w-72 h-72 rounded-full"
                 style={{ background: "rgba(255,255,255,0.055)" }} />
            <div className="auth-fc absolute top-[38%] left-12 w-24 h-24 rounded-full"
                 style={{ background: "rgba(255,255,255,0.09)" }} />
            <div className="auth-fa absolute top-20 right-16 w-16 h-16 rounded-2xl rotate-[18deg]"
                 style={{ background: "rgba(255,255,255,0.09)" }} />
            <div className="auth-fd absolute bottom-24 right-12 w-10 h-10 rounded-xl rotate-45"
                 style={{ background: "rgba(255,255,255,0.13)" }} />
            <div className="auth-fp absolute top-1/2 left-1/3 w-3 h-3 rounded-full bg-white/40" />
            <div className="auth-fp absolute top-1/4 right-1/3 w-2.5 h-2.5 rounded-full bg-white/50" style={{ animationDelay: "2s" }} />
            <div className="auth-fp absolute bottom-1/3 left-[52%] w-2 h-2 rounded-full bg-white/30" style={{ animationDelay: "4s" }} />
            <div className="absolute inset-0"
                 style={{ background: "radial-gradient(ellipse at 55% 42%, rgba(255,255,255,0.06) 0%, transparent 62%)" }} />
          </div>

          {/* Brand content */}
          <div className="relative z-10 flex flex-col items-center text-center px-10 max-w-[360px]">
            {/* Logo */}
            <div
              className="w-[68px] h-[68px] rounded-[20px] flex items-center justify-center mb-7 shadow-2xl"
              style={{ background: "rgba(255,255,255,0.14)", backdropFilter: "blur(14px)", border: "1px solid rgba(255,255,255,0.22)" }}
            >
              <img src="/images/festcore-logo-transparent.png" alt="FestCore" className="h-12 w-12 object-contain drop-shadow-lg" />
            </div>

            <h1 className="text-[38px] font-extrabold text-white tracking-tight leading-none">FestCore</h1>
            <p className="mt-3 text-white/55 text-sm leading-relaxed max-w-[210px]">
              Gestão inteligente para espaços de festas
            </p>

            {/* Feature cards */}
            <div className="mt-9 flex flex-col gap-2.5 w-full">
              {[
                { Icon: FileText,   label: "Contratos & Orçamentos", desc: "Assine digital, cobre rápido" },
                { Icon: Calendar,   label: "Agenda & Visitas",        desc: "Nunca perca uma data" },
                { Icon: TrendingUp, label: "Financeiro com IA",       desc: "DRE, fluxo e alertas automáticos" },
              ].map(({ Icon, label, desc }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-2xl px-4 py-3 text-left"
                  style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.08)" }}
                >
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                       style={{ background: "rgba(255,255,255,0.15)" }}>
                    <Icon size={16} className="text-white" />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="text-white/90 text-xs font-semibold leading-tight">{label}</p>
                    <p className="text-white/45 text-[11px] mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Trial highlight */}
            <div
              className="mt-7 w-full rounded-2xl px-4 py-4 text-left"
              style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.10)" }}
            >
              <p className="text-white/90 text-[13px] font-bold leading-snug">Teste grátis por 7 dias</p>
              <p className="text-white/60 text-[12px] leading-relaxed mt-1">
                Todos os recursos liberados durante o teste. Depois, escolha o plano que combina com o seu espaço.
              </p>
            </div>
          </div>
        </div>

        {/* ── Right form panel ── */}
        <div className="flex-1 flex items-center justify-center px-5 py-12" style={{ background: "#F7F8FA" }}>
          <div className="w-full max-w-[400px]">

            {/* Mobile logo */}
            <div className="flex flex-col items-center mb-10 lg:hidden">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 shadow-xl"
                   style={{ background: BTN_BG }}>
                <img src="/images/festcore-logo-transparent.png" alt="FestCore" className="h-10 w-10 object-contain" />
              </div>
              <h1 className="text-xl font-extrabold" style={{ color: "#111827" }}>FestCore</h1>
              <p className="text-sm text-gray-400 mt-1">Gestão para espaços de festas</p>
            </div>

            {/* White card */}
            <div className="bg-white rounded-[28px] shadow-xl border border-gray-100 p-8">

              {/* Animated content — key changes on every distinct state */}
              <div key={`${mode}-${resetSent}`} className="auth-enter">

                {/* ─── LOGIN ─── */}
                {mode === "login" && (
                  <>
                    <div className="mb-7">
                      <h2 className="text-[26px] font-extrabold tracking-tight leading-tight" style={{ color: "#111827" }}>
                        Bem-vindo de volta
                      </h2>
                      <p className="text-gray-400 text-sm mt-1.5">Entre na sua conta para continuar</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                      {/* Email */}
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-gray-400 mb-1.5">
                          E-mail
                        </label>
                        <div className="relative">
                          <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                          <input
                            type="email"
                            className="afield"
                            placeholder="seu@email.com"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            required
                            autoComplete="email"
                          />
                        </div>
                      </div>

                      {/* Password */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-gray-400">
                            Senha
                          </label>
                          <button
                            type="button"
                            onClick={() => setMode("reset")}
                            className="text-[12px] font-semibold hover:underline transition-colors"
                            style={{ color: "#5B50F0" }}
                          >
                            Esqueci a senha
                          </button>
                        </div>
                        <div className="relative">
                          <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                          <input
                            type={showPassword ? "text" : "password"}
                            className="afield afield-pr"
                            placeholder="••••••••"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                            autoComplete="current-password"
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

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 mt-2 transition-opacity disabled:opacity-70 active:scale-[0.98]"
                        style={{ background: BTN_BG, boxShadow: "0 4px 16px rgba(91,80,240,0.30)" }}
                      >
                        {loading ? (
                          <><Loader2 size={16} className="animate-spin" /> Entrando...</>
                        ) : (
                          <>Entrar <ArrowRight size={15} /></>
                        )}
                      </button>
                    </form>

                    <div className="flex items-center gap-3 my-6">
                      <div className="flex-1 h-px bg-gray-100" />
                      <span className="text-[11px] text-gray-300 font-bold uppercase tracking-widest">ou</span>
                      <div className="flex-1 h-px bg-gray-100" />
                    </div>

                    <Link
                      to="/cadastro"
                      className="group flex items-center justify-center gap-2 w-full h-12 rounded-2xl text-sm font-bold transition-all duration-200 hover:bg-indigo-50"
                      style={{ border: "1.5px solid #DDD8FF", color: "#5B50F0" }}
                    >
                      Criar conta gratuita
                      <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                    </Link>

                    <p className="mt-6 text-center text-xs text-gray-400">
                      <Link to="/termos" className="hover:text-gray-600 hover:underline">Termos de Uso</Link>
                      <span className="mx-2">·</span>
                      <Link to="/privacidade" className="hover:text-gray-600 hover:underline">Política de Privacidade</Link>
                    </p>
                  </>
                )}

                {/* ─── RESET — form ─── */}
                {mode === "reset" && !resetSent && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMode("login")}
                      className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-700 transition-colors mb-6 font-medium"
                    >
                      ← Voltar
                    </button>
                    <h2 className="text-[26px] font-extrabold tracking-tight leading-tight mb-1.5" style={{ color: "#111827" }}>
                      Redefinir senha
                    </h2>
                    <p className="text-sm text-gray-400 mb-6 leading-relaxed">
                      Informe seu e-mail e enviaremos um link de redefinição.
                    </p>
                    <div className="relative mb-4">
                      <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        type="email"
                        className="afield"
                        placeholder="seu@email.com"
                        value={resetEmail}
                        onChange={e => setResetEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                    <button
                      onClick={handleResetPassword}
                      disabled={!resetEmail}
                      className="w-full h-12 rounded-2xl text-sm font-bold text-white flex items-center justify-center transition-opacity disabled:opacity-40 active:scale-[0.98]"
                      style={{ background: BTN_BG, boxShadow: "0 4px 16px rgba(91,80,240,0.25)" }}
                    >
                      Enviar link de redefinição
                    </button>
                  </>
                )}

                {/* ─── RESET — sent ─── */}
                {mode === "reset" && resetSent && (
                  <div className="text-center py-4">
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5"
                      style={{ background: "#F0FDF4", border: "1.5px solid #BBF7D0" }}
                    >
                      <CheckCircle2 size={30} className="text-green-600" />
                    </div>
                    <h2 className="text-xl font-extrabold mb-2" style={{ color: "#111827" }}>E-mail enviado!</h2>
                    <p className="text-sm text-gray-400 mb-7 max-w-[260px] mx-auto leading-relaxed">
                      Verifique sua caixa de entrada e clique no link para redefinir sua senha.
                    </p>
                    <button
                      onClick={() => { setMode("login"); setResetSent(false); }}
                      className="text-sm font-bold transition-colors hover:underline"
                      style={{ color: "#5B50F0" }}
                    >
                      ← Voltar ao login
                    </button>
                  </div>
                )}

              </div>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
