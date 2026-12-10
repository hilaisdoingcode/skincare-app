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

interface Draft {
  targetId?: string;
  name: string;
  category: Category;
  text: string;
  answer: string;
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

export function Scan({ targetId, onClose }: { targetId?: string; onClose: () => void }) {
  const { data, saveProduct, toast } = useStore();
  const target = targetId ? data.products.find((p) => p.id === targetId) : undefined;
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = savedScan();
    if (saved && saved.targetId === targetId) return saved;
    return { targetId, name: '', category: target?.category ?? 'serum', text: '', answer: '' };
  });
  const up = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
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
      up({ text });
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
    inci,
    actives: [...new Set(found.map((m) => m.id))].map((id) => ({ id, verified: true })),
    status,
    createdAt: new Date().toISOString(),
  });

  const saveToTarget = () => {
    if (!target) return;
    const ids = new Set(found.map((m) => m.id));
    saveProduct({ ...target, inci, actives: target.actives.map((a) => (ids.has(a.id) ? { ...a, verified: true, source: undefined } : a)) });
    finish('רשימת הרכיבים נשמרה ✓');
  };

  const copyPrompt = async () => {
    const text = buildProductPrompt(data);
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

  const canShare = !!image && typeof navigator.canShare === 'function' && navigator.canShare({ files: [image.file] });
  const r = parsed.r;

  return (
    <Sheet open onClose={onClose} title={target ? `סריקת תווית: ${target.short || target.name}` : 'סריקת מוצר'}>
      <div className="scan">
        <section>
          <h3>1. צילום רשימת הרכיבים</h3>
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

        <section>
          <Field label="רשימת הרכיבים" hint="אפשר לתקן כאן טעויות בזיהוי, או להדביק טקסט שהעתקת מהתמונה באייפון.">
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
                <>
                  <button className="btn primary" onClick={() => !needName() && setRoutineFor({ p: fromText('active') })}>
                    הוספה לשגרה
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      if (needName()) return;
                      saveProduct(fromText('wishlist'));
                      finish('נשמר ברשימת המשאלות ✓');
                    }}
                  >
                    לרשימת המשאלות
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        <section className="claude-box">
          <h3>{inci.length >= 8 ? '3.' : '2.'} ניתוח מעמיק עם Claude (בחינם)</h3>
          <p className="small">Claude יקרא את התווית, יבדוק מה מתאים לעור שלך ולמוצרים שכבר יש לך, וימליץ איך ומתי להשתמש.</p>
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
              ושם: ➕ לצירוף תמונה של התווית, ואז הדבקת ההוראות ושליחה.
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
                <>
                  <button
                    className="btn primary"
                    onClick={() =>
                      setRoutineFor({
                        p: { ...toProduct(r), status: 'active' },
                        days: suggestedDays(r.usage),
                        slot: r.usage.timeOfDay === 'am' ? 'am' : r.usage.timeOfDay === 'pm' ? 'pm' : undefined,
                      })
                    }
                  >
                    הוספה לשגרה
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      saveProduct(toProduct(r));
                      finish('נשמר ברשימת המשאלות ✓');
                    }}
                  >
                    לרשימת המשאלות
                  </button>
                </>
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
              setDraft({ targetId, name: '', category: target?.category ?? 'serum', text: '', answer: '' });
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
