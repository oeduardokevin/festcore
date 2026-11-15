import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Eye, EyeOff, AlertCircle, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

// Campos do login e do cadastro: grandes, legíveis, com erro em português embaixo.

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  error?: string;
  hint?: ReactNode;
  valid?: boolean;
  right?: ReactNode;
};

export const AuthField = forwardRef<HTMLInputElement, FieldProps>(function AuthField(
  { label, icon: Icon, error, hint, valid, right, className, id, ...props }, ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  const msgId = `${inputId}-msg`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-[13px] font-semibold" style={{ color: '#344054' }}>{label}</label>
      <div className="relative">
        {Icon && <Icon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: error ? '#D92D20' : '#98A2B3' }} />}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error || hint ? msgId : undefined}
          className={cn(
            'block h-12 w-full rounded-2xl border bg-white text-[15px] outline-none transition-all',
            'placeholder:text-[#98A2B3] focus:border-[#5B50F0] focus:ring-4 focus:ring-[rgb(91_80_240/0.12)]',
            Icon ? 'pl-11' : 'pl-4',
            right || valid ? 'pr-11' : 'pr-4',
            error ? 'border-[#FDA29B] bg-[#FFFBFA]' : 'border-[#D0D5DD]',
            className,
          )}
          style={{ color: '#101828' }}
          {...props}
        />
        {right ? (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{right}</div>
        ) : valid ? (
          <Check size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2" style={{ color: '#12B76A' }} />
        ) : null}
      </div>
      {error ? (
        <p id={msgId} className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: '#D92D20' }}>
          <AlertCircle size={13} className="shrink-0" /> {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-[12.5px]" style={{ color: '#667085' }}>{hint}</p>
      ) : null}
    </div>
  );
});

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: '#D0D5DD' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-zA-Z]/.test(pw) && /\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw) || (/[a-z]/.test(pw) && /[A-Z]/.test(pw))) score++;
  if (pw.length < 8) score = Math.min(score, 1);
  const map = [
    { label: 'Muito curta', color: '#F04438' },
    { label: 'Fraca', color: '#F04438' },
    { label: 'Razoável', color: '#F79009' },
    { label: 'Boa', color: '#12B76A' },
    { label: 'Forte', color: '#039855' },
  ];
  return { score: score as 0 | 1 | 2 | 3 | 4, ...map[score] };
}

export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, 'type' | 'right'> & { showStrength?: boolean }>(
  function PasswordField({ showStrength, value, ...props }, ref) {
    const [show, setShow] = useState(false);
    const pw = String(value ?? '');
    const st = passwordStrength(pw);
    return (
      <div className="space-y-2">
        <AuthField
          ref={ref}
          type={show ? 'text' : 'password'}
          value={value}
          right={
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Esconder senha' : 'Mostrar senha'}
                    className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/[0.04]" style={{ color: '#667085' }}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
          {...props}
        />
        {showStrength && pw.length > 0 && (
          <div className="flex items-center gap-2.5" aria-live="polite">
            <div className="flex flex-1 gap-1.5">
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className="h-1.5 flex-1 rounded-full transition-colors duration-300"
                      style={{ background: st.score >= i ? st.color : '#EAECF0' }} />
              ))}
            </div>
            <span className="text-[12px] font-semibold w-[76px] text-right" style={{ color: st.color }}>{st.label}</span>
          </div>
        )}
      </div>
    );
  },
);

export function PrimaryButton({ children, loading, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        'relative flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white transition-all',
        'hover:brightness-110 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed',
        className,
      )}
      style={{ background: 'linear-gradient(135deg, #5B50F0 0%, #7A5AF8 100%)', boxShadow: '0 10px 24px -10px rgba(91,80,240,0.7), inset 0 1px 0 rgba(255,255,255,0.18)' }}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}
