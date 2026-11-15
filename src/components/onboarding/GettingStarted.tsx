import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, Globe, Users, FileSignature, QrCode, Smartphone, X, Rocket } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { ConfettiBurst } from '@/components/billing/PricingTable';

const db = supabase as any;

type Item = { id: string; title: string; text: string; icon: any; done: boolean; action: () => void };

/** Lista "Primeiros passos" no Início, com barra de progresso. Some quando tudo estiver feito (ou se o dono fechar). */
export function GettingStarted() {
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const t = tenant as any;
  const [state, setState] = useState<{ steps: string[]; dismissed: boolean; counts: Record<string, number> } | null>(null);
  const [fire, setFire] = useState(0);

  const load = useCallback(async () => {
    if (!t?.id) return;
    const [{ data: ob }, { data: counts }] = await Promise.all([
      db.from('tenant_onboarding').select('completed_steps, checklist_dismissed').eq('tenant_id', t.id).maybeSingle(),
      db.rpc('get_getting_started', { p_tenant_id: t.id }),
    ]);
    setState({ steps: ob?.completed_steps ?? [], dismissed: !!ob?.checklist_dismissed, counts: counts ?? {} });
  }, [t?.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  if (!state || state.dismissed) return null;
  const go = (p: string) => navigate(`/${t.slug}${p}`);
  const site = ['brand', 'space', 'prices'].every((s) => state.steps.includes(s));
  const items: Item[] = [
    { id: 'site', title: 'Deixar o site de reservas pronto', text: 'Logo, dados do espaço e valores.', icon: Globe, done: site, action: () => window.dispatchEvent(new CustomEvent('festcore:open-onboarding')) },
    { id: 'app', title: 'Instalar no celular e ligar os avisos', text: 'Saiba na hora de cada reserva.', icon: Smartphone, done: state.steps.includes('app'), action: () => go('/settings?tab=notifications') },
    { id: 'client', title: 'Cadastrar o primeiro cliente', text: 'Ou receba uma reserva pelo site.', icon: Users, done: (state.counts.clients || 0) > 0, action: () => go('/clients?new=1') },
    { id: 'contract', title: 'Criar o primeiro contrato', text: 'Gerado sozinho e assinado no celular.', icon: FileSignature, done: (state.counts.contracts || 0) > 0, action: () => go('/contracts?new=1') },
    { id: 'payment', title: 'Receber o primeiro pagamento', text: 'Pix do sinal registrado no contrato.', icon: QrCode, done: (state.counts.payments || 0) > 0, action: () => go('/financial') },
  ];
  const doneCount = items.filter((i) => i.done).length;
  const pct = Math.round((doneCount / items.length) * 100);
  const allDone = doneCount === items.length;

  const dismiss = async () => {
    if (allDone) setFire((f) => f + 1);
    setState((s) => (s ? { ...s, dismissed: true } : s));
    await db.from('tenant_onboarding').update({ checklist_dismissed: true }).eq('tenant_id', t.id);
  };

  return (
    <AnimatePresence>
      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                      className="glass-strong relative overflow-hidden rounded-3xl p-5 sm:p-6" aria-label="Primeiros passos">
        <ConfettiBurst fire={fire} />
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}><Rocket size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>{allDone ? 'Tudo pronto! 🎉' : 'Primeiros passos'}</h2>
            <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>{allDone ? 'Você já usa o FestCore de ponta a ponta.' : `${doneCount} de ${items.length} concluídos`}</p>
          </div>
          <button type="button" onClick={dismiss} aria-label="Fechar primeiros passos" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/[0.04]" style={{ color: 'var(--fc-text-300)' }}><X size={17} /></button>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full" style={{ background: 'rgba(91,80,240,0.12)' }}>
          <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
                      style={{ background: 'linear-gradient(90deg, #5B50F0, #12B76A)' }} />
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {items.map((it) => (
            <li key={it.id}>
              <button type="button" onClick={it.action} disabled={it.done}
                      className="group flex h-full w-full items-center gap-3 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 disabled:hover:translate-y-0 lg:flex-col lg:items-start"
                      style={{ borderColor: it.done ? 'rgba(18,183,106,0.25)' : 'var(--fc-border, #EAECF0)', background: it.done ? 'rgba(18,183,106,0.05)' : 'rgba(255,255,255,0.5)' }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={it.done ? { background: '#12B76A', color: '#fff' } : { background: 'rgba(91,80,240,0.08)', color: '#5B50F0' }}>
                  {it.done ? <Check size={17} /> : <it.icon size={17} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[13.5px] font-bold ${it.done ? 'line-through opacity-60' : ''}`} style={{ color: 'var(--fc-text-900)' }}>{it.title}</span>
                  <span className="block text-[12px]" style={{ color: 'var(--fc-text-500)' }}>{it.text}</span>
                </span>
                {!it.done && <ChevronRight size={16} className="shrink-0 transition group-hover:translate-x-0.5 lg:hidden" style={{ color: 'var(--fc-text-300)' }} />}
              </button>
            </li>
          ))}
        </ul>
      </motion.section>
    </AnimatePresence>
  );
}
