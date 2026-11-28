import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, ChevronDown, Loader2, MapPin, Search } from 'lucide-react';
import { UFS, fetchCities, foldText, ufName } from '@/lib/brazilLocations';

// Estado e cidade: primeiro o estado, depois a cidade com busca.
// "auth" = telas claras de login/cadastro. "app" = dentro do sistema (usa as cores do tema).

type Tone = 'auth' | 'app';

const toneStyle = (tone: Tone) => tone === 'auth'
  ? { label: '#344054', text: '#101828', muted: '#667085', placeholder: '#98A2B3', line: '#D0D5DD', surface: '#FFFFFF' }
  : { label: 'var(--fc-text-900)', text: 'var(--fc-text-900)', muted: 'var(--fc-text-500)', placeholder: 'var(--fc-text-300, #98A2B3)', line: 'var(--fc-border, #E4E7EC)', surface: 'var(--fc-surface, #FFFFFF)' };

const CONTROL = 'flex h-12 w-full items-center gap-2.5 rounded-2xl border bg-white px-3.5 text-left text-[15px] outline-none transition-all focus:border-[#5B50F0] focus:ring-4 focus:ring-[rgb(91_80_240/0.12)]';

function FieldShell({ id, label, error, hint, tone, children }: {
  id: string; label: string; error?: string; hint?: React.ReactNode; tone: Tone; children: React.ReactNode;
}) {
  const c = toneStyle(tone);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-semibold" style={{ color: c.label }}>{label}</label>
      {children}
      {error ? (
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: '#D92D20' }}>
          <AlertCircle size={13} className="shrink-0" /> {error}
        </p>
      ) : hint ? (
        <p className="text-[12.5px]" style={{ color: c.muted }}>{hint}</p>
      ) : null}
    </div>
  );
}

