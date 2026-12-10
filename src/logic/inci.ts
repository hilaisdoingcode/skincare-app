import type { Product } from '../types';
import { ACTIVES, ACTIVE_BY_ID } from './kb';

/** All aliases, longest first, so "ethyl ascorbic acid" wins over "ascorbic acid". */
const ALIASES = ACTIVES.flatMap((a) => a.aliases.map((alias) => ({ alias, id: a.id }))).sort((x, y) => y.alias.length - x.alias.length);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERNS = ALIASES.map(({ alias, id }) => ({ id, re: new RegExp(`(^|[^a-z0-9])${escape(alias)}($|[^a-z0-9])`) }));

/** Split an ingredient list into single ingredients, lower-cased. */
export function splitInci(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*(ingredients|inci|composition)\s*[:：]/i, '')
    .split(/[,;\n•·|]+|\.\s+/)
    .map((s) => s.replace(/\s+/g, ' ').replace(/^[\s*.\-]+|[\s*.]+$/g, '').trim())
    .filter(Boolean);
}

export interface InciMatch {
  id: string;
  /** Position of the first ingredient that matched (0 = first on the list = highest amount). */
  position: number;
  ingredient: string;
}

/** Actives found in an ingredient list, in list order, each once. */
export function matchInci(text: string): InciMatch[] {
  const found = new Map<string, InciMatch>();
  splitInci(text).forEach((ingredient, position) => {
    const hit = PATTERNS.find((p) => p.re.test(ingredient));
    if (hit && !found.has(hit.id)) found.set(hit.id, { id: hit.id, position, ingredient });
  });
  return [...found.values()];
}

/** Active ids of a product: what was entered by hand plus what its ingredient list shows. */
export function productActiveIds(p: Pick<Product, 'actives' | 'inci'>): string[] {
  const ids = p.actives.map((a) => a.id).filter((id) => ACTIVE_BY_ID[id]);
  if (p.inci) for (const m of matchInci(p.inci)) if (!ids.includes(m.id)) ids.push(m.id);
  // A known form of vitamin C replaces "form unknown".
  if (ids.includes('vitc') && ids.some((id) => id === 'vitc-laa' || id === 'vitc-deriv')) return ids.filter((id) => id !== 'vitc');
  return ids;
}

/** Edit distance (for OCR mistakes like "Niacinamlde"). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}

export interface FuzzyHit {
  /** The ingredient as read. */
  ingredient: string;
  /** The name it probably is. */
  alias: string;
  id: string;
}

/** Ingredients with no exact match that look like a known active with a typo or two. */
export function fuzzyInci(text: string): FuzzyHit[] {
  const out: FuzzyHit[] = [];
  const exact = new Set(matchInci(text).map((m) => m.ingredient));
  for (const ingredient of splitInci(text)) {
    if (exact.has(ingredient) || ingredient.length < 6) continue;
    let best: FuzzyHit | null = null;
    let bestD = Infinity;
    for (const { alias, id } of ALIASES) {
      if (alias.length < 6 || Math.abs(alias.length - ingredient.length) > 2) continue;
      const allowed = alias.length >= 10 ? 2 : 1;
      const d = levenshtein(ingredient, alias);
      if (d > 0 && d <= allowed && d < bestD) {
        best = { ingredient, alias, id };
        bestD = d;
      }
    }
    if (best && !out.some((h) => h.id === best!.id)) out.push(best);
  }
  return out;
}
