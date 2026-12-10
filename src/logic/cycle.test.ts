import { describe, expect, it } from 'vitest';
import { addDays, averageCycleLength, averagePeriodLength, cycleOn, daysBetween, DEFAULT_CYCLE, normalizePeriods, periodDays, toDay } from './cycle';

describe('date helpers', () => {
  it('counts calendar days across months and years', () => {
    expect(daysBetween('2026-01-30', '2026-03-01')).toBe(30);
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1);
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
  });
  it('toDay uses the local date', () => {
    expect(toDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
  it('normalizes: sorts, trims times, removes duplicates', () => {
    expect(normalizePeriods(['2026-03-01', '2026-01-01T10:00', '2026-01-01'])).toEqual(['2026-01-01', '2026-03-01']);
  });
});

describe('average cycle length', () => {
  it('defaults to 28 with fewer than two periods', () => {
    expect(averageCycleLength([])).toBe(DEFAULT_CYCLE);
    expect(averageCycleLength(['2026-01-01'])).toBe(DEFAULT_CYCLE);
  });
  it('averages the gaps between starts', () => {
    expect(averageCycleLength(['2026-01-01', '2026-01-31', '2026-03-02'])).toBe(30);
    expect(averageCycleLength(['2026-01-01', '2026-01-27', '2026-02-24'])).toBe(27);
  });
  it('ignores implausible gaps (a missed entry)', () => {
    // 59 days = a forgotten period: ignored; 30 counts
    expect(averageCycleLength(['2026-01-01', '2026-03-01', '2026-03-31'])).toBe(30);
  });
  it('uses only the 6 most recent cycles', () => {
    const p = ['2025-01-01'];
    for (let i = 0; i < 6; i++) p.push(addDays(p[p.length - 1], 40));
    for (let i = 0; i < 6; i++) p.push(addDays(p[p.length - 1], 26));
    expect(averageCycleLength(p)).toBe(26);
  });
});

describe('phase and protected window (28-day cycle)', () => {
  const periods = ['2026-03-01'];
  const on = (d: number) => cycleOn(periods, addDays('2026-03-01', d - 1))!;

  it('no data → no phase', () => {
    expect(cycleOn([], '2026-03-05')).toBeNull();
  });
  it('days 1–5 are the period and protected', () => {
    for (const d of [1, 3, 5]) expect(on(d)).toMatchObject({ day: d, phase: 'period', protected: true });
  });
  it('day 6 is no longer protected', () => {
    expect(on(6)).toMatchObject({ phase: 'follicular', protected: false });
  });
  it('day 14 follicular, day 15–21 luteal, not protected', () => {
    expect(on(14).phase).toBe('follicular');
    expect(on(15)).toMatchObject({ phase: 'luteal', protected: false });
    expect(on(21)).toMatchObject({ phase: 'luteal', protected: false });
  });
  it('the 7 days before the predicted period are protected', () => {
    expect(on(22)).toMatchObject({ phase: 'pre', protected: true, daysToNext: 7 });
    expect(on(28)).toMatchObject({ phase: 'pre', protected: true, daysToNext: 1 });
    expect(on(22).nextDate).toBe('2026-03-29');
  });
  it('late period stays protected', () => {
    expect(on(30)).toMatchObject({ phase: 'late', protected: true });
  });
  it('a very old last entry says nothing about today', () => {
    expect(on(60)).toBeNull();
  });
  it('uses only periods known on that day', () => {
    const p = ['2026-03-01', '2026-03-27'];
    // On 3/20 the second period hasn't happened: day 20 of a default 28 cycle
    expect(cycleOn(p, '2026-03-20')).toMatchObject({ day: 20, length: 28, phase: 'luteal' });
    // On 3/28: day 2 of the new period, average now 26
    expect(cycleOn(p, '2026-03-28')).toMatchObject({ day: 2, length: 26, phase: 'period' });
  });
  it('a shorter average moves the protected window earlier', () => {
    const p = ['2026-01-01', '2026-01-25', '2026-02-18']; // 24-day cycles
    expect(cycleOn(p, addDays('2026-02-18', 18 - 1))).toMatchObject({ phase: 'pre', protected: true });
    expect(cycleOn(p, addDays('2026-02-18', 17 - 1))).toMatchObject({ phase: 'luteal', protected: false });
  });
});

describe('period end', () => {
  it('period length is start to end, inclusive', () => {
    expect(periodDays('2026-03-01', { '2026-03-01': '2026-03-04' })).toBe(4);
    expect(periodDays('2026-03-01', {})).toBeNull();
    // An impossible end (typo) is ignored
    expect(periodDays('2026-03-01', { '2026-03-01': '2026-03-25' })).toBeNull();
  });

  it('average period length from marked ends, default 5', () => {
    expect(averagePeriodLength(['2026-01-01'])).toBe(5);
    expect(averagePeriodLength(['2026-01-01', '2026-01-29'], { '2026-01-01': '2026-01-03', '2026-01-29': '2026-02-01' })).toBe(4);
  });

  it('a marked end ends the period (and its protection) right after', () => {
    const ends = { '2026-03-01': '2026-03-03' };
    expect(cycleOn(['2026-03-01'], '2026-03-03', ends)).toMatchObject({ phase: 'period', protected: true, endMarked: true, periodLength: 3 });
    expect(cycleOn(['2026-03-01'], '2026-03-04', ends)).toMatchObject({ phase: 'follicular', protected: false });
  });

  it('before the end is marked, the average of past periods is used', () => {
    const periods = ['2026-02-01', '2026-03-01'];
    const ends = { '2026-02-01': '2026-02-04' }; // 4 days
    expect(cycleOn(periods, '2026-03-04', ends)).toMatchObject({ phase: 'period', endMarked: false, periodLength: 4 });
    expect(cycleOn(periods, '2026-03-05', ends)).toMatchObject({ phase: 'follicular', protected: false });
  });

  it('with no ends marked at all, days 1–5 are the period', () => {
    expect(cycleOn(['2026-03-01'], '2026-03-05')).toMatchObject({ phase: 'period', periodLength: 5 });
    expect(cycleOn(['2026-03-01'], '2026-03-06')).toMatchObject({ phase: 'follicular' });
  });

  it('an end marked later is not known on an earlier day', () => {
    const ends = { '2026-03-01': '2026-03-03' };
    // On day 2 the end wasn't marked yet → default 5 days, still the period
    expect(cycleOn(['2026-03-01'], '2026-03-02', ends)).toMatchObject({ endMarked: false, periodLength: 5 });
  });
});
