import { describe, expect, it } from 'vitest';
import type { PlannedChange, Product, Routine } from '../types';
import { endChange, moveChange, startChange } from './changes';

const prod = (id: string, status: Product['status'] = 'active', startDate?: string): Product => ({ id, name: id, category: 'spf', actives: [], status, startDate, createdAt: '' });
const routine = (): Routine => ({ days: Array.from({ length: 7 }, (_, i) => ({ am: ['clean', 'spf1'], pm: i % 2 ? ['clean', 'ret'] : ['clean'] })) });
const plan = (extra: Partial<PlannedChange>): PlannedChange => ({ id: 'c', kind: 'swap', title: 't', experiment: true, focus: ['acne'], minWeeks: 4, status: 'planned', createdAt: '', ...extra });

describe('startChange / endChange', () => {
  it('swaps a sunscreen everywhere and dates both products', () => {
    const data = { routine: routine(), products: [prod('clean'), prod('spf1', 'active', '2026-10-10'), prod('ret')], plans: [plan({ fromId: 'spf1' })] };
    const spf2 = prod('spf2', 'wishlist');
    const r = startChange(data, 'c', { newProduct: spf2 }, '2027-01-01');
    expect(r.routine.days.every((d) => d.am.join() === 'clean,spf2')).toBe(true);
    expect(r.products.find((p) => p.id === 'spf1')).toMatchObject({ status: 'paused', stopDate: '2027-01-01', startDate: '2026-10-10' });
    expect(r.products.find((p) => p.id === 'spf2')).toMatchObject({ status: 'active', startDate: '2027-01-01' });
    expect(r.plans[0]).toMatchObject({ status: 'running', startDate: '2027-01-01', toId: 'spf2' });

    // The experiment showed nothing: go back to the old sunscreen.
    const back = endChange(r, 'c', { revert: true, conclusion: 'לא השתנה' }, '2027-02-12');
    expect(back.routine.days.every((d) => d.am.join() === 'clean,spf1')).toBe(true);
    expect(back.products.find((p) => p.id === 'spf1')).toMatchObject({ status: 'active', stopDate: undefined });
    expect(back.products.find((p) => p.id === 'spf2')).toMatchObject({ status: 'paused', stopDate: '2027-02-12' });
    expect(back.plans[0]).toMatchObject({ status: 'done', endDate: '2027-02-12', conclusion: 'לא השתנה' });
  });

  it('keeps the new product when the change is kept', () => {
    const data = { routine: routine(), products: [prod('clean'), prod('ret'), prod('ret2', 'wishlist')], plans: [plan({ fromId: 'ret', toId: 'ret2' })] };
    const kept = endChange(startChange(data, 'c', {}, '2027-03-01'), 'c', {}, '2027-05-24');
    expect(kept.routine.days[1].pm).toEqual(['clean', 'ret2']);
    expect(kept.products.find((p) => p.id === 'ret2')!.status).toBe('active');
  });

  it('stops a product and can undo it', () => {
    const data = { routine: routine(), products: [prod('clean'), prod('spf1'), prod('ret')], plans: [plan({ kind: 'stop', fromId: 'ret' })] };
    const r = startChange(data, 'c', {}, '2027-01-01');
    expect(r.routine.days.some((d) => d.pm.includes('ret'))).toBe(false);
    const back = endChange(r, 'c', { revert: true }, '2027-02-01');
    expect(back.routine).toEqual(routine());
  });

  it('moves a planned change up the queue', () => {
    const plans = [plan({ id: 'a' }), plan({ id: 'b' }), plan({ id: 'x', status: 'done' })];
    expect(moveChange(plans, 'b', -1).filter((p) => p.status === 'planned').map((p) => p.id)).toEqual(['b', 'a']);
    expect(moveChange(plans, 'a', -1)).toBe(plans);
  });
});
