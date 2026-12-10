import { openDB, type IDBPDatabase } from 'idb';
import type { AppData } from '../types';
import { emptyData, normalizeData } from './defaults';

const DB_NAME = 'hilaglows';
let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('kv');
      // Weekly photos arrive in phase 3; the store exists from the start.
      d.createObjectStore('photos', { keyPath: 'id' });
    },
  });
  return dbPromise;
}

export type KvKey = keyof AppData;
const KEYS: KvKey[] = ['meta', 'profile', 'products', 'routine', 'overrides', 'logs'];

export async function kvSet<K extends KvKey>(key: K, value: AppData[K]) {
  await (await db()).put('kv', value, key);
}

export async function loadAll(): Promise<AppData> {
  const d = await db();
  const values = await Promise.all(KEYS.map((k) => d.get('kv', k)));
  const raw: Partial<AppData> = {};
  KEYS.forEach((k, i) => {
    if (values[i] !== undefined) (raw as Record<string, unknown>)[k] = values[i];
  });
  const data = values.every((v) => v === undefined) ? emptyData() : normalizeData(raw);
  if (values[0] === undefined) await kvSet('meta', data.meta);
  return data;
}

/** Replace everything (restore / setup file). */
export async function saveAll(data: AppData) {
  const d = await db();
  const tx = d.transaction('kv', 'readwrite');
  for (const k of KEYS) await tx.store.put(data[k], k);
  await tx.done;
}

/** Ask the browser not to evict our data. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
