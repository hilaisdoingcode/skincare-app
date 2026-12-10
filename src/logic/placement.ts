import type { Concern, Product, Routine, Slot } from '../types';
import { checkSession, type Issue, type IssueLevel, type Where } from './conflicts';
import { productActiveIds } from './inci';
import { ACTIVE_BY_ID, type TimeOfDay } from './kb';
import { insertInOrder } from './routine';

export interface SlotResult {
  where: Where;
  level: IssueLevel | 'ok';
  issues: Issue[];
}

export interface Placement {
  time: TimeOfDay;
  slots: SlotResult[];
  /** Concerns from the profile's goals that the product's actives help. */
  goalsHelped: Concern[];
  poreCloggers: string[];
  /** Strongest irritation among its actives (0–3). */
  irritation: number;
  /** Routine products of the same category (it may replace one of them). */
  sameCategory: Product[];
}

const RANK: Record<IssueLevel | 'ok', number> = { avoid: 0, caution: 1, info: 2, ok: 3 };

/** When a product belongs: from its actives, else its category. */
export function bestTime(p: Product): TimeOfDay {
  const ids = productActiveIds(p);
  const times = ids.map((id) => ACTIVE_BY_ID[id]?.time);
  if (times.includes('pm') && ids.some((id) => ACTIVE_BY_ID[id]?.photosensitizing || ACTIVE_BY_ID[id]?.tags.includes('occlusive'))) return 'pm';
  if (p.category === 'spf' || ids.includes('sunscreen')) return 'am';
  if (times.includes('pm')) return 'pm';
  if (times.includes('am')) return 'am';
  return 'either';
}

/** Where a (new or scanned) product could go in the weekly routine, and what it would clash with. */
export function analyzePlacement(p: Product, routine: Routine, products: Product[], goals: Concern[]): Placement {
  const byId: Record<string, Product> = Object.fromEntries(products.map((x) => [x.id, x]));
  byId[p.id] = p;
  const time = bestTime(p);
  const slotsToTry: Slot[] = time === 'either' ? ['am', 'pm'] : [time];
  const slots: SlotResult[] = [];
  routine.days.forEach((day, d) => {
    for (const slot of slotsToTry) {
      const steps = insertInOrder(
        day[slot].filter((id) => id !== p.id),
        p,
        byId,
      );
      const issues = checkSession(
        steps.map((id) => byId[id]).filter(Boolean),
        slot,
      )
        .filter((i) => i.productIds.includes(p.id) && i.level !== 'info')
        .map((i) => ({ ...i, where: [{ day: d, slot }] }));
      const level = issues.reduce<IssueLevel | 'ok'>((w, i) => (RANK[i.level] < RANK[w] ? i.level : w), 'ok');
      slots.push({ where: { day: d, slot }, level, issues });
    }
  });

  const ids = productActiveIds(p);
  const helps = new Set(ids.flatMap((id) => ACTIVE_BY_ID[id]?.helps ?? []));
  const inRoutine = new Set(routine.days.flatMap((d) => [...d.am, ...d.pm]));
  return {
    time,
    slots,
    goalsHelped: goals.filter((g) => helps.has(g)),
    poreCloggers: ids.filter((id) => ACTIVE_BY_ID[id]?.poreClogging),
    irritation: Math.max(0, ...ids.map((id) => ACTIVE_BY_ID[id]?.irritation ?? 0)),
    sameCategory: products.filter((x) => x.id !== p.id && x.category === p.category && inRoutine.has(x.id)),
  };
}
