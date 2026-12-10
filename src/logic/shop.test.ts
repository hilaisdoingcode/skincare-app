import { describe, expect, it } from 'vitest';
import type { PriceEntry, Product } from '../types';
import { expiring, expiryOf, expiryText } from './expiry';
import { ageText, parseSize, per10, rankPrices } from './prices';

const prod = (id: string, openedDate?: string, paoMonths?: number, status: Product['status'] = 'active'): Product => ({ id, name: id, category: 'serum', actives: [], status, openedDate, paoMonths, createdAt: '' });

describe('expiry', () => {
  it('adds the months on the open-jar symbol', () => {
    expect(expiryOf(prod('a', '2026-06-15', 6), '2026-12-01')).toEqual({ date: '2026-12-15', daysLeft: 14, level: 'soon' });
    expect(expiryOf(prod('a', '2026-06-15', 12), '2026-12-01')!.level).toBe('ok');
    expect(expiryOf(prod('a', '2026-01-01', 6), '2026-12-01')!.level).toBe('expired');
    expect(expiryOf(prod('a', '2026-01-01'))).toBeNull();
  });
  it('lists expired and soon products in use, soonest first', () => {
    const list = [prod('ok', '2026-12-01', 12), prod('soon', '2026-06-20', 6), prod('gone', '2026-01-01', 6), prod('wish', '2026-01-01', 6, 'wishlist')];
    expect(expiring(list, '2026-12-01').map((x) => x.p.id)).toEqual(['gone', 'soon']);
  });
  it('says it in Hebrew', () => {
    expect(expiryText({ date: '', daysLeft: 3, level: 'soon' })).toBe('התוקף נגמר בעוד 3 ימים');
    expect(expiryText({ date: '', daysLeft: -1, level: 'expired' })).toBe('פג תוקף לפני יום');
    expect(expiryText({ date: '', daysLeft: -70, level: 'expired' })).toBe('פג תוקף לפני 2 חודשים');
  });
});

describe('prices', () => {
  const e = (id: string, price: number, amount: number, date = '2026-12-01', unit: PriceEntry['unit'] = 'ml'): PriceEntry => ({ id, store: id, price, amount, unit, date });
  it('ranks by price per 10 ml and marks the best deal', () => {
    const r = rankPrices([e('small', 60, 30), e('big', 150, 100), e('mid', 100, 50)], '2026-12-10');
    expect(r.map((x) => x.id)).toEqual(['big', 'small', 'mid']);
    expect(r.map((x) => x.best)).toEqual([true, false, false]);
    expect(r[0].per10).toBe(15);
    expect(r[0].ageDays).toBe(9);
  });
  it('marks old prices', () => {
    expect(rankPrices([e('old', 10, 10, '2026-08-01')], '2026-12-10')[0].stale).toBe(true);
  });
  it('compares ml and g apart, and ignores broken entries', () => {
    const r = rankPrices([e('cream', 50, 50, '2026-12-01', 'g'), e('serum', 90, 30), e('broken', 10, 0)], '2026-12-10');
    expect(r.map((x) => [x.id, x.best])).toEqual([
      ['cream', true],
      ['serum', true],
    ]);
    expect(per10({ price: 10, amount: 0 })).toBe(Infinity);
  });
  it('reads the package size', () => {
    expect(parseSize('30 ml')).toEqual({ amount: 30, unit: 'ml' });
    expect(parseSize('1.7 fl oz / 50ML')).toEqual({ amount: 50, unit: 'ml' });
    expect(parseSize('50 גרם')).toEqual({ amount: 50, unit: 'g' });
    expect(parseSize('7,5g')).toEqual({ amount: 7.5, unit: 'g' });
    expect(parseSize('big')).toBeNull();
  });
  it('says how old a price is', () => {
    expect([0, 1, 5, 21, 70, 400].map(ageText)).toEqual(['היום', 'אתמול', 'לפני 5 ימים', 'לפני 3 שבועות', 'לפני 2 חודשים', 'לפני יותר משנה']);
  });
});
