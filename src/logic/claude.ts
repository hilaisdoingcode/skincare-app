import type { AppData, Category, Product, ProductActive } from '../types';
import { ACTIVES, ACTIVE_BY_ID, CONCERN_LABEL } from './kb';
import { matchInci, productActiveIds } from './inci';
import { CATEGORY_LABEL, newId } from './routine';
import { DAY_NAMES, toDay } from './dates';

/**
 * Copy-paste handoff to Claude (no API): the app builds a prompt, the user pastes it into
 * claude.ai with a photo of the label, and pastes Claude's JSON answer back.
 */

export const PRODUCT_SCHEMA = 'hilaglows.product.v1';
export const ANALYSIS_SCHEMA = 'hilaglows.analysis.v1';
export const CLAUDE_URL = 'https://claude.ai/new';

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export type Suitability = 'great' | 'good' | 'caution' | 'avoid';
export type WorthIt = 'yes' | 'maybe' | 'no';

export interface ClaudeProduct {
  schema: string;
  product: { name: string; brand?: string; category: Category; size?: string };
  inci: string[];
  actives: { id?: string; name: string; concentration?: string }[];
  poreCloggers: { ingredient: string; note_he?: string }[];
  suitability: { verdict: Suitability; explanation_he: string };
  worthIt: { verdict: WorthIt; explanation_he: string };
  usage: { timeOfDay: 'am' | 'pm' | 'either'; days: DayKey[]; frequencyPerWeek?: number; order_he?: string; notes_he?: string };
  conflicts: { with: string; severity: 'avoid' | 'caution'; explanation_he: string }[];
  summary_he: string;
}

const EXAMPLE = `{
  "schema": "${PRODUCT_SCHEMA}",
  "product": { "name": "Product name as on the label", "brand": "Brand", "category": "serum", "size": "30 ml" },
  "inci": ["Aqua", "Glycerin", "Niacinamide"],
  "actives": [{ "id": "niacinamide", "name": "Niacinamide", "concentration": "5%" }],
  "poreCloggers": [{ "ingredient": "Isopropyl Myristate", "note_he": "הסבר קצר" }],
  "suitability": { "verdict": "good", "explanation_he": "הסבר קצר בעברית" },
  "worthIt": { "verdict": "maybe", "explanation_he": "הסבר קצר בעברית" },
  "usage": { "timeOfDay": "pm", "days": ["sun", "tue"], "frequencyPerWeek": 2, "order_he": "אחרי הניקוי, לפני הקרם", "notes_he": "טיפים לשימוש" },
  "conflicts": [{ "with": "Some By Mi Retinol", "severity": "avoid", "explanation_he": "הסבר קצר" }],
  "summary_he": "סיכום של 2-3 משפטים בעברית"
}`;

export function routineText(data: Pick<AppData, 'routine' | 'products'>): string {
  const byId = Object.fromEntries(data.products.map((p) => [p.id, p]));
  const name = (id: string) => byId[id]?.name ?? '?';
  return data.routine.days
    .map((d, i) => `- ${DAY_KEYS[i]} (${DAY_NAMES[i]}): AM: ${d.am.map(name).join(' → ') || '-'} | PM: ${d.pm.map(name).join(' → ') || '-'}`)
    .join('\n');
}

export function productsText(products: Product[]): string {
  return products
    .filter((p) => p.status === 'active' || p.status === 'paused')
    .map((p) => {
      const actives = productActiveIds(p).map((id) => {
        const entry = p.actives.find((a) => a.id === id);
        const verified = entry ? entry.verified : !!p.inci;
        return `${ACTIVE_BY_ID[id].name}${entry?.concentration ? ` ${entry.concentration}` : ''}${verified ? '' : ' (unverified)'}`;
      });
      const since = p.startDate ? `, using since ${p.startDate}` : '';
      return `- ${p.name}${p.brand ? ` (${p.brand})` : ''} [${p.category}${since}${p.status === 'paused' ? ', paused' : ''}]: ${actives.join(', ') || 'actives unknown'}`;
    })
    .join('\n');
}

