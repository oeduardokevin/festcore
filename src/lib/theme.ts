// Tema do sistema (claro, escuro ou automático pelo aparelho). Vale só dentro do CRM:
// as páginas públicas do espaço (datas, visita, contrato) continuam sempre claras.
import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'fc-theme';
const listeners = new Set<() => void>();
let appActive = false;

const read = (): ThemeChoice => {
  try { const v = localStorage.getItem(KEY); return v === 'dark' || v === 'system' ? v : 'light'; } catch { return 'light'; }
};
const systemDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
export const resolvedTheme = (c: ThemeChoice = read()): 'light' | 'dark' => (c === 'system' ? (systemDark() ? 'dark' : 'light') : c);

function apply() {
  const dark = appActive && resolvedTheme() === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0E1015' : '#F7F8FA');
}

export function setTheme(c: ThemeChoice) {
  try { localStorage.setItem(KEY, c); } catch { /* sem armazenamento */ }
  apply();
  listeners.forEach((l) => l());
}

/** Chamado pelo layout do CRM ao montar/desmontar. */
export function activateAppTheme(active: boolean) {
  appActive = active;
  apply();
}

if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (read() === 'system') { apply(); listeners.forEach((l) => l()); } });
}

export function useTheme() {
  const choice = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => 'light' as ThemeChoice);
  return { choice, resolved: resolvedTheme(choice), setTheme };
}
