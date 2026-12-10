import { describe, expect, it } from 'vitest';
import type { AppData, DailyCheckin, PlannedChange, Product, SkinTag } from '../types';
import { emptyData } from '../data/defaults';
import { addDays } from './dates';
import {
  adherence,
  compare,
  compareRanges,
  describe as describeChange,
  evaluateChange,
  evaluateProduct,
  METRICS,
  nextChangeDate,
  overlaps,
  phaseOffsets,
  productConcerns,
  tagCheck,
} from './evaluate';

const START = '2027-01-01';

/** Daily check-ins from `from` for `days` days; `pimples(i, date)` gives the total for day i. */
function fill(d: AppData, from: string, days: number, pimples: (i: number, date: string) => number, extra: Partial<DailyCheckin> = {}, tags: (i: number) => SkinTag[] = () => []) {
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const n = pimples(i, date);
    d.daily[date] = { date, white: Math.floor(n / 2), red: Math.ceil(n / 2), tone: 3, spots: 3, glow: 3, comedones: 3, sleep: 4, stress: 4, sun: false, tags: tags(i), savedAt: '', ...extra };
  }
}

const product = (id: string, actives: string[], startDate?: string, extra: Partial<Product> = {}): Product => ({
  id,
  name: id,
  category: 'serum',
  actives: actives.map((a) => ({ id: a, verified: true })),
  status: 'active',
  startDate,
  createdAt: '',
  ...extra,
});

/** A little day-to-day noise that repeats, so tests are stable. */
const wobble = (i: number) => [0, 1, -1, 0, 1, 0, -1][i % 7];

describe('compare', () => {
  const pts = (vals: number[]) => vals.map((value, i) => ({ date: addDays(START, i), value }));
  it('sees a clear drop in pimples as better', () => {
    const c = compare(METRICS.pimples, pts([10, 11, 9, 10, 12, 10, 9, 11]), pts([6, 7, 5, 6, 7, 6, 5, 6]))!;
    expect(c.direction).toBe('better');
    expect(Math.round(c.pct! * 100)).toBe(-41);
    expect(describeChange(METRICS.pimples, c)).toMatch(/ירדו בכ-41%/);
  });
  it('does not call noise a change', () => {
    expect(compare(METRICS.pimples, pts([10, 4, 12, 6, 9, 3, 11]), pts([9, 5, 11, 7, 8, 4, 10]))!.direction).toBe('same');
    expect(compare(METRICS.tone, pts([3, 3, 3, 3, 3]), pts([3, 3, 4, 3, 3]))!.direction).toBe('same');
  });
  it('knows higher is better on scales', () => {
    expect(compare(METRICS.tone, pts([2, 2, 3, 2, 2]), pts([4, 3, 4, 4, 3]))!.direction).toBe('better');
  });
  it('needs enough data', () => {
    expect(compare(METRICS.pimples, pts([1, 2, 3]), pts([1, 2, 3, 4, 5]))).toBeNull();
  });
  it('rates confidence by amount of data', () => {
    const many = pts(Array.from({ length: 25 }, () => 5));
    expect(compare(METRICS.pimples, many, many)!.confidence).toBe('high');
    expect(compare(METRICS.pimples, many.slice(0, 6), many)!.confidence).toBe('low');
  });
});

describe('cycle adjustment', () => {
  it('removes the premenstrual flare so it is not blamed on a product', () => {
    const d = emptyData();
    d.cycle.periods = ['2026-12-04', '2027-01-01', '2027-01-29', '2027-02-26'];
    // Baseline 4 pimples, +6 in the week before each period. No real change.
    fill(d, '2026-12-04', 112, (_, date) => {
      const day = Object.values(d.cycle.periods).filter((p) => p <= date).pop()!;
      const cycleDay = (new Date(date).getTime() - new Date(day).getTime()) / 864e5;
      return 4 + (cycleDay >= 21 ? 6 : 0);
    });
    const offsets = phaseOffsets(d, Object.values(d.daily).map((c) => ({ date: c.date, value: c.white + c.red })));
    expect(offsets.pre).toBeGreaterThan(3);
    // "Before" without a pre week vs "after" that is half pre weeks: raw data says worse, adjusted says the same.
    const before: [string, string] = ['2027-01-01', '2027-01-14'];
    const after: [string, string] = ['2027-01-19', '2027-01-28'];
    expect(compareRanges(d, 'pimples', before, after)!.direction).toBe('same');
  });
});

