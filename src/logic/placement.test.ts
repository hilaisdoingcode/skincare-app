import { describe, expect, it } from 'vitest';
import type { Category, Product, Routine } from '../types';
import { analyzePlacement, bestTime } from './placement';
import { fuzzyInci } from './inci';

const prod = (id: string, category: Category, actives: string[], inci?: string): Product => ({
  id,
  name: id,
  category,
  actives: actives.map((a) => ({ id: a, verified: true })),
  inci,
  status: 'active',
  createdAt: '',
});

const cleanser = prod('cleanser', 'cleanser', []);
const retinol = prod('retinol', 'treatment', ['retinol']);
const azelaic = prod('azelaic', 'treatment', ['azelaic']);
const barrier = prod('barrier', 'barrier', ['ceramides']);
const spf = prod('spf', 'spf', ['sunscreen']);
const products = [cleanser, retinol, azelaic, barrier, spf];
const routine: Routine = {
  days: Array.from({ length: 7 }, (_, d) => ({
    am: ['cleanser', 'spf'],
    pm: d === 1 || d === 4 ? ['cleanser', 'retinol', 'barrier'] : ['cleanser', 'azelaic', 'barrier'],
  })),
};

describe('bestTime', () => {
  it('puts retinoids and acids at night, sunscreen in the morning', () => {
    expect(bestTime(prod('x', 'serum', ['glycolic']))).toBe('pm');
    expect(bestTime(prod('x', 'serum', ['retinal']))).toBe('pm');
    expect(bestTime(prod('x', 'spf', []))).toBe('am');
    expect(bestTime(prod('x', 'serum', ['niacinamide']))).toBe('either');
  });
});

describe('analyzePlacement', () => {
  it('keeps a BHA serum away from retinol nights', () => {
    const bha = prod('bha', 'serum', [], 'Water, Salicylic Acid, Niacinamide');
    const r = analyzePlacement(bha, routine, products, ['comedones', 'acne']);
    const pm = r.slots.filter((s) => s.where.slot === 'pm');
    expect(pm.find((s) => s.where.day === 1)?.level).toBe('avoid');
    expect(pm.find((s) => s.where.day === 0)?.level).toBe('caution'); // with azelaic
    expect(r.goalsHelped).toEqual(['comedones', 'acne']);
  });

  it('finds a gentle serum fits everywhere', () => {
    const hydrating = prod('ha', 'serum', ['hyaluronic', 'panthenol']);
    const r = analyzePlacement(hydrating, routine, products, []);
    expect(r.time).toBe('either');
    expect(r.slots.every((s) => s.level === 'ok')).toBe(true);
    expect(r.slots).toHaveLength(14);
  });

  it('notices a second sunscreen', () => {
    const r = analyzePlacement(prod('spf2', 'spf', []), routine, products, []);
    expect(r.sameCategory.map((p) => p.id)).toEqual(['spf']);
  });
});

describe('fuzzyInci', () => {
  it('spots OCR typos', () => {
    expect(fuzzyInci('Aqua, Niacinamlde, Glycerin')).toEqual([{ ingredient: 'niacinamlde', alias: 'niacinamide', id: 'niacinamide' }]);
    expect(fuzzyInci('Sodium Hyaluronote').map((h) => h.id)).toEqual(['hyaluronic']);
  });
  it('leaves exact matches and ordinary words alone', () => {
    expect(fuzzyInci('Aqua, Niacinamide, Glycerin, Butylene Glycol, Phenoxyethanol')).toEqual([]);
  });
});