export function profileText(p: AppData['profile']): string {
  return `- ${[p.sex, p.age ? `${p.age} years old` : ''].filter(Boolean).join(', ')}
- Skin type: ${p.skinType || 'not set'}
- ${p.description.split('\n').join('\n- ') || 'no description'}
- Goals, in priority order: ${p.goals.map((g) => `${g} (${CONCERN_LABEL[g]})`).join(', ') || 'not set'}
- Allergies / sensitivities: ${p.allergies || 'none known'}${p.notes ? `\n- Notes: ${p.notes}` : ''}`;
}

/** What I give Claude instead of a photo: the ingredient list (read, pasted or found) and/or the name. */
export interface ProductSource {
  name?: string;
  brand?: string;
  inci?: string;
}

/** The prompt for "analyze this product label for me". */
export function buildProductPrompt(data: Pick<AppData, 'profile' | 'routine' | 'products'>, today = toDay(), source?: ProductSource): string {
  const p = data.profile;
  const named = source?.name?.trim();
  const what = named ? `The product is "${named}"${source?.brand ? ` by ${source.brand}` : ''}.` : "I don't know the product's name.";
  const intro = !source
    ? "I attached a photo of the product's ingredient list (and maybe the front of the package)."
    : source.inci
      ? `${what} Its ingredient list (read from the label or copied from a website, so it may have small errors):\n${source.inci}`
      : `${what} I don't have its ingredient list.`;
  const step1 = !source
    ? 'Read the full INCI list from the photo (fix obvious reading errors).'
    : source.inci
      ? `Check the INCI list above (fix obvious errors) and return it in "inci".${named ? '' : ' If you recognize the product from it, say which one.'}`
      : 'Give the current full INCI list of this product as published by the brand or major retailers. If you are not sure, or there are several versions, say so in "summary_he", and put in "inci" only what you are reasonably sure of.';
  return `You are helping me evaluate a skincare product for my personal skincare app. ${intro}

## My skin
- ${[p.sex, p.age ? `${p.age} years old` : ''].filter(Boolean).join(', ')}
- Skin type: ${p.skinType || 'not set'}
- ${p.description.split('\n').join('\n- ') || 'no description'}
- Goals, in priority order: ${p.goals.map((g) => `${g} (${CONCERN_LABEL[g]})`).join(', ') || 'not set'}
- Allergies / sensitivities: ${p.allergies || 'none known'}
${p.notes ? `- Notes: ${p.notes}` : ''}

## My current products
${productsText(data.products) || '- none'}

## My weekly routine (today is ${today})
${routineText(data)}

## What I need
1. ${step1}
2. Identify the active ingredients and their concentrations if stated or well known.
3. Flag ingredients that may clog pores for acne-prone skin ("may be problematic for some people", not absolute).
4. Judge how suitable it is for MY skin and goals, and whether it is worth buying given what I already use (does it add something, or duplicate a product I have?).
5. Suggest the time of day, which days of my weekly routine it fits, how often per week, and where in the order.
6. List conflicts with my current products (same-session problems, too many strong actives, wrong time of day).

## Answer format (strict)
Reply with ONLY one JSON code block (\`\`\`json … \`\`\`), no text before or after it, matching this schema exactly:
- "schema": always "${PRODUCT_SCHEMA}"
- "product.name": always filled. If you don't know the exact product, give a short descriptive English name (for example "Niacinamide serum").
- "product.category": one of ${CATEGORIES.map((c) => `"${c}"`).join(', ')}
- "actives[].id": when it matches, one of these ids from my app, otherwise omit "id": ${ACTIVES.map((a) => a.id).join(', ')}
- "suitability.verdict": "great" | "good" | "caution" | "avoid"
- "worthIt.verdict": "yes" | "maybe" | "no"
- "usage.timeOfDay": "am" | "pm" | "either"; "usage.days": any of ${DAY_KEYS.map((d) => `"${d}"`).join(', ')}
- "conflicts[].severity": "avoid" | "caution"
- Every field that ends with "_he" is in simple Hebrew. Everything else (names, INCI) in English.
- Use null or omit a field when unknown. Do not add other fields.

Example of the shape:
\`\`\`json
${EXAMPLE}
\`\`\`

This is for my personal tracking, not medical advice.`;
}

