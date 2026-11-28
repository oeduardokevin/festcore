// Fotos do iPhone (HEIC/HEIF) não abrem no Chrome/Windows: converte para JPEG no próprio aparelho antes de usar.
export function isHeic(f: File) {
  return /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
}

/** Devolve um arquivo que o navegador consegue abrir (JPEG quando vier HEIC). */
export async function toBrowserImage(f: File): Promise<File> {
  if (!isHeic(f)) return f;
  try {
    // Safari já abre HEIC; os outros precisam converter
    await createImageBitmap(f);
    return f;
  } catch { /* converte abaixo */ }
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.9 });
  const blob = Array.isArray(out) ? out[0] : out;
  return new File([blob], f.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
}
