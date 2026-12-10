import type { Category } from '../types';

/**
 * Finding a product's ingredient list in Open Beauty Facts: a free, open database of cosmetics
 * filled in by volunteers (no account or key). Only the barcode or the typed name is sent.
 */

export interface FoundProduct {
  code: string;
  name: string;
  brand?: string;
  quantity?: string;
  /** The ingredient list, when the database has one. */
  inci?: string;
  category?: Category;
}

const OBF = 'https://world.openbeautyfacts.org';
const FIELDS = 'code,product_name,product_name_en,brands,quantity,ingredients_text,ingredients_text_en,categories_tags,product_type';

/** Digits only; a real product barcode has 8 to 14. */
export function normalizeBarcode(s: string): string | null {
  const d = s.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 14 ? d : null;
}

/** Best guess of the product type from its database categories and name. */
export function guessCategory(text: string): Category | undefined {
  const t = text.toLowerCase();
  const rules: [Category, RegExp][] = [
    ['spf', /\bspf|sunscreen|sun[- ]?cream|sun[- ]?screen|solaire|sun-protection|uv[- ]?(fluid|defen)/],
    ['cleanser', /cleans|face[- ]?wash|\bwash\b|nettoyant|micellar|démaquill/],
    ['eye', /\beyes?\b|eye-cream|contour des yeux/],
    ['mask', /\bmasks?\b|masque/],
    ['toner', /\btoners?\b|\btonic\b|tonique/],
    ['serum', /serum|sérum|ampoule|booster|concentrate/],
    ['oil', /\boils?\b(?![- ]?(free|control))|huile/],
    ['moisturizer', /moistur|cream|crème|lotion|emulsion|\bbalm\b|baume|hydrat/],
    ['treatment', /exfoli|\bpeel|\baha\b|\bbha\b|acid|spot[- ]?treat/],
  ];
  return rules.find(([, re]) => re.test(t))?.[0];
}

type Raw = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** A database record → our shape. Null when it has no name at all. */
export function fromObf(p: Raw | undefined, code = ''): FoundProduct | null {
  if (!p) return null;
  const name = s(p.product_name_en) ?? s(p.product_name);
  if (!name) return null;
  const brand = s(p.brands)?.split(',')[0].trim();
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags.join(' ').replace(/en:|fr:/g, '') : '';
  const inci = (s(p.ingredients_text_en) ?? s(p.ingredients_text))?.replace(/^\s*(ingredients?|ingrédients|inci)\s*:\s*/i, '');
  return {
    code: s(p.code) ?? code,
    name,
    brand,
    quantity: s(p.quantity),
    // A short "list" is usually just one active from the front of the box, not the real list.
    inci: inci && inci.split(/[,;]/).length >= 5 ? inci : undefined,
    category: guessCategory(`${tags} ${name}`),
  };
}

/** Search results: the ones with an ingredient list first, without repeats. */
export function fromObfSearch(json: { products?: Raw[] } | undefined): FoundProduct[] {
  const seen = new Set<string>();
  const list: FoundProduct[] = [];
  for (const raw of json?.products ?? []) {
    const p = fromObf(raw);
    if (!p) continue;
    const key = `${p.brand ?? ''}|${p.name}|${p.inci ? 'i' : ''}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(p);
  }
  return list.sort((a, b) => Number(!!b.inci) - Number(!!a.inci));
}

/** INCIDecoder can't be read from the app (it doesn't allow it), so we open its search for the user. */
export const decoderUrl = (q: string) => `https://inkeedecoder.com/search?query=${encodeURIComponent(q.trim())}`;

export class LookupError extends Error {}

async function getJson(url: string): Promise<Raw> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new LookupError('אין כרגע אינטרנט. החיפוש במאגר צריך חיבור, אבל צילום רשימת הרכיבים עובד גם בלי.');
  let r: Response;
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw new LookupError('המאגר לא ענה. אפשר לנסות שוב עוד רגע, או לצלם את רשימת הרכיבים.');
  }
  if (!r.ok && r.status !== 404) throw new LookupError('המאגר לא זמין כרגע. אפשר לנסות שוב עוד רגע, או לצלם את רשימת הרכיבים.');
  return (await r.json()) as Raw;
}

/** Look up a barcode. Null when the database doesn't know it. */
export async function findByBarcode(code: string): Promise<FoundProduct | null> {
  const j = await getJson(`${OBF}/api/v3/product/${code}?product_type=all&fields=${FIELDS}`);
  return fromObf(j.product as Raw | undefined, code);
}

/** Search by name (and brand). */
export async function findByName(q: string): Promise<FoundProduct[]> {
  const j = await getJson(`${OBF}/cgi/search.pl?search_terms=${encodeURIComponent(q.trim())}&search_simple=1&json=1&page_size=24&fields=${FIELDS}`);
  return fromObfSearch(j as { products?: Raw[] }).slice(0, 8);
}
