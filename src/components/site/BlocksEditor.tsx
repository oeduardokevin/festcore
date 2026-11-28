// Aba "Blocos": o topo fixo do site (agenda) e os blocos abaixo dela. A pessoa liga, desliga,
// arrasta para mudar a ordem (ou usa as setas) e edita o texto ali mesmo — tudo aparece na prévia ao vivo.
import { useState, type ReactNode } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls, useReducedMotion } from 'framer-motion';
import {
  CalendarDays, ChevronDown, ChevronUp, GripVertical, HelpCircle, ImageIcon, Instagram, ListChecks, MapPin, MessageCircle,
  Pencil, Plus, Sparkles, Tag, Trash2, Flame, FileText, ArrowUpRight,
} from 'lucide-react';
import { BLOCK_INFO, type BlockId, type SiteBlock } from '@/lib/siteDesign';
import type { SiteDraftApi } from './useSiteDraft';

const ICONS: Record<BlockId, typeof ImageIcon> = { galeria: ImageIcon, destaques: Sparkles, incluso: ListChecks, valores: Tag, sobre: FileText, local: MapPin, instagram: Instagram, duvidas: HelpCircle };
// Onde o conteúdo de cada bloco é editado: aqui mesmo (texto) ou noutra aba (dados do espaço)
const ELSEWHERE: Partial<Record<BlockId, { tab: string; label: string }>> = {
  galeria: { tab: 'fotos', label: 'Enviar fotos' },
  incluso: { tab: 'reserva', label: 'Editar itens' },
  valores: { tab: 'reserva', label: 'Editar valores' },
  local: { tab: 'link', label: 'Ver endereço' },
  instagram: { tab: 'link', label: 'Ver perfil' },
};
const INLINE: BlockId[] = ['destaques', 'sobre', 'duvidas'];

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
            className="relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-200"
            style={{ background: on ? 'var(--fc-primary)' : 'color-mix(in oklab, var(--fc-text-900) 16%, transparent)' }}>
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                   className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow" style={{ left: on ? 25 : 3 }} />
    </button>
  );
}

const inputCls = 'w-full rounded-2xl border px-3 text-[14.5px] outline-none focus:ring-2';
const inputSt = { borderColor: 'var(--fc-line)', background: 'var(--fc-surface)', color: 'var(--fc-text-900)' } as const;

function ListEditor({ items, max, placeholder, onChange, addLabel }: { items: string[]; max: number; placeholder: string; onChange: (v: string[]) => void; addLabel: string }) {
  return (
    <div className="space-y-2">
      {items.map((h, i) => (
        <div key={i} className="flex gap-2">
          <input value={h} maxLength={70} placeholder={placeholder} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} className={`${inputCls} h-11`} style={inputSt} />
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remover item" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
        </div>
      ))}
      {items.length < max && <button type="button" onClick={() => onChange([...items, ''])} className="flex h-11 items-center gap-1.5 rounded-2xl px-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />{addLabel}</button>}
    </div>
  );
}