/* ------------------------------------------------------------------ */
/* Parsing Claude's answer                                              */
/* ------------------------------------------------------------------ */

export class ParseError extends Error {}

/** Find the JSON object in a reply: inside a code fence, or the first balanced {...}. */
export function extractJson(text: string): string {
  const clean = text.replace(/^﻿/, '');
  const fence = clean.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : clean;
  const start = body.indexOf('{');
  if (start < 0) throw new ParseError('לא מצאתי בתשובה בלוק JSON. צריך להעתיק את כל התשובה של Claude, כולל הסוגריים המסולסלים { }.');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  throw new ParseError('נראה שהתשובה נקטעה באמצע (חסר סוף ה-JSON). כדאי להעתיק שוב את כל התשובה.');
}

/** Remove trailing commas before } or ] (outside strings), a common slip. */
function stripTrailingCommas(json: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    if (ch === ',') {
      const rest = json.slice(i + 1).match(/^\s*([}\]])/);
      if (rest) continue;
    }
    out += ch;
  }
  return out;
}

export const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
export const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => {
  const s = typeof v === 'string' ? (v.trim().toLowerCase() as T) : undefined;
  return s && options.includes(s) ? s : fallback;
};
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Map an active to our knowledge base: by id, else by its name. */
function resolveActiveId(id: unknown, name: string): string | undefined {
  if (typeof id === 'string' && ACTIVE_BY_ID[id]) return id;
  return matchInci(name)[0]?.id;
}

/** Validate and normalize Claude's product answer. Throws ParseError with a friendly Hebrew message. */
/** Read the JSON object out of a pasted reply, forgiving common slips. Throws ParseError in Hebrew. */
export function readJsonAnswer(text: string): Record<string, unknown> {
  if (!text.trim()) throw new ParseError('לא הודבק כלום. מעתיקים את התשובה של Claude ולוחצים שוב.');
  // Try as is, then without trailing commas, then with “curly” quotes made straight.
  const attempts = [
    () => extractJson(text),
    () => stripTrailingCommas(extractJson(text)),
    () => stripTrailingCommas(extractJson(text.replace(/[“”]/g, '"'))),
  ];
  let raw: unknown;
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      raw = JSON.parse(attempt());
      lastError = undefined;
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (lastError instanceof ParseError) throw lastError;
  if (lastError) throw new ParseError('ה-JSON בתשובה לא תקין, ולכן אי אפשר לקרוא אותו. אפשר לבקש מ-Claude: "please resend only the valid JSON code block".');
  return obj(raw);
}

