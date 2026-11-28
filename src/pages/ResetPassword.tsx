import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, Lock, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { PasswordField, PrimaryButton, passwordStrength } from "@/components/auth/AuthFields";

// Aberta pelo link "Redefinir senha" do e-mail: o usuário cria a senha nova aqui.
export default function ResetPassword() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // O link do e-mail traz uma sessão temporária de recuperação
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && status === "checking")) setStatus("ready");
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setStatus("ready");
      else window.setTimeout(() => setStatus((s) => (s === "checking" ? "invalid" : s)), 2500);
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { setError("A senha precisa ter pelo menos 8 caracteres."); return; }
    setLoading(true);
    setError("");
    const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } });
    setLoading(false);
    if (error) { setError(getSafeErrorMessage(error)); return; }
    setStatus("done");
    window.setTimeout(() => navigate("/", { replace: true }), 1600);
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F7F7FC] px-5 py-10">
      <div className="w-full max-w-[400px] rounded-3xl bg-white p-7 sm:p-8" style={{ border: "1px solid #EAECF0", boxShadow: "0 20px 40px -16px rgba(16,24,40,0.12)" }}>
        <div className="mb-6 flex items-center gap-2">
          <img src="/brand/festcore-mark-160.png" alt="" className="h-8 w-8 object-contain" />
          <span className="text-[17px] font-extrabold tracking-tight" style={{ color: "#101828" }}>FestCore</span>
        </div>

        {status === "checking" && <p className="text-[15px]" style={{ color: "#667085" }}>Conferindo o seu link...</p>}

        {status === "invalid" && (
          <>
            <h1 className="text-[24px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Link vencido ou já usado</h1>
            <p className="mt-2 text-[15px] leading-relaxed" style={{ color: "#667085" }}>Por segurança, o link para redefinir a senha vale por pouco tempo. Peça um novo na tela de login.</p>
            <Link to="/auth" className="mt-6 inline-flex font-bold" style={{ color: "#5B50F0" }}>Ir para o login</Link>
          </>
        )}

        {status === "ready" && (
          <>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: "#F4F3FF", color: "#5B50F0" }}><KeyRound size={22} /></span>
            <h1 className="mt-4 text-[24px] font-extrabold tracking-tight" style={{ color: "#101828" }}>Crie uma senha nova</h1>
            <p className="mt-1.5 text-[15px]" style={{ color: "#667085" }}>Use pelo menos 8 caracteres. Misturar letras e números deixa mais segura.</p>
            <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
              <PasswordField label="Nova senha" icon={Lock} autoComplete="new-password" autoFocus showStrength
                             value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
              {error && <p role="alert" className="rounded-2xl px-4 py-3 text-[13.5px] font-medium" style={{ background: "#FEF3F2", color: "#B42318" }}>{error}</p>}
              <PrimaryButton type="submit" loading={loading} disabled={passwordStrength(password).score < 1}>Salvar nova senha</PrimaryButton>
            </form>
          </>
        )}

        {status === "done" && (
          <div className="text-center">
            <CheckCircle2 size={44} className="mx-auto" style={{ color: "#12B76A" }} />
            <h1 className="mt-3 text-[22px] font-extrabold" style={{ color: "#101828" }}>Senha alterada!</h1>
            <p className="mt-1 text-[14px]" style={{ color: "#667085" }}>Abrindo o seu painel...</p>
          </div>
        )}
      </div>
    </div>
  );
}
