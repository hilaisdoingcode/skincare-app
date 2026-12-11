import { useEffect, useMemo, useState } from 'react';
import type { Concern, Photo, SkinProfile } from '../types';
import { useStore } from '../store';
import { Disclaimer, Field, PageHeader } from '../components/ui';
import { ActiveInfo } from '../components/ActiveInfo';
import { useRestore } from '../components/Restore';
import { backupFile, backupText, shareFile } from '../data/backup';
import { getAllPhotos } from '../data/db';
import { CyclePage } from './CyclePage';
import { cycleOn, PHASE_LABEL } from '../logic/cycle';
import { ACTIVES, CONCERN_LABEL, DEKEL_URL } from '../logic/kb';
import { addDays, fmtDate, fmtSpan, toDay } from '../logic/dates';
import { baselineInfo, BASELINE_DAYS, daysSinceBackup } from '../logic/routine';
import { VERSION } from '../version';

export type MorePage = 'menu' | 'guide' | 'profile' | 'cycle' | 'ingredients' | 'backup' | 'baseline' | 'about';

export function More({ page, setPage }: { page: MorePage; setPage: (p: MorePage) => void }) {
  const back = () => setPage('menu');
  if (page === 'profile') return <ProfilePage onBack={back} />;
  if (page === 'cycle') return <CyclePage onBack={back} />;
  if (page === 'ingredients') return <IngredientsPage onBack={back} />;
  if (page === 'backup') return <BackupPage onBack={back} />;
  if (page === 'baseline') return <BaselinePage onBack={back} />;
  if (page === 'about') return <AboutPage onBack={back} />;
  if (page === 'guide') return <GuidePage onBack={back} />;
  return <Menu setPage={setPage} />;
}

function Menu({ setPage }: { setPage: (p: MorePage) => void }) {
  const { data } = useStore();
  const since = daysSinceBackup(data.meta.lastBackupAt);
  const b = baselineInfo(data.meta.baselineStart);
  const c = cycleOn(data.cycle.periods, toDay(), data.cycle.periodEnds);
  const rows: { page: MorePage; title: string; sub: string; icon: string }[] = [
    { page: 'guide', title: 'מדריך קצר', sub: 'איך משתמשים באפליקציה', icon: '📖' },
    { page: 'profile', title: 'פרופיל העור', sub: data.profile.skinType || 'סוג עור, מטרות ורגישויות', icon: '🧴' },
    { page: 'cycle', title: 'מחזור', sub: c ? `${PHASE_LABEL[c.phase]} · יום ${c.day}` : data.cycle.periods.length ? 'אין מחזור קרוב' : 'עוד אין תאריכים', icon: '🌸' },
    { page: 'ingredients', title: 'ספריית רכיבים', sub: `${ACTIVES.length} רכיבים פעילים ומשפחות`, icon: '🔬' },
    { page: 'backup', title: 'גיבוי ושחזור', sub: since == null ? 'עוד לא היה גיבוי' : `גיבוי אחרון: לפני ${fmtSpan(since)}`, icon: '☁️' },
    { page: 'baseline', title: 'תקופת הבסיס', sub: !b ? 'לא הוגדרה' : b.active ? `נשארו ${b.daysLeft} ימים` : 'הסתיימה', icon: '📏' },
    { page: 'about', title: 'אודות', sub: `גרסה ${VERSION}`, icon: 'ℹ️' },
  ];
  return (
    <div className="page">
      <PageHeader title="עוד" />
      <ul className="menu">
        {rows.map((r) => (
          <li key={r.page}>
            <button className="menu-row" onClick={() => setPage(r.page)}>
              <span className="menu-ico">{r.icon}</span>
              <span className="grow">
                <span className="menu-title">{r.title}</span>
                <span className="menu-sub">{r.sub}</span>
              </span>
              <span className="chev">‹</span>
            </button>
          </li>
        ))}
      </ul>
      <Disclaimer />
    </div>
  );
}

const ALL_CONCERNS = Object.keys(CONCERN_LABEL) as Concern[];

