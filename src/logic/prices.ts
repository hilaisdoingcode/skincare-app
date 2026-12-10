import type { PriceEntry } from '../types';
import { daysBetween, toDay } from './dates';

/** Price per 10 ml (or 10 g). */
export const per10 = (e: Pick<PriceEntry, 'price' | 'amount'>) => (e.amount > 0 ? (e.price / e.amount) * 10 : Infinity);

export interface RankedPrice extends PriceEntry {
  per10: number;
  best: boolean;
  ageDays: number;
  /** Older than 3 months: may have changed. */
  stale: boolean;
}

/** Cheapest per 10 ml/g first. "best" marks the cheapest (ties too). Prices in ml and g are compared apart. */
export function rankPrices(entries: PriceEntry[] = [], today = toDay()): RankedPrice[] {
  const ranked = entries
    .filter((e) => e.price > 0 && e.amount > 0)
    .map((e) => ({ ...e, per10: per10(e), best: false, ageDays: Math.max(0, daysBetween(e.date, today)), stale: daysBetween(e.date, today) > 90 }))
    .sort((a, b) => a.per10 - b.per10 || b.date.localeCompare(a.date));
  for (const unit of ['ml', 'g'] as const) {
    const ofUnit = ranked.filter((r) => r.unit === unit);
    if (ofUnit.length) for (const r of ofUnit) r.best = Math.abs(r.per10 - ofUnit[0].per10) < 0.005;
  }
  return ranked;
}

/** "היום", "אתמול", "לפני 5 ימים", "לפני 3 שבועות", "לפני 2 חודשים". */
export function ageText(days: number): string {
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days < 14) return `לפני ${days} ימים`;
  if (days < 60) return `לפני ${Math.round(days / 7)} שבועות`;
  if (days < 365) return `לפני ${Math.round(days / 30)} חודשים`;
  return 'לפני יותר משנה';
}

/** "30 ml", "50ML", "1.7 fl oz / 50 ml", "100 גרם" → amount and unit. */
export function parseSize(size?: string): { amount: number; unit: 'ml' | 'g' } | null {
  if (!size) return null;
  const m = size.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(ml|מ"ל|מ״ל|מל|g|gr|גרם|ג'|ג׳)(?![a-z])/);
  if (!m) return null;
  return { amount: Number(m[1].replace(',', '.')), unit: /^(ml|מ)/.test(m[2]) ? 'ml' : 'g' };
}

export const unitText = (u: 'ml' | 'g') => (u === 'ml' ? 'מ״ל' : 'גרם');

export const shekel = (n: number) => `₪${Number.isInteger(Math.round(n * 100) / 100) ? Math.round(n) : n.toFixed(2)}`;