function BlockRow({ block, index, total, api, open, setOpen, move, goTo }: {
  block: SiteBlock; index: number; total: number; api: SiteDraftApi; open: boolean; setOpen: (v: boolean) => void; move: (from: number, to: number) => void; goTo: (tab: string) => void;
}) {
  const controls = useDragControls();
  const d = api.draft!;
  const Icon = ICONS[block.id];
  const info = BLOCK_INFO[block.id];
  const toggle = (on: boolean) => api.patch({ blocks: d.blocks.map((b) => (b.id === block.id ? { ...b, on } : b)) });
  const editable = INLINE.includes(block.id);
  const other = ELSEWHERE[block.id];
  const empty = (block.id === 'destaques' && !d.highlights.length) || (block.id === 'sobre' && !d.about) || (block.id === 'duvidas' && !d.faq.length);

  let editor: ReactNode = null;
  if (block.id === 'destaques') editor = <ListEditor items={d.highlights} max={8} placeholder="Ex.: Salão climatizado" addLabel="Adicionar ponto forte" onChange={(highlights) => api.patch({ highlights })} />;
  if (block.id === 'sobre') editor = <textarea value={d.about} maxLength={900} rows={4} onChange={(e) => api.patch({ about: e.target.value })} className={`${inputCls} py-2.5`} style={inputSt} placeholder="Conte em poucas frases como é o espaço." />;
  if (block.id === 'duvidas') editor = (
    <div className="space-y-2">
      {d.faq.map((f, i) => (
        <div key={i} className="space-y-1.5 rounded-2xl border p-2.5" style={{ borderColor: 'var(--fc-line)' }}>
          <div className="flex gap-2">
            <input value={f.q} maxLength={120} placeholder="Pergunta" onChange={(e) => api.patch({ faq: d.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} className={`${inputCls} h-11 font-semibold`} style={inputSt} />
            <button type="button" onClick={() => api.patch({ faq: d.faq.filter((_, j) => j !== i) })} aria-label="Remover dúvida" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}><Trash2 size={16} /></button>
          </div>
          <textarea value={f.a} maxLength={400} rows={2} placeholder="Resposta" onChange={(e) => api.patch({ faq: d.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} className={`${inputCls} py-2`} style={inputSt} />
        </div>
      ))}
      {d.faq.length < 8 && <button type="button" onClick={() => api.patch({ faq: [...d.faq, { q: '', a: '' }] })} className="flex h-11 items-center gap-1.5 rounded-2xl px-2 text-[13.5px] font-bold" style={{ color: 'var(--fc-primary)' }}><Plus size={16} />Adicionar dúvida</button>}
    </div>
  );

  return (
    <Reorder.Item value={block} dragListener={false} dragControls={controls} as="li"
                  className="list-none overflow-hidden rounded-[20px] border bg-[var(--fc-surface)]"
                  style={{ borderColor: open ? 'color-mix(in oklab, var(--fc-primary) 40%, var(--fc-line))' : 'var(--fc-line)' }}
                  whileDrag={{ scale: 1.02, boxShadow: '0 18px 40px -18px rgba(0,0,0,.35)', zIndex: 5 }}>
      <div className="flex min-h-[64px] items-center gap-2 px-2 py-2 sm:gap-3 sm:px-3">
        <button type="button" onPointerDown={(e) => controls.start(e)} aria-label={`Arrastar ${info.label}`}
                className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-xl active:cursor-grabbing" style={{ color: 'var(--fc-text-300)' }}>
          <GripVertical size={18} />
        </button>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl transition-opacity" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)', opacity: block.on ? 1 : 0.4 }}><Icon size={18} /></span>
        <div className="min-w-0 flex-1" style={{ opacity: block.on ? 1 : 0.55 }}>
          <p className="truncate text-[14.5px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{info.label}</p>
          <p className="truncate text-[12px]" style={{ color: empty && block.on ? 'var(--fc-receivable)' : 'var(--fc-text-500)' }}>{empty && block.on ? 'Ainda vazio — não aparece no site' : info.hint}</p>
        </div>
        <div className="hidden flex-col sm:flex">
          <button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label="Subir" className="grid h-6 w-8 place-items-center rounded-lg disabled:opacity-25" style={{ color: 'var(--fc-text-500)' }}><ChevronUp size={16} /></button>
          <button type="button" disabled={index === total - 1} onClick={() => move(index, index + 1)} aria-label="Descer" className="grid h-6 w-8 place-items-center rounded-lg disabled:opacity-25" style={{ color: 'var(--fc-text-500)' }}><ChevronDown size={16} /></button>
        </div>
        {editable ? (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Editar ${info.label}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border transition" style={{ borderColor: 'var(--fc-line)', color: open ? 'var(--fc-primary)' : 'var(--fc-text-500)', background: open ? 'color-mix(in oklab, var(--fc-primary) 8%, transparent)' : 'transparent' }}>
            <Pencil size={16} />
          </button>
        ) : other ? (
          <button type="button" onClick={() => goTo(other.tab)} aria-label={other.label} title={other.label}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border" style={{ borderColor: 'var(--fc-line)', color: 'var(--fc-text-500)' }}>
            <ArrowUpRight size={16} />
          </button>
        ) : null}
        <Switch on={block.on} onChange={toggle} label={`Mostrar ${info.label}`} />
      </div>
      <AnimatePresence initial={false}>
        {open && editor && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}>
            <div className="border-t px-3 pb-3 pt-3" style={{ borderColor: 'var(--fc-line)' }}>{editor}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </Reorder.Item>
  );
}

export default function BlocksEditor({ api, goTo }: { api: SiteDraftApi; goTo: (tab: string) => void }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<BlockId | null>(null);
  const d = api.draft;
  if (!d) return null;
  const setOrder = (blocks: SiteBlock[]) => api.setDraft((x) => ({ ...x, blocks }), false);
  const move = (from: number, to: number) => {
    const next = [...d.blocks]; const [b] = next.splice(from, 1); next.splice(to, 0, b);
    api.patch({ blocks: next });
  };
  const onCount = d.blocks.filter((b) => b.on).length;

  return (
    <div className="space-y-4">
      <section className="fc-tile space-y-3" aria-label="Topo do site">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: 'color-mix(in oklab, var(--fc-primary) 12%, transparent)', color: 'var(--fc-primary)' }}><CalendarDays size={20} /></span>
          <div className="min-w-0">
            <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Topo: a agenda</h2>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>A primeira coisa que o cliente vê são as datas livres do mês. Fica sempre no topo.</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold" style={{ color: 'var(--fc-text-500)' }}>Título acima da agenda</span>
          <input value={d.headline} maxLength={60} onChange={(e) => api.patch({ headline: e.target.value })} className={`${inputCls} h-12`} style={inputSt} placeholder="Escolha a data do seu evento" />
        </label>
        <div className="divide-y rounded-2xl border" style={{ borderColor: 'var(--fc-line)' }}>
          <div className="flex min-h-[60px] items-center gap-3 px-3" style={{ borderColor: 'var(--fc-line)' }}>
            <MessageCircle size={18} style={{ color: '#12B76A' }} className="shrink-0" />
            <div className="min-w-0 flex-1"><p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Botão "Mensagem" no topo</p><p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>Abre o seu WhatsApp. Fica fixo enquanto o cliente rola.</p></div>
            <Switch on={d.whatsapp_button} onChange={(v) => api.patch({ whatsapp_button: v })} label='Mostrar botão "Mensagem"' />
          </div>
          <div className="flex min-h-[60px] items-center gap-3 px-3" style={{ borderColor: 'var(--fc-line)' }}>
            <Flame size={18} style={{ color: '#D97706' }} className="shrink-0" />
            <div className="min-w-0 flex-1"><p className="text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Aviso de datas restantes</p><p className="text-[12px]" style={{ color: 'var(--fc-text-500)' }}>"Restam só 3 datas livres em dezembro" — conta de verdade pela sua agenda.</p></div>
            <Switch on={d.sections.scarcity} onChange={(v) => api.patch({ sections: { ...d.sections, scarcity: v } })} label="Mostrar aviso de datas restantes" />
          </div>
        </div>
      </section>

      <section aria-label="Blocos abaixo da agenda" className="space-y-2">
        <div className="flex items-end justify-between gap-2 px-1">
          <div>
            <h2 className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Blocos abaixo da agenda</h2>
            <p className="text-[12.5px]" style={{ color: 'var(--fc-text-500)' }}>Arraste pelo <GripVertical size={12} className="inline" /> para mudar a ordem. Ligue só o que fizer sentido.</p>
          </div>
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold" style={{ background: 'color-mix(in oklab, var(--fc-primary) 10%, transparent)', color: 'var(--fc-primary)' }}>{onCount} de {d.blocks.length} ligados</span>
        </div>
        <Reorder.Group axis="y" values={d.blocks} onReorder={setOrder} as="ul" className="space-y-2" layoutScroll={!reduce}>
          {d.blocks.map((b, i) => (
            <BlockRow key={b.id} block={b} index={i} total={d.blocks.length} api={api} open={open === b.id}
                      setOpen={(v) => setOpen(v ? b.id : null)} move={move} goTo={goTo} />
          ))}
        </Reorder.Group>
      </section>
    </div>
  );
}
