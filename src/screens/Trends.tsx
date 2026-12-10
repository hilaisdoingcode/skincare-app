import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Segmented } from '../components/ui';
import { ChartKey, TrendChart } from '../components/TrendChart';
import { EvalCard } from '../components/EvalCard';
import { DeepAnalysis } from '../components/DeepAnalysis';
import { evaluateProduct, METRICS, type MetricKey, type Recommendation } from '../logic/evaluate';
import { weeklyTable } from '../logic/trends';
import { addDays, fmtDate, toDay } from '../logic/dates';

type Range = '30' | '90' | 'all';
const ORDER: MetricKey[] = ['pimples', 'red', 'white', 'comedones', 'tone', 'spots', 'glow', 'texture', 'firmness', 'underEye'];
const REC_RANK: Record<Recommendation, number> = { stop: 0, swap: 1, continue: 2, wait: 3, experiment: 4, none: 5 };
const r1 = (v: number) => (Math.round(v * 10) / 10).toString();

export function Trends() {
  const { data } = useStore();
  const today = toDay();
  const [metric, setMetric] = useState<MetricKey>('pimples');
  const [range, setRange] = useState<Range>('30');
  const [deep, setDeep] = useState(false);
  const first = Object.keys(data.daily).sort()[0] ?? today;
  const from = range === 'all' ? [first, addDays(today, -13)].sort()[0] : addDays(today, -Number(range) + 1);
  const m = METRICS[metric];
  const table = useMemo(() => weeklyTable(data, metric, from, today), [data, metric, from, today]);

  const evals = useMemo(
    () =>
      data.products
        .filter((p) => p.status === 'active' || (p.stopDate && p.stopDate >= addDays(today, -60)))
        .map((p) => ({ p, ev: evaluateProduct(data, p.id, today) }))
        .sort((a, b) => REC_RANK[a.ev.recommendation] - REC_RANK[b.ev.recommendation]),
    [data, today],
  );

  return (
    <div className="trends">
      <div className="metric-chips">
        {ORDER.map((k) => (
          <button key={k} className={`toggle-chip${metric === k ? ' on' : ''}`} onClick={() => setMetric(k)}>
            {METRICS[k].label}
          </button>
        ))}
      </div>
      <Segmented<Range>
        value={range}
        onChange={setRange}
        options={[
          { value: '30', label: '30 ימים' },
          { value: '90', label: '90 ימים' },
          { value: 'all', label: 'הכול' },
        ]}
      />
      <section className="card chart-card">
        <h2>{m.label}</h2>
        <p className="muted small">
          {m.scale ? '1 עד 5, גבוה יותר = טוב יותר' : 'מספר ביום, נמוך יותר = טוב יותר'} · אפשר לגעת בגרף כדי לראות יום
        </p>
        <TrendChart metric={metric} from={from} to={today} />
        <ChartKey from={from} to={today} daily={m.source === 'daily'} />
        {table.length > 0 && (
          <details className="week-table">
            <summary>טבלה לפי שבועות</summary>
            <table>
              <thead>
                <tr>
                  <th>שבוע מ-</th>
                  <th>ממוצע</th>
                  <th>{m.source === 'daily' ? 'ימים' : 'צ׳ק-אינים'}</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.week}>
                    <td>{fmtDate(r.week)}</td>
                    <td>{r1(r.avg)}</td>
                    <td>{r.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      <section>
        <h2 className="section-title">מה עובד?</h2>
        <p className="muted small">
          לכל מוצר: מה השתנה מאז שהתחלת, בהשוואה לתקופה שלפניו, אחרי שמורידים את ההשפעה של שלב המחזור. מוצרים שהתחלת לפני תחילת המעקב אפשר לבדוק רק בניסוי.
        </p>
        <div className="eval-list">
          {evals.map(({ p, ev }) => (
            <EvalCard key={p.id} product={p} ev={ev} />
          ))}
        </div>
      </section>

      <button className="card deep-cta" onClick={() => setDeep(true)}>
        <b>🔎 ניתוח מעמיק עם Claude</b>
        <span className="muted small">סיכום של כל הנתונים שלך, ו-Claude מחזיר תובנות והמלצות (בחינם, בהעתק-הדבק)</span>
      </button>
      {deep && <DeepAnalysis onClose={() => setDeep(false)} />}
    </div>
  );
}
