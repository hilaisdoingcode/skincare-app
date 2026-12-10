import { ACTIVE_BY_ID, CONCERN_LABEL, DEKEL_URL, IRRITATION_LABEL, TIME_LABEL, interactionsFor } from '../logic/kb';
import type { InteractionKind } from '../logic/kb';
import { fmtSpan } from '../logic/dates';

const KIND_TITLE: Record<InteractionKind, string> = { good: 'משתלב טוב עם', avoid: 'לא באותה שגרה עם', caution: 'בזהירות או בימים נפרדים עם' };

/** Everything the knowledge base knows about one active. */
export function ActiveInfo({ id }: { id: string }) {
  const a = ACTIVE_BY_ID[id];
  if (!a) return null;
  const rules = interactionsFor(id);
  const weeks = Object.entries(a.judgeWeeks) as [keyof typeof CONCERN_LABEL, number][];
  return (
    <div className="active-info">
      <p>{a.about}</p>
      {a.helps.length > 0 && (
        <div className="chips">
          {a.helps.map((c) => (
            <span key={c} className="chip soft">
              {CONCERN_LABEL[c]}
            </span>
          ))}
        </div>
      )}
      <dl className="facts">
        <div>
          <dt>מתי</dt>
          <dd>{TIME_LABEL[a.time]}</dd>
        </div>
        <div>
          <dt>גירוי</dt>
          <dd>{IRRITATION_LABEL[a.irritation]}</dd>
        </div>
        <div>
          <dt>רגישות לשמש</dt>
          <dd>{a.photosensitizing ? 'מגביר, צריך קרם הגנה' : 'לא מגביר'}</dd>
        </div>
      </dl>
      {a.poreClogging && <p className="flag">⚠️ עלול להיות בעייתי לחלק מבעלי עור עם נטייה לאקנה (לא אצל כולם).</p>}
      {weeks.length > 0 && (
        <p className="muted small">
          כמה זמן לחכות לפני ששופטים: {weeks.map(([c, w]) => `${CONCERN_LABEL[c]} ${fmtSpan(w * 7)}`).join(' · ')}
        </p>
      )}
      {(['avoid', 'caution', 'good'] as InteractionKind[]).map((kind) => {
        const list = rules.filter((r) => r.rule.kind === kind);
        if (!list.length) return null;
        // One line per explanation, with all the actives it applies to.
        const byText = new Map<string, string[]>();
        for (const r of list) byText.set(r.rule.he, [...(byText.get(r.rule.he) ?? []), ACTIVE_BY_ID[r.other].he]);
        return (
          <div key={kind} className={`rules rules-${kind}`}>
            <div className="rules-title">{KIND_TITLE[kind]}</div>
            <ul>
              {[...byText].map(([he, names]) => (
                <li key={he}>
                  <b>{names.join(', ')}</b>: {he}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {a.aliases.length > 0 && (
        <p className="muted small inci-names" dir="ltr">
          {a.aliases.join(' · ')}
        </p>
      )}
      <a className="dekel" href={DEKEL_URL} target="_blank" rel="noreferrer">
        פתיחה במילון של דקל ↗
      </a>
    </div>
  );
}
