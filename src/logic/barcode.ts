import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

/**
 * Reads a product barcode (EAN/UPC) from a photo, on the phone.
 * The reader (about 1 MB) is loaded only the first time it's used, from this app's own files.
 */
let ready: Promise<typeof import('zxing-wasm/reader')> | null = null;

function load() {
  ready ??= import('zxing-wasm/reader').then((z) => {
    z.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
    return z;
  });
  return ready;
}

/** The barcode digits, or null when none was found. */
export async function readBarcode(file: Blob): Promise<string | null> {
  const z = await load();
  const results = await z.readBarcodes(file, {
    formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'],
    tryHarder: true,
    tryRotate: true,
    tryInvert: true,
    tryDownscale: true,
    maxNumberOfSymbols: 1,
  });
  const hit = results.find((r) => r.isValid && r.text);
  return hit ? hit.text : null;
}
