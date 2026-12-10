import { useState } from 'react';
import type { Product } from '../types';
import { CONFIDENCE_LABEL, REC_LABEL, type ProductEval, type Recommendation } from '../logic/evaluate';

const REC_CLASS: Record<Recommendation, string> = { continue: 'ok', wait: '', swap: 'warn', stop: 'bad', experiment: 'soft', none: '' };

/** "Is it working?" for one product. */
export function EvalCard({ product, ev, open: startOpen = false, showName = true }: { product: Product; ev: ProductEval; open?: boolean; showName?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`eval-card${ev.irritation?.warn ? ' eval-alert' : ''}`}>
      <button className="eval-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="eval-title">
          {showName && <b dir="auto">{product.short || product.name}</b>}
          <span className="small">{ev.headline}</span>
        </span>
        <span className="eval-side">
          {ev.recommendation !== 'none' && <span className={`chip rec-${REC_CLASS[ev.recommendation] || 'plain'}`}>{REC_LABEL[ev.recommendation]}</span>}
          <span className="chev">{open ? '−' : '+'}</span>
        </span>
      </button>
      {open && (
        <div className="eval-body">
          <p className="small">{ev.explanation}</p>
          {ev.concerns.length > 0 && (
            <ul className="result-list">
              {ev.concerns.map((c) => (
                <li key={c.concern} className={c.comparison ? `res-${c.comparison.direction}` : ''}>
                  {c.text}
                  {c.comparison && <span className="muted small"> · {CONFIDENCE_LABEL[c.comparison.confidence]}</span>}
                </li>
              ))}
            </ul>
          )}
          {ev.trend && (
            <p className="small">
              <b>מגמה מאז תחילת המעקב</b> (לא בהכרח בגלל המוצר): {ev.trend.text}
            </p>
          )}
          {ev.caveats.map((t) => (
            <p key={t} className="muted small">
              ℹ️ {t}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
