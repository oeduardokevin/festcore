import { useId } from "react";
import { KeyRound } from "lucide-react";

// Campo do código de 6 dígitos que vem no e-mail (alternativa ao botão/link).
export function OtpInput({ value, onChange, label = "Código do e-mail", autoFocus }: {
  value: string; onChange: (v: string) => void; label?: string; autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-semibold" style={{ color: "#344054" }}>{label}</label>
      <div className="relative">
        <KeyRound size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "#98A2B3" }} />
        <input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          maxLength={8}
          placeholder="000000"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
          className="block h-14 w-full rounded-2xl border bg-white pl-11 pr-4 text-[22px] font-bold outline-none transition-all placeholder:text-[#D0D5DD] focus:border-[#5B50F0] focus:ring-4 focus:ring-[rgb(91_80_240/0.12)]"
          style={{ color: "#101828", borderColor: "#D0D5DD", letterSpacing: "0.32em" }}
        />
      </div>
    </div>
  );
}