describe('evaluateProduct', () => {
  it('says too early before the minimum time, with weeks left', () => {
    const d = emptyData();
    d.products = [product('aza', ['azelaic'], START)];
    fill(d, addDays(START, -20), 50, () => 6);
    const e = evaluateProduct(d, 'aza', addDays(START, 29));
    expect(e.status).toBe('too-early');
    expect(e.recommendation).toBe('wait');
    expect(e.headline).toMatch(/עוד 8 שבועות/);
  });

  it('reports improvement after the minimum time', () => {
    const d = emptyData();
    d.profile.goals = ['acne'];
    d.products = [product('bha', ['salicylic'], START)];
    fill(d, addDays(START, -20), 20, (i) => 10 + wobble(i));
    fill(d, START, 70, (i) => (i < 28 ? 9 : 6) + wobble(i));
    const e = evaluateProduct(d, 'bha', addDays(START, 69));
    expect(e.status).toBe('evaluated');
    expect(e.recommendation).toBe('continue');
    const acne = e.concerns.find((c) => c.concern === 'acne')!;
    expect(acne.comparison!.direction).toBe('better');
    expect(acne.text).toMatch(/ירדו/);
  });

  it('suggests swapping when nothing changed for long enough', () => {
    const d = emptyData();
    d.products = [product('bha', ['salicylic'], START)];
    fill(d, addDays(START, -20), 120, (i) => 8 + wobble(i));
    expect(evaluateProduct(d, 'bha', addDays(START, 60)).recommendation).toBe('wait');
    expect(evaluateProduct(d, 'bha', addDays(START, 99)).recommendation).toBe('swap');
  });

  it('flags worsening', () => {
    const d = emptyData();
    d.products = [product('bha', ['salicylic'], START)];
    fill(d, addDays(START, -20), 20, (i) => 5 + wobble(i));
    fill(d, START, 60, (i) => 10 + wobble(i));
    const e = evaluateProduct(d, 'bha', addDays(START, 59));
    expect(e.concerns.find((c) => c.concern === 'acne')!.comparison!.direction).toBe('worse');
    expect(['stop', 'swap']).toContain(e.recommendation);
  });

  it('warns about irritation right away, even when too early', () => {
    const d = emptyData();
    d.products = [product('ret', ['retinol'], START)];
    fill(d, addDays(START, -14), 14, () => 6);
    fill(d, START, 10, () => 6, {}, (i) => (i % 2 === 0 ? ['irritation'] : []));
    const e = evaluateProduct(d, 'ret', addDays(START, 9));
    expect(e.irritation!.warn).toBe(true);
    expect(e.recommendation).toBe('stop');
    expect(e.headline).toMatch(/גירוי/);
  });

  it('explains that products started before tracking need an experiment', () => {
    const d = emptyData();
    d.products = [product('old', ['azelaic'], '2026-04-01')];
    fill(d, '2026-12-10', 40, () => 6);
    const e = evaluateProduct(d, 'old', '2027-01-18');
    expect(e.status).toBe('no-baseline');
    expect(e.recommendation).toBe('experiment');
    expect(e.trend).toBeDefined();
  });

  it('uses the first two weeks when tracking began with the product', () => {
    const d = emptyData();
    d.products = [product('bha', ['salicylic'], START)];
    fill(d, START, 70, (i) => (i < 14 ? 10 : 6) + wobble(i));
    const e = evaluateProduct(d, 'bha', addDays(START, 69));
    expect(e.status).toBe('evaluated');
    expect(e.caveats.join(' ')).toMatch(/השבועיים הראשונים/);
  });

  it('warns when two products started close together', () => {
    const d = emptyData();
    d.products = [product('bha', ['salicylic'], START), product('vitc', ['vitc'], addDays(START, 10))];
    fill(d, addDays(START, -20), 90, () => 6);
    expect(evaluateProduct(d, 'bha', addDays(START, 69)).caveats.join(' ')).toMatch(/קשה להפריד/);
  });

  it('flags worse sleep and stress in the recent period', () => {
    const d = emptyData();
    d.products = [product('bha', ['salicylic'], START)];
    fill(d, addDays(START, -20), 20, () => 6);
    fill(d, START, 70, () => 6, { sleep: 2, stress: 2 });
    const text = evaluateProduct(d, 'bha', addDays(START, 69)).caveats.join(' ');
    expect(text).toMatch(/שינה/);
    expect(text).toMatch(/לחץ/);
  });

  it('handles products with nothing to measure, and no start date', () => {
    const d = emptyData();
    d.products = [product('moist', [], START), product('nodate', ['salicylic'])];
    fill(d, addDays(START, -20), 40, () => 6);
    expect(evaluateProduct(d, 'moist', addDays(START, 19)).status).toBe('no-target');
    expect(evaluateProduct(d, 'nodate', addDays(START, 19)).status).toBe('no-start');
  });

  it('orders concerns by the profile goals', () => {
    expect(productConcerns(product('x', ['salicylic']), ['comedones', 'acne']).map((c) => c.concern)).toEqual(['comedones', 'acne', 'texture']);
  });
});

