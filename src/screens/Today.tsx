import { useMemo, useState } from 'react';
import { plansSummary, weekText } from './Plans';
import type { Product, Slot } from '../types';
import { useStore } from '../store';
import { Disclaimer, Segmented, Sheet } from '../components/ui';
import { IssueList } from '../components/Issues';
import { checkSession } from '../logic/conflicts';
import { dayBefore, DAY_STARTS_MIN, daysBetween, fmtLong, minutesOf, fmtSpan, slotNow, toDay, weekday } from '../logic/dates';
import { cycleOn, PHASE_LABEL, skinNote } from '../logic/cycle';
import { weeklyStatus } from './WeeklyCheckin';
import { expiring, expiryText } from '../logic/expiry';
import { Scan } from './Scan';
import type { CheckinPage } from './CheckIn';
import { baselineInfo, CATEGORY_LABEL, missedSessions, productIcon, daysSinceBackup, insertInOrder, sessionFor, sessionKey, tipFor } from '../logic/routine';

/** From this hour, an unfilled daily check-in pops up once when the app opens. */
const CHECKIN_NUDGE_HOUR = 20;
const NUDGE_KEY = 'hilaglows.checkinNudged';

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'בוקר טוב';
  if (h >= 12 && h < 17) return 'צהריים טובים';
  if (h >= 17 && h < 22) return 'ערב טוב';
  return 'לילה טוב';
}

