import { useStore } from '../store';
import { useRestore } from '../components/Restore';
import { Disclaimer } from '../components/ui';

export function Welcome() {
  const { get, set } = useStore();
  const { pickFile, openPaste, hidden } = useRestore();

  return (
    <div className="page welcome">
      <div className="welcome-logo" aria-hidden>
        <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" />
      </div>
      <h1>ברוכה הבאה ל-HilaGlows ✨</h1>
      <p className="lead">כדי להתחיל, טוענים את קובץ ההגדרות הפרטי שלך (עם הפרופיל, המוצרים והשגרה), או קובץ גיבוי.</p>
      <div className="stack">
        <button className="btn primary big" onClick={pickFile}>
          בחירת קובץ הגדרות או גיבוי
        </button>
        <button className="btn" onClick={openPaste}>
          הדבקת טקסט במקום קובץ
        </button>
        <button
          className="link-btn"
          onClick={() => {
            if (confirm('להתחיל בלי מוצרים? אפשר להוסיף הכול ידנית, או לטעון קובץ אחר כך מ"עוד" ← "גיבוי ושחזור".'))
              set('meta', { ...get().meta, setupDone: true });
          }}
        >
          התחלה ריקה
        </button>
      </div>
      <Disclaimer />
      {hidden}
    </div>
  );
}
