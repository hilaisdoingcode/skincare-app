import { describe, expect, it } from 'vitest';
import type { Category, Product } from '../types';
import { baselineInfo, insertInOrder, sessionFor } from './routine';
import { emptyRoutine } from '../data/defaults';

const p = (id: string, category: Category): Product => ({ id, name: id, category, actives: [], status: 'active', createdAt: '' });
const byId = Object.fromEntries([p('c', 'cleanser'), p('s', 'serum'), p('e', 'eye'), p('m', 'moisturizer'), p('spf', 'spf')].map((x) => [x.id, x]));

describe('routine helpers', () => {
  it('inserts a product at its usual place', () => {
    expect(insertInOrder(['c', 's', 'm', 'spf'], byId.e, byId)).toEqual(['c', 's', 'e', 'm', 'spf']);
    expect(insertInOrder(['s', 'm'], byId.c, byId)).toEqual(['c', 's', 'm']);
    expect(insertInOrder([], byId.m, byId)).toEqual(['m']);
  });

  it('uses a one-off change for a day', () => {
    const routine = emptyRoutine();
    routine.days[4].am = ['c', 'm'];
    const date = '2026-12-10'; // Thursday
    expect(sessionFor({ routine, overrides: {} }, date, 'am').steps).toEqual(['c', 'm']);
    const s = sessionFor({ routine, overrides: { [`${date}|am`]: { steps: ['c'] } } }, date, 'am');
    expect(s).toMatchObject({ steps: ['c'], changed: true });
  });

  it('counts the baseline days', () => {
    expect(baselineInfo('2026-12-10', '2026-12-10')).toMatchObject({ active: true, daysLeft: 21 });
    expect(baselineInfo('2026-12-10', '2026-12-31')).toMatchObject({ active: false, daysLeft: 0 });
  });
});
