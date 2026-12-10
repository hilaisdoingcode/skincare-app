import { useMemo, useState } from 'react';
import type { Product, Slot } from '../types';
import { useStore } from '../store';
import { ActiveInfo } from './ActiveInfo';
import { analyzePlacement, type SlotResult } from '../logic/placement';
import { productActiveIds } from '../logic/inci';
import { ACTIVE_BY_ID, CONCERN_LABEL, TIME_LABEL } from '../logic/kb';
import { DAY_NAMES } from '../logic/dates';
import { baselineInfo } from '../logic/routine';

const LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const DOT: Record<SlotResult['level'], string> = { ok: '✓', info: '✓', caution: '!', avoid: '✕' };

/** Local analysis of a (scanned) product against the knowledge base and the current routine. */
export function ScanAnalysis({ product, placementOnly }: { product: Product; placementOnly?: boolean }) {
  const { data } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const ids = productActiveIds(product);
  const pl = useMemo(() => analyzePlacement(product, data.routine, data.products, data.profile.goals), [product, data.routine, data.products, data.profile.goals]);
  const slots: Slot[] = pl.time === 'either' ? ['am', 'pm'] : [pl.time];
  const at = (d: number, s: Slot) => pl.slots.find((x) => x.where.day === d && x.where.slot === s);
  const daysAt = (s: Slot, levels: SlotResult['level'][]) => pl.slots.filter((x) => x.where.slot === s && levels.includes(x.level)).map((x) => DAY_NAMES[x.where.day]);
  const slotSummary = (s: Slot) => {
    const ok = daysAt(s, ['ok', 'info']);
    const caution = daysAt(s, ['caution']);
    const avoid = daysAt(s, ['avoid']);
    if (ok.length === 7) return 'מתאים בכל הימים';
    return [
      ok.length && `מתאים: ${ok.join(', ')}`,
      caution.length && `בזהירות: ${caution.join(', ')}`,
      avoid.length && `לא מומלץ: ${avoid.join(', ')}`,
    ]
      .filter(Boolean)
      .join(' · ');
  };

  // Each distinct problem once, with the days it happens.
  const problems = new Map<string, { level: string; title: string; detail: string; days: string[] }>();
  for (const s of pl.slots)
    for (const i of s.issues) {
      const k = i.title + i.detail;
      const day = `${DAY_NAMES[s.where.day]} ${s.where.slot === 'am' ? 'בבוקר' : 'בערב'}`;
      const p = problems.get(k);
      if (p) p.days.push(day);
      else problems.set(k, { level: i.level, title: i.title, detail: i.detail, days: [day] });
    }
  const baseline = baselineInfo(data.meta.baselineStart);
  const inUse = product.status === 'active';

  return (
    <div className="analysis">
      {!placementOnly && (
      <section>
        <h3>רכיבים פעילים שזוהו</h3>
        {ids.length === 0 ? (
          <p className="muted">לא זוהו רכיבים פעילים מהמאגר. כדאי לבדוק שהטקסט נכון, או לנסות ניתוח עם Claude.</p>
        ) : (
          <ul className="active-list">
            {ids.map((id) => (
              <li key={id}>
                <button className="active-row" onClick={() => setOpen(open === id ? null : id)}>
                  <span>
                    <b>{ACTIVE_BY_ID[id].he}</b> <span className="muted">{ACTIVE_BY_ID[id].name}</span>
                  </span>
                  <span className="chips">
                    {ACTIVE_BY_ID[id].poreClogging && <span className="chip warn">⚠️ נקבוביות</span>}
                    <span className="chev">{open === id ? '−' : '+'}</span>
                  </span>
                </button>
                {open === id && (
                  <div className="active-open">
                    <ActiveInfo id={id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      {!placementOnly && pl.poreCloggers.length > 0 && (
        <p className="flag">
          ⚠️ יש כאן {pl.poreCloggers.map((id) => ACTIVE_BY_ID[id].he).join(', ')}: רכיבים שעלולים לסתום נקבוביות אצל חלק מבעלי עור עם נטייה לאקנה. לא אצל כולם, אבל כדאי לשים לב.
        </p>
      )}

      <section>
        <h3>מול המטרות שלך</h3>
        <p>
          {pl.goalsHelped.length
            ? `עשוי לעזור ל: ${pl.goalsHelped.map((g) => CONCERN_LABEL[g]).join(', ')}.`
            : 'לא נמצאו רכיבים שעוזרים ישירות למטרות שלך.'}
          {!inUse && pl.irritation >= 2 && ' יש בו חומר פעיל חזק, אז מתחילים לאט: פעמיים בשבוע, ומעלים רק אם העור מגיב טוב.'}
        </p>
        {!inUse && pl.sameCategory.length > 0 && (
          <p className="muted small">כבר יש לך בשגרה מוצר מאותו סוג: {pl.sameCategory.map((p) => p.name).join(', ')}. אולי הוא יבוא במקומו, ולא בנוסף.</p>
        )}
      </section>

      <section>
        <h3>איפה זה יכול להשתלב</h3>
        <p>
          זמן מתאים: <b>{TIME_LABEL[pl.time]}</b>
        </p>
        <div className="week-grid" style={{ gridTemplateColumns: `auto repeat(7, 1fr)` }}>
          <span />
          {LETTERS.map((d) => (
            <span key={d} className="wg-day">
              {d}
            </span>
          ))}
          {slots.map((s) => (
            <Row key={s} slot={s} cells={DAY_NAMES.map((_, d) => at(d, s)!)} />
          ))}
        </div>
        {slots.map((s) => (
          <p key={s} className="small">
            {s === 'am' ? '☀️ בוקר' : '🌙 ערב'}: {slotSummary(s)}
          </p>
        ))}
        {[...problems.values()].map((p) => (
          <div key={p.title + p.detail} className={`issue issue-${p.level}`}>
            <div className="issue-title">{p.title}</div>
            <div className="issue-detail">{p.detail}</div>
            <div className="issue-where">{p.days.join(' · ')}</div>
          </div>
        ))}
      </section>

      {baseline?.active && product.status !== 'active' && <p className="banner baseline small">כרגע תקופת הבסיס (נשארו {baseline.daysLeft} ימים). מוצר חדש כדאי להכניס רק אחריה, ואחד בכל פעם.</p>}
    </div>
  );
}

function Row({ slot, cells }: { slot: Slot; cells: SlotResult[] }) {
  return (
    <>
      <span className="wg-slot">{slot === 'am' ? '☀️' : '🌙'}</span>
      {cells.map((c, i) => (
        <span key={i} className={`wg-cell wg-${c.level}`} title={c.issues.map((x) => x.title).join(', ')}>
          {DOT[c.level]}
        </span>
      ))}
    </>
  );
}