describe('evaluateProduct, partly ready', () => {
  it('says how long to wait when the ready concerns have no data yet', () => {
    const d = emptyData();
    // Sunscreen: tone and spots after 12 weeks; firmness (weekly, none logged) uses the same 12.
    d.products = [product('spf', ['sunscreen'], START)];
    fill(d, addDays(START, -20), 80, () => 6);
    const e = evaluateProduct(d, 'spf', addDays(START, 59));
    expect(e.status).toBe('too-early');
    expect(e.concerns.find((c) => c.concern === 'firmness')!.weeksNeeded).toBe(12);
  });
});

describe('helpers', () => {
  it('counts ticked uses against the routine', () => {
    const d = emptyData();
    d.routine.days = d.routine.days.map(() => ({ am: ['a'], pm: [] }));
    d.logs[`${START}|am`] = { done: ['a'], updatedAt: '' };
    expect(adherence(d, 'a', START, addDays(START, 3))).toEqual({ planned: 4, done: 1, rate: 0.25 });
  });
  it('finds overlapping starts and stops', () => {
    const d = emptyData();
    d.products = [product('a', [], START), product('b', [], addDays(START, 20)), product('c', [], addDays(START, 40)), product('w', [], START, { status: 'wishlist' })];
    expect(overlaps(d, START, 'a').map((p) => p.id)).toEqual(['b']);
  });
  it('compares irritation with the time before', () => {
    const d = emptyData();
    fill(d, addDays(START, -14), 14, () => 1, {}, (i) => (i % 2 ? ['redness'] : []));
    fill(d, START, 14, () => 1, {}, (i) => (i % 2 ? ['redness'] : []));
    expect(tagCheck(d, START, addDays(START, 13)).warn).toBe(false); // same as before: not caused by the product
  });
});

describe('planned changes', () => {
  const change = (extra: Partial<PlannedChange> = {}): PlannedChange => ({
    id: 'c1',
    kind: 'swap',
    title: 'ניסוי קרם הגנה',
    fromId: 'spf1',
    toId: 'spf2',
    experiment: true,
    focus: ['acne'],
    minWeeks: 4,
    maxWeeks: 6,
    status: 'running',
    createdAt: '',
    startDate: START,
    ...extra,
  });

  it('shows the sunscreen swap lowering pimples', () => {
    const d = emptyData();
    fill(d, addDays(START, -28), 28, (i) => 10 + wobble(i));
    fill(d, START, 42, (i) => (i < 7 ? 10 : 6) + wobble(i));
    const e = evaluateChange(d, change(), addDays(START, 41))!;
    expect(e.ready).toBe(true);
    expect(e.done).toBe(true);
    expect(e.results[0].comparison!.direction).toBe('better');
    expect(e.results[0].text).toMatch(/ירדו/);
  });

  it('is not ready before its minimum time', () => {
    const d = emptyData();
    fill(d, addDays(START, -28), 40, () => 8);
    const e = evaluateChange(d, change(), addDays(START, 10))!;
    expect(e.ready).toBe(false);
    expect(e.weeksLeft).toBe(3);
  });

  it('allows stepping up only when sensitivity stays low', () => {
    const d = emptyData();
    const c = change({ kind: 'swap', focus: ['acne'], stepUp: { afterWeeks: 4, text: 'אפשר לעלות ל-3 לילות בשבוע' } });
    fill(d, addDays(START, -28), 70, () => 5);
    expect(evaluateChange(d, c, addDays(START, 20))!.stepUp!.ready).toBe(false);
    expect(evaluateChange(d, c, addDays(START, 30))!.stepUp!.ok).toBe(true);
    fill(d, START, 31, () => 5, {}, (i) => (i % 3 === 0 ? ['dryness'] : []));
    expect(evaluateChange(d, c, addDays(START, 30))!.stepUp!.ok).toBe(false);
  });

  it('schedules the next change after the baseline and the running change', () => {
    const d = emptyData();
    d.meta.baselineStart = '2026-12-10';
    expect(nextChangeDate(d, '2026-12-20').date).toBe('2026-12-31');
    d.plans = [change({ startDate: '2027-01-01' })];
    expect(nextChangeDate(d, '2027-01-10').date).toBe('2027-01-29');
    expect(nextChangeDate(d, '2027-02-10').date).toBe('2027-02-10');
  });
});
