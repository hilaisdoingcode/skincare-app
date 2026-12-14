/** Skin concerns the app tracks. Products and actives are judged against these. */
export type Concern =
  | 'acne'
  | 'comedones'
  | 'pigmentation'
  | 'tone'
  | 'glow'
  | 'firmness'
  | 'texture'
  | 'hydration'
  | 'barrier'
  | 'redness'
  | 'underEye';

export type Slot = 'am' | 'pm';

export type Category =
  | 'cleanser'
  | 'toner'
  | 'serum'
  | 'treatment'
  | 'eye'
  | 'moisturizer'
  | 'barrier'
  | 'oil'
  | 'spf'
  | 'mask'
  | 'other';

export type ProductStatus = 'active' | 'paused' | 'finished' | 'wishlist';

/** An active ingredient in a product, pointing at the knowledge base. */
export interface ProductActive {
  id: string;
  /** e.g. "10%", if known. */
  concentration?: string;
  /** Checked against the label (scanned / typed from the box). */
  verified: boolean;
  /** Where an unverified active came from, shown to the user. */
  source?: string;
}

/** One price seen for a product (wishlist price comparison). */
export interface PriceEntry {
  id: string;
  store: string;
  /** In shekels. */
  price: number;
  /** Package size. */
  amount: number;
  unit: 'ml' | 'g';
  /** When the price was seen. */
  date: string;
  url?: string;
}

export interface Product {
  id: string;
  name: string;
  /** Small emoji shown next to the product; the category's icon when not set. */
  icon?: string;
  /** Short label for the week view, e.g. "Retinol". */
  short?: string;
  brand?: string;
  category: Category;
  /** e.g. "30 ml". */
  size?: string;
  /** Full ingredient list as text. */
  inci?: string;
  actives: ProductActive[];
  status: ProductStatus;
  /** Local day 'YYYY-MM-DD'. */
  startDate?: string;
  stopDate?: string;
  /** Opened date + period after opening (months), for expiry. */
  openedDate?: string;
  paoMonths?: number;
  /** Prices seen in stores, for comparison. */
  prices?: PriceEntry[];
  notes?: string;
  createdAt: string;
}

export interface DayTemplate {
  /** e.g. "לילה של רטינול". */
  theme?: string;
  am: string[];
  pm: string[];
}

/** 7 days, 0 = Sunday (ראשון) … 6 = Saturday (שבת). */
export interface Routine {
  days: DayTemplate[];
}

/** A one-off change for one day and slot, without touching the template. */
export interface DayOverride {
  /** Replacement steps for that session (product ids). */
  steps?: string[];
  /** The whole session was skipped. */
  skipped?: boolean;
  note?: string;
}

/** What was ticked off in one session. */
export interface SessionLog {
  done: string[];
  updatedAt: string;
}

export interface SkinProfile {
  sex: string;
  age?: number;
  skinType: string;
  /** Free text description of the skin. */
  description: string;
  /** Goals in priority order. */
  goals: Concern[];
  allergies: string;
  notes: string;
}

export interface Meta {
  installedAt: string;
  /** Set once the welcome screen is done (setup file, backup or empty start). */
  setupDone: boolean;
  /** First day of the 3-week baseline (log only, no changes). */
  baselineStart?: string;
  lastBackupAt?: string;
  /** Last time the user dismissed the baseline warning in the routine editor (day). */
  baselineWarnedOn?: string;
  /** The day whose unfinished routine the user confirmed as "right, I didn't do it". */
  missedOkFor?: string;
}

/** Key = 'YYYY-MM-DD|am' or 'YYYY-MM-DD|pm'. */
export type SessionKey = string;

export type SkinTag = 'irritation' | 'redness' | 'dryness' | 'oiliness' | 'burning';

/** The daily check-in. All 1–5 scales: higher is always better. */
export interface DailyCheckin {
  date: string;
  white: number;
  red: number;
  tone: number;
  spots: number;
  glow: number;
  comedones: number;
  sleep: number;
  /** 5 = calm, 1 = very stressed. */
  stress: number;
  sun: boolean;
  tags: SkinTag[];
  note?: string;
  /** Filled in automatically from the cycle data when saved. */
  cycleDay?: number;
  cyclePhase?: string;
  savedAt: string;
}

export type PhotoView = 'front' | 'left' | 'right';

export interface WeeklyCheckin {
  date: string;
  firmness: number;
  texture: number;
  underEye: number;
  /** Photo ids by view. */
  photos: Partial<Record<PhotoView, string>>;
  note?: string;
  savedAt: string;
}

/** A compressed photo (stored apart from the rest, in its own IndexedDB store). */
export interface Photo {
  id: string;
  date: string;
  view: PhotoView;
  /** JPEG data URL. */
  dataUrl: string;
  width: number;
  height: number;
}

export interface CycleData {
  /** Period start days, 'YYYY-MM-DD'. */
  periods: string[];
  /** Last day of each period, keyed by its start day. */
  periodEnds: Record<string, string>;
}

/** swap: replace one product with another · add: bring in a product · stop: take one out · other: anything else. */
export type ChangeKind = 'swap' | 'add' | 'stop' | 'other';
export type ChangeStatus = 'planned' | 'running' | 'done' | 'cancelled';

/** A change to the routine, scheduled one at a time (the planned-changes queue). */
export interface PlannedChange {
  id: string;
  kind: ChangeKind;
  /** Short Hebrew title, e.g. "ניסוי קרם הגנה". */
  title: string;
  details?: string;
  /** The product taken out (swap / stop). */
  fromId?: string;
  /** The product brought in (swap / add), once chosen. */
  toId?: string;
  /** What to bring in, before a product is chosen (e.g. "קרם הגנה אחר שלא סותם נקבוביות"). */
  toName?: string;
  /** A structured test: compare the focus concerns before and after. */
  experiment: boolean;
  focus: Concern[];
  /** How long to run it before judging (and before the next change). */
  minWeeks: number;
  maxWeeks?: number;
  /** Optional later step, e.g. go up to 3 nights after 4 weeks if no irritation. */
  stepUp?: { afterWeeks: number; text: string };
  status: ChangeStatus;
  createdAt: string;
  startDate?: string;
  endDate?: string;
  /** What was decided at the end. */
  conclusion?: string;
  /** The weekly routine just before it started, to undo a stop or an add. */
  routineBefore?: Routine;
}

export interface AppData {
  meta: Meta;
  profile: SkinProfile;
  products: Product[];
  routine: Routine;
  overrides: Record<SessionKey, DayOverride>;
  logs: Record<SessionKey, SessionLog>;
  /** Keyed by day. */
  daily: Record<string, DailyCheckin>;
  weekly: Record<string, WeeklyCheckin>;
  cycle: CycleData;
  /** Planned changes in queue order. */
  plans: PlannedChange[];
}
