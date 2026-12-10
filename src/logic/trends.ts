import type { AppData } from '../types';
import { addDays, daysBetween, weekday } from './dates';
import { mean, METRICS, phaseOn, series, type MetricKey, type Point } from './evaluate';

/** Centered rolling average over ±3 days (daily metrics), needing at least 3 values in the window. */
export function smooth(points: Point[], halfWindow = 3, minN = 3): Point[] {
  return points
    .map((p) => {
      const near = points.filter((q) => Math.abs(daysBetween(p.date, q.date)) <= halfWindow).map((q) => q.value);
      return near.length >= minN ? { date: p.date, value: mean(near) } : null;
    })
    .filter((p): p is Point => !!p);
}

/** Runs of days in the week before a period, as [from, to] ranges. */
export function preBands(data: Pick<AppData, 'cycle' | 'daily'>, from: string, to: string): [string, string][] {
  const out: [string, string][] = [];
  let start: string | null = null;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const pre = phaseOn(data, d) === 'pre';
    if (pre && !start) start = d;
    if (!pre && start) {
      out.push([start, addDays(d, -1)]);
      start = null;
    }
  }
  if (start) out.push([start, to]);
  return out;
}

export interface Marker {
  n: number;
  date: string;
  lines: string[];
}

/** Product starts and stops, and planned changes, within the range; numbered by date. */
export function markers(data: Pick<AppData, 'products' | 'plans'>, from: string, to: string): Marker[] {
  const byDate = new Map<string, string[]>();
  const add = (date: string | undefined, text: string) => {
    if (!date || date < from || date > to) return;
    byDate.set(date, [...(byDate.get(date) ?? []), text]);
  };
  for (const p of data.products) {
    if (p.status === 'wishlist') continue;
    const name = p.short || p.name;
    add(p.startDate, `התחלת ${name}`);
    add(p.stopDate, `הפסקת ${name}`);
  }
  for (const c of data.plans) {
    if (c.status === 'running' || c.status === 'done') {
      add(c.startDate, `התחלה: ${c.title}`);
      add(c.endDate, `סיום: ${c.title}`);
    }
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, lines], i) => ({ n: i + 1, date, lines }));
}

/** Weekly averages (weeks start on Sunday), newest first: the table view of the chart. */
export function weeklyTable(data: Pick<AppData, 'daily' | 'weekly'>, key: MetricKey, from: string, to: string) {
  const weeks = new Map<string, number[]>();
  for (const p of series(data, key, from, to)) {
    const w = addDays(p.date, -weekday(p.date));
    weeks.set(w, [...(weeks.get(w) ?? []), p.value]);
  }
  return [...weeks.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([week, vals]) => ({ week, avg: mean(vals), n: vals.length }));
}

/** The y range to draw: 1–5 for scales, 0 to a round maximum for counts. */
export function yRange(key: MetricKey, points: Point[]): [number, number] {
  if (METRICS[key].scale) return [1, 5];
  const max = Math.max(0, ...points.map((p) => p.value));
  return [0, Math.max(5, Math.ceil((max * 1.1) / 5) * 5)];
}
