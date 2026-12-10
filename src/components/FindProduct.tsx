import { useState } from 'react';
import { decoderUrl, findByBarcode, findByName, LookupError, normalizeBarcode, type FoundProduct } from '../logic/lookup';
import { readBarcode } from '../logic/barcode';
import { CATEGORY_LABEL } from '../logic/routine';

export type FindMode = 'barcode' | 'name' | 'photo';

const errorText = (e: unknown) => (e instanceof LookupError ? e.message : 'משהו השתבש בחיפוש. אפשר לנסות שוב.');

/** Find a product's ingredient list by barcode or name, in the open product database. */
export function FindProduct({
  mode,
  setMode,
  query,
  setQuery,
  onFound,
}: {
  mode: 'barcode' | 'name';
  setMode: (m: FindMode) => void;
  query: string;
  setQuery: (q: string) => void;
  onFound: (p: FoundProduct) => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState<FoundProduct | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [results, setResults] = useState<FoundProduct[] | null>(null);

  const reset = () => {
    setError('');
    setFound(null);
    setNotFound(false);
  };

  const pick = (p: FoundProduct) => {
    setFound(p);
    onFound(p);
  };

  const lookupCode = async (raw: string) => {
    const c = normalizeBarcode(raw);
    reset();
    if (!c) {
      setError('מספר ברקוד הוא 8 עד 14 ספרות (המספר שמתחת לפסים).');
      return;
    }
    setCode(c);
    setBusy('מחפשת במאגר…');
    try {
      const p = await findByBarcode(c);
      if (p) pick(p);
      else setNotFound(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setBusy('קוראת את הברקוד…');
    try {
      const c = await readBarcode(file);
      if (!c) {
        setBusy('');
        setError('לא מצאתי ברקוד בתמונה. כדאי לצלם קרוב וישר, כך שהפסים חדים וממלאים את רוב התמונה. אפשר גם להקליד את המספר שמתחת לפסים.');
        return;
      }
      await lookupCode(c);
    } catch {
      setBusy('');
      setError('לא הצלחתי לקרוא את הברקוד. אפשר להקליד את המספר שמתחת לפסים.');
    }
  };

  const searchName = async (q = query) => {
    if (q.trim().length < 3) {
      setError('כדאי לכתוב את שם המוצר, ואם אפשר גם את המותג.');
      return;
    }
    reset();
    setResults(null);
    setBusy('מחפשת במאגר…');
    try {
      setResults(await findByName(q));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const toName = (q: string) => {
    setQuery(q);
    setMode('name');
    setResults(null);
    reset();
    if (q.trim()) void searchName(q);
  };

  const withList = results?.filter((r) => r.inci) ?? [];
  // Offer INCIDecoder when there's a name to look for and no list yet.
  const decoderQuery = found ? (found.inci ? '' : [found.brand, found.name].filter(Boolean).join(' ')) : mode === 'name' || notFound ? query : '';

  return (
    <div className="find">
      {mode === 'barcode' ? (
        <>
          <p className="muted small">מצלמים את הברקוד שעל האריזה, קרוב וישר. אפשר גם להקליד את המספר שמתחת לפסים.</p>
          <label className={`btn big${busy ? ' disabled' : ''}`}>
            ▥ צילום הברקוד
            <input type="file" accept="image/*" hidden disabled={!!busy} onChange={(e) => (fromPhoto(e.target.files?.[0]), (e.target.value = ''))} />
          </label>
          <form
            className="find-row"
            onSubmit={(e) => {
              e.preventDefault();
              void lookupCode((e.currentTarget.elements[0] as HTMLInputElement).value);
            }}
          >
            <input inputMode="numeric" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="3606000537750" aria-label="מספר הברקוד" />
            <button className="btn" disabled={!!busy}>
              חיפוש
            </button>
          </form>
        </>
      ) : (
        <form
          className="find-row"
          onSubmit={(e) => {
            e.preventDefault();
            void searchName((e.currentTarget.elements[0] as HTMLInputElement).value);
          }}
        >
          <input dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="CeraVe Foaming Cleanser" aria-label="שם המוצר והמותג" />
          <button className="btn" disabled={!!busy}>
            חיפוש
          </button>
        </form>
      )}

      {busy && <p className="find-busy">{busy}</p>}
      {error && <p className="error-text">{error}</p>}

      {notFound && (
        <div className="flag">
          <p>הברקוד הזה לא נמצא במאגר. הרבה מוצרים שנמכרים בארץ עוד לא נמצאים בו.</p>
          <div className="row-btns">
            <button className="btn small" onClick={() => toName('')}>
              חיפוש לפי שם
            </button>
            <button className="btn small" onClick={() => setMode('photo')}>
              צילום הרכיבים
            </button>
          </div>
        </div>
      )}

      {found && (
        <div className="found-card">
          <div className="found-top">
            <span className="found-check">✓</span>
            <span className="grow">
              <b dir="auto">{found.name}</b>
              <span className="muted small">
                {[found.brand, found.quantity, found.category && CATEGORY_LABEL[found.category]].filter(Boolean).join(' · ')}
              </span>
            </span>
          </div>
          {found.inci ? (
            <p className="small">רשימת הרכיבים מולאה למטה. כדאי להציץ באריזה שהיא אותה גרסה.</p>
          ) : null}
          {mode === 'name' && results && results.length > 1 && (
            <button className="link-btn small" onClick={() => setFound(null)}>
              לא זה? חזרה לתוצאות
            </button>
          )}
          {!found.inci && (
            <>
              <p className="small">המוצר נמצא, אבל במאגר אין לו רשימת רכיבים.</p>
              <div className="row-btns">
                <button className="btn small" onClick={() => toName([found.brand, found.name].filter(Boolean).join(' '))}>
                  חיפוש הרכיבים לפי השם
                </button>
                <button className="btn small" onClick={() => setMode('photo')}>
                  צילום הרכיבים
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'name' && results && !found && (
        <>
          {results.length === 0 && <p className="flag">לא מצאתי מוצר בשם הזה. אפשר לנסות שם קצר יותר, עם המותג, או לבקש מ-Claude למטה.</p>}
          {results.length > 0 && withList.length === 0 && <p className="flag">מצאתי את המוצר, אבל בלי רשימת רכיבים. אפשר לבחור אותו בכל זאת, ולבקש מ-Claude למטה להשלים את הרכיבים.</p>}
          {results.length > 0 && (
            <ul className="find-list">
              {results.map((r) => (
                <li key={`${r.code}-${r.name}`}>
                  <button onClick={() => pick(r)}>
                    <span className="grow">
                      <b dir="auto">{r.name}</b>
                      <span className="muted small">{[r.brand, r.quantity].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className={`chip ${r.inci ? 'rec-ok' : 'rec-plain'}`}>{r.inci ? 'יש רכיבים' : 'בלי רכיבים'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {decoderQuery.trim().length >= 3 && (
        <div className="decoder">
          <a className="btn small" href={decoderUrl(decoderQuery)} target="_blank" rel="noreferrer">
            🔎 חיפוש ב-INCIDecoder
          </a>
          <span className="muted small">שם פותחים את המוצר, מסמנים ומעתיקים את רשימת הרכיבים (Ingredients overview), חוזרים לכאן ולוחצים "📋 הדבקת רכיבים".</span>
        </div>
      )}

      <p className="muted tiny">החיפוש נעשה במאגר הפתוח Open Beauty Facts. נשלח אליו רק הברקוד או השם, בלי שום פרט עלייך. המידע שם נכתב בידי מתנדבים.</p>
    </div>
  );
}
