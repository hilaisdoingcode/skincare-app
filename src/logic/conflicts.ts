import type { Product, Routine, Slot } from '../types';
import { DAY_NAMES } from './dates';
import { productActiveIds } from './inci';
import { ACTIVE_BY_ID, interactionBetween, type Interaction } from './kb';

export type IssueLevel = 'avoid' | 'caution' | 'info';

export interface Where {
  day: number;
  slot: Slot;
}

export interface Issue {
  key: string;
  level: IssueLevel;
  title: string;
  detail: string;
  productIds: string[];
  where: Where[];
}

const RANK: Record<IssueLevel, number> = { avoid: 0, caution: 1, info: 2 };

const isRinseOff = (p: Product) => p.category === 'cleanser';
const isSunscreen = (p: Product, ids: string[]) => p.category === 'spf' || ids.includes('sunscreen');

type SessionIssue = Omit<Issue, 'where'>;

/** Problems inside one session (the products in the order they are applied). */
export function checkSession(products: Product[], slot: Slot): SessionIssue[] {
  const out: SessionIssue[] = [];
  const actives = products.map((p) => productActiveIds(p));

  // 1. Pairs of products with conflicting actives.
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      const a = products[i];
      const b = products[j];
      if (a.id === b.id) continue;
      let worst: Interaction | undefined;
      for (const x of actives[i])
        for (const y of actives[j]) {
          const r = interactionBetween(x, y);
          if (!r || r.kind === 'good') continue;
          if (!worst || (worst.kind === 'caution' && r.kind === 'avoid')) worst = r;
        }
      if (!worst) continue;
      let level: IssueLevel = worst.kind === 'avoid' ? 'avoid' : 'caution';
      // A cleanser is rinsed off within a minute: much less of a problem.
      if (isRinseOff(a) || isRinseOff(b)) {
        if (level === 'caution') continue;
        level = 'caution';
      }
      const [p, q] = [a, b].sort((m, n) => m.id.localeCompare(n.id));
      out.push({
        key: `pair:${p.id}:${q.id}`,
        level,
        title: `${a.name} + ${b.name}`,
        detail: worst.he,
        productIds: [a.id, b.id],
      });
    }
  }

  // 2. Wrong time of day.
  products.forEach((p, i) => {
    const ids = actives[i];
    if (slot === 'am') {
      if (ids.some((id) => ACTIVE_BY_ID[id]?.tags.includes('retinoid')))
        out.push({
          key: `time:${p.id}:am`,
          level: 'avoid',
          title: `${p.name} בבוקר`,
          detail: 'רטינואידים מתפרקים באור השמש ומגבירים רגישות לשמש. המקום שלהם בערב.',
          productIds: [p.id],
        });
      else if (ids.some((id) => ACTIVE_BY_ID[id]?.tags.includes('aha')))
        out.push({
          key: `time:${p.id}:am`,
          level: 'caution',
          title: `${p.name} בבוקר`,
          detail: 'חומצות AHA מגבירות רגישות לשמש. עדיף בערב, ואם בבוקר, אז עם קרם הגנה בנדיבות.',
          productIds: [p.id],
        });
    } else {
      if (isSunscreen(p, ids))
        out.push({
          key: `time:${p.id}:pm`,
          level: 'info',
          title: `${p.name} בערב`,
          detail: 'קרם הגנה בערב לא נחוץ. המקום שלו בבוקר, בסוף השגרה.',
          productIds: [p.id],
        });
      else if (ids.some((id) => ACTIVE_BY_ID[id]?.tags.includes('vitc')) && !ids.some((id) => ACTIVE_BY_ID[id]?.tags.includes('retinoid')))
        out.push({
          key: `time:${p.id}:pm`,
          level: 'info',
          title: `${p.name} בערב`,
          detail: 'ויטמין C עובד הכי טוב בבוקר, מתחת לקרם הגנה, כי הוא עוזר להגן מפני נזקי שמש.',
          productIds: [p.id],
        });
    }
  });

  // 3. Too many strong actives at once (leave-on products only).
  // Counted per family, so retinol + retinal in one serum count once.
  const strong = new Map<string, { name: string; product: string }>();
  products.forEach((p, i) => {
    if (isRinseOff(p)) return;
    for (const id of actives[i]) {
      const act = ACTIVE_BY_ID[id];
      if (!act || act.irritation < 2) continue;
      const family = act.tags[1] ?? act.tags[0];
      if (!strong.has(family)) strong.set(family, { name: act.he, product: p.id });
    }
  });
  const strongProducts = [...new Set([...strong.values()].map((x) => x.product))];
  if (strong.size >= 3 && strongProducts.length >= 2)
    out.push({
      key: `strong:${[...strong.keys()].sort().join(',')}`,
      level: 'caution',
      title: 'יותר מדי חומרים פעילים חזקים בבת אחת',
      detail: `${[...strong.values()].map((x) => x.name).join(', ')} באותה שגרה. זה מעמיס על העור ומגביר סיכוי לגירוי. עדיף לפזר על פני ימים שונים.`,
      productIds: strongProducts,
    });

  // 4. The same product twice.
  const seen = new Set<string>();
  for (const p of products) {
    if (seen.has(p.id))
      out.push({ key: `dup:${p.id}`, level: 'info', title: `${p.name} מופיע פעמיים`, detail: 'אותו מוצר מופיע פעמיים באותה שגרה.', productIds: [p.id] });
    seen.add(p.id);
  }
  return out;
}

