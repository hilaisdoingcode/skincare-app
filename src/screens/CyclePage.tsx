import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { PageHeader, Sheet } from '../components/ui';
import { averageCycleLength, cycleOn, normalizePeriods, PHASE_LABEL, skinNote } from '../logic/cycle';
import { daysBetween, fmtDate, fmtLong, toDay } from '../logic/dates';
import { mergeCycle, parseWorkoutBackup } from '../data/workoutImport';
import { readWorkoutCycle } from '../data/workoutCycle';

export function CyclePage({ onBack }: { onBack: () => void }) {
  const { data, get, set, toast } = useStore();
  const today = toDay();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [addDate, setAddDate] = useState('');
  const periods = normalizePeriods(data.cycle.periods);
  const ends = data.cycle.periodEnds;
  const info = cycleOn(periods, today, ends);
  const last = periods[periods.length - 1];
  const openPeriod = last && !ends[last] && daysBetween(last, today) <= 10;

  // Bonus: if this browser can see the workout app's data (same origin, same storage), take its dates.
  useEffect(() => {
    readWorkoutCycle().then((r) => {
      if (r.status !== 'ok' || !r.data.periods.length) return;
      const { cycle, added } = mergeCycle(get().cycle, r.data);
      if (added) {
        set('cycle', cycle);
        toast(`נוספו ${added} תאריכים מאפליקציית האימונים ✓`);
      }
    });
  }, [get, set, toast]);

  const addStart = (d: string) => {
    if (!d || d > today) return;
    if (periods.includes(d)) return toast('התאריך הזה כבר ברשימה');
    set('cycle', { ...data.cycle, periods: normalizePeriods([...periods, d]) });
    toast('נוסף ✓');
  };

  const importText = (text: string) => {
    try {
      const { cycle, added } = mergeCycle(get().cycle, parseWorkoutBackup(text));
      set('cycle', cycle);
      toast(added ? `נוספו ${added} תאריכים ✓` : 'כל התאריכים כבר היו כאן');
      return true;
    } catch (e) {
      alert((e as Error).message);
      return false;
    }
  };

  return (
    <div className="page">
      <PageHeader title="מחזור 🌸" onBack={onBack} sub="לפני מחזור הרבה פעמים יש יותר פצעונים. האפליקציה מתחשבת בזה כשהיא בודקת אם מוצר עובד." />

      <section className="card">
        {info ? (
          <>
            <h2>{PHASE_LABEL[info.phase]}</h2>
            <p>{skinNote(info)}</p>
            <p className="muted small">
              אורך מחזור ממוצע: {info.length} ימים · המחזור הבא צפוי ב-{fmtDate(info.nextDate)}
            </p>
          </>
        ) : (
          <p className="muted">{periods.length ? 'התאריך האחרון ישן מדי כדי לחשב את השלב הנוכחי.' : 'עוד אין תאריכים. אפשר לסמן כאן, או לייבא מאפליקציית האימונים.'}</p>
        )}
        <div className="stack">
          {last !== today && (
            <button className="btn primary big" onClick={() => addStart(today)}>
              המחזור התחיל היום
            </button>
          )}
          {openPeriod && (
            <button
              className="btn"
              onClick={() => {
                set('cycle', { ...data.cycle, periodEnds: { ...ends, [last]: today } });
                toast('סומן ✓');
              }}
            >
              המחזור נגמר היום
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <h2>ייבוא מאפליקציית האימונים</h2>
        <p className="muted small">באפליקציית האימונים שומרים גיבוי (הגדרות ← גיבוי), ואז בוחרים כאן את הקובץ. התאריכים שכבר קיימים לא יוכפלו.</p>
        <div className="row-btns">
          <button className="btn" onClick={() => fileRef.current?.click()}>
            בחירת קובץ גיבוי
          </button>
          <button className="btn ghost" onClick={() => setPasteOpen(true)}>
            הדבקת טקסט
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) importText(await f.text());
          }}
        />
      </section>

      <section className="card">
        <h2>התחלות מחזור</h2>
        <div className="add-row">
          <input type="date" value={addDate} max={today} onChange={(e) => setAddDate(e.target.value)} aria-label="תאריך התחלה" />
          <button
            className="btn small"
            disabled={!addDate}
            onClick={() => {
              addStart(addDate);
              setAddDate('');
            }}
          >
            הוספה
          </button>
        </div>
        {periods.length > 1 && <p className="muted small">ממוצע: {averageCycleLength(periods)} ימים</p>}
        <ul className="edit-steps">
          {[...periods].reverse().map((p) => (
            <li key={p}>
              <span className="grow">
                {fmtLong(p)}
                {ends[p] && <span className="muted"> · עד {fmtDate(ends[p])}</span>}
              </span>
              <button
                className="icon-btn"
                aria-label="מחיקה"
                onClick={() => {
                  if (!confirm(`למחוק את ${fmtDate(p)}?`)) return;
                  const nextEnds = { ...ends };
                  delete nextEnds[p];
                  set('cycle', { periods: periods.filter((x) => x !== p), periodEnds: nextEnds });
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Sheet open={pasteOpen} onClose={() => setPasteOpen(false)} title="הדבקת גיבוי של אפליקציית האימונים">
        <textarea className="paste-box" dir="ltr" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="מדביקים כאן את הטקסט של הגיבוי" />
        <button
          className="btn primary"
          disabled={!pasted.trim()}
          onClick={() => {
            if (importText(pasted)) {
              setPasteOpen(false);
              setPasted('');
            }
          }}
        >
          ייבוא
        </button>
      </Sheet>
    </div>
  );
}
