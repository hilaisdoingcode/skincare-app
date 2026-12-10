import type { AppData, Concern, DailyCheckin, PlannedChange, Product, SkinTag, WeeklyCheckin } from '../types';
import { ACTIVE_BY_ID } from './kb';
import { productActiveIds } from './inci';
import { cycleOn, type CyclePhase } from './cycle';
import { addDays, daysBetween, fmtDate, toDay } from './dates';
import { sessionFor, sessionKey } from './routine';

/* ------------------------------------------------------------------ */
/* Metrics                                                              */
/* ------------------------------------------------------------------ */

export type MetricKey = 'pimples' | 'red' | 'white' | 'tone' | 'spots' | 'glow' | 'comedones' | 'firmness' | 'texture' | 'underEye';

export interface Metric {
  key: MetricKey;
  label: string;
  source: 'daily' | 'weekly';
  higherIsBetter: boolean;
  /** A 1–5 scale (else a count). */
  scale: boolean;
  get: (c: DailyCheckin & WeeklyCheckin) => number;
}

const m = (key: MetricKey, label: string, source: Metric['source'], higherIsBetter: boolean, scale: boolean, get: Metric['get']): Metric => ({ key, label, source, higherIsBetter, scale, get });

export const METRICS: Record<MetricKey, Metric> = {
  pimples: m('pimples', 'פצעונים', 'daily', false, false, (c) => c.white + c.red),
  red: m('red', 'פצעונים אדומים', 'daily', false, false, (c) => c.red),
  white: m('white', 'פצעונים עם ראש לבן', 'daily', false, false, (c) => c.white),
  tone: m('tone', 'אחידות הגוון', 'daily', true, true, (c) => c.tone),
  spots: m('spots', 'כתמים', 'daily', true, true, (c) => c.spots),
  glow: m('glow', 'זוהר', 'daily', true, true, (c) => c.glow),
  comedones: m('comedones', 'קומדונים', 'daily', true, true, (c) => c.comedones),
  firmness: m('firmness', 'מיצוק', 'weekly', true, true, (c) => c.firmness),
  texture: m('texture', 'מרקם', 'weekly', true, true, (c) => c.texture),
  underEye: m('underEye', 'מתחת לעיניים', 'weekly', true, true, (c) => c.underEye),
};

/** Which check-in number shows each concern. */
export const CONCERN_METRIC: Partial<Record<Concern, MetricKey>> = {
  acne: 'pimples',
  comedones: 'comedones',
  pigmentation: 'spots',
  tone: 'tone',
  glow: 'glow',
  firmness: 'firmness',
  texture: 'texture',
  underEye: 'underEye',
};

export interface Point {
  date: string;
  value: number;
}

