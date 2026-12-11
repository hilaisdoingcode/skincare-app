import { useState } from 'react';
import type { PriceEntry, Product } from '../types';
import { useStore } from '../store';
import { Field, Segmented } from './ui';
import { ageText, parseSize, rankPrices, shekel, unitText } from '../logic/prices';
import { toDay } from '../logic/dates';
import { newId } from '../logic/routine';

/** The cheapest price, for the product list: "₪89 ב-Super-Pharm · ₪29.7 ל-10 מ״ל". */
export function bestPriceText(p: Product): string | null {
  const best = rankPrices(p.prices)[0];
  return best ? `הכי משתלם: ${shekel(best.price)} ב-${best.store} · ${shekel(best.per10)} ל-10 ${unitText(best.unit)}` : null;
}

type Draft = { store: string; price: string; amount: string; unit: 'ml' | 'g'; date: string; url: string };

/** Price comparison for one product: prices seen in stores, best value first. */
export function PriceSection({ product }: { product: Product }) {
  const { get, saveProduct, toast } = useStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  const ranked = rankPrices(product.prices);
  const stores = [...new Set((get().products.flatMap((p) => p.prices ?? [])).map((e) => e.store))].slice(0, 8);

  const start = () => {
    const size = parseSize(product.size);
    setDraft({ store: '', price: '', amount: size ? String(size.amount) : '', unit: size?.unit ?? 'ml', date: toDay(), url: '' });
  };
  const save = () => {
    if (!draft) return;
    const price = Number(draft.price.replace(',', '.'));
    const amount = Number(draft.amount.replace(',', '.'));
    if (!draft.store.trim() || !(price > 0) || !(amount > 0)) {
      alert('צריך למלא חנות, מחיר וגודל אריזה.');
      return;
    }
    const entry: PriceEntry = { id: newId(), store: draft.store.trim(), price, amount, unit: draft.unit, date: draft.date || toDay(), url: draft.url.trim() || undefined };
    const cur = get().products.find((p) => p.id === product.id) ?? product;
    saveProduct({ ...cur, prices: [...(cur.prices ?? []), entry] });
    setDraft(null);
    toast('המחיר נשמר ✓');
  };
  const remove = (e: PriceEntry) => {
    if (!confirm(`למחוק את המחיר מ-${e.store}?`)) return;
    const cur = get().products.find((p) => p.id === product.id) ?? product;
    saveProduct({ ...cur, prices: (cur.prices ?? []).filter((x) => x.id !== e.id) });
  };
  const up = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <div className="prices">
      {ranked.length === 0 && !draft && <p className="muted small">רושמים כאן מחירים שראית בחנויות, והאפליקציה תחשב מה הכי משתלם (לפי מחיר ל-10 מ״ל או 10 גרם).</p>}
      {ranked.length > 0 && (
        <ul className="price-list">
          {ranked.map((e) => (
            <li key={e.id} className={e.best ? 'best' : ''}>
              <div className="price-main">
                <b dir="auto">{e.store}</b>
                {e.best && <span className="chip rec-ok">הכי משתלם</span>}
              </div>
              <div className="price-nums">
                <span className="price-big">{shekel(e.price)}</span>
                <span className="muted small">
                  {e.amount} {unitText(e.unit)} · {shekel(e.per10)} ל-10 {unitText(e.unit)}
                </span>
              </div>
              <div className="price-foot">
                <span className={`small ${e.stale ? 'warn-text' : 'muted'}`}>
                  {ageText(e.ageDays)}
                  {e.stale ? ' · כדאי לבדוק שוב' : ''}
                </span>
                <span className="price-acts">
                  {e.url && (
                    <a className="link-btn" href={e.url} target="_blank" rel="noreferrer">
                      לאתר ↗
                    </a>
                  )}
                  <button className="link-btn" onClick={() => remove(e)} aria-label={`מחיקת המחיר מ-${e.store}`}>
                    מחיקה
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <div className="price-form">
          <Field label="חנות">
            <input value={draft.store} onChange={(e) => up({ store: e.target.value })} placeholder="סופר-פארם, iHerb…" dir="auto" list="price-stores" />
            <datalist id="price-stores">
              {stores.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <div className="two">
            <Field label="מחיר (₪)">
              <input type="text" inputMode="decimal" value={draft.price} onChange={(e) => up({ price: e.target.value })} placeholder="89.90" />
            </Field>
            <Field label="גודל האריזה">
              <input type="text" inputMode="decimal" value={draft.amount} onChange={(e) => up({ amount: e.target.value })} placeholder="30" />
            </Field>
          </div>
          <div className="field">
            <span className="field-label">יחידה</span>
            <Segmented
              value={draft.unit}
              onChange={(unit) => up({ unit })}
              options={[
                { value: 'ml', label: 'מ״ל' },
                { value: 'g', label: 'גרם' },
              ]}
            />
          </div>
          <div className="two">
            <Field label="מתי ראית את המחיר">
              <input type="date" value={draft.date} max={toDay(new Date())} onChange={(e) => up({ date: e.target.value })} />
            </Field>
            <Field label="קישור (לא חובה)">
              <input type="url" value={draft.url} onChange={(e) => up({ url: e.target.value })} placeholder="https://" dir="ltr" />
            </Field>
          </div>
          <div className="row-btns">
            <button className="btn primary" onClick={save}>
              שמירת המחיר
            </button>
            <button className="btn ghost" onClick={() => setDraft(null)}>
              ביטול
            </button>
          </div>
        </div>
      ) : (
        <button className="btn small" onClick={start}>
          + הוספת מחיר
        </button>
      )}
    </div>
  );
}
