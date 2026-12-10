/** Dates are local calendar days, 'YYYY-MM-DD'. */

export function toDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const dayNum = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

export function daysBetween(a: string, b: string): number {
  return dayNum(b) - dayNum(a);
}

export function addDays(s: string, n: number): string {
  return new Date((dayNum(s) + n) * 86400000).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(s: string): number {
  return new Date(dayNum(s) * 86400000).getUTCDay();
}

export const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

/** "10.12.2026" */
export function fmtDate(s: string): string {
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${Number(d)}.${Number(m)}.${y}`;
}

/** "יום חמישי, 10 בדצמבר" */
export function fmtLong(s: string): string {
  const [, m, d] = s.slice(0, 10).split('-').map(Number);
  return `יום ${DAY_NAMES[weekday(s)]}, ${d} ב${MONTHS[m - 1]}`;
}

/** "אפריל 2026" */
export function fmtMonth(s: string): string {
  const [y, m] = s.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Add whole months (for expiry: opened + PAO). */
export function addMonths(s: string, months: number): string {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

/** "3 שבועות", "שבוע", "5 ימים" */
export function fmtSpan(days: number): string {
  if (days < 14) return days === 1 ? 'יום אחד' : `${days} ימים`;
  const w = Math.round(days / 7);
  if (w < 9) return w === 1 ? 'שבוע' : `${w} שבועות`;
  const months = Math.round(days / 30.4);
  return months === 1 ? 'חודש' : `${months} חודשים`;
}

/** AM until 15:00, PM after. */
export function slotNow(d: Date = new Date()): 'am' | 'pm' {
  const h = d.getHours();
  return h >= 4 && h < 15 ? 'am' : 'pm';
}
