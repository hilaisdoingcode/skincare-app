import type { ClaudeProduct, Suitability, WorthIt } from '../logic/claude';
import { dayIndex } from '../logic/claude';
import { ACTIVE_BY_ID, TIME_LABEL } from '../logic/kb';
import { DAY_NAMES } from '../logic/dates';
import { CATEGORY_LABEL } from '../logic/routine';

const SUIT: Record<Suitability, [string, string]> = {
  great: ['מתאים מאוד', 'ok'],
  good: ['מתאים', 'ok'],
  caution: ['בזהירות', 'warn'],
  avoid: ['לא מומלץ לך', 'bad'],
};
const WORTH: Record<WorthIt, [string, string]> = {
  yes: ['שווה לקנות', 'ok'],
  maybe: ['אולי', 'warn'],
  no: ['לא שווה', 'bad'],
};

/** Claude's answer, shown as a tidy card. */
export function ClaudeResult({ r }: { r: ClaudeProduct }) {
  const u = r.usage;
  return (
    <div className="claude-card">
      <div className="claude-head">
        <div>
          <div className="prod-name">{r.product.name}</div>
          <div className="muted small">
            {[r.product.brand, CATEGORY_LABEL[r.product.category], r.product.size]
              .filter(Boolean)
              .map((x, i) => (
                <span key={i}>
                  {i > 0 && ' · '}
                  <bdi>{x}</bdi>
                </span>
              ))}
          </div>
        </div>
        <span className="claude-badge">Claude</span>
      </div>
      {r.summary_he && <p className="claude-summary">{r.summary_he}</p>}

      <div className="verdicts">
        <div className={`verdict v-${SUIT[r.suitability.verdict][1]}`}>
          <span className="verdict-label">התאמה לעור שלך</span>
          <b>{SUIT[r.suitability.verdict][0]}</b>
          {r.suitability.explanation_he && <span>{r.suitability.explanation_he}</span>}
        </div>
        <div className={`verdict v-${WORTH[r.worthIt.verdict][1]}`}>
          <span className="verdict-label">שווה את הכסף?</span>
          <b>{WORTH[r.worthIt.verdict][0]}</b>
          {r.worthIt.explanation_he && <span>{r.worthIt.explanation_he}</span>}
        </div>
      </div>

      {r.actives.length > 0 && (
        <>
          <h3>רכיבים פעילים</h3>
          <div className="chips">
            {r.actives.map((a) => (
              <span key={a.name} className={`chip ${a.id && ACTIVE_BY_ID[a.id]?.poreClogging ? 'warn' : 'soft'}`}>
                {a.id ? ACTIVE_BY_ID[a.id].he : a.name}
                {a.concentration ? ` ${a.concentration}` : ''}
              </span>
            ))}
          </div>
        </>
      )}

      {r.poreCloggers.length > 0 && (
        <div className="flag">
          ⚠️ עלולים לסתום נקבוביות אצל חלק מהאנשים:
          <ul>
            {r.poreCloggers.map((c) => (
              <li key={c.ingredient}>
                <b>{c.ingredient}</b>
                {c.note_he ? `: ${c.note_he}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3>איך להשתמש</h3>
      <p>
        <b>{TIME_LABEL[u.timeOfDay]}</b>
        {u.frequencyPerWeek ? ` · ${u.frequencyPerWeek} פעמים בשבוע` : ''}
        {u.days.length ? ` · ${u.days.map((d) => DAY_NAMES[dayIndex(d)]).join(', ')}` : ''}
      </p>
      {u.order_he && <p className="small">סדר: {u.order_he}</p>}
      {u.notes_he && <p className="small muted">{u.notes_he}</p>}

      {r.conflicts.length > 0 && (
        <>
          <h3>התנגשויות עם המוצרים שלך</h3>
          <ul className="issues">
            {r.conflicts.map((c) => (
              <li key={c.with + c.explanation_he} className={`issue issue-${c.severity}`}>
                <span className="issue-badge">{c.severity === 'avoid' ? 'לא באותה שגרה' : 'זהירות'}</span>
                <div className="issue-title">{c.with}</div>
                <div className="issue-detail">{c.explanation_he}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">זו הערכה של Claude לפי התווית, לא ייעוץ רפואי.</p>
    </div>
  );
}
