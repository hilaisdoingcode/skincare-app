import { useMemo, useState } from 'react';
import type { DailyCheckin as Daily, SkinTag } from '../types';
import { useStore } from '../store';
import { Counter, Scale, Toggle } from '../components/inputs';
import { SCALES, TAG_LABEL } from '../logic/scales';
import { cycleOn, PHASE_LABEL } from '../logic/cycle';
import { addDays, fmtLong, toDay } from '../logic/dates';

type DailyScale = 'tone' | 'spots' | 'glow' | 'comedones' | 'sleep' | 'stress';
const DAILY_SCALES: DailyScale[] = ['tone', 'spots', 'glow', 'comedones'];
const FACTOR_SCALES: DailyScale[] = ['sleep', 'stress'];
const TAGS = Object.keys(TAG_LABEL) as SkinTag[];

/** A new check-in starts from the last one, so on a quiet day it is one tap. */
export function draftFor(date: string, daily: Record<string, Daily>): Daily {
  if (daily[date]) return daily[date];
  const last = Object.keys(daily)
    .filter((d) => d < date)
    .sort()
    .pop();
  const prev = last ? daily[last] : undefined;
  return {
    date,
    white: prev?.white ?? 0,
    red: prev?.red ?? 0,
    tone: prev?.tone ?? 3,
    spots: prev?.spots ?? 3,
    glow: prev?.glow ?? 3,
    comedones: prev?.comedones ?? 3,
    sleep: 3,
    stress: 3,
    sun: false,
    tags: [],
    savedAt: '',
  };
}

export function DailyCheckinForm({ onSaved }: { onSaved?: () => void }) {
  const { data, set, toast } = useStore();
  const today = toDay();
  const [date, setDate] = useState(today);
  const [d, setD] = useState<Daily>(() => draftFor(today, data.daily));
  const exists = !!data.daily[date];
  const fromPrev = !exists && Object.keys(data.daily).some((k) => k < date);
  const cycle = useMemo(() => cycleOn(data.cycle.periods, date, data.cycle.periodEnds), [data.cycle, date]);

  const pickDate = (v: string) => {
    if (!v || v > today) return;
    setDate(v);
    setD(draftFor(v, data.daily));
  };
  const up = (patch: Partial<Daily>) => setD((x) => ({ ...x, ...patch }));
  const toggleTag = (t: SkinTag) => up({ tags: d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t] });

  const save = () => {
    const entry: Daily = {
      ...d,
      date,
      note: d.note?.trim() || undefined,
      cycleDay: cycle?.day,
      cyclePhase: cycle?.phase,
      savedAt: new Date().toISOString(),
    };
    set('daily', { ...data.daily, [date]: entry });
    toast(exists ? 'הצ׳ק-אין עודכן ✓' : 'הצ׳ק-אין נשמר ✓');
    onSaved?.();
  };

  return (
    <div className="checkin">
      <div className="date-pick">
        <button className={`toggle-chip${date === today ? ' on' : ''}`} onClick={() => pickDate(today)}>
          היום
        </button>
        <button className={`toggle-chip${date === addDays(today, -1) ? ' on' : ''}`} onClick={() => pickDate(addDays(today, -1))}>
          אתמול
        </button>
        <input type="date" value={date} max={today} onChange={(e) => pickDate(e.target.value)} aria-label="תאריך אחר" />
      </div>
      <div className="muted small">
        {fmtLong(date)}
        {exists ? ' · כבר מילאת, אפשר לעדכן' : fromPrev ? ' · הערכים מהפעם הקודמת, משנים רק מה שהשתנה' : ''}
      </div>

      <section className="card">
        <h2>פצעונים</h2>
        <div className="counters">
          <Counter label="אדומים" tone="red" value={d.red} onStep={(n) => setD((x) => ({ ...x, red: Math.max(0, x.red + n) }))} />
          <Counter label="לבנים" tone="white" value={d.white} onStep={(n) => setD((x) => ({ ...x, white: Math.max(0, x.white + n) }))} />
        </div>
        <div className="total">סה״כ: {d.red + d.white}</div>
      </section>

      <section className="card scales">
        <h2>איך העור נראה</h2>
        {DAILY_SCALES.map((k) => (
          <Scale key={k} label={SCALES[k].label} labels={[...SCALES[k].labels]} value={d[k]} onChange={(v) => up({ [k]: v })} />
        ))}
      </section>

      <section className="card scales">
        <h2>גורמים</h2>
        {FACTOR_SCALES.map((k) => (
          <Scale key={k} label={SCALES[k].label} labels={[...SCALES[k].labels]} value={d[k]} onChange={(v) => up({ [k]: v })} />
        ))}
        <div className="chips-row">
          <Toggle label="☀️ הייתי הרבה בשמש" on={d.sun} onChange={(sun) => up({ sun })} />
        </div>
        <div className="cycle-line">
          🌸 {cycle ? `${PHASE_LABEL[cycle.phase]} · יום ${cycle.day}` : 'אין עדיין תאריכי מחזור (אפשר להוסיף ב"עוד" ← "מחזור")'}
        </div>
      </section>

      <section className="card">
        <h2>תגיות (לא חובה)</h2>
        <div className="chips-row">
          {TAGS.map((t) => (
            <Toggle key={t} label={TAG_LABEL[t]} on={d.tags.includes(t)} onChange={() => toggleTag(t)} />
          ))}
        </div>
        <input className="note-input" value={d.note ?? ''} onChange={(e) => up({ note: e.target.value })} placeholder="הערה קצרה (לא חובה)" />
      </section>

      <button className="btn primary big sticky-save" onClick={save}>
        {exists ? 'עדכון' : 'שמירה'}
      </button>
    </div>
  );
}
