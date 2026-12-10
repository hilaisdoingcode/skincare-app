import { useEffect, useMemo, useState } from 'react';
import type { Category, Product } from '../types';
import { useStore } from '../store';
import { Field, Sheet } from '../components/ui';
import { ScanAnalysis } from '../components/ScanAnalysis';
import { ClaudeResult } from '../components/ClaudeResult';
import { GrowText } from '../components/GrowText';
import { AddToRoutine } from '../components/AddToRoutine';
import { buildProductPrompt, CLAUDE_URL, parseClaudeProduct, suggestedDays, ParseError, toProduct, type ClaudeProduct } from '../logic/claude';
import { fuzzyInci, matchInci } from '../logic/inci';
import { inciFromText, recognize } from '../logic/ocr';
import { CATEGORY_LABEL, newId } from '../logic/routine';
import { ACTIVE_BY_ID } from '../logic/kb';
import { FindProduct, type FindMode } from '../components/FindProduct';
import { Segmented } from '../components/ui';
import type { FoundProduct } from '../logic/lookup';

interface Draft {
  targetId?: string;
  name: string;
  category: Category;
  text: string;
  answer: string;
  brand?: string;
  /** Where the ingredient list came from: a photo, or the open product database. */
  source?: 'photo' | 'db';
  /** Shown next to actives that came from the list, until checked against the box. */
  sourceName?: string;
  mode?: FindMode | 'barcode';
}

const KEY = 'hilaglows.scan';

/** A scan in progress survives leaving the app (to Claude and back), even if iOS reloads it. */
export function savedScan(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Draft | null;
    return d && (d.text || d.answer) ? d : null;
  } catch {
    return null;
  }
}
const clearScan = () => localStorage.removeItem(KEY);

