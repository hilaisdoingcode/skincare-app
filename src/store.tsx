import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData, DayOverride, Product, Routine, SessionKey } from './types';
import { kvSet, loadAll, requestPersistence, saveAll } from './data/db';
import { fixLateNight } from './logic/routine';

interface Store {
  data: AppData;
  /** Always the latest data (for handlers that run after an await). */
  get: () => AppData;
  set: <K extends keyof AppData>(key: K, value: AppData[K]) => void;
  replaceAll: (d: AppData) => Promise<void>;
  saveProduct: (p: Product) => void;
  deleteProduct: (id: string) => void;
  setRoutine: (r: Routine) => void;
  setOverride: (key: SessionKey, o: DayOverride | null) => void;
  toggleStep: (key: SessionKey, productId: string) => void;
  toast: (msg: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  const ref = useRef<AppData | null>(null);

  useEffect(() => {
    loadAll().then((loaded) => {
      // Evening routines ticked after midnight (before the 3:30 day start) go back to their evening.
      const fix = fixLateNight(loaded);
      const d = fix ? { ...loaded, ...fix } : loaded;
      if (fix) for (const [k, v] of Object.entries(fix)) void kvSet(k as keyof AppData, v as never);
      ref.current = d;
      setData(d);
    });
    void requestPersistence();
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);

  const get = useCallback(() => ref.current!, []);

  const set = useCallback(<K extends keyof AppData>(key: K, value: AppData[K]) => {
    const next = { ...ref.current!, [key]: value };
    ref.current = next;
    setData(next);
    void kvSet(key, value);
  }, []);

  const replaceAll = useCallback(async (d: AppData) => {
    await saveAll(d);
    ref.current = d;
    setData(d);
  }, []);

  const toast = useCallback((text: string) => setMsg((m) => ({ text, n: (m?.n ?? 0) + 1 })), []);

  const saveProduct = useCallback(
    (p: Product) => {
      const list = get().products;
      const i = list.findIndex((x) => x.id === p.id);
      set('products', i < 0 ? [...list, p] : list.map((x) => (x.id === p.id ? p : x)));
    },
    [get, set],
  );

  const deleteProduct = useCallback(
    (id: string) => {
      const d = get();
      set('products', d.products.filter((p) => p.id !== id));
      set('routine', { days: d.routine.days.map((day) => ({ ...day, am: day.am.filter((x) => x !== id), pm: day.pm.filter((x) => x !== id) })) });
    },
    [get, set],
  );

  const setRoutine = useCallback((r: Routine) => set('routine', r), [set]);

  const setOverride = useCallback(
    (key: SessionKey, o: DayOverride | null) => {
      const next = { ...get().overrides };
      if (o) next[key] = o;
      else delete next[key];
      set('overrides', next);
    },
    [get, set],
  );

  const toggleStep = useCallback(
    (key: SessionKey, productId: string) => {
      const logs = get().logs;
      const done = logs[key]?.done ?? [];
      const next = done.includes(productId) ? done.filter((x) => x !== productId) : [...done, productId];
      set('logs', { ...logs, [key]: { done: next, updatedAt: new Date().toISOString() } });
    },
    [get, set],
  );

  if (!data) return <div className="splash">HilaGlows</div>;

  return (
    <Ctx.Provider value={{ data, get, set, replaceAll, saveProduct, deleteProduct, setRoutine, setOverride, toggleStep, toast }}>
      {children}
      {msg && (
        <div className="toast" key={msg.n} role="status">
          {msg.text}
        </div>
      )}
    </Ctx.Provider>
  );
}
