import { describe, expect, it } from 'vitest';
import { buildProductPrompt, extractJson, parseClaudeProduct, PRODUCT_SCHEMA, toProduct } from './claude';
import { emptyData } from '../data/defaults';

const answer = {
  schema: PRODUCT_SCHEMA,
  product: { name: 'Pore Serum', brand: 'Acme', category: 'Serum', size: '30 ml' },
  inci: ['Aqua', 'Niacinamide', 'Salicylic Acid'],
  actives: [
    { id: 'niacinamide', name: 'Niacinamide', concentration: '5%' },
    { name: 'Salicylic Acid', concentration: '2%' },
    { id: 'made-up', name: 'Mystery Extract' },
  ],
  poreCloggers: ['Isopropyl Myristate'],
  suitability: { verdict: 'GOOD', explanation_he: 'מתאים' },
  worthIt: { verdict: 'maybe', explanation_he: 'אולי' },
  usage: { timeOfDay: 'pm', days: ['Sun', 'tuesday', 'xyz'], frequencyPerWeek: '2', order_he: 'אחרי ניקוי' },
  conflicts: [{ with: 'Retinol', severity: 'avoid', explanation_he: 'לא באותו ערב' }],
  summary_he: 'סיכום',
};

describe('extractJson', () => {
  it('finds JSON inside a code fence with text around it', () => {
    const text = 'Here you go:\n```json\n{"a": "x } y", "b": {"c": 1}}\n```\nHope it helps!';
    expect(JSON.parse(extractJson(text))).toEqual({ a: 'x } y', b: { c: 1 } });
  });
  it('finds bare JSON with text around it', () => {
    expect(JSON.parse(extractJson('sure! {"a":1} done'))).toEqual({ a: 1 });
  });
  it('explains a missing or cut answer in Hebrew', () => {
    expect(() => extractJson('no json here')).toThrow(/JSON/);
    expect(() => extractJson('```json\n{"a": {"b": 1}\n')).toThrow(/נקטעה/);
  });
});

describe('parseClaudeProduct', () => {
  it('parses and normalizes a full answer', () => {
    const r = parseClaudeProduct('```json\n' + JSON.stringify(answer, null, 2) + '\n```');
    expect(r.product).toEqual({ name: 'Pore Serum', brand: 'Acme', category: 'serum', size: '30 ml' });
    expect(r.actives.map((a) => a.id)).toEqual(['niacinamide', 'salicylic', undefined]);
    expect(r.poreCloggers).toEqual([{ ingredient: 'Isopropyl Myristate', note_he: undefined }]);
    expect(r.suitability.verdict).toBe('good');
    expect(r.usage).toMatchObject({ timeOfDay: 'pm', days: ['sun', 'tue'], frequencyPerWeek: 2 });
    expect(r.conflicts[0].severity).toBe('avoid');
  });

  it('tolerates trailing commas and curly quotes', () => {
    const sloppy = '```json\n{“schema”: “hilaglows.product.v1”, “product”: {“name”: “X”, “category”: “toner”,},}\n```';
    expect(parseClaudeProduct(sloppy).product.name).toBe('X');
  });

  it('keeps curly quotes that are inside text', () => {
    const r = parseClaudeProduct(JSON.stringify({ ...answer, summary_he: 'נקרא “הכוכב” של הסדרה' }));
    expect(r.summary_he).toBe('נקרא “הכוכב” של הסדרה');
  });

  it('keeps Hebrew quotes inside strings', () => {
    const r = parseClaudeProduct(JSON.stringify({ ...answer, summary_he: 'מוצר "טוב" מאוד' }));
    expect(r.summary_he).toBe('מוצר "טוב" מאוד');
  });

  it('fills safe defaults for missing parts', () => {
    const r = parseClaudeProduct('{"product": {"name": "Only Name"}}');
    expect(r).toMatchObject({ inci: [], actives: [], conflicts: [], product: { category: 'other' }, suitability: { verdict: 'caution' } });
  });

  it('gives friendly Hebrew errors', () => {
    expect(() => parseClaudeProduct('')).toThrow(/לא הודבק/);
    expect(() => parseClaudeProduct('{"schema": "something.else", "product": {"name": "x"}}')).toThrow(/ניתוח מוצר/);
    expect(() => parseClaudeProduct('```json\n{"product": {"name": "x" "brand": 1}}\n```')).toThrow(/לא תקין/);
  });
});

