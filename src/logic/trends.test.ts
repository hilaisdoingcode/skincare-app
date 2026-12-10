import { describe, expect, it } from 'vitest';
import { emptyData } from '../data/defaults';
import { markers, preBands, smooth, weeklyTable, yRange } from './trends';

const pts = (vals: number[], from = '2027-01-01') => vals.map((value, i) => ({ date: new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), value }));

describe('trends', () => {
  it('smooths with a centered 7-day window', () => {
    const s = smooth(pts([0, 0, 0, 7, 0, 0, 0]));
    expect(s.find((p) => p.date === '2027-01-04')!.value).toBe(1);
    expect(s[0].value).toBeCloseTo(7 / 4);
  });
  it('finds the weeks before periods', () => {
    const d = emptyData();
    d.cycle.periods = ['2026-12-04', '2027-01-01'];
    expect(preBands(d, '2026-12-20', '2027-01-05')).toEqual([['2026-12-25', '2026-12-31']]);
  });
  it('numbers product starts and stops by date', () => {
    const d = emptyData();
    d.products = [
      { id: 'a', name: 'A', category: 'spf', actives: [], status: 'paused', startDate: '2026-10-10', stopDate: '2027-01-01', createdAt: '' },
      { id: 'b', name: 'B', category: 'spf', actives: [], status: 'active', startDate: '2027-01-01', createdAt: '' },
      { id: 'w', name: 'W', category: 'spf', actives: [], status: 'wishlist', startDate: '2027-01-02', createdAt: '' },
    ];
    expect(markers(d, '2026-12-01', '2027-02-01')).toEqual([{ n: 1, date: '2027-01-01', lines: ['הפסקת A', 'התחלת B'] }]);
  });
  it('averages by week, newest first', () => {
    const d = emptyData();
    for (const [date, n] of [['2027-01-03', 4], ['2027-01-04', 6], ['2027-01-10', 2]] as const)
      d.daily[date] = { date, white: 0, red: n, tone: 3, spots: 3, glow: 3, comedones: 3, sleep: 3, stress: 3, sun: false, tags: [], savedAt: '' };
    expect(weeklyTable(d, 'pimples', '2027-01-01', '2027-01-31')).toEqual([
      { week: '2027-01-10', avg: 2, n: 1 },
      { week: '2027-01-03', avg: 5, n: 2 },
    ]);
  });
  it('uses 1–5 for scales and a round top for counts', () => {
    expect(yRange('tone', [])).toEqual([1, 5]);
    expect(yRange('pimples', pts([3, 12]))).toEqual([0, 15]);
  });
});