function ProfilePage({ onBack }: { onBack: () => void }) {
  const { data, set, toast } = useStore();
  const [p, setP] = useState<SkinProfile>(data.profile);
  const up = (patch: Partial<SkinProfile>) => setP({ ...p, ...patch });
  const moveGoal = (i: number, dir: -1 | 1) => {
    const g = [...p.goals];
    const j = i + dir;
    if (j < 0 || j >= g.length) return;
    [g[i], g[j]] = [g[j], g[i]];
    up({ goals: g });
  };
  return (
    <div className="page">
      <PageHeader title="פרופיל העור" onBack={onBack} sub="הפרופיל משמש לבדיקת מוצרים ולניתוח עם Claude." />
      <div className="form card">
        <div className="two">
          <Field label="מין">
            <input value={p.sex} onChange={(e) => up({ sex: e.target.value })} />
          </Field>
          <Field label="גיל">
            <input type="number" inputMode="numeric" value={p.age ?? ''} onChange={(e) => up({ age: e.target.value ? Number(e.target.value) : undefined })} />
          </Field>
        </div>
        <Field label="סוג עור">
          <input value={p.skinType} onChange={(e) => up({ skinType: e.target.value })} placeholder="למשל: מעורב, נוטה לאקנה" />
        </Field>
        <Field label="תיאור העור">
          <textarea rows={5} value={p.description} onChange={(e) => up({ description: e.target.value })} />
        </Field>
        <div className="field">
          <span className="field-label">מטרות, לפי סדר חשיבות</span>
          <ol className="edit-steps">
            {p.goals.map((g, i) => (
              <li key={g}>
                <span className="num">{i + 1}</span>
                <span className="grow">{CONCERN_LABEL[g]}</span>
                <button className="icon-btn" aria-label="למעלה" disabled={i === 0} onClick={() => moveGoal(i, -1)}>
                  ▲
                </button>
                <button className="icon-btn" aria-label="למטה" disabled={i === p.goals.length - 1} onClick={() => moveGoal(i, 1)}>
                  ▼
                </button>
                <button className="icon-btn" aria-label="הסרה" onClick={() => up({ goals: p.goals.filter((x) => x !== g) })}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
          <select value="" onChange={(e) => e.target.value && up({ goals: [...p.goals, e.target.value as Concern] })}>
            <option value="">+ הוספת מטרה…</option>
            {ALL_CONCERNS.filter((c) => !p.goals.includes(c)).map((c) => (
              <option key={c} value={c}>
                {CONCERN_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        <Field label="אלרגיות ורגישויות">
          <input value={p.allergies} onChange={(e) => up({ allergies: e.target.value })} />
        </Field>
        <Field label="הערות">
          <textarea rows={4} value={p.notes} onChange={(e) => up({ notes: e.target.value })} />
        </Field>
        <button
          className="btn primary"
          onClick={() => {
            set('profile', p);
            toast('הפרופיל נשמר ✓');
          }}
        >
          שמירה
        </button>
      </div>
    </div>
  );
}

function IngredientsPage({ onBack }: { onBack: () => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return ACTIVES;
    return ACTIVES.filter((a) => a.he.includes(s) || a.name.toLowerCase().includes(s) || a.aliases.some((x) => x.includes(s)));
  }, [q]);
  return (
    <div className="page">
      <PageHeader title="ספריית רכיבים" onBack={onBack} />
      <input className="search" type="search" placeholder="חיפוש בעברית או באנגלית" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="active-list lib">
        {list.map((a) => (
          <li key={a.id}>
            <button className="active-row" onClick={() => setOpen(open === a.id ? null : a.id)}>
              <span>
                <b>{a.he}</b> <span className="muted">{a.name}</span>
              </span>
              <span className="chips">
                {a.poreClogging && <span className="chip warn">⚠️</span>}
                <span className="chev">{open === a.id ? '−' : '+'}</span>
              </span>
            </button>
            {open === a.id && (
              <div className="active-open">
                <ActiveInfo id={a.id} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="empty">לא נמצא. אפשר לחפש במילון של דקל.</p>}
      <a className="dekel" href={DEKEL_URL} target="_blank" rel="noreferrer">
        המילון של דקל ↗
      </a>
      <Disclaimer />
    </div>
  );
}

function BackupPage({ onBack }: { onBack: () => void }) {
  const { data, get, set, toast } = useStore();
  const { pickFile, openPaste, hidden } = useRestore();
  const since = daysSinceBackup(data.meta.lastBackupAt);
  const markDone = () => set('meta', { ...get().meta, lastBackupAt: new Date().toISOString() });
  // Photos are read ahead of time: the share sheet only opens if nothing is awaited after the tap.
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  useEffect(() => {
    getAllPhotos().then(setPhotos, () => setPhotos([]));
  }, []);

  const save = async () => {
    if (!photos) return;
    const file = backupFile(get(), photos); // built before any await, so the tap still counts for the share sheet
    try {
      if (await shareFile(file)) {
        markDone();
        toast('הגיבוי נשמר ✓');
      }
    } catch (e) {
      alert(`לא הצלחתי לשתף את הקובץ (${(e as Error).message}). אפשר להשתמש ב"העתקה כטקסט".`);
    }
  };

  return (
    <div className="page">
      <PageHeader title="גיבוי ושחזור" onBack={onBack} />
      <section className="card">
        <p>
          כל הנתונים נשמרים רק באייפון שלך. <b>אם מוחקים את האייקון ממסך הבית, כל הנתונים נמחקים.</b> לכן כדאי לשמור גיבוי ב-iCloud Drive פעם בכמה שבועות.
        </p>
        <p className="muted">{since == null ? 'עוד לא היה גיבוי.' : `גיבוי אחרון: ${fmtDate(data.meta.lastBackupAt!)} (לפני ${fmtSpan(since)}).`}</p>
        <button className="btn primary big" onClick={save} disabled={!photos}>
          {photos ? 'שמירת גיבוי' : 'מכינה את הגיבוי…'}
        </button>
        {photos && photos.length > 0 && <p className="muted small">הגיבוי כולל {photos.length} תמונות.</p>}
        <p className="muted small">ייפתח חלון השיתוף. בוחרים "שמירה בקבצים" ← iCloud Drive ← "שמירה". אחרי השמירה כדאי לפתוח את הקובץ ולוודא שהוא לא ריק.</p>
        <details className="alt">
          <summary>לא עובד? העתקה כטקסט</summary>
          <p className="muted small">מעתיקים את הגיבוי ומדביקים אותו בפתק או במייל לעצמך.</p>
          <button
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(backupText(get(), photos ?? []));
                markDone();
                toast('הגיבוי הועתק ✓');
              } catch {
                alert('ההעתקה לא הצליחה.');
              }
            }}
          >
            העתקת הגיבוי
          </button>
        </details>
      </section>
      <section className="card">
        <h2>שחזור</h2>
        <p className="muted small">שחזור מחליף את כל מה שיש באפליקציה עכשיו בנתונים מהקובץ. מכאן אפשר גם לטעון את קובץ ההגדרות, או קובץ של שינויים מתוכננים (הוא רק מוסיף, ולא מחליף כלום).</p>
        <div className="row-btns">
          <button className="btn" onClick={pickFile}>
            בחירת קובץ
          </button>
          <button className="btn ghost" onClick={openPaste}>
            הדבקת טקסט
          </button>
        </div>
      </section>
      {hidden}
    </div>
  );
}

function BaselinePage({ onBack }: { onBack: () => void }) {
  const { data, set, toast } = useStore();
  const b = baselineInfo(data.meta.baselineStart);
  return (
    <div className="page">
      <PageHeader title="תקופת הבסיס" onBack={onBack} />
      <section className="card">
        <p>
          כל המוצרים הנוכחיים שלך התחילו לפני שהתחלת לתעד, ולכן אין נתוני "לפני" שאפשר להשוות אליהם. בשלושת השבועות הראשונים לא משנים את השגרה ורק ממלאים
          צ׳ק-אין. כך נוצר <b>בסיס יציב</b>, ואליו נשווה כל שינוי שיבוא אחר כך.
        </p>
        <p>מוצר ותיק אפשר לשפוט רק בשתי דרכים: לעומת הבסיס, או בניסוי שבו מפסיקים או מחליפים אותו ובודקים מה קרה.</p>
        {b ? (
          <p className="muted">
            התחילה ב-{fmtDate(b.start)}, ונגמרת ב-{fmtDate(addDays(b.start, BASELINE_DAYS))}. {b.active ? `נשארו ${b.daysLeft} ימים.` : 'התקופה הסתיימה.'}
          </p>
        ) : (
          <p className="muted">עוד לא הוגדרה.</p>
        )}
        <Field label="תאריך התחלה">
          <input
            type="date"
            value={data.meta.baselineStart ?? ''}
            max={toDay(new Date())}
            onChange={(e) => {
              set('meta', { ...data.meta, baselineStart: e.target.value || undefined });
              toast('נשמר ✓');
            }}
          />
        </Field>
      </section>
    </div>
  );
}

function AboutPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="page">
      <PageHeader title="אודות" onBack={onBack} />
      <section className="card">
        <p>
          <b>HilaGlows</b> · גרסה {VERSION}
        </p>
        <p>האפליקציה עובדת בלי אינטרנט, וכל הנתונים נשמרים רק באייפון שלך.</p>
        <p>
          מאגר הרכיבים נכתב לפי מידע דרמטולוגי כללי ומקובל. לקריאה מעמיקה על כל רכיב יש קישור למילון באתר של דקל.
        </p>
        <Disclaimer />
      </section>
    </div>
  );
}

const GUIDE: { title: string; steps: string[] }[] = [
  {
    title: 'כל יום (פחות מדקה)',
    steps: [
      'במסך "היום" מסמנים וי על כל צעד בשגרה, בבוקר ובערב. האפליקציה יודעת לבד איזו שגרה מתאימה לאיזה יום.',
      'ממלאים את הצ׳ק-אין היומי: כמה פצעונים, איך העור נראה, שינה ולחץ. לוקח פחות מ-30 שניות.',
      'אם מופיע באנר למעלה (תוקף, גיבוי, שינוי מתוכנן), לוחצים עליו כדי לטפל בו.',
    ],
  },
  {
    title: 'פעם בשבוע',
    steps: [
      'בלשונית "מעקב" ← "שבועי" ממלאים צ׳ק-אין שבועי ומצלמים תמונה באותו אור ובאותה זווית.',
      'ב"מגמות" רואים גרף לכל מדד, ובחלק "מה עובד?" רואים מה כל מוצר עושה.',
    ],
  },
  {
    title: 'מוצר חדש: סריקה',
    steps: [
      'במסך "היום" לוחצים "📷 סריקת מוצר" (בפינה למעלה). אותו כפתור יש גם בלשונית "מוצרים".',
      'בוחרים איך למצוא את רשימת הרכיבים: חיפוש לפי שם המוצר (גם ב-INCIDecoder), או צילום רשימת הרכיבים עצמה. אם המוצר לא נמצא, מצלמים את הרכיבים או מבקשים מ-Claude. Claude עובד גם בלי שם, מרשימת הרכיבים בלבד.',
      'מקבלים בדיקה מהירה: רכיבים פעילים, מה עלול לסתום נקבוביות, ואיפה המוצר יכול להיכנס לשגרה.',
      'לבדיקה מעמיקה: מעתיקים את ההוראות, מדביקים ב-Claude, ומדביקים את התשובה בחזרה באפליקציה.',
      'אפשר לשמור את המוצר לרשימת המשאלות ולרשום בו מחירים מחנויות שונות. האפליקציה תראה איפה הכי משתלם.',
    ],
  },
  {
    title: 'שינויים וניסויים',
    steps: [
      'בלשונית "שגרה" ← "שינויים מתוכננים" יש תור של שינויים. משנים רק דבר אחד בכל פעם, כדי לדעת מה באמת עזר.',
      'כשאפשר להתחיל את השינוי הבא, מסך "היום" מזכיר. האפליקציה מחליפה את המוצר בשגרה בשבילך.',
      'בסוף השינוי רואים את התוצאות, ובוחרים להשאיר אותו או לחזור למה שהיה.',
    ],
  },
  {
    title: 'גיבוי (חשוב!)',
    steps: [
      'הנתונים נשמרים רק באייפון. פעם בחודש: "עוד" ← "גיבוי ושחזור" ← "שמירת גיבוי", ושומרים ב-iCloud Drive.',
      'אם מחליפים טלפון או שמשהו נמחק: "בחירת קובץ" באותו מסך ובוחרים את הגיבוי האחרון.',
    ],
  },
  {
    title: 'לבקש שינויים באפליקציה',
    steps: [
      'במחשב פותחים את Claude, בלשונית Code, בתיקייה skincare-app.',
      'כותבים במילים פשוטות מה רוצים לשנות או להוסיף, ומבקשים לפרסם.',
      'אחרי הפרסום סוגרים את האפליקציה באייפון לגמרי ופותחים שוב, כדי שתתעדכן.',
      'כדאי לשמור גיבוי לפני שינוי גדול.',
    ],
  },
];

function GuidePage({ onBack }: { onBack: () => void }) {
  return (
    <div className="page">
      <PageHeader title="מדריך קצר" onBack={onBack} />
      <div className="guide">
        {GUIDE.map((g, i) => (
          <details key={g.title} className="card guide-part" open={i === 0 || undefined}>
            <summary>{g.title}</summary>
            <ol>
              {g.steps.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </div>
  );
}
