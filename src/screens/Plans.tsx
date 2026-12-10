import { useMemo, useState } from 'react';
import type { AppData, ChangeKind, Concern, PlannedChange, Product } from '../types';
import { useStore } from '../store';
import { Field, PageHeader, Segmented, Sheet } from '../components/ui';
import { GrowText } from '../components/GrowText';
import { AddToRoutine } from '../components/AddToRoutine';
import { CONFIDENCE_LABEL, CONCERN_METRIC, evaluateChange, nextChangeDate, type ChangeEval } from '../logic/evaluate';
import { endChange, inRoutine, moveChange, startChange } from '../logic/changes';
import { CONCERN_LABEL } from '../logic/kb';
import { baselineInfo, newId } from '../logic/routine';
import { daysBetween, fmtDate, toDay } from '../logic/dates';

export const KIND_LABEL: Record<ChangeKind, string> = { swap: 'החלפה', add: 'הוספה', stop: 'הפסקה', other: 'אחר' };
const FOCUS: Concern[] = (Object.keys(CONCERN_METRIC) as Concern[]).filter((c) => c in CONCERN_LABEL);

const pname = (data: AppData, id?: string) => {
  const p = data.products.find((x) => x.id === id);
  return p ? p.short || p.name : undefined;
};

/** What the planned-changes queue says right now (for the routine card and the Today banner). */
export function plansSummary(data: AppData, today = toDay()) {
  const running = data.plans.filter((c) => c.status === 'running');
  const queue = data.plans.filter((c) => c.status === 'planned');
  const next = queue[0];
  const when = nextChangeDate(data, today);
  return {
    running: running.map((c) => ({ c, ev: evaluateChange(data, c, today)! })),
    next: next ? { c: next, date: when.date, reason: when.reason, ready: !when.waitingFor && when.date <= today } : undefined,
    queue,
  };
}

/** "שבוע 2 מתוך 4–6". */
export const weekText = (c: PlannedChange, ev: ChangeEval) => `שבוע ${Math.min(ev.weeksRunning + 1, 99)} מתוך ${c.minWeeks}${c.maxWeeks ? `–${c.maxWeeks}` : ''}`;

