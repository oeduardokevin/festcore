import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Primeiro acesso: quem entrou com senha provisória (user_metadata.must_change_password = true)
 * precisa criar a própria senha antes de usar o sistema.
 */
export function FirstAccessPassword({ email, onDone }: { email?: string | null; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = [
    { ok: password.length >= 8, label: "Pelo menos 8 caracteres" },
    { ok: /[A-Za-z]/.test(password) && /\d/.test(password), label: "Letras e números" },
    { ok: password.length > 0 && password === confirm, label: "As duas senhas são iguais" },
  ];
  const valid = rules.every((r) => r.ok);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({
      password,
      data: { must_change_password: false },
    });
    setSaving(false);
    if (updateError) {
      setError(
        updateError.message?.toLowerCase().includes("different")
          ? "A nova senha precisa ser diferente da senha provisória."
          : "Não foi possível salvar a senha. Tente de novo.",
      );
      return;
    }
    onDone();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-6 rounded-3xl border bg-card p-8 shadow-xl"
      >
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <KeyRound className="h-7 w-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Primeiro acesso</p>
          <h1 className="text-2xl font-bold text-foreground">Crie a sua senha</h1>
          <p className="text-sm text-muted-foreground">
            Você entrou com uma senha provisória{email ? ` em ${email}` : ""}. Escolha uma senha só sua para continuar.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-password">Nova senha</Label>
            <div className="relative">
              <Input
                id="new-password"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                aria-label={show ? "Esconder senha" : "Mostrar senha"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Repita a nova senha</Label>
            <Input
              id="confirm-password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <ul className="space-y-1 text-sm">
            {rules.map((r) => (
              <li key={r.label} className={r.ok ? "text-emerald-600" : "text-muted-foreground"}>
                {r.ok ? "✓" : "•"} {r.label}
              </li>
            ))}
          </ul>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>

        <Button type="submit" className="h-12 w-full rounded-xl text-base" disabled={!valid || saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
          Salvar senha e entrar
        </Button>
      </form>
    </div>
  );
}
