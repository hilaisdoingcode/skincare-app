import type { CycleData } from '../types';
import { normalizePeriods } from '../logic/cycle';

/**
 * Period dates from a workout-app (strength-app) backup file.
 * Its format: { app: 'strength-app', data: { body: { periods: string[], periodEnds: {start: end} } } }
 */
export function parseWorkoutBackup(text: string): CycleData {
  let json: { app?: string; data?: { body?: Partial<CycleData> } };
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, '').trim());
  } catch {
    throw new Error('הקובץ הזה לא נראה כמו גיבוי של אפליקציית האימונים.');
  }
  if (json?.app !== 'strength-app') throw new Error('הקובץ הזה לא נראה כמו גיבוי של אפליקציית האימונים.');
  const body = json.data?.body ?? {};
  const periods = Array.isArray(body.periods) ? body.periods.filter((p) => typeof p === 'string' && /^\d{4}-\d{2}-\d{2}/.test(p)) : [];
  const periodEnds = body.periodEnds && typeof body.periodEnds === 'object' ? body.periodEnds : {};
  return { periods: normalizePeriods(periods), periodEnds };
}

/** Add imported dates to ours. Returns the merged data and how many starts were new. */
export function mergeCycle(ours: CycleData, theirs: CycleData): { cycle: CycleData; added: number } {
  const before = new Set(normalizePeriods(ours.periods));
  const periods = normalizePeriods([...ours.periods, ...theirs.periods]);
  const periodEnds = { ...theirs.periodEnds, ...ours.periodEnds };
  return { cycle: { periods, periodEnds }, added: periods.filter((p) => !before.has(p)).length };
}