/** All values of a metric, oldest first, optionally within [from, to]. */
export function series(data: Pick<AppData, 'daily' | 'weekly'>, key: MetricKey, from?: string, to?: string): Point[] {
  const metric = METRICS[key];
  const src = (metric.source === 'daily' ? data.daily : data.weekly) as Record<string, DailyCheckin & WeeklyCheckin>;
  return Object.values(src)
    .filter((c) => (!from || c.date >= from) && (!to || c.date <= to))
    .map((c) => ({ date: c.date, value: metric.get(c) }))
    .filter((p) => Number.isFinite(p.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/* ------------------------------------------------------------------ */
/* Cycle adjustment                                                     */
/* ------------------------------------------------------------------ */

type PhaseGroup = 'period' | 'follicular' | 'luteal' | 'pre';
const groupOf = (p: CyclePhase | string | undefined): PhaseGroup | null =>
  p === 'late' ? 'pre' : p === 'period' || p === 'follicular' || p === 'luteal' || p === 'pre' ? p : null;

/** The cycle phase on a day: from the cycle data, else what was saved with the check-in. */
export function phaseOn(data: Pick<AppData, 'cycle' | 'daily'>, date: string): PhaseGroup | null {
  const c = data.cycle.periods.length ? cycleOn(data.cycle.periods, date, data.cycle.periodEnds) : null;
  return groupOf(c?.phase ?? data.daily[date]?.cyclePhase);
}

/**
 * How much each cycle phase usually differs from the overall average (e.g. +2 pimples before a period).
 * Only from phases with enough days; others count as 0. Lets "before" and "after" be compared like for like.
 */
export function phaseOffsets(data: Pick<AppData, 'cycle' | 'daily'>, points: Point[]): Partial<Record<PhaseGroup, number>> {
  if (points.length < 14) return {};
  const overall = mean(points.map((p) => p.value));
  const groups: Partial<Record<PhaseGroup, number[]>> = {};
  for (const p of points) {
    const g = phaseOn(data, p.date);
    if (g) (groups[g] ??= []).push(p.value);
  }
  const out: Partial<Record<PhaseGroup, number>> = {};
  for (const [g, vals] of Object.entries(groups) as [PhaseGroup, number[]][]) if (vals.length >= 4) out[g] = mean(vals) - overall;
  return out;
}

export function adjustForCycle(data: Pick<AppData, 'cycle' | 'daily'>, points: Point[], offsets: Partial<Record<PhaseGroup, number>>): Point[] {
  return points.map((p) => {
    const g = phaseOn(data, p.date);
    return { date: p.date, value: p.value - (g ? (offsets[g] ?? 0) : 0) };
  });
}

/* ------------------------------------------------------------------ */
/* Comparing two periods                                                */
/* ------------------------------------------------------------------ */

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const mu = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - mu) ** 2, 0) / (xs.length - 1));
};

export type Direction = 'better' | 'same' | 'worse';
export type Confidence = 'low' | 'medium' | 'high';

export interface Comparison {
  before: number;
  after: number;
  change: number;
  /** Relative change (counts only), e.g. -0.3 = 30% fewer. */
  pct: number | null;
  direction: Direction;
  confidence: Confidence;
  nBefore: number;
  nAfter: number;
}

/** Compare two sets of values of one metric. Null when there is too little data. */
export function compare(metric: Metric, before: Point[], after: Point[]): Comparison | null {
  const minN = metric.source === 'daily' ? 5 : 2;
  if (before.length < minN || after.length < minN) return null;
  const b = before.map((p) => p.value);
  const a = after.map((p) => p.value);
  const mb = mean(b);
  const ma = mean(a);
  const change = ma - mb;
  const better = metric.higherIsBetter ? change : -change;
  const noise = Math.max(Math.sqrt((sd(b) ** 2 + sd(a) ** 2) / 2), metric.scale ? 0.5 : 1);
  const minDiff = metric.scale ? 0.4 : Math.max(1, 0.2 * mb);
  let direction: Direction = 'same';
  if (Math.abs(change) >= minDiff && Math.abs(change) / noise >= 0.5) direction = better > 0 ? 'better' : 'worse';
  const n = Math.min(b.length, a.length);
  const confidence: Confidence = metric.source === 'daily' ? (n < 10 ? 'low' : n < 21 ? 'medium' : 'high') : n < 3 ? 'low' : n < 5 ? 'medium' : 'high';
  return { before: mb, after: ma, change, pct: !metric.scale && mb > 0 ? change / mb : null, direction, confidence, nBefore: b.length, nAfter: a.length };
}

const r1 = (x: number) => (Math.round(x * 10) / 10).toString();

