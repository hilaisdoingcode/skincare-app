/** Resize to fit `max` on the long side and encode as JPEG. */
export function compress(
  source: CanvasImageSource,
  w: number,
  h: number,
  opts: { max?: number; quality?: number; mirror?: boolean; crop?: { x: number; y: number; w: number; h: number } } = {},
) {
  const crop = opts.crop ?? { x: 0, y: 0, w, h };
  w = crop.w;
  h = crop.h;
  const max = opts.max ?? 1280;
  const scale = Math.min(1, max / Math.max(w, h));
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  if (opts.mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
  return { dataUrl: canvas.toDataURL('image/jpeg', opts.quality ?? 0.82), width, height };
}

/** The centre part of a w×h frame with a 3:4 (portrait) shape: what object-fit: cover shows in a 3:4 box. */
export function crop34(w: number, h: number) {
  const target = 3 / 4;
  if (w / h > target) {
    const cw = Math.round(h * target);
    return { x: Math.round((w - cw) / 2), y: 0, w: cw, h };
  }
  const ch = Math.round(w / target);
  return { x: 0, y: Math.round((h - ch) / 2), w, h: ch };
}

/** Compress a photo picked from the camera roll / file input. */
export async function compressFile(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return compress(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}
