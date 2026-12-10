// Runs in the browser. Photos from a phone camera are several megabytes; they are redrawn here as a JPEG small enough
// to send (the server takes about 1 MB per request) and still sharp enough to read. Redrawing also drops the photo's
// hidden details, such as the location it was taken at. PDFs are sent as they are.

export const MAX_SEND_BYTES = 950_000;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const STEPS: Array<[number, number]> = [[2000, 0.85], [1600, 0.8], [1280, 0.72], [1024, 0.65]];

export type PreparedPhoto = { ok: true; file: File; preview: string | null } | { ok: false; reason: 'type' | 'size' | 'decode' };

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export async function preparePhoto(file: File, allowPdf: boolean): Promise<PreparedPhoto> {
  if (file.type === 'application/pdf') {
    if (!allowPdf) return { ok: false, reason: 'type' };
    return file.size <= MAX_SEND_BYTES ? { ok: true, file, preview: null } : { ok: false, reason: 'size' };
  }
  if (!IMAGE_TYPES.includes(file.type) && !file.type.startsWith('image/')) return { ok: false, reason: 'type' };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { ok: false, reason: 'decode' };
  }
  try {
    const canvas = document.createElement('canvas');
    for (const [side, quality] of STEPS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const draw = canvas.getContext('2d');
      if (!draw) return { ok: false, reason: 'decode' };
      draw.fillStyle = '#FFFFFF'; // a transparent PNG becomes white, not black, as a JPEG
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, quality);
      if (!blob) return { ok: false, reason: 'decode' };
      if (blob.size <= MAX_SEND_BYTES) {
        const name = `${(file.name || 'photo').replace(/\.[a-z0-9]+$/i, '').slice(0, 120)}.jpg`;
        return { ok: true, file: new File([blob], name, { type: 'image/jpeg' }), preview: URL.createObjectURL(blob) };
      }
    }
    return { ok: false, reason: 'size' };
  } finally {
    bitmap.close();
  }
}