export function Plans({ onBack }: { onBack: () => void }) {
  const { data, set } = useStore();
  const today = toDay();
  const s = useMemo(() => plansSummary(data, today), [data, today]);
  const [form, setForm] = useState<PlannedChange | 'new' | null>(null);
  const [starting, setStarting] = useState<PlannedChange | null>(null);
  const [ending, setEnding] = useState<PlannedChange | null>(null);
  const history = data.plans.filter((c) => c.status === 'done' || c.status === 'cancelled').reverse();

  return (
    <div className="page">
      <PageHeader title="שינויים מתוכננים" onBack={onBack} />
      <p className="muted small intro">
        משנים דבר אחד בכל פעם, ונותנים לכל שינוי מספיק זמן. ככה אפשר לדעת מה באמת השפיע. כל המוצרים שהתחלת לפני תחילת המעקב נבדקים רק כך: בניסוי של הפסקה או החלפה.
      </p>

      {s.running.map(({ c, ev }) => (
        <section key={c.id} className="card plan-running">
          <div className="plan-top">
            <span className="chip soft">{c.experiment ? '🧪 ניסוי פעיל' : 'שינוי פעיל'}</span>
            <span className="muted small">{weekText(c, ev)}</span>
          </div>
          <h2>{c.title}</h2>
          <p className="small muted">
            {changeLine(data, c)} · מאז {fmtDate(c.startDate!)}
          </p>
          <ChangeResults c={c} ev={ev} />
          <button className={`btn${ev.ready ? ' primary' : ''}`} onClick={() => setEnding(c)}>
            {ev.ready ? 'סיום וסיכום' : 'סיום מוקדם'}
          </button>
        </section>
      ))}

      {s.next && (
        <section className="card plan-next">
          <div className="plan-top">
            <span className="chip">הבא בתור</span>
            <span className="muted small">{s.next.ready ? 'אפשר להתחיל ✓' : `${s.next.reason}${s.next.date > today ? ` · ${fmtDate(s.next.date)}` : ''}`}</span>
          </div>
          <h2>{s.next.c.title}</h2>
          <p className="small muted">{changeLine(data, s.next.c)}</p>
          {s.next.c.details && <p className="small">{s.next.c.details}</p>}
          <button className={`btn${s.next.ready ? ' primary' : ''}`} onClick={() => setStarting(s.next!.c)}>
            {s.next.ready ? 'להתחיל עכשיו' : 'להתחיל מוקדם יותר'}
          </button>
        </section>
      )}

      <h3>בתור</h3>
      {s.queue.length === 0 && <p className="empty">אין שינויים בתור.</p>}
      <ol className="plan-queue">
        {s.queue.map((c, i) => (
          <li key={c.id} className="card plan-item">
            <button className="plan-item-main" onClick={() => setForm(c)}>
              <b>
                {i + 1}. {c.title}
              </b>
              <span className="muted small">
                {KIND_LABEL[c.kind]} · {c.minWeeks}
                {c.maxWeeks ? `–${c.maxWeeks}` : ''} שבועות{c.experiment ? ' · 🧪 ניסוי' : ''}
              </span>
            </button>
            <span className="plan-arrows">
              <button className="icon-btn" disabled={i === 0} aria-label="למעלה" onClick={() => set('plans', moveChange(data.plans, c.id, -1))}>
                ↑
              </button>
              <button className="icon-btn" disabled={i === s.queue.length - 1} aria-label="למטה" onClick={() => set('plans', moveChange(data.plans, c.id, 1))}>
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
      <button className="btn ghost" onClick={() => setForm('new')}>
        + שינוי חדש
      </button>

      {history.length > 0 && (
        <details className="plan-history">
          <summary>שינויים שהסתיימו ({history.length})</summary>
          <ul>
            {history.map((c) => (
              <li key={c.id}>
                <b>{c.title}</b>
                <span className="muted small">
                  {c.status === 'cancelled' ? ' · בוטל' : ` · ${fmtDate(c.startDate!)} עד ${fmtDate(c.endDate!)}`}
                </span>
                {c.conclusion && <p className="small">{c.conclusion}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {form && <ChangeForm initial={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {starting && <StartSheet c={starting} onClose={() => setStarting(null)} />}
      {ending && <EndSheet c={ending} onClose={() => setEnding(null)} />}
    </div>
  );
}

function changeLine(data: AppData, c: PlannedChange): string {
  const from = pname(data, c.fromId);
  const to = pname(data, c.toId) ?? c.toName;
  if (c.kind === 'swap') return `${to ?? 'מוצר חדש (עוד לא נבחר)'} במקום ${from ?? '?'}`;
  if (c.kind === 'stop') return `הפסקה של ${from ?? '?'}`;
  if (c.kind === 'add') return `הוספה של ${to ?? 'עוד לא נבחר'}`;
  return KIND_LABEL.other;
}

export function ChangeResults({ c, ev }: { c: PlannedChange; ev: ChangeEval }) {
  return (
    <div className="change-results">
      {!ev.ready && <p className="small">ממשיכים כרגיל וממלאים צ׳ק-אין. אפשר לסכם בעוד {ev.weeksLeft} שבועות.</p>}
      {ev.irritation?.warn && <p className="flag">⚠️ גירוי, צריבה או אדמומיות ב-{ev.irritation.days} ימים מאז השינוי. אם זה ממשיך, כדאי לעצור.</p>}
      {c.focus.length > 0 && (
        <ul className="result-list">
          {ev.results.map((r) => (
            <li key={r.metric} className={r.comparison ? `res-${r.comparison.direction}` : ''}>
              {r.text}
              {r.comparison && <span className="muted small"> · {CONFIDENCE_LABEL[r.comparison.confidence]}</span>}
            </li>
          ))}
        </ul>
      )}
      {ev.stepUp && <p className={`small${ev.stepUp.ready && ev.stepUp.ok ? ' ok-line' : ''}`}>{ev.stepUp.text}</p>}
      {ev.caveats.map((t) => (
        <p key={t} className="muted small">
          ℹ️ {t}
        </p>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function StartSheet({ c, onClose }: { c: PlannedChange; onClose: () => void }) {
  const { data, get, set, toast } = useStore();
  const today = toDay();
  const from = data.products.find((p) => p.id === c.fromId);
  const sameKind = (p: Product) => !!from && p.category === from.category;
  // Same type first (a sunscreen for a sunscreen); default to "new product" when there is none.
  const options = data.products.filter((p) => p.id !== c.fromId && p.status !== 'active').sort((x, y) => Number(sameKind(y)) - Number(sameKind(x)));
  const needsProduct = (c.kind === 'swap' || c.kind === 'add') && !c.toId;
  const [pick, setPick] = useState<string>(options.find(sameKind)?.id ?? (from ? 'new' : options[0]?.id || 'new'));
  const [newName, setNewName] = useState('');
  const [addFor, setAddFor] = useState<Product | null>(null);

  const warnings = (): boolean => {
    const b = baselineInfo(data.meta.baselineStart, today);
    if (b?.active && !confirm(`תקופת הבסיס עוד לא נגמרה (נשארו ${b.daysLeft} ימים). אם משנים עכשיו, יהיה פחות למה להשוות. להתחיל בכל זאת?`)) return false;
    const other = data.plans.find((x) => x.status === 'running');
    if (other && !confirm(`"${other.title}" עוד רץ. שני שינויים באותו זמן אי אפשר להפריד: לא נדע מה השפיע. להתחיל בכל זאת?`)) return false;
    if (from && !inRoutine(data.routine, from.id) && c.kind !== 'add') alert(`${from.short || from.name} לא נמצא כרגע בשגרה, אז השגרה לא תשתנה. אפשר לעדכן אותה ידנית.`);
    return true;
  };

  const apply = (opts: { toId?: string; newProduct?: Product }) => {
    const d = get();
    const r = startChange(d, c.id, opts, today);
    set('products', r.products);
    set('routine', r.routine);
    set('plans', r.plans);
    toast('השינוי התחיל ✓ מעכשיו האפליקציה עוקבת');
    onClose();
  };

  const go = () => {
    if (!warnings()) return;
    let opts: { toId?: string; newProduct?: Product } = {};
    if (needsProduct) {
      if (pick === 'new') {
        if (!newName.trim()) return alert('צריך לכתוב את שם המוצר החדש.');
        opts = { newProduct: { id: newId(), name: newName.trim(), category: from?.category ?? 'other', actives: [], status: 'wishlist', createdAt: new Date().toISOString() } };
      } else opts = { toId: pick };
    }
    const toProduct = opts.newProduct ?? data.products.find((p) => p.id === (opts.toId ?? c.toId));
    if (c.kind === 'add' && toProduct) {
      // Choose the days first; the sheet saves the product and the routine.
      if (opts.newProduct) set('products', [...get().products, opts.newProduct]);
      set('plans', get().plans.map((x) => (x.id === c.id ? { ...x, toId: toProduct.id } : x)));
      setAddFor(toProduct);
      return;
    }
    apply(opts);
  };

  if (addFor)
    return (
      <AddToRoutine
        product={addFor}
        onClose={onClose}
        onDone={() => {
          const r = startChange(get(), c.id, { toId: addFor.id }, today);
          set('products', r.products);
          set('plans', r.plans);
        }}
      />
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={`להתחיל: ${c.title}`}
      footer={
        <button className="btn primary" onClick={go}>
          להתחיל היום
        </button>
      }
    >
      <p>{changeLine(data, c)}</p>
      {needsProduct && (
        <Field label={c.toName ? `איזה מוצר? (${c.toName})` : 'איזה מוצר?'}>
          <select value={pick} onChange={(e) => setPick(e.target.value)}>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.status === 'wishlist' ? ' (משאלות)' : ''}
              </option>
            ))}
            <option value="new">מוצר חדש…</option>
          </select>
        </Field>
      )}
      {needsProduct && pick === 'new' && (
        <Field label="שם המוצר החדש" hint="אפשר לסרוק את התווית שלו אחר כך, בלשונית מוצרים.">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} dir="auto" />
        </Field>
      )}
      <ul className="small start-list">
        {c.kind === 'swap' && <li>המוצר החדש ייכנס במקום הישן בכל הימים בשגרה.</li>}
        {c.kind === 'stop' && <li>המוצר יוצא מהשגרה בכל הימים.</li>}
        <li>כל השאר נשאר בדיוק אותו דבר עד הסוף.</li>
        <li>
          אחרי {c.minWeeks}
          {c.maxWeeks ? `–${c.maxWeeks}` : ''} שבועות האפליקציה תשווה ותציע לסכם.
        </li>
        <li>ממשיכים למלא צ׳ק-אין יומי. זה מה שמאפשר להשוות.</li>
      </ul>
    </Sheet>
  );
}

function EndSheet({ c, onClose }: { c: PlannedChange; onClose: () => void }) {
  const { data, get, set, toast } = useStore();
  const ev = evaluateChange(data, c)!;
  const [conclusion, setConclusion] = useState('');
  const from = pname(data, c.fromId);
  const to = pname(data, c.toId);

  const finish = (revert: boolean) => {
    if (!ev.ready && !confirm(`עברו רק ${daysBetween(c.startDate!, toDay()) + 1} ימים, פחות מהזמן המתוכנן. לסיים בכל זאת?`)) return;
    const r = endChange(get(), c.id, { revert, conclusion: conclusion.trim() || undefined });
    set('products', r.products);
    set('routine', r.routine);
    set('plans', r.plans);
    toast(revert ? 'חזרת למה שהיה ✓' : 'השינוי נשאר ✓');
    onClose();
  };

  const keep = c.kind === 'swap' ? `להישאר עם ${to}` : c.kind === 'stop' ? `להמשיך בלי ${from}` : c.kind === 'add' ? `להשאיר את ${to}` : 'סיום';
  const back = c.kind === 'swap' ? `לחזור ל-${from}` : c.kind === 'stop' ? `להחזיר את ${from}` : c.kind === 'add' ? `להוציא את ${to}` : null;

  return (
    <Sheet
      open
      onClose={onClose}
      title={`סיכום: ${c.title}`}
      footer={
        <div className="row-btns">
          <button className="btn primary" onClick={() => finish(false)}>
            {keep}
          </button>
          {back && (
            <button className="btn" onClick={() => finish(true)}>
              {back}
            </button>
          )}
        </div>
      }
    >
      <p className="muted small">{weekText(c, ev)}</p>
      <ChangeResults c={c} ev={ev} />
      <Field label="מה החלטת? (לא חובה)">
        <GrowText rows={2} value={conclusion} onChange={(e) => setConclusion(e.target.value)} />
      </Field>
    </Sheet>
  );
}

function ChangeForm({ initial, onClose }: { initial?: PlannedChange; onClose: () => void }) {
  const { data, set } = useStore();
  const [c, setC] = useState<PlannedChange>(
    initial ?? { id: newId(), kind: 'swap', title: '', experiment: true, focus: ['acne'], minWeeks: 4, maxWeeks: 6, status: 'planned', createdAt: new Date().toISOString() },
  );
  const up = (patch: Partial<PlannedChange>) => setC((x) => ({ ...x, ...patch }));
  const active = data.products.filter((p) => p.status === 'active');
  const others = data.products.filter((p) => p.status !== 'active');

  const save = () => {
    const title = c.title.trim() || (c.kind === 'other' ? '' : `${KIND_LABEL[c.kind]}: ${changeLine(data, c)}`);
    if (!title) return alert('צריך לתת לשינוי שם.');
    if ((c.kind === 'swap' || c.kind === 'stop') && !c.fromId) return alert('צריך לבחור איזה מוצר יוצא.');
    const next = { ...c, title, minWeeks: Math.max(1, c.minWeeks || 1) };
    set('plans', initial ? data.plans.map((x) => (x.id === c.id ? next : x)) : [...data.plans, next]);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'עריכת שינוי' : 'שינוי חדש'}
      footer={
        <div className="row-btns">
          <button className="btn primary" onClick={save}>
            שמירה
          </button>
          {initial && (
            <button
              className="btn danger-ghost"
              onClick={() => {
                if (!confirm('להוריד את השינוי מהתור?')) return;
                set('plans', data.plans.map((x) => (x.id === c.id ? { ...x, status: 'cancelled' } : x)));
                onClose();
              }}
            >
              הורדה מהתור
            </button>
          )}
        </div>
      }
    >
      <div className="form">
        <Segmented<ChangeKind> value={c.kind} onChange={(kind) => up({ kind })} options={(Object.keys(KIND_LABEL) as ChangeKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
        <Field label="שם" hint={c.kind === 'other' ? undefined : 'אם משאירים ריק, השם ייווצר לבד'}>
          <input value={c.title} onChange={(e) => up({ title: e.target.value })} />
        </Field>
        {(c.kind === 'swap' || c.kind === 'stop') && (
          <Field label="איזה מוצר יוצא">
            <select value={c.fromId ?? ''} onChange={(e) => up({ fromId: e.target.value || undefined })}>
              <option value="">בחירה…</option>
              {active.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(c.kind === 'swap' || c.kind === 'add') && (
          <>
            <Field label="איזה מוצר נכנס">
              <select value={c.toId ?? ''} onChange={(e) => up({ toId: e.target.value || undefined })}>
                <option value="">עוד לא נבחר</option>
                {others.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status === 'wishlist' ? ' (משאלות)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            {!c.toId && (
              <Field label="תיאור (עד שבוחרים מוצר)">
                <input value={c.toName ?? ''} onChange={(e) => up({ toName: e.target.value || undefined })} placeholder="למשל: קרם הגנה שלא סותם נקבוביות" />
              </Field>
            )}
          </>
        )}
        <div className="field">
          <span className="field-label">מה בודקים</span>
          <div className="chips-row">
            {FOCUS.map((f) => (
              <button key={f} className={`toggle-chip${c.focus.includes(f) ? ' on' : ''}`} onClick={() => up({ focus: c.focus.includes(f) ? c.focus.filter((x) => x !== f) : [...c.focus, f] })}>
                {CONCERN_LABEL[f]}
              </button>
            ))}
          </div>
        </div>
        <div className="two">
          <Field label="לפחות (שבועות)">
            <input type="number" inputMode="numeric" min={1} max={52} value={c.minWeeks || ''} onChange={(e) => up({ minWeeks: Number(e.target.value) })} />
          </Field>
          <Field label="עד (שבועות, לא חובה)">
            <input type="number" inputMode="numeric" min={1} max={52} value={c.maxWeeks ?? ''} onChange={(e) => up({ maxWeeks: e.target.value ? Number(e.target.value) : undefined })} />
          </Field>
        </div>
        <button className={`toggle-chip${c.experiment ? ' on' : ''}`} onClick={() => up({ experiment: !c.experiment })}>
          🧪 ניסוי: לא מתחילים שינוי אחר עד שמסכמים אותו
        </button>
        <Field label="פרטים (לא חובה)">
          <GrowText rows={3} value={c.details ?? ''} onChange={(e) => up({ details: e.target.value || undefined })} />
        </Field>
      </div>
    </Sheet>
  );
}
