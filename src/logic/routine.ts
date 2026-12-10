import type { AppData, Category, Product, SessionKey, Slot } from '../types';
import { addDays, daysBetween, toDay, weekday } from './dates';
import { productActiveIds } from './inci';
import { ACTIVE_BY_ID } from './kb';

export const CATEGORY_LABEL: Record<Category, string> = {
  cleanser: 'ניקוי',
  toner: 'טונר',
  serum: 'סרום',
  treatment: 'טיפול',
  eye: 'עיניים',
  moisturizer: 'לחות',
  barrier: 'מחסום',
  oil: 'שמן',
  spf: 'הגנה',
  mask: 'מסכה',
  other: 'אחר',
};

/** Where a category usually goes in a routine (thin to thick, SPF last). */
export const CATEGORY_ORDER: Record<Category, number> = {
  cleanser: 0,
  toner: 1,
  serum: 2,
  treatment: 3,
  mask: 3,
  eye: 4,
  moisturizer: 5,
  barrier: 5,
  other: 5,
  oil: 6,
  spf: 7,
};

const CATEGORY_TIP: Partial<Record<Category, string>> = {
  cleanser: 'כמות קטנה, עיסוי עדין של כחצי דקה ושטיפה במים פושרים.',
  eye: 'לטפוח בעדינות עם הקמיצה, על עצם הלחי מתחת לעין.',
  moisturizer: 'על עור שעדיין מעט לח, כדי לנעול לחות.',
  barrier: 'שכבה אחרונה שנועלת את השגרה ומרגיעה.',
  spf: 'כמות של שתי אצבעות לפנים ולצוואר. לחדש כשנמצאים בחוץ.',
};

export const BASELINE_DAYS = 21;

export const sessionKey = (date: string, slot: Slot): SessionKey => `${date}|${slot}`;

/** Put a product into a list of steps at the usual place for its category. */
export function insertInOrder(steps: string[], product: Product, byId: Record<string, Product>): string[] {
  const order = CATEGORY_ORDER[product.category];
  let at = steps.length;
  for (let i = steps.length - 1; i >= 0; i--) {
    const p = byId[steps[i]];
    if (p && CATEGORY_ORDER[p.category] <= order) {
      at = i + 1;
      break;
    }
    at = i;
  }
  return [...steps.slice(0, at), product.id, ...steps.slice(at)];
}

export interface Session {
  date: string;
  slot: Slot;
  steps: string[];
  /** A one-off change for this day is in place. */
  changed: boolean;
  skipped: boolean;
  theme?: string;
}

export function sessionFor(data: Pick<AppData, 'routine' | 'overrides'>, date: string, slot: Slot): Session {
  const day = data.routine.days[weekday(date)];
  const o = data.overrides[sessionKey(date, slot)];
  return {
    date,
    slot,
    steps: o?.steps ?? day[slot],
    changed: !!o && (!!o.steps || !!o.skipped),
    skipped: !!o?.skipped,
    theme: day.theme,
  };
}

/** A short tip for a step: from its strongest active, else from its category. */
export function tipFor(p: Product): string | undefined {
  const actives = productActiveIds(p)
    .map((id) => ACTIVE_BY_ID[id])
    .filter((a) => a?.tip)
    .sort((a, b) => b.irritation - a.irritation);
  return actives[0]?.tip ?? CATEGORY_TIP[p.category];
}

export interface Baseline {
  active: boolean;
  daysLeft: number;
  start: string;
  end: string;
}

export function baselineInfo(start: string | undefined, today = toDay()): Baseline | null {
  if (!start) return null;
  const end = addDays(start, BASELINE_DAYS);
  const daysLeft = daysBetween(today, end);
  return { active: daysLeft > 0, daysLeft: Math.max(0, daysLeft), start, end };
}

/** Days since the last backup (null = never). */
export function daysSinceBackup(lastBackupAt: string | undefined, today = toDay()): number | null {
  return lastBackupAt ? daysBetween(toDay(new Date(lastBackupAt)), today) : null;
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
