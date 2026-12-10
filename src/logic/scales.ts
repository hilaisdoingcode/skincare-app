import type { SkinTag } from '../types';

/** Labels for each 1–5 value. Higher is always better. */
export const SCALES = {
  tone: { label: 'אחידות הגוון', labels: ['לא אחיד בכלל', 'די לא אחיד', 'בינוני', 'די אחיד', 'אחיד מאוד'] },
  spots: { label: 'כתמים', labels: ['בולטים מאוד', 'בולטים', 'בינוני', 'עדינים', 'כמעט לא רואים'] },
  glow: { label: 'זוהר', labels: ['עמום מאוד', 'עמום', 'בינוני', 'זוהר', 'זוהר מאוד'] },
  comedones: { label: 'קומדונים בסנטר', labels: ['הרבה מאוד', 'הרבה', 'בינוני', 'מעט', 'כמעט אין'] },
  sleep: { label: 'שינה', labels: ['גרועה מאוד', 'גרועה', 'סבירה', 'טובה', 'מצוינת'] },
  stress: { label: 'לחץ', labels: ['לחוצה מאוד', 'לחוצה', 'בינוני', 'רגועה', 'רגועה מאוד'] },
  firmness: { label: 'מיצוק', labels: ['רפוי מאוד', 'רפוי', 'בינוני', 'מוצק', 'מוצק מאוד'] },
  texture: { label: 'מרקם', labels: ['מחוספס מאוד', 'מחוספס', 'בינוני', 'חלק', 'חלק מאוד'] },
  underEye: { label: 'מתחת לעיניים', labels: ['כהה מאוד', 'כהה', 'בינוני', 'די בהיר', 'בהיר ורענן'] },
} as const;

export type ScaleKey = keyof typeof SCALES;

export const TAG_LABEL: Record<SkinTag, string> = {
  irritation: 'גירוי',
  redness: 'אדמומיות',
  dryness: 'יובש',
  oiliness: 'שומניות',
  burning: 'צריבה',
};
