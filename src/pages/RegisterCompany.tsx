import { useEffect, useMemo, useRef, useState } from "react";
import GoogleButton, { OrDivider, useGoogleEnabled } from "@/components/auth/GoogleButton";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { User, Mail, Lock, Building2, MessageCircle, MapPin, ArrowLeft, ArrowRight, MailCheck, Sparkles, ShieldCheck, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { LEGAL_VERSION } from "@/lib/legal";
import { getAttribution } from "@/lib/attribution";
import { hasSignupPending, markSignupPending, trackSignupComplete, trackTrialStart } from "@/lib/metaPixel";
import { track, visitorIdForSignup } from "@/lib/track";
import AuthShowcase from "@/components/auth/AuthShowcase";
import { AuthField, PasswordField, PrimaryButton } from "@/components/auth/AuthFields";
import { OtpInput } from "@/components/auth/OtpInput";
import { CityCombobox, StateSelect } from "@/components/form/RegionFields";

// Cadastro de alta conversão: só o essencial, em 2 passos.
// Passo 1: nome, e-mail e senha. Passo 2: nome do espaço, WhatsApp e cidade/UF.
// CNPJ, endereço, logo e o resto ficam para o primeiro acesso (onboarding).

const BLOCKED_DOMAINS = ["tempmail.com", "10minutemail.com", "guerrillamail.com", "mailinator.com", "trashmail.com", "yopmail.com"];

function phoneMask(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function emailProblem(email: string): string {
  const e = email.trim().toLowerCase();
  if (!e) return "Digite seu e-mail.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return "Digite um e-mail válido, como nome@email.com";
  if (BLOCKED_DOMAINS.includes(e.split("@")[1])) return "Use um e-mail que você acessa sempre (e-mails temporários não são aceitos).";
  const typos: Record<string, string> = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "hotmial.com": "hotmail.com", "hotmail.co": "hotmail.com", "outlok.com": "outlook.com" };
  const dom = e.split("@")[1];
  if (typos[dom]) return `Você quis dizer @${typos[dom]}?`;
  return "";
}

function signupErrorMessage(err: any): string {
  const msg = String(err?.message || "").toLowerCase();
  if (msg.includes("already registered") || msg.includes("already been registered")) return "Este e-mail já tem conta no FestCore. Entre pelo login ou use outro e-mail.";
  if (msg.includes("rate limit") || err?.status === 429) return "Muitos cadastros em pouco tempo. Aguarde alguns minutos e tente de novo.";
  if (msg.includes("password")) return "Escolha uma senha mais forte, com pelo menos 8 caracteres.";
  if (msg.includes("failed to fetch") || msg.includes("network")) return "Sem conexão com a internet. Verifique e tente de novo.";
  return getSafeErrorMessage(err);
}

const STEPS = ["Seu contato", "Seu espaço", "Seu acesso"];

/** Id deste cadastro (um por aba), para atualizar o mesmo registro a cada passo. */
function leadId(): string {
  try {
    let v = sessionStorage.getItem("fc-signup-lead");
    if (!v) { v = crypto.randomUUID(); sessionStorage.setItem("fc-signup-lead", v); }
    return v;
  } catch { return crypto.randomUUID(); }
}

export default function RegisterCompany() {
  const [step, setStep] = useState(0);
  const [alreadyLogged, setAlreadyLogged] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [companyName, setCompanyName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [codeLoading, setCodeLoading] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  const lastSubmit = useRef(0);
  const googleOn = useGoogleEnabled();
  const saveDraft = () => { try { sessionStorage.setItem("fc-signup-draft", JSON.stringify({ name, whatsapp })); } catch { /* sem storage */ } };

  // Métricas do site: quem abriu a tela de cadastro (anônimo; quem já está logado não conta).
  useEffect(() => { track("pagina", "cadastro"); track("cadastro", "aberto"); document.getElementById("fc-static-cad")?.remove(); }, []);

  // Voltou do e-mail já logado e ainda sem empresa: pula para os dados do espaço.
  // Quem já tem espaço (ou é admin) e abre o cadastro começa pelo passo 1, como qualquer visitante.
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !alive) return;
      const db = supabase as any;
      const [{ data: admin }, { data: member }] = await Promise.all([
        db.from("platform_admins").select("id").eq("user_id", user.id).maybeSingle(),
        db.from("tenant_members").select("tenant_id").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle(),
      ]);
      if (!alive || admin || member) return;
      setAlreadyLogged(true);
      setStep(1);
      if (user.email) setEmail(user.email);
      if (user.user_metadata?.full_name) setName(user.user_metadata.full_name);
      try {
        const d = JSON.parse(sessionStorage.getItem("fc-signup-draft") || "null");
        if (d?.whatsapp) setWhatsapp(d.whatsapp);
        if (d?.name && !user.user_metadata?.full_name) setName(d.name);
      } catch { /* sem rascunho */ }
      if (new URLSearchParams(window.location.search).has("google")) track("cadastro", "google-voltou");
    })();
    return () => { alive = false; };
  }, []);

  const errors = useMemo(() => ({
    name: name.trim().length < 3 ? "Digite seu nome completo." : "",
    email: emailProblem(email),
    password: password.length < 8 ? "A senha precisa ter pelo menos 8 caracteres." : "",
    companyName: companyName.trim().length < 2 ? "Digite o nome do seu espaço de festas." : "",
    whatsapp: whatsapp.replace(/\D/g, "").length < 10 ? "Digite o WhatsApp com DDD, como (11) 91234-5678." : "",
    city: city.trim().length < 2 ? "Digite a cidade." : "",
    uf: !uf ? "Escolha o estado." : "",
  }), [name, email, password, companyName, whatsapp, city, uf]);

  const show = (k: keyof typeof errors) => (touched[k] ? errors[k] : "");
  const touch = (k: string) => setTouched((t) => ({ ...t, [k]: true }));

  // Quem voltou do e-mail já logado não precisa do passo "Seu acesso".
  const lastStep = alreadyLogged ? 1 : 2;

  // Guarda o andamento (nome e WhatsApp desde o 1º passo) para o FestCore poder ajudar quem parar no meio.
  const saveLead = (stage: "etapa-2" | "etapa-3" | "enviado" | "conta") => {
    try {
      void (supabase as any).rpc("save_signup_lead", {
        p_id: leadId(), p_visitor: visitorIdForSignup(), p_stage: stage, p_name: name.trim(), p_phone: whatsapp,
        p_email: email.trim() || null, p_space: companyName.trim() || null, p_city: city.trim() || null, p_uf: uf || null,
        p_attr: getAttribution(), p_device: window.matchMedia("(max-width: 767px)").matches ? "celular" : "computador",
      }).then(() => undefined, () => undefined);
    } catch { /* nunca atrapalha o cadastro */ }
  };

  const nextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 0) {
      setTouched((t) => ({ ...t, name: true, whatsapp: true }));
      if (errors.name || errors.whatsapp) return;
      setError(""); track("cadastro", "etapa-2"); saveLead("etapa-2"); setStep(1);
      return;
    }
    setTouched((t) => ({ ...t, companyName: true, city: true, uf: true }));
    if (errors.companyName || errors.city || errors.uf) return;
    setError(""); track("cadastro", "etapa-3"); saveLead("etapa-3"); setStep(2);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alreadyLogged) {
      setTouched((t) => ({ ...t, companyName: true, whatsapp: true, city: true, uf: true }));
      if (errors.companyName || errors.whatsapp || errors.city || errors.uf) return;
    } else {
      setTouched((t) => ({ ...t, email: true, password: true }));
      if (errors.email || errors.password) return;
    }
    if (!acceptedTerms) { setError("Para criar a conta, marque que leu e aceita os Termos de Uso e a Política de Privacidade."); return; }
    if (loading || Date.now() - lastSubmit.current < 4000) return;
    lastSubmit.current = Date.now();
    track("cadastro", "enviado");
    saveLead("enviado");

    setLoading(true);
    setError("");
    let timedOut = false;
    const safety = window.setTimeout(() => {
      timedOut = true;
      setLoading(false);
      setError("Demorou mais que o normal. Verifique sua internet e tente de novo.");
    }, 20000);

    const company = {
      name: companyName.trim(),
      phone: whatsapp,
      email: email.trim(),
      city: city.trim(),
      state: uf,
      accepted_terms_version: LEGAL_VERSION,
      accepted_terms_at: new Date().toISOString(),
      accepted_terms_user_agent: navigator.userAgent.slice(0, 400),
    };

    try {
      let hasSession = alreadyLogged;
      if (!alreadyLogged) {
        setLoadingText("Criando sua conta...");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim(), pending_company: company, signup_attribution: getAttribution(), signup_visitor: visitorIdForSignup() },
            emailRedirectTo: `${window.location.origin}/auth`,
          },
        });
        if (authError) throw authError;
        if (!data.user) throw new Error("Não foi possível criar a conta.");
        // E-mail já cadastrado: o Supabase devolve um usuário sem identidades
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error("already registered");
        }
        markSignupPending();
        hasSession = !!data.session;
      }
      if (timedOut) return;

      if (!hasSession) {
        // Confirmação de e-mail ligada: o espaço é criado quando o e-mail for confirmado
        window.clearTimeout(safety);
        setSentTo(email.trim());
        return;
      }

      setLoadingText("Preparando o seu espaço...");
      const { data: slug, error: rpcError } = await (supabase as any).rpc("complete_signup", { p_company: company });
      window.clearTimeout(safety);
      if (rpcError || !slug) throw rpcError || new Error("Não foi possível criar o espaço.");
      trackTrialStart();
      if (hasSignupPending()) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.id) trackSignupComplete(user.id);
      }
      saveLead("conta");
      localStorage.setItem("tenant_slug", slug);
      window.location.href = `/${slug}/dashboard`;
    } catch (err: any) {
      window.clearTimeout(safety);
      if (!timedOut) setError(signupErrorMessage(err));
    } finally {
      if (!timedOut) setLoading(false);
    }
  };

  // Alternativa ao botão do e-mail: código de 6 dígitos
  const confirmWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentTo || code.length < 6) { setCodeError("Digite o código de 6 dígitos que chegou no e-mail."); return; }
    setCodeLoading(true);
    setCodeError("");
    try {
      const { data: verified, error: otpError } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "signup" });
      if (otpError) { setCodeError("Código inválido ou vencido. Confira os números ou peça um novo e-mail."); return; }
      const { data: slug, error: rpcError } = await (supabase as any).rpc("complete_signup", { p_company: null });
      if (rpcError || !slug) { setCodeError("E-mail confirmado, mas não foi possível preparar o espaço. Entre pelo login."); return; }
      trackTrialStart();
      if (verified.user?.id && hasSignupPending()) trackSignupComplete(verified.user.id);
      localStorage.setItem("tenant_slug", slug);
      window.location.href = `/${slug}/dashboard`;
    } catch {
      setCodeError("Não foi possível confirmar agora. Tente de novo.");
    } finally {
      setCodeLoading(false);
    }
  };

  const resend = async () => {
    if (!sentTo) return;
    setResendState("sending");
    await supabase.auth.resend({ type: "signup", email: sentTo, options: { emailRedirectTo: `${window.location.origin}/auth` } }).catch(() => undefined);
    setResendState("sent");
  };

  const mailApp = sentTo?.endsWith("@gmail.com") ? { label: "Abrir o Gmail", href: "https://mail.google.com/mail/u/0/#inbox" }
    : /@(hotmail|outlook|live)\./.test(sentTo || "") ? { label: "Abrir o Outlook", href: "https://outlook.live.com/mail/" } : null;

  return (
    <div className="flex min-h-[100dvh] bg-[#F7F7FC]">
      {/* Painel ilustrativo (computador) — sempre à esquerda, igual ao login */}
      <div className="sticky top-0 hidden h-[100dvh] p-3 lg:block lg:w-[48%] xl:w-[50%]">
        <div className="h-full overflow-hidden rounded-[28px]">
          <AuthShowcase variant="signup" />
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-5 pt-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2 lg:invisible">
            <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight" style={{ color: "#101828" }}>FestCore</span>
          </Link>
          {!sentTo && (
            <p className="text-[13.5px]" style={{ color: "#667085" }}>
              Já tem conta? <Link to="/auth" className="font-bold hover:underline underline-offset-2" style={{ color: "#5B50F0" }}>Entrar</Link>
            </p>
          )}
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-8">
          <div className="w-full max-w-[420px]">
            {sentTo ? (
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "#F4F3FF", color: "#5B50F0" }}><MailCheck size={26} /></span>
                <h1 className="mt-5 text-[28px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Falta só confirmar o e-mail</h1>
                <p className="mt-2 text-[15px] leading-relaxed" style={{ color: "#667085" }}>
                  Enviamos um e-mail para <b style={{ color: "#101828" }}>{sentTo}</b>. Toque em <b>Confirmar meu e-mail</b> ou digite o código abaixo: o seu espaço fica pronto na hora e o teste grátis de 14 dias começa.
                </p>
                <form onSubmit={confirmWithCode} className="mt-6 space-y-3" noValidate>
                  <OtpInput value={code} onChange={(v) => { setCode(v); setCodeError(""); }} label="Ou digite o código do e-mail" />
                  {codeError && <p role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>{codeError}</p>}
                  <PrimaryButton type="submit" loading={codeLoading} disabled={code.length < 6}>{codeLoading ? "Confirmando..." : "Confirmar com o código"}</PrimaryButton>
                </form>
                <div className="mt-3 space-y-3">
                  {mailApp && (
                    <a href={mailApp.href} target="_blank" rel="noopener noreferrer"
                       className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white"
                       style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}>
                      <Mail size={17} /> {mailApp.label}
                    </a>
                  )}
                  <button type="button" onClick={resend} disabled={resendState !== "idle"}
                          className="flex h-12 w-full items-center justify-center rounded-2xl border bg-white text-[14.5px] font-semibold disabled:opacity-60"
                          style={{ borderColor: "#D0D5DD", color: "#344054" }}>
                    {resendState === "sent" ? "E-mail enviado de novo" : resendState === "sending" ? "Enviando..." : "Não chegou? Enviar de novo"}
                  </button>
                </div>
                <p className="mt-4 text-[13px]" style={{ color: "#98A2B3" }}>Dica: confira também as pastas de spam e promoções.</p>
              </motion.div>
            ) : (
              <>
                {/* Progresso */}
                <div className="mb-7">
                  <div className="flex items-center justify-between text-[12.5px] font-semibold" style={{ color: "#667085" }}>
                    <span>Passo {step + 1} de {lastStep + 1} · {STEPS[step]}</span>
                    <span className="inline-flex items-center gap-1" style={{ color: "#5B50F0" }}><Sparkles size={13} /> 14 dias grátis</span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    {STEPS.slice(0, lastStep + 1).map((_, i) => (
                      <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "#EAECF0" }}>
                        <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(90deg, #5B50F0, #7A5AF8)" }}
                                    initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4, ease: "easeOut" }} />
                      </div>
                    ))}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.form key={`s${step}`} onSubmit={step === lastStep ? submit : nextStep} noValidate
                               initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                    {step > 0 && (
                      <button type="button" onClick={() => { setStep(step - 1); setError(""); }} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: "#475467" }}>
                        <ArrowLeft size={16} /> Voltar
                      </button>
                    )}

                    {step === 0 && (
                      <>
                        <h1 className="text-[27px] font-extrabold leading-tight tracking-tight" style={{ color: "#101828" }}>Comece seu teste grátis</h1>
                        <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>14 dias com tudo liberado. Sem cartão de crédito.</p>
                        {googleOn && (
                          <div className="mt-6">
                            <GoogleButton next="/cadastro" label="Criar conta com Google"
                                          onBeforeRedirect={() => { saveDraft(); track("cadastro", "google"); }} onError={setError} />
                            <OrDivider text="ou comece pelo seu WhatsApp" />
                          </div>
                        )}
                        <div className={googleOn ? "space-y-4" : "mt-6 space-y-4"}>
                          <AuthField label="Seu nome" icon={User} autoComplete="name" placeholder="Nome e sobrenome"
                                     value={name} onChange={(e) => setName(e.target.value)} onBlur={() => touch("name")}
                                     error={show("name")} valid={touched.name && !errors.name} />
                          <AuthField label="Seu WhatsApp" icon={MessageCircle} type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 91234-5678"
                                     value={whatsapp} onChange={(e) => setWhatsapp(phoneMask(e.target.value))} onBlur={() => touch("whatsapp")}
                                     error={show("whatsapp")} valid={touched.whatsapp && !errors.whatsapp}
                                     hint="Também vira o WhatsApp do seu site de reservas." />
                        </div>
                        <PrimaryButton type="submit" className="mt-6">Continuar <ArrowRight size={17} /></PrimaryButton>
                        <p className="mt-3 text-center text-[12px] leading-relaxed" style={{ color: "#98A2B3" }}>
                          Guardamos seu nome e WhatsApp para criar a conta e ajudar se você precisar.{" "}
                          <a href="/privacidade" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Privacidade</a>
                        </p>
                      </>
                    )}

                    {step === 1 && (
                      <>
                        <h1 className="text-[27px] font-extrabold leading-tight tracking-tight" style={{ color: "#101828" }}>{alreadyLogged ? `Falta pouco${name ? `, ${name.split(" ")[0]}` : ""}!` : "Sobre o seu espaço"}</h1>
                        <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>Com isso já montamos o seu painel e o seu site de reservas.</p>
                        <div className="mt-6 space-y-4">
                          {alreadyLogged && (
                            <AuthField label="Seu WhatsApp" icon={MessageCircle} type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 91234-5678"
                                       value={whatsapp} onChange={(e) => setWhatsapp(phoneMask(e.target.value))} onBlur={() => touch("whatsapp")}
                                       error={show("whatsapp")} valid={touched.whatsapp && !errors.whatsapp}
                                       hint="Também vira o WhatsApp do seu site de reservas." />
                          )}
                          <AuthField label="Nome do espaço de festas" icon={Building2} autoComplete="organization" placeholder="Ex.: Espaço Jardim das Flores"
                                     value={companyName} onChange={(e) => setCompanyName(e.target.value)} onBlur={() => touch("companyName")}
                                     error={show("companyName")} valid={touched.companyName && !errors.companyName}
                                     hint="Aparece no seu site de reservas e nos contratos." />
                          <div className="grid grid-cols-[104px_1fr] gap-3">
                            <StateSelect value={uf} error={show("uf")} onBlurField={() => touch("uf")}
                                         onChange={(v) => { setUf(v); setCity(""); touch("uf"); }} />
                            <CityCombobox uf={uf} value={city} onChange={setCity}
                                          error={show("city")} onBlurField={() => touch("city")} />
                          </div>
                          {alreadyLogged && <TermsBox checked={acceptedTerms} onChange={(v) => { setAcceptedTerms(v); if (v) setError(""); }} />}
                        </div>
                        {!alreadyLogged && <PrimaryButton type="submit" className="mt-6">Continuar <ArrowRight size={17} /></PrimaryButton>}
                      </>
                    )}

                    {step === 2 && (
                      <>
                        <h1 className="text-[27px] font-extrabold leading-tight tracking-tight" style={{ color: "#101828" }}>Último passo: seu acesso</h1>
                        <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>É com este e-mail e senha que você entra no FestCore.</p>
                        <div className="mt-6 space-y-4">
                          <AuthField label="E-mail" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="seu@email.com"
                                     value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch("email")}
                                     error={show("email")} valid={touched.email && !errors.email} />
                          <PasswordField label="Crie uma senha" icon={Lock} autoComplete="new-password" placeholder="Pelo menos 8 caracteres" showStrength
                                         value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => touch("password")}
                                         error={show("password")} />
                          <TermsBox checked={acceptedTerms} onChange={(v) => { setAcceptedTerms(v); if (v) setError(""); }} />
                        </div>
                      </>
                    )}

                    {error && (
                      <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert"
                                className="mt-5 rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>
                        {error}{" "}
                        {error.includes("já tem conta") && <Link to="/auth" className="font-bold underline">Ir para o login</Link>}
                      </motion.p>
                    )}

                    {step === lastStep && (
                      <>
                        <PrimaryButton type="submit" loading={loading} className="mt-6">
                          {loading ? loadingText || "Criando..." : "Criar minha conta grátis"}
                        </PrimaryButton>
                        <p className="mt-3 flex items-center justify-center gap-1.5 text-[12.5px]" style={{ color: "#667085" }}>
                          <ShieldCheck size={14} style={{ color: "#12B76A" }} /> 14 dias grátis · sem cartão · cancele quando quiser
                        </p>
                      </>
                    )}
                  </motion.form>
                </AnimatePresence>
              </>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

/** Aceite dos Termos e da Privacidade (obrigatório para criar a conta). */
function TermsBox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer select-none items-start gap-3 rounded-2xl p-3.5" style={{ background: "#FFFFFF", border: "1px solid #EAECF0" }}>
      <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors"
            style={{ borderColor: checked ? "#5B50F0" : "#D0D5DD", background: checked ? "#5B50F0" : "#FFFFFF" }}>
        <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {checked && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
      </span>
      <span className="text-[13px] leading-relaxed" style={{ color: "#475467" }}>
        Li e aceito os{" "}
        <a href="/termos" target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-2 hover:underline" style={{ color: "#5B50F0" }}>Termos de Uso</a>
        {" "}e a{" "}
        <a href="/privacidade" target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-2 hover:underline" style={{ color: "#5B50F0" }}>Política de Privacidade</a>.
      </span>
    </label>
  );
}