export function Today({
  goBackup,
  goCheckin,
  goPlans,
  goProduct,
}: {
  goBackup: () => void;
  goCheckin: (p: CheckinPage) => void;
  goPlans: () => void;
  goProduct: (id: string) => void;
}) {
  const { data, get, set, toggleStep, setOverride } = useStore();
  const today = toDay();
  const [slot, setSlot] = useState<Slot>(slotNow());
  const [editOpen, setEditOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // Look back at yesterday's routine, to tick (or untick) it after the fact.
  const [onYesterday, setOnYesterday] = useState(false);
  const day = onYesterday ? dayBefore(today) : today;

  const byId = useMemo(() => Object.fromEntries(data.products.map((p) => [p.id, p])), [data.products]);
  const session = sessionFor(data, day, slot);
  const key = sessionKey(day, slot);
  const done = data.logs[key]?.done ?? [];
  const steps = session.steps.map((id) => byId[id]).filter((p): p is Product => !!p);
  const doneCount = steps.filter((p) => done.includes(p.id)).length;
  const allDone = steps.length > 0 && doneCount === steps.length;
  const issues = session.changed ? checkSession(steps, slot).filter((i) => i.level !== 'info').map((i) => ({ ...i, where: [] })) : [];

  const baseline = baselineInfo(data.meta.baselineStart, today);
  const sinceBackup = daysSinceBackup(data.meta.lastBackupAt, today);
  const installedDays = Math.floor((Date.now() - new Date(data.meta.installedAt).getTime()) / 86400000);
  const needBackup = sinceBackup == null ? installedDays >= 1 : sinceBackup >= 30;
  const cycle = cycleOn(data.cycle.periods, today, data.cycle.periodEnds);
  const daily = data.daily[today];

  // Yesterday's routine not finished: a red alert until it's ticked or confirmed.
  const yesterday = dayBefore(today);
  const installedDay = toDay(new Date(data.meta.installedAt));
  const missed = daysBetween(installedDay, yesterday) >= 1 && data.meta.missedOkFor !== yesterday ? missedSessions(data, yesterday) : [];

  // In the evening, a one-time nudge to fill the daily check-in.
  const [nudge, setNudge] = useState(() => !daily && (new Date().getHours() >= CHECKIN_NUDGE_HOUR || minutesOf(new Date()) < DAY_STARTS_MIN) && localStorage.getItem(NUDGE_KEY) !== today);
  const closeNudge = () => {
    localStorage.setItem(NUDGE_KEY, today);
    setNudge(false);
  };
  const weekly = weeklyStatus(data.weekly, today);
  const plans = useMemo(() => plansSummary(data, today), [data, today]);
  const expiringNow = useMemo(() => expiring(data.products, today), [data.products, today]);

  return (
    <div className="page">
      <header className="today-head">
        <div className="today-top">
          <span className="muted">{fmtLong(today)}</span>
          <button className="btn small scan-quick" onClick={() => setScanOpen(true)}>
            📷 סריקת מוצר
          </button>
        </div>
        <h1>{greeting()} ✨</h1>
        {cycle && (
          <div className={`cycle-chip${cycle.phase === 'pre' || cycle.phase === 'late' ? ' strong' : ''}`}>
            🌸 {PHASE_LABEL[cycle.phase]} · יום {cycle.day}
          </div>
        )}
        {cycle?.phase === 'pre' && <p className="muted small cycle-note">{skinNote(cycle)}</p>}
      </header>

      {missed.length > 0 && !onYesterday && (
        <div className="banner missed" role="alert">
          <b>
            ⚠️ {missed.map((m) => `שגרת ה${m.slot === 'am' ? 'בוקר' : 'ערב'} (${m.done}/${m.total})`).join(' ו')} של אתמול לא הושלמ{missed.length > 1 ? 'ו' : 'ה'}
          </b>
          <span>אם עשית ולא סימנת, אפשר לעדכן עכשיו. אם באמת לא עשית, לוחצים אישור.</span>
          <div className="row-btns">
            <button
              className="btn small"
              onClick={() => {
                setSlot(missed[0].slot);
                setOnYesterday(true);
              }}
            >
              עדכון
            </button>
            <button className="btn small ghost" onClick={() => set('meta', { ...get().meta, missedOkFor: yesterday })}>
              אישור, לא עשיתי
            </button>
          </div>
        </div>
      )}
      {baseline?.active && (
        <div className="banner baseline">
          <b>תקופת בסיס · {baseline.daysLeft === 1 ? 'נשאר יום אחד' : `נשארו ${baseline.daysLeft} ימים`}</b>
          <span>בשלושת השבועות הראשונים לא משנים את השגרה, רק מתעדים. ככה יהיה למה להשוות כל שינוי אחר כך.</span>
        </div>
      )}
      {plans.running.map(({ c, ev }) => (
        <button key={c.id} className="banner plan" onClick={goPlans}>
          <b>
            {c.experiment ? '🧪 ' : ''}
            {c.title} · {weekText(c, ev)}
          </b>
          <span>{ev.ready ? 'עבר מספיק זמן. אפשר לראות את התוצאות ולסכם ←' : 'משנים רק את זה, וכל השאר נשאר אותו דבר.'}</span>
        </button>
      ))}
      {!baseline?.active && plans.next?.ready && (
        <button className="banner plan" onClick={goPlans}>
          <b>אפשר להתחיל: {plans.next.c.title}</b>
          <span>השינוי הבא בתור מחכה לך ←</span>
        </button>
      )}
      {expiringNow.map(({ p, e }) => (
        <button key={p.id} className={`banner ${e.level === 'expired' ? 'expired' : 'backup'}`} onClick={() => goProduct(p.id)}>
          <b>
            ⏰ {p.short ?? p.name}: {expiryText(e)}
          </b>
          <span>{e.level === 'expired' ? 'כדאי להחליף אותו בחדש. לחיצה כאן ←' : 'כדאי לתכנן לקנות חדש. לחיצה כאן ←'}</span>
        </button>
      ))}
      {needBackup && (
        <button className="banner backup" onClick={goBackup}>
          <b>{sinceBackup == null ? 'עוד לא היה גיבוי' : `הגיבוי האחרון היה לפני ${fmtSpan(sinceBackup)}`}</b>
          <span>כדאי לשמור גיבוי ב-iCloud Drive, כדי שהנתונים לא ילכו לאיבוד. לחיצה כאן ←</span>
        </button>
      )}

      {nudge && (
        <Sheet open onClose={closeNudge} title="🌙 צ׳ק-אין יומי">
          <p>עוד לא מילאת את הצ׳ק-אין של היום. זה לוקח פחות מ-30 שניות.</p>
          <div className="row-btns">
            <button
              className="btn primary"
              onClick={() => {
                closeNudge();
                goCheckin('daily');
              }}
            >
              למלא עכשיו
            </button>
            <button className="btn ghost" onClick={closeNudge}>
              אחר כך
            </button>
          </div>
        </Sheet>
      )}
      {daily ? (
        <button className="checkin-done" onClick={() => goCheckin('daily')}>
          ✓ הצ׳ק-אין היומי מולא · {daily.red + daily.white} פצעונים
        </button>
      ) : (
        <button className="card checkin-cta" onClick={() => goCheckin('daily')}>
          <span>
            <b>צ׳ק-אין יומי</b>
            <span className="muted small">פחות מ-30 שניות</span>
          </span>
          <span className="cta-arrow">←</span>
        </button>
      )}
      {weekly.due && (
        <button className="card checkin-cta weekly" onClick={() => goCheckin('weekly')}>
          <span>
            <b>📷 הגיע הזמן לצ׳ק-אין שבועי</b>
            <span className="muted small">{weekly.last ? `עברו ${weekly.daysSince} ימים מהקודם` : 'תמונה ראשונה, כדי שיהיה למה להשוות'}</span>
          </span>
          <span className="cta-arrow">←</span>
        </button>
      )}

      {onYesterday ? (
        <div className="yesterday-bar">
          <span>
            <b>אתמול · {fmtLong(day)}</b>
            <span>אפשר לסמן או להוריד וי בדיעבד</span>
          </span>
          <button className="btn small" onClick={() => setOnYesterday(false)}>
            חזרה להיום
          </button>
        </div>
      ) : (
        <button className="link-btn yesterday-link" onClick={() => setOnYesterday(true)}>
          → לשגרה של אתמול
        </button>
      )}

      <Segmented<Slot>
        value={slot}
        onChange={setSlot}
        options={[
          { value: 'am', label: '☀️ בוקר' },
          { value: 'pm', label: '🌙 ערב' },
        ]}
      />

      <section className={`card session${onYesterday ? ' past' : ''}`}>
        <div className="session-head">
          <div>
            <h2>
              {slot === 'am' ? 'שגרת בוקר' : 'שגרת ערב'}
              {onYesterday ? ' של אתמול' : ''}
            </h2>
            {session.theme && <div className="theme-chip">{session.theme}</div>}
          </div>
          {!session.skipped && steps.length > 0 && (
            <div className="progress-num">
              {doneCount}/{steps.length}
            </div>
          )}
        </div>
        {!session.skipped && steps.length > 0 && (
          <div className="progress">
            <div style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
        )}

        {session.skipped ? (
          <div className="skipped">
            <p>דילגת על השגרה הזו {onYesterday ? 'אתמול' : 'היום'}.</p>
            <button className="btn small" onClick={() => setOverride(key, null)}>
              ביטול הדילוג
            </button>
          </div>
        ) : steps.length === 0 ? (
          <p className="empty">אין צעדים בשגרה הזו. אפשר להוסיף אותם במסך "שגרה".</p>
        ) : (
          <ol className="steps">
            {steps.map((p, i) => {
              const on = done.includes(p.id);
              const tip = tipFor(p);
              return (
                <li key={p.id + i}>
                  <button className={`step${on ? ' on' : ''}`} onClick={() => toggleStep(key, p.id)} aria-pressed={on}>
                    <span className="step-check">{on ? '✓' : i + 1}</span>
                    <span className="prod-ico" aria-hidden>
                      {productIcon(p)}
                    </span>
                    <span className="step-body">
                      <span className="step-name">{p.name}</span>
                      <span className="step-meta">
                        {CATEGORY_LABEL[p.category]}
                        {p.brand ? ` · ${p.brand}` : ''}
                      </span>
                      {tip && !on && <span className="step-tip">{tip}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {allDone && <p className="all-done">✨ השגרה הושלמה. כל הכבוד!</p>}
        {session.changed && !session.skipped && <p className="muted small">{onYesterday ? 'אתמול' : 'היום'} היה שינוי חד-פעמי בשגרה הזו.</p>}
        <IssueList issues={issues} showWhere={false} />
        {!onYesterday && (
          <button className="link-btn" onClick={() => setEditOpen(true)}>
            שינוי להיום בלבד
          </button>
        )}
      </section>

      <Disclaimer />
      {editOpen && <TodayEdit date={today} slot={slot} onClose={() => setEditOpen(false)} />}
      {scanOpen && <Scan onClose={() => setScanOpen(false)} onSaved={goProduct} />}
    </div>
  );
}

/** One-off change for today's session: remove/add steps or skip, without touching the template. */
function TodayEdit({ date, slot, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const { data, setOverride, toast } = useStore();
  const byId = Object.fromEntries(data.products.map((p) => [p.id, p]));
  const key = sessionKey(date, slot);
  const session = sessionFor(data, date, slot);
  const template = data.routine.days[weekday(date)][slot];
  const [steps, setSteps] = useState<string[]>(session.steps);
  const [note, setNote] = useState(data.overrides[key]?.note ?? '');

  const products = steps.map((id) => byId[id]).filter((p): p is Product => !!p);
  const issues = checkSession(products, slot).map((i) => ({ ...i, where: [] }));
  const candidates = data.products.filter((p) => p.status === 'active' && !steps.includes(p.id));

  const save = () => {
    const same = steps.length === template.length && steps.every((s, i) => s === template[i]);
    setOverride(key, same && !note ? null : { steps: same ? undefined : steps, note: note || undefined });
    toast('השינוי נשמר להיום ✓');
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={`שינוי ל${slot === 'am' ? 'בוקר' : 'ערב'} של היום`}
      footer={
        <div className="row-btns">
          <button className="btn primary" onClick={save}>
            שמירה
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              setOverride(key, { skipped: true, note: note || undefined });
              toast('סומן כדילוג');
              onClose();
            }}
          >
            דילוג על כל השגרה
          </button>
        </div>
      }
    >
      <p className="muted small">השינוי הוא רק להיום. השגרה השבועית נשארת כמו שהיא.</p>
      <ul className="edit-steps">
        {products.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span>
            <button className="icon-btn" aria-label={`הסרת ${p.name}`} onClick={() => setSteps(steps.filter((s) => s !== p.id))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      {candidates.length > 0 && (
        <select value="" onChange={(e) => e.target.value && setSteps(insertInOrder(steps, byId[e.target.value], byId))}>
          <option value="">+ הוספת מוצר להיום…</option>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      <IssueList issues={issues} showWhere={false} />
      <label className="field">
        <span className="field-label">הערה (לא חובה)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: העור מגורה, דילגתי על הרטינול" />
      </label>
      {session.changed && (
        <button
          className="link-btn"
          onClick={() => {
            setOverride(key, null);
            toast('חזרה לשגרה הרגילה');
            onClose();
          }}
        >
          חזרה לשגרה הרגילה
        </button>
      )}
    </Sheet>
  );
}
