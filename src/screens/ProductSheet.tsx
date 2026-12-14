import { useMemo, useState } from 'react';
import type { Category, Product, ProductActive, ProductStatus } from '../types';
import { useStore } from '../store';
import { Field, Sheet } from '../components/ui';
import { ActiveInfo } from '../components/ActiveInfo';
import { ScanAnalysis } from '../components/ScanAnalysis';
import { GrowText } from '../components/GrowText';
import { EvalCard } from '../components/EvalCard';
import { PriceSection } from '../components/Prices';
import { expiryOf, expiryText } from '../logic/expiry';
import { evaluateProduct } from '../logic/evaluate';
import { ACTIVES, ACTIVE_BY_ID } from '../logic/kb';
import { matchInci, productActiveIds } from '../logic/inci';
import { CATEGORY_LABEL, newId, CATEGORY_ICON, ICON_CHOICES, productIcon } from '../logic/routine';
import { addMonths, daysBetween, DAY_NAMES, fmtDate, fmtSpan, toDay } from '../logic/dates';

export const STATUS_LABEL: Record<ProductStatus, string> = { active: 'בשימוש', paused: 'מושהה', finished: 'נגמר', wishlist: 'רשימת משאלות' };

export const blankProduct = (): Product => ({
  id: newId(),
  name: '',
  category: 'serum',
  actives: [],
  status: 'active',
  startDate: toDay(),
  createdAt: new Date().toISOString(),
});



/** Where a product is used in the weekly template, e.g. "בוקר: ראשון, שלישי". */
export function usageText(p: Product, days: { am: string[]; pm: string[] }[]): string {
  const am = days.flatMap((d, i) => (d.am.includes(p.id) ? [i] : []));
  const pm = days.flatMap((d, i) => (d.pm.includes(p.id) ? [i] : []));
  const part = (list: number[], word: string) => (list.length === 7 ? `כל ${word}` : list.length ? `${word}: ${list.map((i) => DAY_NAMES[i]).join(', ')}` : '');
  return [part(am, 'בוקר'), part(pm, 'ערב')].filter(Boolean).join(' · ') || 'לא בשגרה';
}