export function parseClaudeProduct(text: string): ClaudeProduct {
  const r = readJsonAnswer(text);
  if (str(r.schema) === ANALYSIS_SCHEMA) throw new ParseError('זו תשובה של ניתוח מעמיק, לא של מוצר. מדביקים אותה במסך "ניתוח מעמיק" בלשונית מעקב.');
  const schema = str(r.schema) ?? PRODUCT_SCHEMA;
  if (!schema.startsWith('hilaglows.product.')) throw new ParseError('זה לא נראה כמו תשובה לניתוח מוצר. האם הודבקה התשובה הנכונה?');
  if (schema !== PRODUCT_SCHEMA && !/^hilaglows\.product\.v1(\.|$)/.test(schema)) throw new ParseError('התשובה בפורמט של גרסה אחרת. כדאי להכין את ההוראות מחדש מהאפליקציה ולשלוח שוב.');

  const product = obj(r.product);
  // A missing name shouldn't lose the whole analysis: it can be renamed later.
  const name = str(product.name) ?? 'מוצר חדש';

  const inci = arr(r.inci)
    .map((x) => str(x))
    .filter((x): x is string => !!x);

  const actives = arr(r.actives)
    .map((a) => {
      const o = obj(a);
      const n = str(o.name) ?? (typeof o.id === 'string' ? ACTIVE_BY_ID[o.id]?.name : undefined);
      if (!n) return null;
      return { id: resolveActiveId(o.id, n), name: n, concentration: str(o.concentration) };
    })
    .filter((a): a is NonNullable<typeof a> => !!a);

  const usage = obj(r.usage);
  const suitability = obj(r.suitability);
  const worthIt = obj(r.worthIt);
  const freq = Number(usage.frequencyPerWeek);

  return {
    schema: PRODUCT_SCHEMA,
    product: { name, brand: str(product.brand), category: oneOf(product.category, CATEGORIES, 'other'), size: str(product.size) },
    inci,
    actives,
    poreCloggers: arr(r.poreCloggers)
      .map((x) => {
        const o = typeof x === 'string' ? { ingredient: x } : obj(x);
        const ingredient = str(o.ingredient);
        return ingredient ? { ingredient, note_he: str(o.note_he) } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x),
    suitability: { verdict: oneOf(suitability.verdict, ['great', 'good', 'caution', 'avoid'] as const, 'caution'), explanation_he: str(suitability.explanation_he) ?? '' },
    worthIt: { verdict: oneOf(worthIt.verdict, ['yes', 'maybe', 'no'] as const, 'maybe'), explanation_he: str(worthIt.explanation_he) ?? '' },
    usage: {
      timeOfDay: oneOf(usage.timeOfDay, ['am', 'pm', 'either'] as const, 'either'),
      days: [...new Set(arr(usage.days).map((d) => (typeof d === 'string' ? d.trim().toLowerCase().slice(0, 3) : '')))].filter((d): d is DayKey =>
        (DAY_KEYS as readonly string[]).includes(d),
      ),
      frequencyPerWeek: Number.isFinite(freq) && freq > 0 && freq <= 14 ? Math.round(freq) : undefined,
      order_he: str(usage.order_he),
      notes_he: str(usage.notes_he),
    },
    conflicts: arr(r.conflicts)
      .map((c) => {
        const o = obj(c);
        const w = str(o.with);
        return w ? { with: w, severity: oneOf(o.severity, ['avoid', 'caution'] as const, 'caution'), explanation_he: str(o.explanation_he) ?? '' } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x),
    summary_he: str(r.summary_he) ?? '',
  };
}

export const dayIndex = (d: DayKey) => DAY_KEYS.indexOf(d);

/** Claude's suggested days as indexes, spread out and cut to its "times per week" when it gave more days. */
export function suggestedDays(u: ClaudeProduct['usage']): number[] {
  const all = u.days.map(dayIndex).sort((a, b) => a - b);
  const n = u.frequencyPerWeek;
  if (!n || n >= all.length) return all;
  return Array.from({ length: n }, (_, i) => all[Math.floor((i * all.length) / n)]);
}

/** Turn Claude's answer into a product for the inventory (actives from the label count as verified). */
export function toProduct(c: ClaudeProduct, base?: Product): Product {
  const actives: ProductActive[] = [];
  for (const a of c.actives) {
    if (!a.id || actives.some((x) => x.id === a.id)) continue;
    actives.push({ id: a.id, concentration: a.concentration, verified: true });
  }
  return {
    ...(base ?? { id: newId(), status: 'wishlist', createdAt: new Date().toISOString() }),
    name: base?.name ?? c.product.name,
    brand: base?.brand ?? c.product.brand,
    category: base?.category ?? c.product.category,
    size: base?.size ?? c.product.size,
    inci: c.inci.length ? c.inci.join(', ') : base?.inci,
    actives: actives.length ? actives : (base?.actives ?? []),
    notes: base?.notes,
  } as Product;
}
