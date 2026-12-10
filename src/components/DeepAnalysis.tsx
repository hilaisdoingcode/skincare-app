import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { Field, Sheet } from './ui';
import { GrowText } from './GrowText';
import { buildAnalysisPrompt, parseClaudeAnalysis, type ClaudeAnalysis, type ProductVerdict } from '../logic/analysis';
import { CLAUDE_URL, ParseError } from '../logic/claude';
import { REC_LABEL } from '../logic/evaluate';
import { newId } from '../logic/routine';

const KEY = 'hilaglows.analysis';
const VERDICT: Record<ProductVerdict, [string, string]> = {
  working: ['עובד', 'ok'],
  unclear: ['לא ברור עדיין', 'plain'],
  'not-working': ['לא עובד', 'warn'],
  irritating: ['מגרה', 'bad'],
};

/** Copy-paste handoff for a deep look at all the data. The answer is kept, so leaving the app is fine. */
export function DeepAnalysis({ onClose }: { onClose: () => void }) {
  const { data, get, set, toast } = useStore();
  const [answer, setAnswer] = useState(() => localStorage.getItem(KEY) ?? '');
  const [promptShown, setPromptShown] = useState('');
  useEffect(() => localStorage.setItem(KEY, answer), [answer]);
  const days = Object.keys(data.daily).length;

  const parsed = useMemo((): { r?: ClaudeAnalysis; error?: string } => {
    if (!answer.trim()) return {};
    try {
      return { r: parseClaudeAnalysis(answer) };
    } catch (e) {
      return { error: e instanceof ParseError ? e.message : 'משהו השתבש בקריאת התשובה.' };
    }
  }, [answer]);

  const copy = async () => {
    const text = buildAnalysisPrompt(data);
    try {
      await navigator.clipboard.writeText(text);
      toast('הסיכום וההוראות הועתקו ✓');
      setPromptShown('');
    } catch {
      setPromptShown(text);
    }
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setAnswer(t);
      else alert('אין כרגע טקסט מועתק. מעתיקים את התשובה ב-Claude ולוחצים שוב.');
    } catch {
      alert('לא הצלחתי להדביק אוטומטית. אפשר ללחוץ לחיצה ארוכה בתיבה ולבחור "הדבק".');
    }
  };

  const toQueue = (title: string, details: string, weeks?: number) => {
    set('plans', [
      ...get().plans,
      { id: newId(), kind: 'other', title, details, experiment: true, focus: ['acne'], minWeeks: weeks ?? 4, status: 'planned', createdAt: new Date().toISOString() },
    ]);
    toast('נוסף לשינויים המתוכננים ✓');
  };

  const r = parsed.r;
  return (
    <Sheet open onClose={onClose} title="ניתוח מעמיק עם Claude">
      <div className="scan">
        {days < 21 && <p className="flag">יש כרגע {days} ימים של צ׳ק-אין. הניתוח יהיה שימושי יותר אחרי כמה שבועות, אבל אפשר לנסות כבר עכשיו.</p>}
        <ol className="steps">
          <li>
            <button className="btn small primary" onClick={copy}>
              העתקת הסיכום וההוראות
            </button>{' '}
            (ממוצעים שבועיים, מוצרים ותאריכים, בלי תמונות)
          </li>
          <li>
            <a className="btn small" href={CLAUDE_URL} target="_blank" rel="noreferrer">
              פתיחת Claude
            </a>{' '}
            ושם מדביקים ושולחים.
          </li>
          <li>מעתיקים את כל התשובה וחוזרים לכאן.</li>
        </ol>
        {promptShown && (
          <Field label="לא הצלחתי להעתיק אוטומטית. מסמנים את הכול ומעתיקים:">
            <textarea dir="ltr" rows={5} readOnly value={promptShown} onFocus={(e) => e.target.select()} />
          </Field>
        )}
        <Field label="התשובה של Claude">
          <GrowText dir="ltr" rows={3} maxRows={8} value={answer} placeholder="```json { … } ```" onChange={(e) => setAnswer(e.target.value)} />
        </Field>
        <div className="row-btns">
          <button className="btn" onClick={paste}>
            📋 הדבקה
          </button>
          {answer && (
            <button className="btn ghost" onClick={() => setAnswer('')}>
              ניקוי
            </button>
          )}
        </div>
        {parsed.error && <p className="error-text">{parsed.error}</p>}

        {r && (
          <div className="claude-card">
            <div className="claude-head">
              <b>מה Claude רואה בנתונים</b>
              <span className="claude-badge">Claude</span>
            </div>
            <p className="claude-summary">{r.summary_he}</p>
            {r.warnings_he.length > 0 && (
              <div className="flag">
                {r.warnings_he.map((w) => (
                  <p key={w}>⚠️ {w}</p>
                ))}
              </div>
            )}
            {r.products.length > 0 && (
              <>
                <h3>מוצרים</h3>
                <ul className="result-list">
                  {r.products.map((p) => (
                    <li key={p.name}>
                      <div className="an-prod">
                        <b dir="auto">{p.name}</b>
                        <span className={`chip rec-${VERDICT[p.verdict][1]}`}>
                          {VERDICT[p.verdict][0]} · {REC_LABEL[p.recommendation]}
                        </span>
                      </div>
                      {p.explanation_he && <span className="small">{p.explanation_he}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {r.patterns_he.length > 0 && (
              <>
                <h3>דפוסים</h3>
                <ul className="plain-list">
                  {r.patterns_he.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </>
            )}
            {r.suggestions.length > 0 && (
              <>
                <h3>הצעות</h3>
                <ul className="result-list">
                  {r.suggestions.map((s) => (
                    <li key={s.title_he}>
                      <b>
                        {s.priority === 'high' ? '⭐ ' : ''}
                        {s.title_he}
                      </b>
                      {s.detail_he && <span className="small"> · {s.detail_he}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {r.nextExperiment && (
              <>
                <h3>הניסוי הבא שמוצע</h3>
                <div className="result-list">
                  <div className="next-exp">
                    <b>{r.nextExperiment.title_he}</b>
                    <span className="small">{r.nextExperiment.detail_he}</span>
                    <button className="btn small" onClick={() => toQueue(r.nextExperiment!.title_he, r.nextExperiment!.detail_he, r.nextExperiment!.weeks)}>
                      + הוספה לשינויים המתוכננים
                    </button>
                  </div>
                </div>
              </>
            )}
            <p className="muted small">זו הערכה של Claude לפי הנתונים, לא ייעוץ רפואי.</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