describe('toProduct', () => {
  it('builds a wishlist product with verified actives', () => {
    const p = toProduct(parseClaudeProduct(JSON.stringify(answer)));
    expect(p).toMatchObject({ name: 'Pore Serum', status: 'wishlist', category: 'serum', inci: 'Aqua, Niacinamide, Salicylic Acid' });
    expect(p.actives).toEqual([
      { id: 'niacinamide', concentration: '5%', verified: true },
      { id: 'salicylic', concentration: '2%', verified: true },
    ]);
  });
  it('updates an existing product, keeping its name and dates', () => {
    const base = { id: 'p1', name: 'Mine', category: 'treatment' as const, actives: [{ id: 'retinol', verified: false }], status: 'active' as const, startDate: '2026-04-01', createdAt: '' };
    const p = toProduct(parseClaudeProduct(JSON.stringify(answer)), base);
    expect(p).toMatchObject({ id: 'p1', name: 'Mine', status: 'active', startDate: '2026-04-01', category: 'treatment' });
    expect(p.actives.every((a) => a.verified)).toBe(true);
  });
});

describe('buildProductPrompt', () => {
  it('includes the profile, routine, ids and the schema', () => {
    const d = emptyData();
    d.profile.skinType = 'combination, acne-prone';
    d.profile.goals = ['acne', 'tone'];
    const text = buildProductPrompt(d, '2026-12-10');
    expect(text).toContain('combination, acne-prone');
    expect(text).toContain('acne (אקנה)');
    expect(text).toContain(PRODUCT_SCHEMA);
    expect(text).toContain('niacinamide');
    expect(text).toContain('```json');
    expect(text).toContain('attached a photo');
  });
  it('asks Claude to find the list when only the name is known', () => {
    const d = emptyData();
    expect(buildProductPrompt(d, '2026-12-10', { name: 'Foaming Cleanser', brand: 'CeraVe' })).toContain(`"Foaming Cleanser" by CeraVe. I don't have its ingredient list`);
    const withList = buildProductPrompt(d, '2026-12-10', { name: 'X', inci: 'Aqua, Glycerin' });
    expect(withList).toContain('Aqua, Glycerin');
    expect(withList).not.toContain('attached a photo');
  });
  it('works from the ingredient list alone, without a name', () => {
    const text = buildProductPrompt(emptyData(), '2026-12-10', { inci: 'Aqua, Glycerin, Niacinamide' });
    expect(text).toContain("I don't know the product's name.");
    expect(text).toContain('Aqua, Glycerin, Niacinamide');
    expect(text).not.toContain('attached a photo');
    expect(text).toContain('"product.name": always filled');
  });
  it('keeps an answer that has no product name', () => {
    const r = parseClaudeProduct(JSON.stringify({ schema: PRODUCT_SCHEMA, product: { category: 'serum' }, inci: ['Aqua'], summary_he: 'x' }));
    expect(r.product.name).toBe('מוצר חדש');
  });
});

import { suggestedDays } from './claude';
describe('suggestedDays', () => {
  it('spreads the suggested days to the weekly frequency', () => {
    const all = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
    expect(suggestedDays({ timeOfDay: 'am', days: [...all], frequencyPerWeek: 3 })).toEqual([0, 2, 4]);
    expect(suggestedDays({ timeOfDay: 'pm', days: ['tue', 'sun'], frequencyPerWeek: 2 })).toEqual([0, 2]);
    expect(suggestedDays({ timeOfDay: 'pm', days: ['wed'] })).toEqual([3]);
  });
});
