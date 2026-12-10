import { describe, expect, it } from 'vitest';
import { mergeCycle, parseWorkoutBackup } from './workoutImport';

const backup = (body: unknown) => JSON.stringify({ app: 'strength-app', format: 1, exportedAt: '', data: { program: {}, body } });

describe('workout backup import', () => {
  it('reads period starts and ends', () => {
    const c = parseWorkoutBackup(backup({ periods: ['2026-11-30', '2026-11-02'], periodEnds: { '2026-11-30': '2026-12-03' }, weights: [] }));
    expect(c).toEqual({ periods: ['2026-11-02', '2026-11-30'], periodEnds: { '2026-11-30': '2026-12-03' } });
  });

  it('copes with a backup without cycle data', () => {
    expect(parseWorkoutBackup(backup(undefined))).toEqual({ periods: [], periodEnds: {} });
  });

  it('refuses other files', () => {
    expect(() => parseWorkoutBackup('{"app":"hilaglows"}')).toThrow(/אפליקציית האימונים/);
    expect(() => parseWorkoutBackup('hello')).toThrow(/אפליקציית האימונים/);
  });

  it('merges without duplicates and counts what is new', () => {
    const r = mergeCycle({ periods: ['2026-11-30'], periodEnds: {} }, { periods: ['2026-11-02', '2026-11-30'], periodEnds: { '2026-11-02': '2026-11-05' } });
    expect(r).toEqual({ cycle: { periods: ['2026-11-02', '2026-11-30'], periodEnds: { '2026-11-02': '2026-11-05' } }, added: 1 });
  });
});
