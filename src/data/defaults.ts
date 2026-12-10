import type { AppData, Routine, SkinProfile } from '../types';

export const emptyRoutine = (): Routine => ({ days: Array.from({ length: 7 }, () => ({ am: [], pm: [] })) });

export const emptyProfile = (): SkinProfile => ({
  sex: '',
  skinType: '',
  description: '',
  goals: [],
  allergies: '',
  notes: '',
});

export const emptyData = (): AppData => ({
  meta: { installedAt: new Date().toISOString(), setupDone: false },
  profile: emptyProfile(),
  products: [],
  routine: emptyRoutine(),
  overrides: {},
  logs: {},
  daily: {},
  weekly: {},
  cycle: { periods: [], periodEnds: {} },
  plans: [],
});

/** Fill in anything missing (older versions, backups, setup files). */
export function normalizeData(d: Partial<AppData>): AppData {
  const base = emptyData();
  const routine = d.routine?.days?.length === 7 ? d.routine : base.routine;
  return {
    meta: { ...base.meta, ...(d.meta ?? {}) },
    profile: { ...base.profile, ...(d.profile ?? {}) },
    products: (d.products ?? []).map((p) => ({ ...p, actives: p.actives ?? [] })),
    routine: { days: routine.days.map((day) => ({ ...day, am: day.am ?? [], pm: day.pm ?? [] })) },
    overrides: d.overrides ?? {},
    logs: d.logs ?? {},
    daily: d.daily ?? {},
    weekly: d.weekly ?? {},
    cycle: { periods: d.cycle?.periods ?? [], periodEnds: d.cycle?.periodEnds ?? {} },
    plans: Array.isArray(d.plans) ? d.plans : [],
  };
}
