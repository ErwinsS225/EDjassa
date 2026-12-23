export interface CompressedImageResult {
  dataUrl: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  formatLabel: string;
}

/**
 * Compresse côté navigateur une image produit vers WebP (ou AVIF si supporté)
 * en limitant la dimension maximale à 1200px pour des fiches rapides sur réseau mobile CI.
 */
export async function compressProductImage(
  file: File,
  preferredFormat: 'image/webp' | 'image/avif' = 'image/webp',
  maxDimension = 1200,
  quality = 0.82
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image valide.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexte graphique navigateur indisponible.');
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL(preferredFormat, quality);
    let actualMime: string = dataUrl.startsWith(`data:${preferredFormat}`) ? preferredFormat : 'image/webp';
    if (!dataUrl.startsWith('data:image/webp') && !dataUrl.startsWith('data:image/avif')) {
      dataUrl = canvas.toDataURL('image/webp', quality);
      if (dataUrl.startsWith('data:image/webp')) {
        actualMime = 'image/webp';
      } else {
        actualMime = 'image/jpeg';
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const compressedBytes = Math.round((base64Part.length * 3) / 4);
    const formatLabel = actualMime.split('/')[1]?.toUpperCase() || 'WEBP';

    return {
      dataUrl,
      mimeType: actualMime,
      originalBytes: file.size,
      compressedBytes,
      width,
      height,
      formatLabel,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
