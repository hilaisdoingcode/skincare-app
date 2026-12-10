import type { Issue, IssueLevel } from '../logic/conflicts';
import { whereText } from '../logic/conflicts';

const LEVEL_LABEL: Record<IssueLevel, string> = { avoid: 'לא באותה שגרה', caution: 'זהירות', info: 'לידיעה' };

export function IssueList({ issues, showWhere = true, empty }: { issues: Issue[]; showWhere?: boolean; empty?: string }) {
  if (!issues.length) return empty ? <p className="ok-line">✓ {empty}</p> : null;
  return (
    <ul className="issues">
      {issues.map((i) => (
        <li key={i.key} className={`issue issue-${i.level}`}>
          <span className="issue-badge">{LEVEL_LABEL[i.level]}</span>
          <div className="issue-title">{i.title}</div>
          <div className="issue-detail">{i.detail}</div>
          {showWhere && i.where.length > 0 && <div className="issue-where">{whereText(i.where)}</div>}
        </li>
      ))}
    </ul>
  );
}