export function ProductSheet({ product, isNew, onClose, onScan }: { product: Product; isNew?: boolean; onClose: () => void; onScan?: (id: string) => void }) {
  const { data, saveProduct, deleteProduct, toast } = useStore();
  const [editing, setEditing] = useState(!!isNew);
  const [draft, setDraft] = useState<Product>(product);
  const [openActive, setOpenActive] = useState<string | null>(null);
  const [showFit, setShowFit] = useState(false);
  const current = data.products.find((x) => x.id === product.id) ?? product;
  const p = editing ? draft : current;
  const up = (patch: Partial<Product>) => setDraft((d) => ({ ...d, ...patch }));

  const inciMatches = useMemo(() => (draft.inci ? matchInci(draft.inci) : []), [draft.inci]);
  const activeIds = productActiveIds(p);
  const expiry = expiryOf(p);
  const wish = current.status === 'wishlist';
  const today = toDay();

  const save = () => {
    if (!draft.name.trim()) {
      alert('צריך לתת למוצר שם.');
      return;
    }
    // Actives found in a typed / scanned ingredient list count as checked against the label.
    const inciIds = new Set(inciMatches.map((m) => m.id));
    const actives = draft.actives.map((a) => (inciIds.has(a.id) ? { ...a, verified: true, source: undefined } : a));
    saveProduct({ ...draft, name: draft.name.trim(), actives });
    toast(isNew ? 'המוצר נוסף ✓' : 'נשמר ✓');
    if (isNew) onClose();
    else setEditing(false);
  };

  const remove = () => {
    if (!confirm(`למחוק את ${product.name}? הוא יוסר גם מהשגרה. אם הוא פשוט נגמר, עדיף לסמן "נגמר" כדי לשמור את ההיסטוריה.`)) return;
    deleteProduct(product.id);
    toast('המוצר נמחק');
    onClose();
  };

  const setActive = (i: number, patch: Partial<ProductActive>) => up({ actives: draft.actives.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'מוצר חדש' : p.name || 'מוצר'}
      footer={
        editing ? (
          <div className="row-btns">
            <button className="btn primary" onClick={save}>
              שמירה
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                if (isNew) onClose();
                else {
                  setDraft(current);
                  setEditing(false);
                }
              }}
            >
              ביטול
            </button>
          </div>
        ) : (
          <div className="row-btns">
            <button
              className="btn"
              onClick={() => {
                setDraft(current);
                setEditing(true);
              }}
            >
              עריכה
            </button>
            {onScan && (
              <button className="btn" onClick={() => onScan(current.id)}>
                📷 סריקת התווית
              </button>
            )}
          </div>
        )
      }
    >
      {!editing ? (
        <>
          <div className="prod-head">
            <span className="prod-ico big" aria-hidden>
              {productIcon(p)}
            </span>
            {p.brand && <div className="muted">{p.brand}</div>}
            <div className="chips">
              <span className="chip">{CATEGORY_LABEL[p.category]}</span>
              <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span>
              {p.size && <span className="chip">{p.size}</span>}
            </div>
          </div>
          <dl className="facts">
            {p.startDate && (
              <div>
                <dt>התחלה</dt>
                <dd>
                  {fmtDate(p.startDate)} ({fmtSpan(daysBetween(p.startDate, p.stopDate ?? today))})
                </dd>
              </div>
            )}
            {p.stopDate && (
              <div>
                <dt>הפסקה</dt>
                <dd>{fmtDate(p.stopDate)}</dd>
              </div>
            )}
            <div>
              <dt>בשגרה</dt>
              <dd>{usageText(p, data.routine.days)}</dd>
            </div>
            {expiry && (
              <div>
                <dt>תוקף אחרי פתיחה</dt>
                <dd className={expiry.level === 'expired' ? 'warn-text' : ''}>
                  {fmtDate(expiry.date)}
                  {expiry.level !== 'ok' ? ` · ${expiryText(expiry)}` : ''}
                </dd>
              </div>
            )}
          </dl>
          {wish && data.products.some((x) => x.id === current.id) && (
            <>
              <h3>השוואת מחירים</h3>
              <PriceSection product={current} />
            </>
          )}
          {expiry?.level === 'expired' && <p className="flag">⏰ {expiryText(expiry)}. מוצר שפג תוקפו עלול לעבוד פחות טוב ולגרות. כדאי להחליף אותו, ואז לסמן אותו "נגמר".</p>}
          {current.status !== 'wishlist' && data.products.some((x) => x.id === current.id) && (
            <>
              <h3>האם זה עובד?</h3>
              <EvalCard product={current} ev={evaluateProduct(data, current.id)} showName={false} />
            </>
          )}
          {!current.startDate && current.status === 'active' && <p className="muted small">אין תאריך התחלה. כדאי להוסיף אותו בעריכה, כדי שאפשר יהיה לבדוק אם המוצר עוזר.</p>}

          <h3>רכיבים פעילים</h3>
          {activeIds.length === 0 && <p className="muted">עוד לא ידוע. אפשר להדביק את רשימת הרכיבים בעריכה (או לסרוק אותה עם "📷 סריקת התווית").</p>}
          <ul className="active-list">
            {activeIds.map((id) => {
              const a = ACTIVE_BY_ID[id];
              const entry = p.actives.find((x) => x.id === id);
              const unverified = entry && !entry.verified;
              return (
                <li key={id}>
                  <button className="active-row" onClick={() => setOpenActive(openActive === id ? null : id)}>
                    <span>
                      <b>{a.he}</b> <span className="muted">{a.name}</span>
                      {entry?.concentration && <span className="muted"> · {entry.concentration}</span>}
                    </span>
                    <span className="chips">
                      {a.poreClogging && <span className="chip warn">⚠️ נקבוביות</span>}
                      {unverified && <span className="chip warn">לא אומת</span>}
                      <span className="chev">{openActive === id ? '−' : '+'}</span>
                    </span>
                  </button>
                  {openActive === id && (
                    <div className="active-open">
                      {unverified && entry?.source && <p className="flag">מקור: {entry.source}.</p>}
                      <ActiveInfo id={id} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {activeIds.length > 0 && (
            <>
              <button className="btn ghost" onClick={() => setShowFit(!showFit)}>
                🗓️ {showFit ? 'הסתרת הבדיקה' : 'באילו ימים זה מתאים בשגרה?'}
              </button>
              {showFit && <ScanAnalysis product={current} placementOnly />}
            </>
          )}
          {p.inci && (
            <details className="inci-box">
              <summary>רשימת רכיבים מלאה</summary>
              <p dir="ltr">{p.inci}</p>
            </details>
          )}
          {p.notes && (
            <>
              <h3>הערות</h3>
              <p className="pre">{p.notes}</p>
            </>
          )}
          {!wish && data.products.some((x) => x.id === current.id) && (
            <details className="inci-box" open={!!current.prices?.length || undefined}>
              <summary>מחירים לקנייה הבאה</summary>
              <PriceSection product={current} />
            </details>
          )}
        </>
      ) : (
        <div className="form">
          <Field label="שם המוצר">
            <input value={draft.name} onChange={(e) => up({ name: e.target.value })} dir="auto" placeholder="למשל Azelaic Acid 10%" />
          </Field>
          <Field label="שם קצר" hint="לתצוגת השבוע, למשל Retinol">
            <input value={draft.short ?? ''} onChange={(e) => up({ short: e.target.value || undefined })} dir="auto" />
          </Field>
          <Field label="אייקון" hint="מופיע ליד המוצר בשגרה">
            <div className="icon-pick">
              {[...new Set([CATEGORY_ICON[draft.category], ...(draft.icon ? [draft.icon] : []), ...ICON_CHOICES])].map((ic) => (
                <button
                  key={ic}
                  type="button"
                  className={productIcon(draft) === ic ? 'on' : ''}
                  aria-pressed={productIcon(draft) === ic}
                  onClick={() => up({ icon: ic === CATEGORY_ICON[draft.category] ? undefined : ic })}
                >
                  {ic}
                </button>
              ))}
            </div>
          </Field>
          <Field label="מותג">
            <input value={draft.brand ?? ''} onChange={(e) => up({ brand: e.target.value || undefined })} dir="auto" />
          </Field>
          <div className="two">
            <Field label="סוג">
              <select value={draft.category} onChange={(e) => up({ category: e.target.value as Category })}>
                {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="סטטוס">
              <select
                value={draft.status}
                onChange={(e) => {
                  const status = e.target.value as ProductStatus;
                  up({ status, stopDate: (status === 'finished' || status === 'paused') && !draft.stopDate ? toDay() : status === 'active' ? undefined : draft.stopDate });
                }}
              >
                {(Object.keys(STATUS_LABEL) as ProductStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="two">
            <Field label="תאריך התחלה" hint="אפשר לבחור תאריך בעבר">
              <input type="date" value={draft.startDate ?? ''} max={today} onChange={(e) => up({ startDate: e.target.value || undefined })} />
            </Field>
            <Field label="תאריך הפסקה">
              <input type="date" value={draft.stopDate ?? ''} max={today} onChange={(e) => up({ stopDate: e.target.value || undefined })} />
            </Field>
          </div>
          <div className="two">
            <Field label="גודל">
              <input value={draft.size ?? ''} onChange={(e) => up({ size: e.target.value || undefined })} placeholder="30 ml" dir="auto" />
            </Field>
            <Field label="נפתח בתאריך">
              <input type="date" value={draft.openedDate ?? ''} max={today} onChange={(e) => up({ openedDate: e.target.value || undefined })} />
            </Field>
          </div>
          <div className="field">
            <span className="field-label">תוקף אחרי פתיחה (חודשים)</span>
            <div className="chips">
              {[3, 6, 12, 24].map((m) => (
                <button key={m} type="button" className={`toggle-chip${draft.paoMonths === m ? ' on' : ''}`} onClick={() => up({ paoMonths: draft.paoMonths === m ? undefined : m })}>
                  {m}M
                </button>
              ))}
            </div>
          </div>
          <Field label="או מספר אחר" hint="המספר שעל סמל הצנצנת הפתוחה, למשל 12M">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={draft.paoMonths ?? ''}
              onChange={(e) => up({ paoMonths: e.target.value ? Number(e.target.value) : undefined })}
            />
          </Field>

          <Field label="רשימת רכיבים (INCI)" hint="מדביקים את הרשימה מהאריזה. הרכיבים הפעילים יזוהו לבד.">
            <GrowText value={draft.inci ?? ''} onChange={(e) => up({ inci: e.target.value || undefined })} dir="ltr" rows={4} placeholder="Aqua, Glycerin, Niacinamide, …" />
          </Field>
          {inciMatches.length > 0 && (
            <div className="chips">
              <span className="muted small">זוהו:</span>
              {inciMatches.map((m) => (
                <span key={m.id} className={`chip ${ACTIVE_BY_ID[m.id].poreClogging ? 'warn' : 'soft'}`}>
                  {ACTIVE_BY_ID[m.id].he}
                </span>
              ))}
            </div>
          )}

          <div className="field">
            <span className="field-label">רכיבים פעילים שהוזנו ידנית</span>
            {draft.actives.map((a, i) => (
              <div key={a.id} className="active-edit">
                <b>{ACTIVE_BY_ID[a.id]?.he ?? a.id}</b>
                <input value={a.concentration ?? ''} onChange={(e) => setActive(i, { concentration: e.target.value || undefined })} placeholder="ריכוז" dir="ltr" />
                <label className="check-inline">
                  <input type="checkbox" checked={a.verified} onChange={(e) => setActive(i, { verified: e.target.checked })} />
                  אומת
                </label>
                <button className="icon-btn" aria-label="הסרה" onClick={() => up({ actives: draft.actives.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <select
              value=""
              onChange={(e) => {
                if (!e.target.value) return;
                up({ actives: [...draft.actives, { id: e.target.value, verified: false, source: 'הוזן ידנית' }] });
              }}
            >
              <option value="">+ הוספת רכיב פעיל…</option>
              {ACTIVES.filter((a) => !draft.actives.some((x) => x.id === a.id)).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.he} ({a.name})
                </option>
              ))}
            </select>
          </div>

          <Field label="הערות">
            <textarea value={draft.notes ?? ''} onChange={(e) => up({ notes: e.target.value || undefined })} rows={3} />
          </Field>
          {!isNew && (
            <button className="btn danger-ghost" onClick={remove}>
              מחיקת המוצר
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
