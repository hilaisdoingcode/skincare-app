import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { readWorkoutCycle, WORKOUT_DB } from './workoutCycle';

const dbNames = async () => (await indexedDB.databases()).map((d) => d.name);

function makeWorkoutDb(body?: unknown) {
  return new Promise<void>((resolve) => {
    const req = indexedDB.open(WORKOUT_DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kv');
      req.result.createObjectStore('sessions', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('kv', 'readwrite');
      if (body !== undefined) tx.objectStore('kv').put(body, 'body');
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
    };
  });
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('readWorkoutCycle', () => {
  it('reads period dates from the workout app', async () => {
    await makeWorkoutDb({ periods: ['2026-11-02', '2026-11-30'], periodEnds: { '2026-11-30': '2026-12-03' } });
    const r = await readWorkoutCycle();
    expect(r).toEqual({
      status: 'ok',
      data: { periods: ['2026-11-02', '2026-11-30'], periodEnds: { '2026-11-30': '2026-12-03' } },
    });
  });

  it('copes with a workout app that has no body data yet', async () => {
    await makeWorkoutDb();
    const r = await readWorkoutCycle();
    expect(r).toEqual({ status: 'ok', data: { periods: [], periodEnds: {} } });
  });

  it('never creates the workout database when it is missing', async () => {
    const r = await readWorkoutCycle();
    expect(r.status).toBe('no-app');
    expect(await dbNames()).not.toContain(WORKOUT_DB);
  });

  it('never creates it even when the browser cannot list databases', async () => {
    const f = indexedDB as unknown as { databases?: () => Promise<IDBDatabaseInfo[]> };
    const list = f.databases;
    f.databases = undefined;
    const r = await readWorkoutCycle();
    f.databases = list;
    expect(r.status).toBe('no-app');
    expect(await dbNames()).not.toContain(WORKOUT_DB);
  });
});
