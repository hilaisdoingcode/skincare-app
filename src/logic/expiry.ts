import type { Product } from '../types';
import { addMonths, daysBetween, fmtSpan, toDay } from './dates';

/** Warn this many days before a product expires. */
export const EXPIRY_WARN_DAYS = 28;

export interface Expiry {
  date: string;
  daysLeft: number;
  level: 'expired' | 'soon' | 'ok';
}

/** Expiry from the day it was opened + the months on the open-jar symbol. */
export function expiryOf(p: Pick<Product, 'openedDate' | 'paoMonths'>, today = toDay()): Expiry | null {
  if (!p.openedDate || !p.paoMonths) return null;
  const date = addMonths(p.openedDate, p.paoMonths);
  const daysLeft = daysBetween(today, date);
  return { date, daysLeft, level: daysLeft < 0 ? 'expired' : daysLeft <= EXPIRY_WARN_DAYS ? 'soon' : 'ok' };
}

/** Products in use (or paused) that expired or expire soon, soonest first. */
export function expiring(products: Product[], today = toDay()): { p: Product; e: Expiry }[] {
  return products
    .filter((p) => p.status === 'active' || p.status === 'paused')
    .map((p) => ({ p, e: expiryOf(p, today) }))
    .filter((x): x is { p: Product; e: Expiry } => !!x.e && x.e.level !== 'ok')
    .sort((a, b) => a.e.daysLeft - b.e.daysLeft);
}

/** "עוד 5 ימים", "פג לפני 3 ימים", "היום". */
export function expiryText(e: Expiry): string {
  if (e.daysLeft === 0) return 'התוקף נגמר היום';
  if (e.daysLeft < 0) return `פג תוקף לפני ${e.daysLeft === -1 ? 'יום' : fmtSpan(-e.daysLeft)}`;
  return `התוקף נגמר בעוד ${e.daysLeft === 1 ? 'יום' : fmtSpan(e.daysLeft)}`;
}
