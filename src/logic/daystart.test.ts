import { afterEach, describe, expect, it, vi } from 'vitest';
import { slotNow, toDay } from './dates';
import { fixLateNight } from './routine';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi);

describe('the skincare day starts at 3:30', () => {
  afterEach(() => vi.useRealTimers());

  it('is still yesterday until 3:30 at night', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(2026, 12, 11, 0, 40)); // Friday 00:40
    expect(toDay()).toBe('2026-12-10');
    vi.setSystemTime(at(2026, 12, 11, 3, 29));
    expect(toDay()).toBe('2026-12-10');
    vi.setSystemTime(at(2026, 12, 11, 3, 30));
    expect(toDay()).toBe('2026-12-11');
    vi.setSystemTime(at(2026, 12, 1, 1, 0)); // across a month
    expect(toDay()).toBe('2026-11-30');
  });

  it('an explicit date is its calendar day', () => {
    expect(toDay(at(2026, 12, 11, 0, 40))).toBe('2026-12-11');
  });

  it('evening until 3:30, morning from 3:30 to 15:00', () => {
    expect(slotNow(at(2026, 12, 11, 1, 0))).toBe('pm');
    expect(slotNow(at(2026, 12, 11, 3, 30))).toBe('am');
    expect(slotNow(at(2026, 12, 11, 14, 59))).toBe('am');
    expect(slotNow(at(2026, 12, 11, 15, 0))).toBe('pm');
  });

  it('moves evening ticks saved after midnight back to the evening before', () => {
    const late = at(2026, 12, 11, 0, 30).toISOString();
    const evening = at(2026, 12, 10, 23, 50).toISOString();
    const r = fixLateNight({
      logs: {
        '2026-12-10|pm': { done: ['a'], updatedAt: evening },
        '2026-12-11|pm': { done: ['b', 'c'], updatedAt: late },
        '2026-12-11|am': { done: ['x'], updatedAt: late },
        '2026-12-09|pm': { done: ['z'], updatedAt: at(2026, 12, 9, 22).toISOString() },
      },
      daily: { '2026-12-11': { date: '2026-12-11', savedAt: late } as never },
    })!;
    expect(r.logs!['2026-12-10|pm'].done.sort()).toEqual(['a', 'b', 'c']);
    expect(r.logs!['2026-12-11|pm']).toBeUndefined();
    expect(r.logs!['2026-12-11|am'].done).toEqual(['x']);
    expect(r.logs!['2026-12-09|pm'].done).toEqual(['z']);
    expect(r.daily!['2026-12-10'].date).toBe('2026-12-10');
    expect(r.daily!['2026-12-11']).toBeUndefined();
  });

  it('leaves normal data alone, and running it again changes nothing', () => {
    const logs = { '2026-12-10|pm': { done: ['a'], updatedAt: at(2026, 12, 11, 0, 30).toISOString() } };
    expect(fixLateNight({ logs, daily: {} })).toBeNull();
    expect(fixLateNight({ logs: { '2026-12-11|pm': { done: ['a'], updatedAt: at(2026, 12, 11, 21).toISOString() } }, daily: {} })).toBeNull();
  });

  it("doesn't overwrite a check-in that already exists for the day before", () => {
    const late = at(2026, 12, 11, 1).toISOString();
    expect(fixLateNight({ logs: {}, daily: { '2026-12-10': { date: '2026-12-10' } as never, '2026-12-11': { date: '2026-12-11', savedAt: late } as never } })).toBeNull();
  });
});

import { fmtDate, fmtLong } from './dates';
import { missedSessions, productIcon } from './routine';

describe('dates, icons and missed routines', () => {
  it('shows dates as dd/mm/yyyy', () => {
    expect(fmtDate('2026-12-05')).toBe('05/12/2026');
    expect(fmtLong('2026-12-10')).toBe('יום חמישי, 10/12/2026');
  });

  it('uses the chosen icon, or the category icon', () => {
    expect(productIcon({ category: 'spf' })).toBe('☀️');
    expect(productIcon({ category: 'spf', icon: '🌸' })).toBe('🌸');
  });

  it('finds yesterday sessions that were not finished', () => {
    const days = Array.from({ length: 7 }, () => ({ am: ['a', 'b'], pm: ['a', 'gone'] }));
    const products = [{ id: 'a' }, { id: 'b' }] as never;
    const base = { routine: { days }, overrides: {}, products };
    expect(missedSessions({ ...base, logs: { '2026-12-10|am': { done: ['a'], updatedAt: '' } } }, '2026-12-10')).toEqual([
      { slot: 'am', done: 1, total: 2 },
      { slot: 'pm', done: 0, total: 1 },
    ]);
    const all = { '2026-12-10|am': { done: ['a', 'b'], updatedAt: '' }, '2026-12-10|pm': { done: ['a'], updatedAt: '' } };
    expect(missedSessions({ ...base, logs: all }, '2026-12-10')).toEqual([]);
    expect(missedSessions({ ...base, overrides: { '2026-12-10|am': { skipped: true }, '2026-12-10|pm': { skipped: true } }, logs: {} }, '2026-12-10')).toEqual([]);
  });
});
