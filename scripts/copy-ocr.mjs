// Copies the OCR engine and the English model into public/ocr, so scanning works offline
// (nothing is loaded from a CDN). Runs before every build.
import { copyFileSync, mkdirSync } from 'node:fs';

const out = new URL('../public/ocr/', import.meta.url);
mkdirSync(out, { recursive: true });
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  // LSTM-only "best_int" English model (~3 MB)
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
for (const [from, to] of files) copyFileSync(new URL(`../node_modules/${from}`, import.meta.url), new URL(to, out));
console.log(`OCR files copied to public/ocr (${files.length})`);
