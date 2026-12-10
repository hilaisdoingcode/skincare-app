import { useState } from 'react';
import type { Product, ProductStatus } from '../types';
import { useStore } from '../store';
import { PageHeader, Segmented } from '../components/ui';
import { ACTIVE_BY_ID } from '../logic/kb';
import { productActiveIds } from '../logic/inci';
import { CATEGORY_LABEL, CATEGORY_ORDER } from '../logic/routine';
import { daysBetween, fmtMonth, fmtSpan, toDay } from '../logic/dates';
import { blankProduct, expiryOf, ProductSheet, STATUS_LABEL, usageText } from './ProductSheet';

type Filter = ProductStatus | 'all';

export function Products() {
  const { data } = useStore();
  const [filter, setFilter] = useState<Filter>('active');
  const [open, setOpen] = useState<{ p: Product; isNew?: boolean } | null>(null);
  const today = toDay();

  const list = data.products
    .filter((p) => filter === 'all' || p.status === filter)
    .sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] || a.name.localeCompare(b.name));

  return (
    <div className="page">
      <PageHeader
        title="המוצרים שלי"
        end={
          <button className="btn small primary" onClick={() => setOpen({ p: blankProduct(), isNew: true })}>
            + מוצר
          </button>
        }
      />
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'active', label: 'בשימוש' },
          { value: 'paused', label: 'מושהים' },
          { value: 'finished', label: 'נגמרו' },
          { value: 'all', label: 'הכול' },
        ]}
      />
      {list.length === 0 && <p className="empty">אין כאן מוצרים עדיין.</p>}
      <ul className="cards">
        {list.map((p) => {
          const ids = productActiveIds(p);
          const unverified = p.actives.some((a) => !a.verified) || (!p.inci && ids.length > 0);
          const expiry = expiryOf(p);
          const clog = ids.some((id) => ACTIVE_BY_ID[id]?.poreClogging);
          return (
            <li key={p.id}>
              <button className="card prod-card" onClick={() => setOpen({ p })}>
                <div className="prod-card-top">
                  <div>
                    <div className="prod-name">{p.name}</div>
                    {p.brand && <div className="muted small">{p.brand}</div>}
                  </div>
                  <span className="chip">{CATEGORY_LABEL[p.category]}</span>
                </div>
                {ids.length > 0 && (
                  <div className="chips">
                    {ids.map((id) => (
                      <span key={id} className={`chip ${ACTIVE_BY_ID[id].poreClogging ? 'warn' : 'soft'}`}>
                        {ACTIVE_BY_ID[id].he}
                      </span>
                    ))}
                  </div>
                )}
                <div className="muted small">
                  {p.status !== 'active' && `${STATUS_LABEL[p.status]} · `}
                  {p.startDate ? `מאז ${fmtMonth(p.startDate)} (${fmtSpan(daysBetween(p.startDate, p.stopDate ?? today))})` : 'בלי תאריך התחלה'}
                  {p.status === 'active' && ` · ${usageText(p, data.routine.days)}`}
                </div>
                {(unverified || !p.inci || clog || (expiry && daysBetween(today, expiry) <= 30)) && (
                  <div className="prod-flags">
                    {!p.inci && <span>📋 רשימת רכיבים עוד לא הוזנה</span>}
                    {p.inci && unverified && <span>חלק מהרכיבים לא אומתו</span>}
                    {clog && <span>⚠️ רכיב שעלול לסתום נקבוביות</span>}
                    {expiry && expiry < today && <span className="warn-text">⏰ עבר התוקף</span>}
                    {expiry && expiry >= today && daysBetween(today, expiry) <= 30 && <span>⏰ התוקף נגמר בקרוב</span>}
                  </div>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {open && <ProductSheet product={open.p} isNew={open.isNew} onClose={() => setOpen(null)} />}
    </div>
  );
}
