import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, Lock, ArrowLeft, ArrowRight, MailCheck, Sparkles, CalendarDays, FileSignature, QrCode } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import AuthShowcase from "@/components/auth/AuthShowcase";
import { AuthField, PasswordField, PrimaryButton, passwordStrength } from "@/components/auth/AuthFields";
import { OtpInput } from "@/components/auth/OtpInput";
import { showSplash } from "@/lib/pwa";
import GoogleButton, { OrDivider, useGoogleEnabled } from "@/components/auth/GoogleButton";

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

function loginErrorMessage(error: any): string {
  const msg = String(error?.message || "").toLowerCase();
  if (msg.includes("invalid login credentials")) return "E-mail ou senha incorretos. Confira e tente de novo.";
  if (msg.includes("email not confirmed")) return "Confirme seu e-mail primeiro: abra o link que enviamos para a sua caixa de entrada.";
  if (msg.includes("rate limit") || error?.status === 429) return "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
  if (msg.includes("failed to fetch") || msg.includes("network")) return "Sem conexão com a internet. Verifique e tente de novo.";
  return getSafeErrorMessage(error);
}

export default function Auth() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const codeChecked = useRef(false);

  const googleOn = useGoogleEnabled();
  const emailError = touched.email && email && !isEmail(email) ? "Digite um e-mail válido, como nome@email.com" : "";

  const goAfterAuth = async (user: { id: string } | null | undefined) => {
    if (!user) { navigate("/cadastro"); return; }
    const { data: adminData } = await (supabase as any)
      .from("platform_admins").select("id").eq("user_id", user.id).maybeSingle();
    if (adminData) { showSplash(); navigate("/admin"); return; }

    const { data: membership } = await (supabase as any)
      .from("tenant_members")
      .select("tenant_id, tenants(slug)")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    let tenantSlug = (membership as any)?.tenants?.slug;
    if (!tenantSlug) {
      // Convite aceito por e-mail ou cadastro com confirmação: conclui agora
      const { data: createdSlug } = await (supabase as any).rpc("complete_signup", { p_company: null });
      tenantSlug = createdSlug || null;
    }
    if (!tenantSlug) { navigate("/cadastro"); return; }
    localStorage.setItem("tenant_slug", tenantSlug);
    showSplash();
    navigate(`/${tenantSlug}/dashboard`);
  };

  // Voltou do Google: já está logado, segue para o painel (ou para o cadastro do espaço).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("google")) return;
    setLoading(true);
    supabase.auth.getUser().then(({ data }) => goAfterAuth(data.user)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!isEmail(email)) { setError("Digite seu e-mail."); return; }
    if (!password) { setError("Digite sua senha."); return; }
    setLoading(true);
    setError("");
    const safetyTimer = window.setTimeout(() => {
      setLoading(false);
      setError("O servidor demorou para responder. Verifique sua internet e tente de novo.");
    }, 12000);

    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      window.clearTimeout(safetyTimer);
      await goAfterAuth(authData?.user);
    } catch (err: any) {
      window.clearTimeout(safetyTimer);
      setError(loginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEmail(resetEmail)) { setError("Digite um e-mail válido."); return; }
    setLoading(true);
    setError("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });
      if (error) throw error;
      codeChecked.current = false; setResetCode(""); setNewPassword(""); setResetSent(true);
    } catch (err: any) {
      setError(loginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Alternativa ao link: código de 6 dígitos do e-mail + senha nova na mesma tela
  const handleResetWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetCode.length < 6) { setError("Digite o código de 6 dígitos que chegou no e-mail."); return; }
    if (newPassword.length < 8) { setError("A senha precisa ter pelo menos 8 caracteres."); return; }
    setLoading(true);
    setError("");
    try {
      if (!codeChecked.current) {
        const { error: otpError } = await supabase.auth.verifyOtp({ email: resetEmail.trim(), token: resetCode, type: "recovery" });
        if (otpError) throw new Error("code");
        codeChecked.current = true;
      }
      const { data, error: upError } = await supabase.auth.updateUser({ password: newPassword, data: { must_change_password: false } });
      if (upError) throw upError;
      await goAfterAuth(data?.user);
    } catch (err: any) {
      setError(err?.message === "code"
        ? "Código inválido ou vencido. Confira os números ou peça um novo e-mail."
        : loginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const goReset = () => { setMode("reset"); setResetEmail(email); setResetSent(false); setError(""); };
  const goLogin = () => { setMode("login"); setError(""); };

  return (
    <div className="flex min-h-[100dvh] bg-[#F7F7FC]">
      {/* Painel ilustrativo (computador) */}
      <div className="sticky top-0 hidden h-[100dvh] p-3 lg:block lg:w-[48%] xl:w-[50%]">
        <div className="h-full overflow-hidden rounded-[28px]">
          <AuthShowcase variant="login" />
        </div>
      </div>

      {/* Formulário */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-5 pt-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2 lg:invisible">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight" style={{ color: "#101828" }}>FestCore</span>
          </Link>
          <p className="text-[13.5px]" style={{ color: "#667085" }}>
            Novo por aqui? <Link to="/cadastro" className="font-bold hover:underline underline-offset-2" style={{ color: "#5B50F0" }}>Criar conta grátis</Link>
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-10">
          <div className="w-full max-w-[420px]">
            <AnimatePresence mode="wait">
              {mode === "login" ? (
                <motion.div key="login" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }}>
                  <h1 className="text-[28px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Bem-vindo de volta</h1>
                  <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>Entre para ver a agenda e os contratos do seu espaço.</p>
                  <div className="mt-5 flex flex-wrap gap-2 lg:hidden" aria-hidden="true">
                    {[
                      { icon: CalendarDays, label: "Agenda e visitas", c: "#2E90FA", bg: "#EFF8FF" },
                      { icon: FileSignature, label: "Contrato no celular", c: "#7A5AF8", bg: "#F4F3FF" },
                      { icon: QrCode, label: "Pix e financeiro", c: "#12B76A", bg: "#ECFDF3" },
                    ].map((f, i) => (
                      <motion.span key={f.label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }}
                                   className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: f.bg, color: f.c }}>
                        <f.icon size={14} /> {f.label}
                      </motion.span>
                    ))}
                  </div>

                  {googleOn && (
                    <div className="mt-8">
                      <GoogleButton next="/auth" label="Entrar com Google" onError={setError} />
                      <OrDivider text="ou com e-mail e senha" />
                    </div>
                  )}
                  <form onSubmit={handleSubmit} className={googleOn ? "space-y-5" : "mt-8 space-y-5"} noValidate>
                    <AuthField
                      label="E-mail" icon={Mail} type="email" inputMode="email" autoComplete="email" autoFocus
                      placeholder="seu@email.com" value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(""); }}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      error={emailError}
                    />
                    <div className="space-y-2">
                      <PasswordField
                        label="Senha" icon={Lock} autoComplete="current-password" placeholder="Sua senha"
                        value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }}
                      />
                      <div className="flex justify-end">
                        <button type="button" onClick={goReset} className="text-[13px] font-semibold hover:underline underline-offset-2" style={{ color: "#5B50F0" }}>
                          Esqueci minha senha
                        </button>
                      </div>
                    </div>

                    {error && (
                      <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert"
                                className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>
                        {error}
                      </motion.p>
                    )}

                    <PrimaryButton type="submit" loading={loading}>
                      {loading ? "Entrando..." : <>Entrar <ArrowRight size={17} /></>}
                    </PrimaryButton>
                  </form>

                  <div className="mt-8 rounded-2xl p-4 text-center" style={{ background: "#FFFFFF", border: "1px solid #EAECF0" }}>
                    <p className="text-[14px]" style={{ color: "#475467" }}>Ainda não usa o FestCore?</p>
                    <Link to="/cadastro" className="mt-1 inline-flex items-center gap-1.5 text-[14.5px] font-bold hover:underline underline-offset-2" style={{ color: "#5B50F0" }}>
                      <Sparkles size={15} /> Teste grátis por 14 dias, sem cartão
                    </Link>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="reset" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }}>
                  <button type="button" onClick={goLogin} className="mb-6 inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: "#475467" }}>
                    <ArrowLeft size={16} /> Voltar para o login
                  </button>
                  {resetSent ? (
                    <div>
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "#ECFDF3", color: "#12B76A" }}>
                        <MailCheck size={26} />
                      </span>
                      <h1 className="mt-5 text-[26px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Confira seu e-mail</h1>
                      <p className="mt-2 text-[15px] leading-relaxed" style={{ color: "#667085" }}>
                        Enviamos um e-mail para <b style={{ color: "#101828" }}>{resetEmail}</b>. Toque em "Redefinir senha" no e-mail, ou use o código de 6 dígitos abaixo.
                      </p>
                      <form onSubmit={handleResetWithCode} className="mt-7 space-y-4" noValidate>
                        <p className="text-[13.5px] font-semibold" style={{ color: "#344054" }}>Prefere usar o código? Digite aqui:</p>
                        <OtpInput value={resetCode} onChange={(v) => { setResetCode(v); setError(""); }} />
                        <PasswordField label="Senha nova" icon={Lock} autoComplete="new-password" placeholder="Pelo menos 8 caracteres" showStrength
                                       value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setError(""); }} />
                        {error && <p role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>{error}</p>}
                        <PrimaryButton type="submit" loading={loading} disabled={resetCode.length < 6 || passwordStrength(newPassword).score < 1}>
                          {loading ? "Salvando..." : "Salvar senha nova"}
                        </PrimaryButton>
                      </form>
                      <p className="mt-4 text-[13px]" style={{ color: "#98A2B3" }}>Não chegou? Olhe a caixa de spam ou promoções.</p>
                      <button type="button" onClick={() => setResetSent(false)} className="mt-6 text-[14px] font-semibold" style={{ color: "#5B50F0" }}>
                        Enviar de novo
                      </button>
                    </div>
                  ) : (
                    <>
                      <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Esqueceu a senha?</h1>
                      <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>Sem problema. Digite o e-mail da sua conta e enviaremos um e-mail com um botão e um código para criar uma senha nova.</p>
                      <form onSubmit={handleResetPassword} className="mt-8 space-y-5" noValidate>
                        <AuthField label="E-mail" icon={Mail} type="email" inputMode="email" autoComplete="email" autoFocus
                                   placeholder="seu@email.com" value={resetEmail} onChange={(e) => { setResetEmail(e.target.value); setError(""); }} />
                        {error && <p role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>{error}</p>}
                        <PrimaryButton type="submit" loading={loading}>{loading ? "Enviando..." : "Enviar e-mail"}</PrimaryButton>
                      </form>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <p className="pb-6 text-center text-[12px]" style={{ color: "#98A2B3" }}>
          <Link to="/termos" className="hover:underline">Termos de Uso</Link>
          <span className="mx-2">·</span>
          <Link to="/privacidade" className="hover:underline">Política de Privacidade</Link>
        </p>
      </div>
    </div>
  );
}
