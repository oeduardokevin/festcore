// Fotos e vídeos do espaço: enviados aqui, aparecem no site público (datas e agendar visita).
// Fotos são reduzidas no aparelho antes de subir; a primeira vira a capa.
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Film, ImagePlus, Loader2, Star, Trash2, Video } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { GALLERY_MAX_PHOTOS, GALLERY_MAX_VIDEOS, normalizeGallery, type GalleryItem } from '@/lib/publicSite';
import { Tile } from '@/components/kit/finora';
import { toBrowserImage } from '@/lib/imageFile';

const VIDEO_MAX_MB = 50;

async function shrinkPhoto(original: File): Promise<Blob> {
  const file = await toBrowserImage(original); // HEIC do iPhone vira JPEG
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('falha'))), 'image/jpeg', 0.84));
  } catch {
    return file;
  }
}

export default function GalleryManager({ showToast }: { showToast: (m: string, t?: 'success' | 'error') => void }) {
  const { tenant, refreshTenant } = useTenant();
  const [items, setItems] = useState<GalleryItem[]>(() => normalizeGallery(tenant?.settings));
  const [busy, setBusy] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);
  const photos = items.filter((i) => i.type === 'image').length;
  const videos = items.filter((i) => i.type === 'video').length;

  const persist = async (next: GalleryItem[]) => {
    if (!tenant) return false;
    const { data: fresh } = await (supabase as any).from('tenants').select('settings').eq('id', tenant.id).maybeSingle();
    let cur: any = fresh?.settings ?? tenant.settings ?? {};
    if (typeof cur === 'string') { try { cur = JSON.parse(cur); } catch { cur = {}; } }
    const { error } = await (supabase as any).from('tenants')
      .update({ settings: { ...cur, public_site: { ...(cur.public_site || {}), gallery: next } } }).eq('id', tenant.id);
    if (error) { console.error('[Galeria]', error); showToast('Não foi possível salvar a galeria. Tente de novo.', 'error'); return false; }
    setItems(next);
    refreshTenant?.();
    return true;
  };

  const upload = async (files: FileList | null, type: 'image' | 'video') => {
    if (!files?.length || !tenant) return;
    const room = type === 'image' ? GALLERY_MAX_PHOTOS - photos : GALLERY_MAX_VIDEOS - videos;
    if (room <= 0) { showToast(type === 'image' ? `Limite de ${GALLERY_MAX_PHOTOS} fotos. Apague uma para enviar outra.` : `Limite de ${GALLERY_MAX_VIDEOS} vídeos.`, 'error'); return; }
    const list = Array.from(files).slice(0, room);
    const added: GalleryItem[] = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      setBusy(`${type === 'image' ? 'Enviando foto' : 'Enviando vídeo'} ${i + 1} de ${list.length}…`);
      if (type === 'video' && f.size > VIDEO_MAX_MB * 1024 * 1024) { showToast(`O vídeo "${f.name}" passa de ${VIDEO_MAX_MB} MB. Envie uma versão menor (até 1 minuto costuma caber).`, 'error'); continue; }
      const body = type === 'image' ? await shrinkPhoto(f) : f;
      const ext = type === 'image' ? 'jpg' : (f.name.split('.').pop() || 'mp4').toLowerCase();
      const path = `${tenant.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from('site-media').upload(path, body, { contentType: type === 'image' ? 'image/jpeg' : f.type || 'video/mp4', cacheControl: '31536000' });
      if (error) { console.error('[Galeria] upload', error); showToast(`Não foi possível enviar "${f.name}".`, 'error'); continue; }
      const url = supabase.storage.from('site-media').getPublicUrl(path).data.publicUrl;
      added.push({ id: path, type, url, path });
    }
    if (added.length && (await persist([...items, ...added]))) showToast(added.length === 1 ? 'Enviado! Já aparece no seu site.' : `${added.length} arquivos enviados. Já aparecem no seu site.`);
    setBusy(null);
  };

  const remove = async (it: GalleryItem) => {
    if (!confirm(it.type === 'image' ? 'Apagar esta foto do site?' : 'Apagar este vídeo do site?')) return;
    setBusy('Apagando…');
    if (await persist(items.filter((x) => x.id !== it.id)) && it.path) await supabase.storage.from('site-media').remove([it.path]);
    setBusy(null);
  };
  const move = async (idx: number, dir: -1 | 1) => {
    const j = idx + dir; if (j < 0 || j >= items.length) return;
    const next = [...items]; [next[idx], next[j]] = [next[j], next[idx]];
    await persist(next);
  };
  const makeCover = async (idx: number) => { const next = [...items]; const [it] = next.splice(idx, 1); await persist([it, ...next]); };

  return (
    <Tile title={<span className="text-[16px] font-extrabold" style={{ color: 'var(--fc-text-900)' }}>Fotos e vídeos do espaço</span>}>
      <p className="mt-1 text-[13.5px]" style={{ color: 'var(--fc-text-500)' }}>
        Aparecem no topo do seu site, logo acima das datas. A primeira foto é a capa. Até {GALLERY_MAX_PHOTOS} fotos e {GALLERY_MAX_VIDEOS} vídeos de até {VIDEO_MAX_MB} MB.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
        <button type="button" disabled={!!busy} onClick={() => photoInput.current?.click()} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white disabled:opacity-60" style={{ background: 'var(--fc-primary)' }}>
          <ImagePlus size={18} /> Enviar fotos
        </button>
        <button type="button" disabled={!!busy} onClick={() => videoInput.current?.click()} className="fc-chip-btn !min-h-12 justify-center !rounded-2xl">
          <Video size={18} /> Enviar vídeo
        </button>
        <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { void upload(e.target.files, 'image'); e.target.value = ''; }} />
        <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { void upload(e.target.files, 'video'); e.target.value = ''; }} />
      </div>
      {busy && <p role="status" className="mt-2 flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--fc-primary)' }}><Loader2 size={15} className="animate-spin" /> {busy}</p>}

      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed p-6 text-center" style={{ borderColor: 'var(--fc-line)' }}>
          <ImagePlus size={26} className="mx-auto" style={{ color: 'var(--fc-text-300)' }} />
          <p className="mt-2 text-[14px] font-bold" style={{ color: 'var(--fc-text-900)' }}>Nenhuma foto ainda</p>
          <p className="text-[13px]" style={{ color: 'var(--fc-text-500)' }}>Sites com fotos do salão decorado recebem bem mais pedidos de visita.</p>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((it, idx) => (
            <li key={it.id} className="group relative aspect-[4/3] overflow-hidden rounded-2xl" style={{ background: 'rgba(16,24,40,.06)' }}>
              {it.type === 'image'
                ? <img src={it.url} alt={`Foto ${idx + 1} do espaço`} loading="lazy" className="h-full w-full object-cover" />
                : <video src={`${it.url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
              {idx === 0 && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white"><Star size={11} fill="currentColor" /> Capa</span>}
              {it.type === 'video' && <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><Film size={14} /></span>}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5">
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0 || !!busy} aria-label="Mover para a esquerda" className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-black disabled:opacity-40"><ArrowLeft size={15} /></button>
                  <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1 || !!busy} aria-label="Mover para a direita" className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-black disabled:opacity-40"><ArrowRight size={15} /></button>
                </div>
                <div className="flex gap-1">
                  {idx !== 0 && it.type === 'image' && <button type="button" onClick={() => makeCover(idx)} disabled={!!busy} aria-label="Usar como capa" className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-black"><Star size={15} /></button>}
                  <button type="button" onClick={() => remove(it)} disabled={!!busy} aria-label="Apagar" className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-[#D92D20]"><Trash2 size={15} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12px]" style={{ color: 'var(--fc-text-300)' }}>{photos} de {GALLERY_MAX_PHOTOS} fotos · {videos} de {GALLERY_MAX_VIDEOS} vídeos</p>
    </Tile>
  );
}
