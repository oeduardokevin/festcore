// Logo do espaço como marca d'água dos PDFs (contrato, orçamento).
// Usa só a logo do próprio espaço; sem logo, o PDF sai sem marca d'água.
let logoUrl: string | null = null;

export function setPdfLogoUrl(url?: string | null) {
  logoUrl = url || null;
}

/** Devolve a logo como PNG (data URL) ou '' se o espaço não tem logo ou ela não carregou. */
export async function loadPdfLogo(url: string | null = logoUrl): Promise<string> {
  if (!url) return '';
  try {
    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const size = 600;
          const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight, 1);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * scale));
          c.height = Math.max(1, Math.round(img.naturalHeight * scale));
          c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch { resolve(''); }
      };
      img.onerror = () => resolve('');
      setTimeout(() => resolve(''), 6000);
      img.src = url;
    });
  } catch { return ''; }
}
