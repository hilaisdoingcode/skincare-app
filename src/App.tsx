import { useEffect, useState } from 'react';
import { readWorkoutCycle, type WorkoutCycleResult } from './data/workoutCycle';
import { VERSION } from './version';

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return 'לילה טוב';
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  if (h < 21) return 'ערב טוב';
  return 'לילה טוב';
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function askPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

const fmt = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
};

type CheckState = 'ok' | 'warn' | 'wait';

function Check({ state, title, detail }: { state: CheckState; title: string; detail: string }) {
  return (
    <li className={`check check-${state}`}>
      <span className="check-dot" aria-hidden>{state === 'ok' ? '✓' : state === 'warn' ? '!' : '…'}</span>
      <div>
        <div className="check-title">{title}</div>
        <div className="check-detail">{detail}</div>
      </div>
    </li>
  );
}

export default function App() {
  const standalone = isStandalone();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [cycle, setCycle] = useState<WorkoutCycleResult | null>(null);

  useEffect(() => {
    askPersistence().then(setPersisted);
    readWorkoutCycle().then(setCycle);
  }, []);

  let cycleCheck: { state: CheckState; detail: string };
  if (!cycle) cycleCheck = { state: 'wait', detail: 'בודקת…' };
  else if (cycle.status === 'ok') {
    const p = [...cycle.data.periods].sort();
    cycleCheck = p.length
      ? { state: 'ok', detail: `מצאתי ${p.length} תאריכי מחזור. האחרון: ${fmt(p[p.length - 1])}` }
      : { state: 'warn', detail: 'אפליקציית האימונים נמצאה, אבל אין בה עדיין תאריכי מחזור.' };
  } else if (cycle.status === 'no-app')
    cycleCheck = { state: 'warn', detail: 'לא רואה את הנתונים של אפליקציית האימונים מכאן.' };
  else cycleCheck = { state: 'warn', detail: `משהו השתבש בקריאה (${cycle.message}).` };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">HilaGlows</div>
        <h1>{greeting()} ✨</h1>
        <p className="lead">האפליקציה עובדת! זה שלב 1: רק מוודאות שהכול מותקן כמו שצריך.</p>
      </header>

      <section className="card">
        <h2>בדיקות התקנה</h2>
        <ul className="checks">
          <Check
            state={standalone ? 'ok' : 'warn'}
            title="פתוחה כאפליקציה"
            detail={standalone ? 'נפתחה ממסך הבית, בלי שורת הכתובת של ספארי.' : 'כרגע זה בספארי. צריך "הוספה למסך הבית" ולפתוח משם.'}
          />
          <Check
            state={persisted == null ? 'wait' : persisted ? 'ok' : 'warn'}
            title="שמירה קבועה של הנתונים"
            detail={persisted == null ? 'בודקת…' : persisted ? 'הטלפון הסכים לשמור את הנתונים לצמיתות.' : 'הטלפון לא אישר שמירה קבועה. זה בסדר, הגיבויים ישמרו עלינו.'}
          />
          <Check state={cycleCheck.state} title="תאריכי מחזור מאפליקציית האימונים" detail={cycleCheck.detail} />
        </ul>
      </section>

      <footer className="foot">
        <p>המידע באפליקציה אינו ייעוץ רפואי. לבעיות עור מתמשכות כדאי לפנות לרופא/ת עור.</p>
        <p className="ver">גרסה {VERSION}</p>
      </footer>
    </div>
  );
}
