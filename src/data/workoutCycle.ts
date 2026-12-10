/**
 * Read-only access to the period dates kept by the workout app (strength-app),
 * which lives on the same origin (hilaisdoingcode.github.io).
 *
 * Safety: never create the workout app's database. If it isn't there, opening it would
 * create an empty version-1 database, and the workout app would then skip its own setup.
 * So: check it exists first, and abort if an upgrade (= creation) is ever triggered.
 */

export const WORKOUT_DB = 'strength-app';

export interface WorkoutCycleData {
  periods: string[];
  periodEnds: Record<string, string>;
}

export type WorkoutCycleResult =
  | { status: 'ok'; data: WorkoutCycleData }
  | { status: 'no-app' }
  | { status: 'error'; message: string };

async function workoutDbExists(): Promise<boolean | null> {
  try {
    if (!indexedDB.databases) return null;
    const list = await indexedDB.databases();
    return list.some((d) => d.name === WORKOUT_DB);
  } catch {
    return null;
  }
}

export async function readWorkoutCycle(): Promise<WorkoutCycleResult> {
  const exists = await workoutDbExists();
  if (exists === false) return { status: 'no-app' };

  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(WORKOUT_DB); // no version: open whatever is there
    } catch (e) {
      resolve({ status: 'error', message: String(e) });
      return;
    }
    req.onupgradeneeded = () => {
      // It didn't exist: undo, so nothing is created.
      req.transaction?.abort();
    };
    req.onerror = () => resolve({ status: 'no-app' });
    req.onblocked = () => resolve({ status: 'error', message: 'blocked' });
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains('kv')) {
        db.close();
        resolve({ status: 'no-app' });
        return;
      }
      const get = db.transaction('kv', 'readonly').objectStore('kv').get('body');
      get.onsuccess = () => {
        const body = (get.result ?? {}) as Partial<WorkoutCycleData>;
        db.close();
        resolve({
          status: 'ok',
          data: {
            periods: Array.isArray(body.periods) ? body.periods : [],
            periodEnds: body.periodEnds && typeof body.periodEnds === 'object' ? body.periodEnds : {},
          },
        });
      };
      get.onerror = () => {
        db.close();
        resolve({ status: 'error', message: String(get.error) });
      };
    };
  });
}
