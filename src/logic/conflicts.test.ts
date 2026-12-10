import { describe, expect, it } from 'vitest';
import type { Category, Product, Routine } from '../types';
import { checkRoutine, checkSession, whereText } from './conflicts';
import { interactionBetween } from './kb';

const prod = (id: string, category: Category, actives: string[], inci?: string): Product => ({
  id,
  name: id,
  category,
  actives: actives.map((a) => ({ id: a, verified: true })),
  inci,
  status: 'active',
  createdAt: '',
});

const cleanser = prod('cleanser', 'cleanser', ['ceramides', 'niacinamide']);
const vitc = prod('vitc', 'serum', ['vitc-laa']);
const retinol = prod('retinol', 'treatment', ['retinol', 'retinal', 'bakuchiol', 'niacinamide']);
const glycolic = prod('glycolic', 'treatment', ['glycolic']);
const salicylicWash = prod('bha-wash', 'cleanser', ['salicylic']);
const bpo = prod('bpo', 'treatment', ['bpo']);
const azelaic = prod('azelaic', 'treatment', ['azelaic']);
const barrier = prod('barrier', 'barrier', ['panthenol', 'centella']);
const spf = prod('spf', 'spf', ['sunscreen']);
const moist = prod('moist', 'moisturizer', []);

describe('interaction rules', () => {
  it('knows the classic conflicts', () => {
    expect(interactionBetween('retinol', 'glycolic')?.kind).toBe('avoid');
    expect(interactionBetween('salicylic', 'retinal')?.kind).toBe('avoid');
    expect(interactionBetween('vitc-laa', 'bpo')?.kind).toBe('avoid');
    expect(interactionBetween('retinol', 'vitc-deriv')?.kind).toBe('caution');
    expect(interactionBetween('copper-peptides', 'vitc-laa')?.kind).toBe('avoid');
  });
  it('knows good pairs', () => {
    expect(interactionBetween('vitc-laa', 'niacinamide')?.kind).toBe('good');
    expect(interactionBetween('retinol', 'ceramides')?.kind).toBe('good');
    expect(interactionBetween('azelaic', 'niacinamide')?.kind).toBe('good');
  });
  it('is symmetric', () => {
    expect(interactionBetween('glycolic', 'retinol')).toEqual(interactionBetween('retinol', 'glycolic'));
  });
});

describe('checkSession', () => {
  it('finds no problem in a gentle evening', () => {
    expect(checkSession([cleanser, azelaic, barrier], 'pm')).toEqual([]);
    expect(checkSession([cleanser, retinol, barrier], 'pm')).toEqual([]);
  });

  it('flags retinol with an acid in the same session', () => {
    const issues = checkSession([cleanser, retinol, glycolic, barrier], 'pm');
    expect(issues.find((i) => i.key === 'pair:glycolic:retinol')?.level).toBe('avoid');
  });

  it('does not count actives inside one product against each other', () => {
    // retinol + retinal + bakuchiol in one serum is fine
    expect(checkSession([retinol], 'pm')).toEqual([]);
  });

  it('is softer with a rinse-off cleanser', () => {
    const issues = checkSession([salicylicWash, retinol, barrier], 'pm');
    expect(issues.find((i) => i.key.startsWith('pair:'))?.level).toBe('caution');
    expect(checkSession([salicylicWash, azelaic], 'pm')).toEqual([]);
  });

  it('flags retinol in the morning', () => {
    const issues = checkSession([cleanser, retinol, spf], 'am');
    expect(issues.find((i) => i.key === 'time:retinol:am')?.level).toBe('avoid');
  });

  it('flags sunscreen at night as info only', () => {
    expect(checkSession([cleanser, spf], 'pm')[0]).toMatchObject({ key: 'time:spf:pm', level: 'info' });
  });

  it('warns about too many strong actives at once', () => {
    const issues = checkSession([cleanser, glycolic, azelaic, bpo], 'pm');
    expect(issues.some((i) => i.key.startsWith('strong:'))).toBe(true);
  });

  it('reads actives from an ingredient list too', () => {
    const fromInci = prod('mystery', 'serum', [], 'Aqua, Glycerin, Glycolic Acid, Sodium Hydroxide');
    expect(checkSession([retinol, fromInci], 'pm').some((i) => i.level === 'avoid')).toBe(true);
  });
});

const week = (am: string[], pm: string[]): Routine => ({ days: Array.from({ length: 7 }, () => ({ am: [...am], pm: [...pm] })) });

describe('checkRoutine', () => {
  const all = [cleanser, vitc, retinol, glycolic, azelaic, barrier, spf, moist];

  it('groups the same issue over several days', () => {
    const r = week(['cleanser', 'moist', 'spf'], ['cleanser', 'retinol', 'glycolic', 'barrier']);
    const issues = checkRoutine(r, all);
    const pair = issues.find((i) => i.key === 'pair:glycolic:retinol')!;
    expect(pair.where).toHaveLength(7);
    expect(whereText(pair.where)).toBe('כל ערב');
  });

  it('asks for sunscreen after a retinoid night', () => {
    const r = week(['cleanser', 'moist'], ['cleanser', 'retinol', 'barrier']);
    const issues = checkRoutine(r, all);
    expect(issues.find((i) => i.key === 'spf:sensitized')?.level).toBe('caution');
  });

  it('is happy with a routine like the user\'s', () => {
    const r: Routine = { days: [] };
    for (let d = 0; d < 7; d++) {
      const retinolNight = d === 1 || d === 4;
      r.days.push({
        am: d % 2 === 0 || d === 4 ? ['cleanser', 'vitc', 'moist', 'spf'] : ['cleanser', 'moist', 'spf'],
        pm: retinolNight ? ['cleanser', 'retinol', 'barrier'] : ['cleanser', 'azelaic', 'barrier'],
      });
    }
    expect(checkRoutine(r, all).filter((i) => i.level !== 'info')).toEqual([]);
  });

  it('lists the days in Hebrew', () => {
    expect(whereText([{ day: 1, slot: 'pm' }, { day: 4, slot: 'pm' }])).toBe('שני וחמישי בערב');
  });
});

describe('strong actives', () => {
  it('counts one family once', () => {
    const issues = checkSession([cleanser, retinol, azelaic, barrier], 'pm');
    expect(issues.some((i) => i.key.startsWith('strong:'))).toBe(false);
    expect(issues.find((i) => i.key === 'pair:azelaic:retinol')?.level).toBe('caution');
  });
});