/** e.g. "פצעונים: ירדו בכ-30% (מ-10 ל-7 ביום בממוצע)". */
export function describe(metric: Metric, c: Comparison): string {
  const fromTo = metric.scale ? `מ-${r1(c.before)} ל-${r1(c.after)} מתוך 5` : `מ-${r1(c.before)} ל-${r1(c.after)} ביום בממוצע`;
  if (c.direction === 'same') return `${metric.label}: אין שינוי ברור (${fromTo})`;
  if (!metric.scale) {
    const pct = c.pct != null ? ` בכ-${Math.round(Math.abs(c.pct) * 100)}%` : '';
    return `${metric.label}: ${c.change < 0 ? 'ירדו' : 'עלו'}${pct} (${fromTo})`;
  }
  return `${metric.label}: ${c.direction === 'better' ? 'השתפר' : 'הורע'} (${fromTo})`;
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = { low: 'ביטחון נמוך (מעט נתונים)', medium: 'ביטחון בינוני', high: 'ביטחון גבוה' };

/** Compare a metric between two date ranges, with the cycle taken into account for daily metrics. */
export function compareRanges(data: AppData, key: MetricKey, before: [string, string], after: [string, string]): Comparison | null {
  const metric = METRICS[key];
  const all = series(data, key);
  const adj = metric.source === 'daily' ? adjustForCycle(data, all, phaseOffsets(data, all)) : all;
  const pick = ([from, to]: [string, string]) => adj.filter((p) => p.date >= from && p.date <= to);
  return compare(metric, pick(before), pick(after));
}

/* ------------------------------------------------------------------ */
/* Irritation, confounders, overlaps, adherence                         */
/* ------------------------------------------------------------------ */

const IRRITATION_TAGS: SkinTag[] = ['irritation', 'burning', 'redness'];

export interface TagCheck {
  days: number;
  checked: number;
  rateBefore: number | null;
  warn: boolean;
}

/** Repeated irritation (or with dryness: any sensitivity sign) after a start date: warns right away. */
export function tagCheck(data: Pick<AppData, 'daily'>, start: string, today: string, tags: SkinTag[] = IRRITATION_TAGS, days = 28): TagCheck {
  const inRange = (from: string, to: string) => Object.values(data.daily).filter((c) => c.date >= from && c.date <= to);
  const after = inRange(start, [today, addDays(start, days - 1)].sort()[0]);
  const before = inRange(addDays(start, -28), addDays(start, -1));
  const hit = (c: DailyCheckin) => c.tags.some((t) => tags.includes(t));
  const n = after.filter(hit).length;
  const rateBefore = before.length >= 5 ? before.filter(hit).length / before.length : null;
  const rateAfter = after.length ? n / after.length : 0;
  return { days: n, checked: after.length, rateBefore, warn: n >= 3 && rateAfter >= (rateBefore ?? 0) + 0.2 };
}

/** Sleep, stress and sun that differ between the two periods (they affect the skin too). */
export function confounders(data: Pick<AppData, 'daily'>, before: [string, string], after: [string, string]): string[] {
  const pick = ([from, to]: [string, string]) => Object.values(data.daily).filter((c) => c.date >= from && c.date <= to);
  const b = pick(before);
  const a = pick(after);
  if (b.length < 5 || a.length < 5) return [];
  const out: string[] = [];
  const diff = (f: (c: DailyCheckin) => number) => mean(a.map(f)) - mean(b.map(f));
  if (diff((c) => c.sleep) <= -0.7) out.push('בתקופה האחרונה השינה הייתה פחות טובה, וזה יכול להשפיע על העור.');
  if (diff((c) => c.stress) <= -0.7) out.push('בתקופה האחרונה היה יותר לחץ, וזה יכול להשפיע על העור.');
  if (diff((c) => (c.sun ? 1 : 0)) >= 0.25) out.push('בתקופה האחרונה היו יותר ימים בשמש.');
  return out;
}

/** Other products started or stopped within 4 weeks of a date: their effects can't be told apart. */
export function overlaps(data: Pick<AppData, 'products'>, date: string, exceptId?: string, days = 28): Product[] {
  return data.products.filter(
    (p) => p.id !== exceptId && p.status !== 'wishlist' && [p.startDate, p.stopDate].some((d) => d && Math.abs(daysBetween(date, d)) < days),
  );
}

/** How many planned uses of a product were ticked off. */
export function adherence(data: Pick<AppData, 'routine' | 'overrides' | 'logs'>, productId: string, from: string, to: string) {
  let planned = 0;
  let done = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const slot of ['am', 'pm'] as const) {
      const s = sessionFor(data, d, slot);
      if (s.skipped || !s.steps.includes(productId)) continue;
      planned++;
      if (data.logs[sessionKey(d, slot)]?.done.includes(productId)) done++;
    }
  }
  return { planned, done, rate: planned ? done / planned : null };
}