export function Scan({ targetId, onClose, onSaved }: { targetId?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const { data, saveProduct, toast } = useStore();
  const target = targetId ? data.products.find((p) => p.id === targetId) : undefined;
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = savedScan();
    if (saved && saved.targetId === targetId) return saved;
    return { targetId, name: '', category: target?.category ?? 'serum', text: '', answer: '' };
  });
  const up = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  // Barcode scanning was removed; an old saved draft in that mode opens on the name search.
  const mode: FindMode = draft.mode === 'photo' || draft.mode === 'name' ? draft.mode : target ? 'photo' : 'name';
  const [round, setRound] = useState(0);
  const [query, setQuery] = useState(target ? [target.brand, target.name].filter(Boolean).join(' ') : '');
  const fromDb = draft.source === 'db';
  const onFound = (p: FoundProduct) =>
    up({
      ...(target ? {} : { name: p.name, brand: p.brand, category: p.category ?? draft.category }),
      ...(p.inci ? { text: p.inci, source: 'db' as const, sourceName: 'Open Beauty Facts' } : {}),
    });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(draft)), [draft]);

  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [ocr, setOcr] = useState<{ progress: number; status: string } | null>(null);
  const [ocrError, setOcrError] = useState('');
  const [promptShown, setPromptShown] = useState('');
  const [routineFor, setRoutineFor] = useState<{ p: Product; days?: number[]; slot?: 'am' | 'pm' } | null>(null);
  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  const inci = inciFromText(draft.text);
  const typos = useMemo(() => fuzzyInci(inci), [inci]);
  const found = useMemo(() => matchInci(inci), [inci]);

  // The product as scanned, for the quick check.
  const scanned: Product = useMemo(
    () =>
      target
        ? { ...target, inci, actives: target.actives }
        : { id: 'scan', name: draft.name || 'מוצר חדש', category: draft.category, inci, actives: [], status: 'wishlist', createdAt: '' },
    [target, inci, draft.name, draft.category],
  );

  const parsed = useMemo((): { r?: ClaudeProduct; error?: string } => {
    if (!draft.answer.trim()) return {};
    try {
      return { r: parseClaudeProduct(draft.answer) };
    } catch (e) {
      return { error: e instanceof ParseError ? e.message : 'משהו השתבש בקריאת התשובה.' };
    }
  }, [draft.answer]);

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    setImage({ file, url: URL.createObjectURL(file) });
    setOcrError('');
    setOcr({ progress: 0, status: '' });
    try {
      const text = await recognize(file, (progress, status) => setOcr({ progress, status }));
      up({ text, source: 'photo' });
      if (!text.trim()) setOcrError('לא הצלחתי לקרוא טקסט מהתמונה. כדאי לצלם שוב, קרוב יותר ובאור טוב.');
    } catch {
      setOcrError('זיהוי הטקסט לא הצליח. אפשר לנסות שוב, או להעתיק את הטקסט מהתמונה בעזרת האייפון ולהדביק כאן.');
    } finally {
      setOcr(null);
    }
  };

  const fixTypo = (from: string, to: string) => {
    const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    up({ text: draft.text.replace(re, to.replace(/\b\w/g, (c) => c.toUpperCase())) });
  };

  const finish = (msg: string) => {
    toast(msg);
    clearScan();
    onClose();
  };

  /** Save to the wishlist, then open the product so prices can be added right away. */
  const toWishlist = (p: Product) => {
    saveProduct({ ...p, status: 'wishlist' });
    finish('נשמר ברשימת המשאלות ✓ אפשר להוסיף מחירים');
    onSaved?.(p.id);
  };

  const cancel = () => {
    if ((draft.text || draft.answer) && !confirm('לבטל את המוצר? הוא לא יישמר, ומה שמולא כאן יימחק.')) return;
    clearScan();
    onClose();
  };

  /** The three choices after scanning a new product. */
  const choices = (forRoutine: () => void, forWishlist: () => void) => (
    <div className="choices">
      <button className="choice primary" onClick={forRoutine}>
        <span className="choice-ico">🧴</span>
        <span className="grow">
          <b>הוספה לשגרת הטיפוח</b>
          <span>בוחרים בוקר או ערב ובאילו ימים</span>
        </span>
      </button>
      <button className="choice" onClick={forWishlist}>
        <span className="choice-ico">🛍️</span>
        <span className="grow">
          <b>הוספה לרשימת המשאלות</b>
          <span>ושם אפשר להשוות מחירים בין חנויות</span>
        </span>
      </button>
      <button className="choice cancel" onClick={cancel}>
        <span className="choice-ico">✕</span>
        <span className="grow">
          <b>ביטול ומחיקה</b>
          <span>המוצר לא יישמר</span>
        </span>
      </button>
    </div>
  );

  const needName = () => {
    if (draft.name.trim()) return false;
    alert('צריך לתת למוצר שם (למעלה, ליד הסוג).');
    return true;
  };

  /** A new product from the scanned text (actives from the label count as verified). */
  const fromText = (status: Product['status']): Product => ({
    id: newId(),
    name: draft.name.trim(),
    category: draft.category,
    brand: draft.brand,
    inci,
    // From the label they count as checked; from the database they still need a look at the box.
    actives: [...new Set(found.map((m) => m.id))].map((id) => (fromDb ? { id, verified: false, source: draft.sourceName ?? 'Open Beauty Facts' } : { id, verified: true })),
    status,
    createdAt: new Date().toISOString(),
  });

  const saveToTarget = () => {
    if (!target) return;
    const ids = new Set(found.map((m) => m.id));
    saveProduct({ ...target, inci, actives: fromDb ? target.actives : target.actives.map((a) => (ids.has(a.id) ? { ...a, verified: true, source: undefined } : a)) });
    finish('רשימת הרכיבים נשמרה ✓');
  };

  const copyPrompt = async () => {
    if (!canAskClaude) {
      alert('כדי ש-Claude יוכל לעזור, צריך לפחות אחד מאלה: שם המוצר, רשימת הרכיבים, או צילום של התווית.');
      return;
    }
    const text = buildProductPrompt(data, undefined, claudeSource);
    try {
      await navigator.clipboard.writeText(text);
      toast('ההוראות הועתקו ✓');
      setPromptShown('');
    } catch {
      setPromptShown(text);
    }
  };

  const shareImage = async () => {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file] });
    } catch {
      /* cancelled */
    }
  };

  const pasteAnswer = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) up({ answer: text });
      else alert('אין כרגע טקסט מועתק. מעתיקים את התשובה ב-Claude (כפתור ההעתקה מתחת לתשובה) ולוחצים שוב.');
    } catch {
      alert('לא הצלחתי להדביק אוטומטית. אפשר ללחוץ לחיצה ארוכה בתיבה ולבחור "הדבק".');
    }
  };

  // Whatever we have goes into the instructions: the ingredient list (read, pasted or found), the name, or both.
  // Only when there's neither does Claude need a photo of the label.
  const productName = target ? target.name : draft.name.trim();
  const productBrand = target ? target.brand : draft.brand;
  const claudeSource = inci.length ? { name: productName, brand: productBrand, inci: draft.text } : productName ? { name: productName, brand: productBrand } : undefined;
  const canAskClaude = !!claudeSource || !!image;
  const pasteInci = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) up({ text: t, source: 'db', sourceName: 'רשימה שהודבקה (למשל מ-INCIDecoder)' });
      else alert('אין כרגע טקסט מועתק. מסמנים ומעתיקים את רשימת הרכיבים באתר, וחוזרים לכאן.');
    } catch {
      alert('לא הצלחתי להדביק אוטומטית. אפשר ללחוץ לחיצה ארוכה בתיבה ולבחור "הדבק".');
    }
  };

  const canShare = !!image && typeof navigator.canShare === 'function' && navigator.canShare({ files: [image.file] });
  const r = parsed.r;

  return (
    <Sheet open onClose={onClose} title={target ? `סריקת תווית: ${target.short || target.name}` : 'סריקת מוצר'}>
      <div className="scan">
        <section>
          <h3>1. מציאת רשימת הרכיבים</h3>
          <Segmented<FindMode>
            value={mode}
            onChange={(m) => up({ mode: m })}
            options={[
              { value: 'name', label: 'שם המוצר' },
              { value: 'photo', label: 'צילום הרכיבים' },
            ]}
          />
          {mode !== 'photo' && <FindProduct key={round} setMode={(m) => up({ mode: m })} query={query} setQuery={setQuery} onFound={onFound} />}
        </section>
        {mode === 'photo' && (
        <section>
          <p className="muted small">מצלמים רק את רשימת הרכיבים (Ingredients), קרוב, ישר ובאור טוב. אפשר גם לבחור תמונה מהגלריה.</p>
          <label className={`btn big${ocr ? ' disabled' : ''}`}>
            📷 צילום או בחירת תמונה
            <input type="file" accept="image/*" hidden disabled={!!ocr} onChange={(e) => (pickImage(e.target.files?.[0]), (e.target.value = ''))} />
          </label>
          {image && <img className="scan-img" src={image.url} alt="" />}
          {ocr && (
            <div className="ocr-progress">
              <span>{ocr.status.includes('recogniz') ? 'קוראת את הטקסט…' : 'מכינה את זיהוי הטקסט…'}</span>
              <div className="progress">
                <div style={{ width: `${Math.round((ocr.status.includes('recogniz') ? 0.3 + ocr.progress * 0.7 : ocr.progress * 0.3) * 100)}%` }} />
              </div>
            </div>
          )}
          {ocrError && <p className="error-text">{ocrError}</p>}
        </section>
        )}

        <section>
          <div className="inci-head">
            <span className="field-label">רשימת הרכיבים</span>
            <button className="btn small" onClick={pasteInci}>
              📋 הדבקת רכיבים
            </button>
          </div>
          <Field label="" hint="אפשר לתקן כאן טעויות, או להדביק רשימה שהעתקת מאתר או מהתמונה באייפון.">
            <GrowText dir="ltr" rows={4} value={draft.text} placeholder="Aqua, Glycerin, Niacinamide, …" onChange={(e) => up({ text: e.target.value })} />
          </Field>
          {typos.map((t) => (
            <div key={t.ingredient} className="typo">
              <span>
                אולי התכוונת ל-<b dir="ltr">{t.alias}</b> ({ACTIVE_BY_ID[t.id].he})?
              </span>
              <button className="btn small" onClick={() => fixTypo(t.ingredient, t.alias)}>
                תיקון
              </button>
            </div>
          ))}
        </section>

        {!target && (
          <div className="scan-fields">
            <Field label="שם המוצר">
              <input value={draft.name} onChange={(e) => up({ name: e.target.value })} placeholder="למשל: סרום ויטמין C" />
            </Field>
            <Field label="סוג">
              <select value={draft.category} onChange={(e) => up({ category: e.target.value as Category })}>
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {inci.length >= 8 && (
          <section>
            <h3>2. בדיקה מהירה</h3>
            <ScanAnalysis product={scanned} />
            <div className="scan-actions">
              {target ? (
                <button className="btn primary big" onClick={saveToTarget}>
                  שמירת הרכיבים ב{target.short || target.name}
                </button>
              ) : (
                choices(
                  () => !needName() && setRoutineFor({ p: fromText('active') }),
                  () => !needName() && toWishlist(fromText('wishlist')),
                )
              )}
            </div>
          </section>
        )}

        <section className="claude-box">
          <h3>{inci.length >= 8 ? '3.' : '2.'} ניתוח מעמיק עם Claude (בחינם)</h3>
          <p className="small">
            {claudeSource && !claudeSource.inci
              ? 'אין רשימת רכיבים? Claude ימצא אותה לפי שם המוצר, יבדוק מה מתאים לעור שלך ולמוצרים שכבר יש לך, וימליץ איך ומתי להשתמש.'
              : 'Claude יקרא את הרכיבים, יבדוק מה מתאים לעור שלך ולמוצרים שכבר יש לך, וימליץ איך ומתי להשתמש. גם בלי שם המוצר.'}
          </p>
          {!canAskClaude && <p className="flag">קודם צריך לפחות אחד מאלה: שם המוצר, רשימת הרכיבים, או צילום של התווית.</p>}
          <ol className="steps">
            <li>
              <button className="btn small primary" onClick={copyPrompt}>
                העתקת ההוראות
              </button>{' '}
              (כוללות את הפרופיל, המוצרים והשגרה שלך)
            </li>
            <li>
              <a className="btn small" href={CLAUDE_URL} target="_blank" rel="noreferrer">
                פתיחת Claude
              </a>{' '}
              {claudeSource ? 'ושם מדביקים את ההוראות ושולחים (בלי תמונה).' : 'ושם: ➕ לצירוף תמונה של התווית, ואז הדבקת ההוראות ושליחה.'}
              {canShare && (
                <>
                  {' '}
                  <button className="link-btn" onClick={shareImage}>
                    שיתוף התמונה (לשמירה בגלריה או שליחה ל-Claude)
                  </button>
                </>
              )}
            </li>
            <li>מעתיקים את כל התשובה של Claude וחוזרים לכאן.</li>
          </ol>
          {promptShown && (
            <Field label="לא הצלחתי להעתיק אוטומטית. מסמנים את הכול ומעתיקים:">
              <textarea dir="ltr" rows={5} readOnly value={promptShown} onFocus={(e) => e.target.select()} />
            </Field>
          )}
          <Field label="התשובה של Claude">
            <GrowText dir="ltr" rows={3} maxRows={8} value={draft.answer} placeholder="```json { … } ```" onChange={(e) => up({ answer: e.target.value })} />
          </Field>
          <div className="row-btns">
            <button className="btn" onClick={pasteAnswer}>
              📋 הדבקה
            </button>
            {draft.answer && (
              <button className="btn ghost" onClick={() => up({ answer: '' })}>
                ניקוי
              </button>
            )}
          </div>
          {parsed.error && <p className="error-text">{parsed.error}</p>}
        </section>

        {r && (
          <section>
            <ClaudeResult r={r} />
            {inci.length < 8 && (
              <>
                <h3>בדיקה מול השגרה שלך</h3>
                <ScanAnalysis product={{ ...toProduct(r, target), id: target?.id ?? 'scan' }} placementOnly />
              </>
            )}
            <div className="scan-actions">
              {target ? (
                <button
                  className="btn primary big"
                  onClick={() => {
                    saveProduct(toProduct(r, target));
                    finish('המוצר עודכן לפי Claude ✓');
                  }}
                >
                  עדכון {target.short || target.name} לפי התשובה
                </button>
              ) : (
                choices(
                  () =>
                    setRoutineFor({
                      p: { ...toProduct(r), status: 'active' },
                      days: suggestedDays(r.usage),
                      slot: r.usage.timeOfDay === 'am' ? 'am' : r.usage.timeOfDay === 'pm' ? 'pm' : undefined,
                    }),
                  () => toWishlist(toProduct(r)),
                )
              )}
            </div>
          </section>
        )}

        {(draft.text || draft.answer) && (
          <button
            className="btn danger-ghost"
            onClick={() => {
              if (!confirm('להתחיל סריקה חדשה? מה שמולא כאן יימחק.')) return;
              clearScan();
              setImage(null);
              setRound((n) => n + 1);
              setDraft({ targetId, name: '', category: target?.category ?? 'serum', text: '', answer: '', mode });
            }}
          >
            התחלה מחדש
          </button>
        )}
      </div>
      {routineFor && (
        <AddToRoutine
          product={routineFor.p}
          suggestedDays={routineFor.days}
          suggestedSlot={routineFor.slot}
          onClose={() => setRoutineFor(null)}
          onDone={() => {
            clearScan();
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}
