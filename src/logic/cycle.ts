/**
 * Copied from the workout app so both predict the cycle the same way.
 *
 * Menstrual-cycle awareness: average cycle length, current phase and the protected window
 * (~7 days before the predicted period + the days of the period itself: as marked, or 5 by default).
 * Dates are local calendar days, 'YYYY-MM-DD'.
 */

export const DEFAULT_CYCLE = 28;
/** Period length until the user has marked when one ended. */
export const PERIOD_DAYS = 5;
const MAX_PERIOD = 10;
export const PRE_DAYS = 7;
/** Intervals outside this range are probably a missed entry, so they are ignored. */
const MIN_CYCLE = 18;
const MAX_CYCLE = 45;
/** How many recent cycles the average uses. */
const RECENT = 6;

export type CyclePhase = 'period' | 'follicular' | 'luteal' | 'pre' | 'late';

export interface CycleInfo {
  /** Day of the cycle, 1 = first day of the period. */
  day: number;
  length: number;
  /** Days of bleeding in this cycle (marked, or the average so far). */
  periodLength: number;
  /** The current period has no end marked yet. */
  endMarked: boolean;
  phase: CyclePhase;
  protected: boolean;
  /** Days until the predicted next period (0 or less = due / late). */
  daysToNext: number;
  nextDate: string;
  lastStart: string;
}

/** Local calendar date 'YYYY-MM-DD'. */
export function toDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const dayNum = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

export function daysBetween(a: string, b: string): number {
  return dayNum(b) - dayNum(a);
}

export function addDays(s: string, n: number): string {
  const d = new Date((dayNum(s) + n) * 86400000);
  return d.toISOString().slice(0, 10);
}

/** Sorted, de-duplicated period start dates. */
export function normalizePeriods(periods: string[]): string[] {
  return [...new Set(periods.map((p) => p.slice(0, 10)))].sort();
}

export function averageCycleLength(periods: string[]): number {
  const p = normalizePeriods(periods);
  const gaps: number[] = [];
  for (let i = 1; i < p.length; i++) {
    const g = daysBetween(p[i - 1], p[i]);
    if (g >= MIN_CYCLE && g <= MAX_CYCLE) gaps.push(g);
  }
  if (!gaps.length) return DEFAULT_CYCLE;
  const recent = gaps.slice(-RECENT);
  return Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
}

/** Length of one period in days (start to marked end, inclusive), or null if no plausible end. */
export function periodDays(start: string, ends: Record<string, string>): number | null {
  const end = ends[start];
  if (!end) return null;
  const n = daysBetween(start, end) + 1;
  return n >= 1 && n <= MAX_PERIOD ? n : null;
}

/** Average period length from the marked ends (default 5 days). */
export function averagePeriodLength(periods: string[], ends: Record<string, string> = {}): number {
  const lens = normalizePeriods(periods)
    .map((p) => periodDays(p, ends))
    .filter((n): n is number => n != null)
    .slice(-RECENT);
  if (!lens.length) return PERIOD_DAYS;
  return Math.round(lens.reduce((a, b) => a + b, 0) / lens.length);
}

/** Where in the cycle a given day falls, using only periods that started on or before it. */
export function cycleOn(periods: string[], date: string, ends: Record<string, string> = {}): CycleInfo | null {
  const known = normalizePeriods(periods).filter((p) => p <= date.slice(0, 10));
  if (!known.length) return null;
  const lastStart = known[known.length - 1];
  const length = averageCycleLength(known);
  const day = daysBetween(lastStart, date) + 1;
  const daysToNext = length - day + 1;
  const nextDate = addDays(lastStart, length);
  // An end marked after this date isn't known yet on this date.
  const end = ends[lastStart];
  const endKnown = !!end && end <= date.slice(0, 10) && periodDays(lastStart, ends) != null;
  const earlier: Record<string, string> = { ...ends };
  delete earlier[lastStart];
  const periodLength = endKnown ? periodDays(lastStart, ends)! : averagePeriodLength(known, earlier);

  let phase: CyclePhase;
  if (day <= periodLength) phase = 'period';
  else if (daysToNext <= 0) phase = 'late';
  else if (daysToNext <= PRE_DAYS) phase = 'pre';
  else if (day <= length - 14) phase = 'follicular';
  else phase = 'luteal';

  // An old entry with nothing since (e.g. two months ago) says nothing about today.
  if (day > length + 14) return null;

  return { day, length, periodLength, endMarked: endKnown, phase, protected: phase === 'period' || phase === 'pre' || phase === 'late', daysToNext, nextDate, lastStart };
}

export const PHASE_LABEL: Record<CyclePhase, string> = {
  period: 'מחזור',
  follicular: 'אחרי המחזור',
  luteal: 'אמצע-סוף המחזור',
  pre: 'שבוע לפני מחזור',
  late: 'המחזור צפוי בימים אלה',
};

/** A one-line note about the skin in this phase. */
export function skinNote(c: CycleInfo): string {
  switch (c.phase) {
    case 'period':
      return `יום ${c.day} למחזור.`;
    case 'pre':
      return 'שבוע לפני מחזור: אצל הרבה נשים יש כאן יותר פצעונים. זה צפוי ולא אומר שמוצר הפסיק לעבוד.';
    case 'late':
      return 'המחזור צפוי בימים אלה. אם הוא התחיל, אפשר לסמן אותו.';
    case 'follicular':
      return `יום ${c.day} למחזור. בדרך כלל תקופה רגועה יותר לעור.`;
    case 'luteal':
      return `יום ${c.day} למחזור.`;
  }
}
