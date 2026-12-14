import { useMemo, useState } from 'react';
import type { DayTemplate, Product, Slot } from '../types';
import { useStore } from '../store';
import { PageHeader, Sheet } from '../components/ui';
import { IssueList } from '../components/Issues';
import { checkRoutine, checkSession } from '../logic/conflicts';
import { DAY_NAMES, toDay, weekday } from '../logic/dates';
import { baselineInfo, insertInOrder, productIcon } from '../logic/routine';
import { Plans, plansSummary, weekText } from './Plans';

const names = (ids: string[], byId: Record<string, Product>) => ids.map((id) => byId[id]?.short || byId[id]?.name || '?');

export function Routine({ page, setPage }: { page: 'week' | 'plans'; setPage: (p: 'week' | 'plans') => void }) {
  const { data, set, setRoutine, saveProduct, toast } = useStore();
  const [editDay, setEditDay] = useState<number | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const today = toDay();
  const todayIdx = weekday(today);

  const byId = useMemo(() => Object.fromEntries(data.products.map((p) => [p.id, p])), [data.products]);
  const issues = useMemo(() => checkRoutine(data.routine, data.products), [data.routine, data.products]);
  const inRoutine = [...new Set(data.routine.days.flatMap((d) => [...d.am, ...d.pm]))].map((id) => byId[id]).filter(Boolean);
  const unknown = inRoutine.filter((p) => !p.inci);

  /** During the baseline period, ask before changing the routine (once a day). */
  const guard = (): boolean => {
    const b = baselineInfo(data.meta.baselineStart, today);
    if (!b?.active || data.meta.baselineWarnedOn === today) return true;
    const ok = confirm(
      `אנחנו בתקופת הבסיס (נשארו ${b.daysLeft} ימים). בתקופה הזו כדאי לא לשנות את השגרה, כדי שיהיה למה להשוות אחר כך.\n\nלשנות בכל זאת?`,
    );
    if (ok) set('meta', { ...data.meta, baselineWarnedOn: today });
    return ok;
  };

  const plans = useMemo(() => plansSummary(data, today), [data, today]);
  if (page === 'plans') return <Plans onBack={() => setPage('week')} />;

  return (
    <div className="page">
      <PageHeader title="השגרה השבועית" sub="לחיצה על יום פותחת אותו לעריכה" />

      <button className="card plans-card" onClick={() => setPage('plans')}>
        <span className="plans-ico">🧪</span>
        <span>
          <b>שינויים מתוכננים</b>
          <span className="muted small">
            {plans.running[0]
              ? `עכשיו: ${plans.running[0].c.title} · ${weekText(plans.running[0].c, plans.running[0].ev)}`
              : plans.next
                ? `הבא: ${plans.next.c.title}${plans.next.ready ? ' · אפשר להתחיל' : ` · ${plans.next.reason}`}`
                : 'אין כרגע שינויים בתור'}
          </span>
        </span>
        <span className="chev">‹</span>
      </button>

      <section className="card">
        <h2>בדיקת שילובים</h2>
        <IssueList issues={issues} empty="לא נמצאו שילובים בעייתיים בשגרה." />
        {unknown.length > 0 && (
          <p className="muted small">
            הבדיקה מתבססת על מה שידוע כרגע. ל-{unknown.length} מוצרים בשגרה עוד אין רשימת רכיבים מלאה, אז חלק מהרכיבים לפי שם המוצר בלבד.
          </p>
        )}
      </section>

      <ul className="days">
        {data.routine.days.map((day, i) => (
          <li key={i}>
            <button className={`card day-card${i === todayIdx ? ' is-today' : ''}`} onClick={() => guard() && setEditDay(i)}>
              <div className="day-top">
                <b>
                  {DAY_NAMES[i]}
                  {i === todayIdx && <span className="today-dot">היום</span>}
                </b>
                {day.theme && <span className="theme-chip">{day.theme}</span>}
              </div>
              <div className="day-line">
                <span className="slot-ico">☀️</span>
                <span className="step-chips">{day.am.length ? names(day.am, byId).map((n, k) => <span key={k} className="step-chip" dir="auto">{n}</span>) : <i className="muted">ריק</i>}</span>
              </div>
              <div className="day-line">
                <span className="slot-ico">🌙</span>
                <span className="step-chips">{day.pm.length ? names(day.pm, byId).map((n, k) => <span key={k} className="step-chip" dir="auto">{n}</span>) : <i className="muted">ריק</i>}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      <button className="btn" onClick={() => guard() && setSwapOpen(true)}>
        החלפת מוצר בכל השבוע
      </button>

      {editDay != null && (
        <DayEditor
          dayIndex={editDay}
          onClose={() => setEditDay(null)}
          onSave={(t) => {
            setRoutine({ days: data.routine.days.map((d, j) => (j === editDay ? t : d)) });
            toast('השגרה עודכנה ✓');
            setEditDay(null);
          }}
        />
      )}
      {swapOpen && (
        <SwapSheet
          onClose={() => setSwapOpen(false)}
          onSwap={(from, to, updateDates) => {
            setRoutine({
              days: data.routine.days.map((d) => ({ ...d, am: d.am.map((x) => (x === from ? to : x)), pm: d.pm.map((x) => (x === from ? to : x)) })),
            });
            if (updateDates) {
              saveProduct({ ...byId[from], status: 'paused', stopDate: today });
              saveProduct({ ...byId[to], status: 'active', startDate: today, stopDate: undefined });
            }
            toast('המוצר הוחלף בכל השבוע ✓');
            setSwapOpen(false);
          }}
        />
      )}
    </div>
  );
}

function DayEditor({ dayIndex, onClose, onSave }: { dayIndex: number; onClose: () => void; onSave: (t: DayTemplate) => void }) {
  const { data } = useStore();
  const [draft, setDraft] = useState<DayTemplate>(data.routine.days[dayIndex]);
  const byId = Object.fromEntries(data.products.map((p) => [p.id, p]));
  const candidates = data.products.filter((p) => p.status === 'active');

  const move = (slot: Slot, i: number, dir: -1 | 1) => {
    const list = [...draft[slot]];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setDraft({ ...draft, [slot]: list });
  };

  const issues = (['am', 'pm'] as Slot[]).flatMap((slot) =>
    checkSession(draft[slot].map((id) => byId[id]).filter(Boolean), slot).map((i) => ({ ...i, where: [{ day: dayIndex, slot }] })),
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title={`יום ${DAY_NAMES[dayIndex]}`}
      footer={
        <div className="row-btns">
          <button className="btn primary" onClick={() => onSave({ ...draft, theme: draft.theme?.trim() || undefined })}>
            שמירה
          </button>
          <button className="btn ghost" onClick={onClose}>
            ביטול
          </button>
        </div>
      }
    >
      <label className="field">
        <span className="field-label">נושא היום (לא חובה)</span>
        <input value={draft.theme ?? ''} onChange={(e) => setDraft({ ...draft, theme: e.target.value })} placeholder="למשל: לילה של רטינול" />
      </label>
      {(['am', 'pm'] as Slot[]).map((slot) => (
        <div key={slot} className="slot-edit">
          <h3>{slot === 'am' ? '☀️ בוקר' : '🌙 ערב'}</h3>
          <ol className="edit-steps">
            {draft[slot].map((id, i) => (
              <li key={id + i}>
                <span className="num">{i + 1}</span>
                <span className="grow">
                  {byId[id] ? `${productIcon(byId[id])} ${byId[id].name}` : 'מוצר שנמחק'}
                </span>
                <button className="icon-btn" aria-label="למעלה" disabled={i === 0} onClick={() => move(slot, i, -1)}>
                  ▲
                </button>
                <button className="icon-btn" aria-label="למטה" disabled={i === draft[slot].length - 1} onClick={() => move(slot, i, 1)}>
                  ▼
                </button>
                <button className="icon-btn" aria-label="הסרה" onClick={() => setDraft({ ...draft, [slot]: draft[slot].filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
          <select value="" onChange={(e) => e.target.value && setDraft({ ...draft, [slot]: insertInOrder(draft[slot], byId[e.target.value], byId) })}>
            <option value="">+ הוספת מוצר…</option>
            {candidates
              .filter((p) => !draft[slot].includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
      ))}
      <h3>בדיקת שילובים ליום הזה</h3>
      <IssueList issues={issues} empty="אין שילובים בעייתיים ביום הזה." />
    </Sheet>
  );
}

function SwapSheet({ onClose, onSwap }: { onClose: () => void; onSwap: (from: string, to: string, updateDates: boolean) => void }) {
  const { data } = useStore();
  const used = [...new Set(data.routine.days.flatMap((d) => [...d.am, ...d.pm]))];
  const byId = Object.fromEntries(data.products.map((p) => [p.id, p]));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dates, setDates] = useState(true);
  const targets = data.products.filter((p) => p.id !== from && p.status !== 'finished');

  // What the swap would mean for conflicts.
  const preview = useMemo(() => {
    if (!from || !to) return [];
    const days = data.routine.days.map((d) => ({ ...d, am: d.am.map((x) => (x === from ? to : x)), pm: d.pm.map((x) => (x === from ? to : x)) }));
    return checkRoutine({ days }, data.products).filter((i) => i.level !== 'info');
  }, [from, to, data.routine, data.products]);

  return (
    <Sheet
      open
      onClose={onClose}
      title="החלפת מוצר בכל השבוע"
      footer={
        <button className="btn primary" disabled={!from || !to} onClick={() => onSwap(from, to, dates)}>
          החלפה
        </button>
      }
    >
      <label className="field">
        <span className="field-label">מוצר שיוצא</span>
        <select value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">בחירה…</option>
          {used.map((id) => (
            <option key={id} value={id}>
              {byId[id]?.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">מוצר שנכנס במקומו</span>
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">בחירה…</option>
          {targets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="check-inline">
        <input type="checkbox" checked={dates} onChange={(e) => setDates(e.target.checked)} />
        לעדכן תאריכים: הישן "הופסק היום", החדש "התחיל היום"
      </label>
      {from && to && <IssueList issues={preview} empty="ההחלפה לא יוצרת שילובים בעייתיים." />}
    </Sheet>
  );
}
