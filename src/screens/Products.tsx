import { useEffect, useState } from 'react';
import type { Product, ProductStatus } from '../types';
import { useStore } from '../store';
import { PageHeader, Segmented } from '../components/ui';
import { ACTIVE_BY_ID } from '../logic/kb';
import { productActiveIds } from '../logic/inci';
import { CATEGORY_LABEL, CATEGORY_ORDER, productIcon } from '../logic/routine';
import { daysBetween, fmtMonth, fmtSpan, toDay } from '../logic/dates';
import { savedScan, Scan } from './Scan';
import { blankProduct, ProductSheet, STATUS_LABEL, usageText } from './ProductSheet';
import { expiryOf } from '../logic/expiry';
import { bestPriceText } from '../components/Prices';

type Filter = ProductStatus | 'all';

export function Products({ openId, onOpened }: { openId?: string | null; onOpened?: () => void }) {
  const { data, get } = useStore();
  const [filter, setFilter] = useState<Filter>(() => (openId && data.products.find((x) => x.id === openId)?.status === 'wishlist' ? 'wishlist' : 'active'));
  const [open, setOpen] = useState<{ p: Product; isNew?: boolean } | null>(() => {
    const p = openId ? data.products.find((x) => x.id === openId) : undefined;
    return p ? { p } : null;
  });
  // Clear the request after the first render (not during it).
  useEffect(() => {
    if (openId) onOpened?.();
  }, [openId, onOpened]);
  const [scan, setScan] = useState<{ targetId?: string } | null>(null);
  const pending = scan ? null : savedScan();
  const today = toDay();

  const list = data.products
    .filter((p) => filter === 'all' || p.status === filter)
    .sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] || a.name.localeCompare(b.name));

  return (
    <div className="page">
      <PageHeader
        title="המוצרים שלי"
        end={
          <div className="head-btns">
            <button className="btn small" onClick={() => setScan({})}>
              📷 סריקה
            </button>
            <button className="btn small primary" onClick={() => setOpen({ p: blankProduct(), isNew: true })}>
              + מוצר
            </button>
          </div>
        }
      />
      {pending && (
        <button className="banner baseline" onClick={() => setScan({ targetId: pending.targetId })}>
          <b>יש סריקה פתוחה</b>
          <span>{pending.answer ? 'הדבקת תשובה מ-Claude. ' : ''}לחיצה כאן כדי להמשיך מאיפה שעצרת.</span>
        </button>
      )}
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'active', label: 'בשימוש' },
          { value: 'paused', label: 'מושהים' },
          { value: 'finished', label: 'נגמרו' },
          { value: 'wishlist', label: 'משאלות' },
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
                  <span className="prod-ico" aria-hidden>
                    {productIcon(p)}
                  </span>
                  <div className="grow">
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
                {p.status === 'wishlist' && (
                  <div className={`small ${p.prices?.length ? 'price-line' : 'muted'}`}>{bestPriceText(p) ?? 'עוד אין מחירים להשוואה'}</div>
                )}
                {(unverified || !p.inci || clog || (expiry && expiry.level !== 'ok')) && (
                  <div className="prod-flags">
                    {!p.inci && <span>📋 רשימת רכיבים עוד לא הוזנה</span>}
                    {p.inci && unverified && <span>חלק מהרכיבים לא אומתו</span>}
                    {clog && <span>⚠️ רכיב שעלול לסתום נקבוביות</span>}
                    {expiry?.level === 'expired' && <span className="warn-text">⏰ עבר התוקף</span>}
                    {expiry?.level === 'soon' && <span>⏰ התוקף נגמר בקרוב</span>}
                  </div>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <ProductSheet
          product={open.p}
          isNew={open.isNew}
          onClose={() => setOpen(null)}
          onScan={(id) => {
            setOpen(null);
            setScan({ targetId: id });
          }}
        />
      )}
      {scan && (
        <Scan
          targetId={scan.targetId}
          onClose={() => setScan(null)}
          onSaved={(id) => {
            const saved = get().products.find((x) => x.id === id);
            if (saved) {
              setFilter('wishlist');
              setOpen({ p: saved });
            }
          }}
        />
      )}
    </div>
  );
}
