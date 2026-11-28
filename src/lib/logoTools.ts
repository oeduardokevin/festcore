import { toBrowserImage } from '@/lib/imageFile';
// Ferramentas da logo do espaço, tudo no próprio navegador (a imagem não vai para nenhum serviço externo):
// - tirar o fundo liso (branco ou de uma cor só) e salvar como PNG transparente;
// - ler as cores principais para sugerir a cor da marca.
import { logoColors, readable } from '@/lib/siteDesign';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export interface CleanLogo {
  /** Arquivo pronto para enviar (PNG sem fundo, ou o original se não havia fundo liso). */
  file: File;
  /** Endereço local para mostrar a prévia. */
  url: string;
  /** true quando o fundo foi tirado. */
  removed: boolean;
  /** true quando a imagem já tinha transparência. */
  alreadyTransparent: boolean;
}

/**
 * Se a logo tiver um fundo liso nas bordas (ex.: branco), tira esse fundo a partir das bordas
 * (só a área ligada à borda, para não apagar partes brancas dentro do desenho) e devolve um PNG.
 */
export async function removeSolidBackground(input: File, tolerance = 38): Promise<CleanLogo> {
  const file = await toBrowserImage(input); // HEIC do iPhone vira JPEG
  const original: CleanLogo = { file, url: URL.createObjectURL(file), removed: false, alreadyTransparent: false };
  if (file.type === 'image/svg+xml') return original;
  let img: HTMLImageElement;
  try { img = await loadImage(original.url); } catch { return original; }
  const max = 1024;
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return original;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  // Já tem transparência nas bordas? Então não mexe.
  const edge: number[] = [];
  for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 40))) { edge.push((0 * w + x) * 4, ((h - 1) * w + x) * 4); }
  for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 40))) { edge.push((y * w + 0) * 4, (y * w + w - 1) * 4); }
  const transparentEdges = edge.filter((i) => px[i + 3] < 200).length;
  if (transparentEdges > edge.length * 0.3) return { ...original, alreadyTransparent: true };

  // Cor do fundo = média das bordas; só segue se as bordas forem quase todas dessa cor.
  let r = 0, g = 0, b = 0;
  edge.forEach((i) => { r += px[i]; g += px[i + 1]; b += px[i + 2]; });
  r /= edge.length; g /= edge.length; b /= edge.length;
  const dist = (i: number) => Math.abs(px[i] - r) + Math.abs(px[i + 1] - g) + Math.abs(px[i + 2] - b);
  const sameAsBg = edge.filter((i) => dist(i) < tolerance).length;
  if (sameAsBg < edge.length * 0.85) return original; // borda variada (foto): melhor não mexer

  // Preenche a partir das bordas
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  let cleared = 0;
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p]) continue;
    seen[p] = 1;
    const i = p * 4;
    const d = dist(i);
    if (d >= tolerance * 1.6) continue;
    // suaviza a borda do desenho: quanto mais perto da cor do fundo, mais transparente
    px[i + 3] = d < tolerance ? 0 : Math.min(px[i + 3], Math.round(((d - tolerance) / (tolerance * 0.6)) * 255));
    cleared++;
    if (d >= tolerance) continue; // pixel de transição: não espalha a partir dele
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  if (cleared < w * h * 0.05) return original; // quase nada de fundo
  ctx.putImageData(data, 0, 0);
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/png'));
  if (!blob) return original;
  const out = new File([blob], (file.name.replace(/\.[^.]+$/, '') || 'logo') + '.png', { type: 'image/png' });
  return { file: out, url: URL.createObjectURL(out), removed: true, alreadyTransparent: false };
}

/** Cores principais da logo (até 3), já ajustadas para dar boa leitura com texto branco. */
export async function brandColorsFrom(url?: string | null): Promise<string[]> {
  const cols = await logoColors(url);
  return cols.map((c) => readable(c));
}
