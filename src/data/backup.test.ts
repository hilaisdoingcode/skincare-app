import { describe, expect, it } from 'vitest';
import { backupText, parseBackup } from './backup';
import { emptyData } from './defaults';

describe('backup', () => {
  it('recognizes a planned-changes file', () => {
    const text = JSON.stringify({ app: 'hilaglows', kind: 'plans', format: 1, data: { plans: [{ id: 'p', kind: 'swap', title: 't', experiment: true, focus: [], minWeeks: 4, status: 'planned', createdAt: '' }] } });
    const b = parseBackup(text);
    expect(b.kind).toBe('plans');
    expect(b.data.plans).toHaveLength(1);
    expect(b.data.products).toEqual([]);
  });

  it('round-trips the data', () => {
    const d = emptyData();
    d.products.push({ id: 'p1', name: 'Test', category: 'serum', actives: [], status: 'active', createdAt: 'x' });
    const back = parseBackup(backupText(d));
    expect(back.kind).toBe('backup');
    expect(back.data.products[0].name).toBe('Test');
  });

  it('accepts a setup file and fills in missing parts', () => {
    const back = parseBackup(JSON.stringify({ app: 'hilaglows', kind: 'setup', format: 1, data: { products: [] } }));
    expect(back.kind).toBe('setup');
    expect(back.data.routine.days).toHaveLength(7);
  });

  it('explains what is wrong in Hebrew', () => {
    expect(() => parseBackup('')).toThrow(/ריק/);
    expect(() => parseBackup('{"app":"hilagl')).toThrow(/פגום/);
    expect(() => parseBackup('{"app":"strength-app","data":{}}')).toThrow(/HilaGlows/);
  });
});
