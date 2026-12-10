import type { AppData, PlannedChange, Product, Routine } from '../types';
import { toDay } from './dates';

type Parts = Pick<AppData, 'routine' | 'products' | 'plans'>;

export function replaceInRoutine(r: Routine, from: string, to: string): Routine {
  const swap = (steps: string[]) => [...new Set(steps.map((x) => (x === from ? to : x)))];
  return { days: r.days.map((d) => ({ ...d, am: swap(d.am), pm: swap(d.pm) })) };
}

export function removeFromRoutine(r: Routine, id: string): Routine {
  return { days: r.days.map((d) => ({ ...d, am: d.am.filter((x) => x !== id), pm: d.pm.filter((x) => x !== id) })) };
}

export const inRoutine = (r: Routine, id: string) => r.days.some((d) => d.am.includes(id) || d.pm.includes(id));

const patchProduct = (products: Product[], id: string | undefined, patch: Partial<Product>) => products.map((p) => (p.id === id ? { ...p, ...patch } : p));
const patchPlan = (plans: PlannedChange[], id: string, patch: Partial<PlannedChange>) => plans.map((p) => (p.id === id ? { ...p, ...patch } : p));

/**
 * Start a planned change: swap / stop update the routine and the products' dates.
 * For "add" the routine is updated by the add-to-routine sheet first; here the product just becomes active.
 */
export function startChange(data: Parts, changeId: string, opts: { toId?: string; newProduct?: Product } = {}, today = toDay()): Parts {
  const c = data.plans.find((p) => p.id === changeId)!;
  let products = opts.newProduct ? [...data.products, opts.newProduct] : data.products;
  const toId = opts.newProduct?.id ?? opts.toId ?? c.toId;
  let routine = data.routine;
  if (c.kind === 'swap' && c.fromId && toId) routine = replaceInRoutine(routine, c.fromId, toId);
  if (c.kind === 'stop' && c.fromId) routine = removeFromRoutine(routine, c.fromId);
  if ((c.kind === 'swap' || c.kind === 'stop') && c.fromId) products = patchProduct(products, c.fromId, { status: 'paused', stopDate: today });
  if ((c.kind === 'swap' || c.kind === 'add') && toId) {
    const to = products.find((p) => p.id === toId);
    const fresh = !to || to.status !== 'active' || !to.startDate;
    products = patchProduct(products, toId, { status: 'active', stopDate: undefined, ...(fresh ? { startDate: today, openedDate: to?.openedDate ?? today } : {}) });
  }
  const plans = patchPlan(data.plans, changeId, { status: 'running', startDate: today, toId, routineBefore: data.routine });
  return { routine, products, plans };
}

/** Finish a change. "revert" puts things back the way they were (e.g. the experiment showed no benefit). */
export function endChange(data: Parts, changeId: string, opts: { revert?: boolean; conclusion?: string } = {}, today = toDay()): Parts {
  const c = data.plans.find((p) => p.id === changeId)!;
  let { routine, products } = data;
  if (opts.revert) {
    if (c.kind === 'swap' && c.fromId && c.toId) routine = replaceInRoutine(routine, c.toId, c.fromId);
    else if (c.routineBefore && c.kind === 'stop') routine = c.routineBefore;
    else if (c.kind === 'add' && c.toId) routine = removeFromRoutine(routine, c.toId);
    if (c.fromId) products = patchProduct(products, c.fromId, { status: 'active', stopDate: undefined });
    if (c.toId) products = patchProduct(products, c.toId, { status: 'paused', stopDate: today });
  }
  const plans = patchPlan(data.plans, changeId, { status: 'done', endDate: today, conclusion: opts.conclusion, routineBefore: undefined });
  return { routine, products, plans };
}

/** Move a planned change up or down in the queue (among the planned ones). */
export function moveChange(plans: PlannedChange[], id: string, dir: -1 | 1): PlannedChange[] {
  const queue = plans.filter((p) => p.status === 'planned');
  const i = queue.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= queue.length) return plans;
  [queue[i], queue[j]] = [queue[j], queue[i]];
  return [...plans.filter((p) => p.status !== 'planned'), ...queue];
}