/* ------------------------------------------------------------------ */
/* Product evaluation                                                   */
/* ------------------------------------------------------------------ */

export type Recommendation = 'continue' | 'wait' | 'swap' | 'stop' | 'experiment' | 'none';
export const REC_LABEL: Record<Recommendation, string> = {
  continue: 'להמשיך',
  wait: 'לתת עוד זמן',
  swap: 'לשקול החלפה',
  stop: 'לשקול להפסיק',
  experiment: 'אפשר לבדוק בניסוי',
  none: '',
};

export type EvalStatus = 'no-start' | 'no-target' | 'no-baseline' | 'too-early' | 'not-enough-data' | 'evaluated';

export interface ConcernResult {
  concern: Concern;
  metric: MetricKey;
  weeksNeeded: number;
  ready: boolean;
  weeksLeft: number;
  comparison: Comparison | null;
  text: string;
}

export interface ProductEval {
  productId: string;
  status: EvalStatus;
  recommendation: Recommendation;
  headline: string;
  explanation: string;
  concerns: ConcernResult[];
  irritation: TagCheck | null;
  caveats: string[];
  /** For products started before tracking: the trend since tracking began (not proof either way). */
  trend?: { metric: MetricKey; comparison: Comparison; text: string };
}

/** The concerns a product's actives target, with the weeks to wait before judging each. */
export function productConcerns(p: Product, goals: Concern[] = []): { concern: Concern; metric: MetricKey; weeks: number }[] {
  const out = new Map<Concern, number>();
  for (const id of productActiveIds(p)) {
    const a = ACTIVE_BY_ID[id];
    if (!a) continue;
    for (const c of a.helps) {
      if (!CONCERN_METRIC[c]) continue;
      // No time given for this concern: use the active's longest time (else 8 weeks).
      const w = a.judgeWeeks[c] ?? Math.max(8, ...Object.values(a.judgeWeeks).map(Number));
      out.set(c, Math.max(out.get(c) ?? 0, w));
    }
  }
  const rank = (c: Concern) => (goals.includes(c) ? goals.indexOf(c) : 99);
  return [...out.entries()].map(([concern, weeks]) => ({ concern, metric: CONCERN_METRIC[concern]!, weeks })).sort((a, b) => rank(a.concern) - rank(b.concern));
}