/** Lista flutuante presa ao campo: não é cortada por containers com overflow. */
function Popover({ anchor, onClose, minWidth = 0, children }: { anchor: HTMLElement | null; onClose: () => void; minWidth?: number; children: React.ReactNode }) {
  const [box, setBox] = useState<{ left: number; top: number; width: number; maxHeight: number; above: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const useAbove = below < 220 && above > below;
      // Campo estreito (a sigla do estado) com lista larga: desloca para não sair da tela.
      const width = Math.min(Math.max(r.width, minWidth), window.innerWidth - 16);
      setBox({
        left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
        top: useAbove ? r.top : r.bottom + 6,
        width,
        maxHeight: Math.max(160, Math.min(320, useAbove ? above : below)),
        above: useAbove,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor, minWidth]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (anchor?.contains(target)) return;
      if ((target as HTMLElement)?.closest?.('[data-fc-popover]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
  }, [anchor, onClose]);

  if (!box) return null;
  return createPortal(
    <div data-fc-popover
         className="fixed z-[2000] overflow-hidden rounded-2xl border bg-white shadow-[0_20px_48px_-12px_rgba(16,24,40,0.28)]"
         style={{
           left: box.left, width: box.width, borderColor: '#EAECF0',
           ...(box.above ? { bottom: window.innerHeight - box.top + 6 } : { top: box.top }),
           maxHeight: box.maxHeight,
         }}>
      {children}
    </div>,
    document.body,
  );
}

function Option({ active, selected, onPick, title, badge }: {
  active: boolean; selected: boolean; onPick: () => void; title: string; badge?: string;
}) {
  return (
    <li role="option" aria-selected={selected}>
      <button type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onPick}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[14.5px] transition-colors"
              style={{ background: active ? 'rgba(91,80,240,0.08)' : 'transparent', color: '#101828', fontWeight: selected ? 700 : 500 }}>
        {badge && (
          <span className="grid h-6 w-8 shrink-0 place-items-center rounded-md text-[11.5px] font-extrabold"
                style={{ background: selected ? '#5B50F0' : 'rgba(91,80,240,0.10)', color: selected ? '#FFFFFF' : '#5B50F0' }}>
            {badge}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {selected && <Check size={16} style={{ color: '#5B50F0' }} />}
      </button>
    </li>
  );
}

// ── Estado ─────────────────────────────────────────────────
export function StateSelect({ value, onChange, tone = 'auth', label = 'Estado', error, hint, placeholder = 'UF', onBlurField }: {
  value: string;
  onChange: (uf: string) => void;
  tone?: Tone;
  label?: string;
  error?: string;
  hint?: React.ReactNode;
  placeholder?: string;
  onBlurField?: () => void;
}) {
  const id = useId();
  const c = toneStyle(tone);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const options = useMemo(() => {
    const t = foldText(term);
    return t ? UFS.filter((u) => foldText(u.name).includes(t) || foldText(u.uf).startsWith(t)) : UFS;
  }, [term]);

  useEffect(() => {
    if (!open) { setTerm(''); return; }
    const i = options.findIndex((u) => u.uf === value);
    setActive(i >= 0 ? i : 0);
    const timer = setTimeout(() => searchRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    listRef.current?.querySelectorAll('li')?.[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (uf: string) => { onChange(uf); setOpen(false); onBlurField?.(); btn.current?.focus(); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); const o = options[active]; if (o) pick(o.uf); }
    if (e.key === 'Tab') { setOpen(false); onBlurField?.(); }
  };

  return (
    <FieldShell id={id} label={label} error={error} hint={hint} tone={tone}>
      {/* Fechado mostra só a sigla: o campo fica estreito e sobra espaço para a cidade. */}
      <button ref={btn} id={id} type="button" role="combobox" aria-expanded={open} aria-haspopup="listbox"
              title={value ? ufName(value) : placeholder} aria-label={value ? `Estado: ${ufName(value)}` : placeholder}
              onClick={() => setOpen((v) => !v)} onKeyDown={onKeyDown}
              className={`${CONTROL} justify-between px-3`}
              style={{ borderColor: error ? '#FDA29B' : open ? '#5B50F0' : c.line, background: error ? '#FFFBFA' : '#FFFFFF' }}>
        {value ? (
          <span className="text-[16px] font-extrabold tracking-wide" style={{ color: '#101828' }}>{value}</span>
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <MapPin size={18} className="shrink-0" style={{ color: '#98A2B3' }} />
            <span className="truncate" style={{ color: '#98A2B3' }}>{placeholder}</span>
          </span>
        )}
        <ChevronDown size={18} className="shrink-0 transition-transform" style={{ color: '#667085', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <Popover anchor={btn.current} minWidth={260} onClose={() => { setOpen(false); onBlurField?.(); }}>
          <div className="flex items-center gap-2 border-b px-3" style={{ borderColor: '#F2F4F7' }}>
            <Search size={15} style={{ color: '#98A2B3' }} />
            <input ref={searchRef} value={term} onChange={(e) => { setTerm(e.target.value); setActive(0); }} onKeyDown={onKeyDown}
                   placeholder="Buscar estado" aria-label="Buscar estado"
                   className="h-11 w-full bg-transparent text-[14.5px] outline-none" style={{ color: '#101828' }} />
          </div>
          <ul ref={listRef} role="listbox" aria-label="Estados" className="max-h-[248px] overflow-y-auto py-1">
            {options.length === 0 && <li className="px-3 py-6 text-center text-[13.5px]" style={{ color: '#667085' }}>Nenhum estado com esse nome.</li>}
            {options.map((u, i) => (
              <Option key={u.uf} badge={u.uf} title={u.name} active={i === active} selected={u.uf === value}
                      onPick={() => pick(u.uf)} />
            ))}
          </ul>
        </Popover>
      )}
    </FieldShell>
  );
}

// ── Cidade ─────────────────────────────────────────────────
export function CityCombobox({ uf, value, onChange, tone = 'auth', label = 'Cidade', error, hint, onBlurField }: {
  uf: string;
  value: string;
  onChange: (city: string) => void;
  tone?: Tone;
  label?: string;
  error?: string;
  hint?: React.ReactNode;
  onBlurField?: () => void;
}) {
  const id = useId();
  const c = toneStyle(tone);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    setCities([]); setFailed(false);
    if (!uf) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetchCities(uf, ctrl.signal)
      .then((list) => { setCities(list); setFailed(list.length === 0); })
      .catch((err) => { if (err?.name !== 'AbortError') setFailed(true); })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [uf]);

  const matches = useMemo(() => {
    const t = foldText(value);
    if (!t) return cities.slice(0, 80);
    const starts = cities.filter((city) => foldText(city).startsWith(t));
    const rest = cities.filter((city) => !foldText(city).startsWith(t) && foldText(city).includes(t));
    return [...starts, ...rest].slice(0, 80);
  }, [cities, value]);

  const exact = useMemo(() => cities.some((city) => foldText(city) === foldText(value)), [cities, value]);

  useEffect(() => { setActive(0); }, [value, uf]);
  useEffect(() => {
    listRef.current?.querySelectorAll('li')?.[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (city: string) => { onChange(city); setOpen(false); onBlurField?.(); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) { setOpen(true); return; } setActive((i) => Math.min(i + 1, matches.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && open) { const city = matches[active]; if (city) { e.preventDefault(); pick(city); } }
    if (e.key === 'Escape') setOpen(false);
  };

  const disabled = !uf;

  return (
    <FieldShell id={id} label={label} error={error} tone={tone}
                hint={error ? undefined : hint ?? (disabled ? 'Escolha o estado primeiro.' : failed ? 'Digite o nome da sua cidade.' : 'Digite e escolha na lista.')}>
      <div ref={wrap} className="relative">
        <MapPin size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: error ? '#D92D20' : '#98A2B3' }} />
        <input id={id} role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={`${id}-list`}
               autoComplete="off" disabled={disabled} value={value}
               onChange={(e) => { onChange(e.target.value); setOpen(true); }}
               onFocus={() => setOpen(true)}
               onBlur={() => onBlurField?.()}
               onKeyDown={onKeyDown}
               placeholder={disabled ? 'Escolha o estado' : 'Comece a digitar a cidade'}
               className={`${CONTROL} pl-11 pr-10 disabled:cursor-not-allowed disabled:opacity-60`}
               style={{ borderColor: error ? '#FDA29B' : '#D0D5DD', background: error ? '#FFFBFA' : '#FFFFFF', color: c.text }} />
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
          {loading ? <Loader2 size={16} className="animate-spin" style={{ color: '#5B50F0' }} />
            : exact ? <Check size={18} style={{ color: '#12B76A' }} />
            : <ChevronDown size={18} style={{ color: '#667085' }} />}
        </span>

        {open && !disabled && matches.length > 0 && (
          <Popover anchor={wrap.current} onClose={() => setOpen(false)}>
            <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label="Cidades" className="max-h-[300px] overflow-y-auto py-1">
              {matches.map((city, i) => (
                <Option key={city} title={city} active={i === active} selected={foldText(city) === foldText(value)} onPick={() => pick(city)} />
              ))}
            </ul>
          </Popover>
        )}
      </div>
    </FieldShell>
  );
}