const resolve = (ids: string[], byId: Record<string, Product>) => ids.map((id) => byId[id]).filter((p): p is Product => !!p);

/** Check the whole weekly template. Issues that repeat on several days are grouped. */
export function checkRoutine(routine: Routine, products: Product[]): Issue[] {
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const grouped = new Map<string, Issue>();
  const add = (s: SessionIssue, where: Where) => {
    const g = grouped.get(s.key);
    if (g) g.where.push(where);
    else grouped.set(s.key, { ...s, where: [where] });
  };

  routine.days.forEach((day, d) => {
    for (const slot of ['am', 'pm'] as Slot[]) for (const s of checkSession(resolve(day[slot], byId), slot)) add(s, { day: d, slot });
  });

  // 5. Sunscreen every morning, especially after a sun-sensitizing night.
  const usesActives = routine.days.some((day) => [...day.am, ...day.pm].length > 0);
  if (usesActives)
    routine.days.forEach((day, d) => {
      if (day.am.length === 0 && day.pm.length === 0) return;
      const am = resolve(day.am, byId);
      if (am.some((p) => isSunscreen(p, productActiveIds(p)))) return;
      const prevNight = resolve(routine.days[(d + 6) % 7].pm, byId);
      const sensitizing = [...prevNight, ...am].filter((p) => productActiveIds(p).some((id) => ACTIVE_BY_ID[id]?.photosensitizing));
      add(
        sensitizing.length
          ? {
              key: 'spf:sensitized',
              level: 'caution',
              title: 'חסר קרם הגנה אחרי רטינואיד או חומצה',
              detail: 'רטינואידים וחומצות מגבירים רגישות לשמש. בבוקר שאחריהם קרם הגנה הוא חובה.',
              productIds: sensitizing.map((p) => p.id),
            }
          : {
              key: 'spf:missing',
              level: 'info',
              title: 'אין קרם הגנה בבוקר',
              detail: 'קרם הגנה כל בוקר הוא הצעד החשוב ביותר נגד כתמים והזדקנות.',
              productIds: [],
            },
        { day: d, slot: 'am' },
      );
    });

  return [...grouped.values()].sort((a, b) => RANK[a.level] - RANK[b.level]);
}

/** "ראשון ושלישי בערב", "כל ערב" … */
export function whereText(where: Where[]): string {
  const bySlot = (slot: Slot) => where.filter((w) => w.slot === slot).map((w) => w.day);
  const part = (slot: Slot) => {
    const days = [...new Set(bySlot(slot))].sort();
    if (!days.length) return '';
    const word = slot === 'am' ? 'בוקר' : 'ערב';
    if (days.length === 7) return `כל ${word}`;
    const names = days.map((d) => DAY_NAMES[d]);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} ו${names[names.length - 1]}` : names[0];
    return `${list} ב${word}`;
  };
  return [part('am'), part('pm')].filter(Boolean).join(' · ');
}