export function evaluateProduct(data: AppData, productId: string, today = toDay()): ProductEval {
  const p = data.products.find((x) => x.id === productId)!;
  const base = { productId, concerns: [] as ConcernResult[], caveats: [] as string[], irritation: null as TagCheck | null };
  if (!p.startDate)
    return { ...base, status: 'no-start', recommendation: 'none', headline: 'אין תאריך התחלה', explanation: 'בלי תאריך התחלה אי אפשר לדעת מה השתנה מאז. אפשר להוסיף אותו בעריכת המוצר.' };

  const start = p.startDate;
  const end = p.stopDate && p.stopDate < today ? p.stopDate : today;
  const daysUsed = daysBetween(start, end) + 1;
  const dates = Object.keys(data.daily).sort();
  const firstData = dates[0];
  const goals = data.profile.goals;
  const targets = productConcerns(p, goals);

  const irritation = start >= (firstData ?? start) ? tagCheck(data, start, today) : null;
  const caveats: string[] = [];

  // Which "before" to compare with: the 2 weeks before it started, else its first 2 weeks.
  const daily = (from: string, to: string) => dates.filter((d) => d >= from && d <= to).length;
  let before: [string, string] = [addDays(start, -14), addDays(start, -1)];
  let noBaseline = false;
  if (daily(...before) < 5) {
    if (firstData && firstData <= addDays(start, 3)) {
      before = [start, addDays(start, 13)];
      caveats.push('אין מספיק נתונים מלפני שהתחלת, אז ההשוואה היא מול השבועיים הראשונים של השימוש.');
    } else noBaseline = true;
  }
  const recent: [string, string] = [addDays(end, -20), end];
  const weeklyRecent: [string, string] = [addDays(end, -27), end];
  const weeklyBefore: [string, string] = before[0] < start ? [addDays(start, -21), addDays(start, -1)] : before;

  const withIrritation = (e: Omit<ProductEval, 'irritation' | 'productId' | 'caveats'> & { caveats?: string[] }): ProductEval => {
    const out: ProductEval = { productId, irritation, caveats: [...caveats, ...(e.caveats ?? [])], ...e };
    if (irritation?.warn) {
      out.recommendation = 'stop';
      out.headline = `סימני גירוי ב-${irritation.days} ימים מאז שהתחלת`;
      out.explanation = 'גירוי, צריבה או אדמומיות שחוזרים אחרי מוצר חדש הם סיבה לעצור. אפשר להפסיק כמה ימים, או להוריד את התדירות, ולראות אם זה עובר. אם זה חמור או לא עובר, כדאי להתייעץ עם רופא/ת עור.';
    }
    return out;
  };

  if (noBaseline) {
    // Not proof either way, but useful: how things moved since tracking began.
    let trend: ProductEval['trend'];
    const key = targets[0]?.metric ?? 'pimples';
    if (firstData && daysBetween(firstData, today) >= 35) {
      const c = compareRanges(data, key, [firstData, addDays(firstData, 13)], [addDays(today, -20), today]);
      if (c) trend = { metric: key, comparison: c, text: describe(METRICS[key], c) };
    }
    return withIrritation({
      status: 'no-baseline',
      recommendation: 'experiment',
      headline: 'אין נתונים מלפני המוצר',
      explanation:
        'התחלת להשתמש בו לפני שהתחלת לתעד, אז אין למה להשוות. הדרך לדעת אם הוא עוזר היא ניסוי: להפסיק או להחליף אותו לכמה שבועות (ודבר אחד בכל פעם), ולראות מה קורה.',
      concerns: [],
      trend,
    });
  }

  if (!targets.length)
    return withIrritation({
      status: 'no-target',
      recommendation: irritation?.warn ? 'stop' : 'none',
      headline: 'אין לו מדד ספציפי לבדוק',
      explanation: 'אין בו רכיב פעיל שמכוון לאחד המדדים (כמו מוצר לחות או ניקוי). בודקים בעיקר שהוא לא מגרה ולא מוסיף פצעונים.',
      concerns: [],
    });

  const concerns: ConcernResult[] = targets.map(({ concern, metric, weeks }) => {
    const ready = daysUsed >= weeks * 7;
    const weeksLeft = Math.max(0, Math.ceil((weeks * 7 - daysUsed) / 7));
    const isWeekly = METRICS[metric].source === 'weekly';
    const comparison = ready ? compareRanges(data, metric, isWeekly ? weeklyBefore : before, isWeekly ? weeklyRecent : recent) : null;
    const text = !ready
      ? `${METRICS[metric].label}: מוקדם לשפוט, עוד ${weeksLeft} שבועות`
      : comparison
        ? describe(METRICS[metric], comparison)
        : `${METRICS[metric].label}: אין מספיק צ׳ק-אינים להשוואה`;
    return { concern, metric, weeksNeeded: weeks, ready, weeksLeft, comparison, text };
  });

  // Things that make the comparison less clean.
  caveats.push(...confounders(data, before, recent));
  const others = overlaps(data, start, productId);
  if (others.length) caveats.push(`גם ${others.map((o) => o.short || o.name).join(', ')} התחיל/נפסק בערך באותו זמן, אז קשה להפריד בין ההשפעות. עדיף להכניס מוצר אחד בכל פעם.`);
  const adh = adherence(data, productId, [start, addDays(end, -20)].sort()[1], end);
  if (adh.rate != null && adh.planned >= 4 && adh.rate < 0.6) caveats.push(`בשלושת השבועות האחרונים סומן רק ב-${adh.done} מתוך ${adh.planned} הפעמים המתוכננות. אם השתמשת ופשוט לא סימנת, אפשר להתעלם.`);

  const ready = concerns.filter((c) => c.ready);
  const compared = ready.filter((c) => c.comparison);
  // Nothing to compare yet, and some concerns still need time: say how long, not "not enough data".
  if (!compared.length && ready.length < concerns.length) {
    const left = Math.min(...concerns.filter((c) => !c.ready).map((c) => c.weeksLeft));
    return withIrritation({
      status: 'too-early',
      recommendation: 'wait',
      headline: `מוקדם לשפוט · עוד ${left} שבועות`,
      explanation: `לרכיבים במוצר הזה לוקח זמן להראות תוצאות (${concerns.map((c) => `${METRICS[c.metric].label}: ${c.weeksNeeded} שבועות`).join(', ')}). עד אז ממשיכים כרגיל ושמים לב רק לגירוי.`,
      concerns,
    });
  }

  if (!compared.length)
    return withIrritation({
      status: 'not-enough-data',
      recommendation: 'wait',
      headline: 'אין עדיין מספיק צ׳ק-אינים',
      explanation: 'כדי להשוות צריך לפחות שבוע של צ׳ק-אינים לפני ושבוע אחרי (ובמדדים השבועיים, שני צ׳ק-אינים שבועיים בכל תקופה).',
      concerns,
    });

  const better = compared.filter((c) => c.comparison!.direction === 'better');
  const worse = compared.filter((c) => c.comparison!.direction === 'worse');
  const longEnough = daysUsed >= Math.max(...ready.map((c) => c.weeksNeeded)) * 7 * 1.5;
  const lowConfidence = compared.every((c) => c.comparison!.confidence === 'low');

  let recommendation: Recommendation;
  let headline: string;
  let explanation: string;
  if (better.length && !worse.length) {
    recommendation = 'continue';
    headline = better[0].text;
    explanation = 'יש שיפור במה שהמוצר אמור לעזור לו. כדאי להמשיך.';
  } else if (better.length && worse.length) {
    recommendation = 'continue';
    headline = 'תמונה מעורבת';
    explanation = `יש שיפור ב${better.map((c) => METRICS[c.metric].label).join(', ')}, אבל הרעה ב${worse.map((c) => METRICS[c.metric].label).join(', ')}. כדאי לבדוק אם משהו אחר השתנה, ולהמשיך לעקוב.`;
  } else if (worse.length) {
    recommendation = lowConfidence ? 'swap' : 'stop';
    headline = worse[0].text;
    explanation = lowConfidence
      ? 'נראית הרעה, אבל עדיין אין הרבה נתונים. כדאי לשים לב, ולשקול להחליף אם זה ממשיך.'
      : 'מאז שהתחלת יש הרעה במה שהמוצר אמור לשפר. כדאי לשקול להפסיק אותו (או להחליף), ולראות אם זה משתפר.';
  } else if (!longEnough) {
    recommendation = 'wait';
    headline = 'עוד אין שינוי ברור';
    explanation = 'עבר הזמן המינימלי, אבל לפעמים לוקח קצת יותר. כדאי לתת לו עוד כמה שבועות.';
  } else {
    recommendation = 'swap';
    headline = 'אין שינוי ברור';
    explanation = 'עבר מספיק זמן ואין שיפור במה שהמוצר אמור לעזור לו. אפשר לשקול להחליף אותו במשהו אחר.';
  }
  return withIrritation({ status: 'evaluated', recommendation, headline, explanation, concerns });
}

