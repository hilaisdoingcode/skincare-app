import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';

const BASE = `${import.meta.env.BASE_URL}ocr`;
let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: number, status: string) => void) | null = null;

/** One worker, created on first use. Everything is loaded from the app itself (works offline). */
function getWorker(): Promise<Worker> {
  workerPromise ??= createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${BASE}/worker.min.js`,
    corePath: BASE,
    langPath: BASE,
    cacheMethod: 'none',
    workerBlobURL: false,
    logger: (m: { progress: number; status: string }) => onProgress?.(m.progress, m.status),
  }).then(async (w) => {
    await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' });
    return w;
  });
  workerPromise.catch(() => (workerPromise = null));
  return workerPromise;
}

/** Grayscale + contrast stretch + a sensible size: helps with small print on bottles. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const long = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = long > 2400 ? 2400 / long : long < 1400 ? 1400 / long : 1;
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < px.length; i += 4) {
      const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      px[i] = g;
      if (g < min) min = g;
      if (g > max) max = g;
    }
    const range = Math.max(1, max - min);
    for (let i = 0; i < px.length; i += 4) {
      const v = ((px[i] - min) / range) * 255;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(data, 0, 0);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Read the text of an ingredient-list photo. */
export async function recognize(file: Blob, progress?: (p: number, status: string) => void): Promise<string> {
  onProgress = progress ?? null;
  try {
    const [worker, canvas] = await Promise.all([getWorker(), prepare(file)]);
    const { data } = await worker.recognize(canvas);
    return cleanOcrText(data.text);
  } finally {
    onProgress = null;
  }
}

/** Join words broken over lines and tidy the spacing, so the list splits on commas. */
export function cleanOcrText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/(\w)-\n(\w)/g, '$1$2') // hyphenated line breaks
    .replace(/\n(?=[a-z(])/g, ' ') // a line that continues in lower case
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Keep only the ingredient list: drop anything before "Ingredients:" (if it is near the start). */
export function inciFromText(text: string): string {
  const m = text.match(/\b(ingredients?|inci|composition)\s*[:：]\s*/i);
  const body = m && m.index! < 200 ? text.slice(m.index! + m[0].length) : text;
  return body.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').replace(/[.\s]+$/, '').trim();
}