/* ------------------------------------------------------------------ */
/* Planned changes                                                      */
/* ------------------------------------------------------------------ */

export interface ChangeEval {
  daysRunning: number;
  weeksRunning: number;
  ready: boolean;
  /** Ran for its longest planned time. */
  done: boolean;
  weeksLeft: number;
  results: { metric: MetricKey; comparison: Comparison | null; text: string }[];
  irritation: TagCheck | null;
  caveats: string[];
  stepUp?: { ready: boolean; ok: boolean; text: string };
}

/** How a running (or finished) change is going: the focus concerns before vs since it started. */
export function evaluateChange(data: AppData, c: PlannedChange, today = toDay()): ChangeEval | null {
  if (!c.startDate) return null;
  const start = c.startDate;
  const end = c.endDate && c.endDate < today ? c.endDate : today;
  const daysRunning = daysBetween(start, end) + 1;
  const before: [string, string] = [addDays(start, -28), addDays(start, -1)];
  // Skip the first week: changes take a little while to show.
  const after: [string, string] = [[addDays(start, 7), addDays(end, -27)].sort()[1], end];
  const keys = [...new Set((c.focus.length ? c.focus : ['acne' as Concern]).map((f) => CONCERN_METRIC[f]).filter((k): k is MetricKey => !!k))];
  const results = keys.map((metric) => {
    const cmp = daysRunning >= 14 ? compareRanges(data, metric, before, after) : null;
    return { metric, comparison: cmp, text: cmp ? describe(METRICS[metric], cmp) : `${METRICS[metric].label}: אין עדיין מספיק נתונים מאז השינוי` };
  });
  const caveats = confounders(data, before, after);
  const others = overlaps(data, start, c.toId).filter((p) => p.id !== c.fromId);
  if (others.length) caveats.push(`גם ${others.map((o) => o.short || o.name).join(', ')} התחיל/נפסק בערך באותו זמן, אז קשה להפריד בין ההשפעות.`);
  const irritation = c.toId || c.kind === 'other' ? tagCheck(data, start, today) : null;
  let stepUp: ChangeEval['stepUp'];
  if (c.stepUp) {
    const ready = daysRunning >= c.stepUp.afterWeeks * 7;
    const sens = tagCheck(data, addDays(end, -27), end, ['irritation', 'burning', 'redness', 'dryness'], 28);
    const ok = sens.checked >= 7 && sens.days / sens.checked < 0.15;
    stepUp = {
      ready,
      ok,
      text: !ready
        ? `אחרי ${c.stepUp.afterWeeks} שבועות נבדוק אם ${c.stepUp.text}.`
        : ok
          ? `✓ בארבעת השבועות האחרונים כמעט לא היו גירוי, יובש או אדמומיות, אז ${c.stepUp.text}.`
          : `בשבועות האחרונים היו סימני גירוי, יובש או אדמומיות (${sens.days} ימים), אז עדיף להישאר בינתיים בתדירות הנוכחית.`,
    };
  }
  return {
    daysRunning,
    weeksRunning: Math.floor(daysRunning / 7),
    ready: daysRunning >= c.minWeeks * 7,
    done: daysRunning >= (c.maxWeeks ?? c.minWeeks) * 7,
    weeksLeft: Math.max(0, Math.ceil((c.minWeeks * 7 - daysRunning) / 7)),
    results,
    irritation,
    caveats,
    stepUp,
  };
}

/** The first day the next planned change should start: after the baseline and after the running change's minimum time. */
export function nextChangeDate(data: Pick<AppData, 'meta' | 'plans'>, today = toDay()): { date: string; reason: string; waitingFor?: PlannedChange } {
  let date = today;
  let reason = '';
  // An experiment that is still running has to be finished first (one change at a time).
  const waitingFor = data.plans.find((c) => c.status === 'running' && c.experiment);
  if (data.meta.baselineStart) {
    const end = addDays(data.meta.baselineStart, 21);
    if (end > date) {
      date = end;
      reason = 'אחרי תקופת הבסיס';
    }
  }
  for (const c of data.plans) {
    if (c.status !== 'running' || !c.startDate) continue;
    const free = addDays(c.startDate, c.minWeeks * 7);
    if (free > date) {
      date = free;
      reason = `אחרי ${c.minWeeks} שבועות של "${c.title}" (${fmtDate(free)})`;
    }
  }
  if (waitingFor) reason = `אחרי שמסיימים את "${waitingFor.title}"`;
  return { date, reason, waitingFor };
}
