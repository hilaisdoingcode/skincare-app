import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { METRICS, phaseOn, series, type MetricKey, type Point } from '../logic/evaluate';
import { markers, preBands, smooth, yRange } from '../logic/trends';
import { addDays, daysBetween, fmtDate } from '../logic/dates';
import { SCALES } from '../logic/scales';

const H = 220;
const PAD = { l: 28, r: 36, t: 26, b: 26 };
const short = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`;
const r1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** One metric over time: daily points, a smoothed line, pre-period bands and numbered product markers. */
export function TrendChart({ metric, from, to }: { metric: MetricKey; from: string; to: string }) {
  const { data } = useStore();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setW(el.clientWidth || 340);
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 340));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = METRICS[metric];
  const pts = useMemo(() => series(data, metric, from, to), [data, metric, from, to]);
  const line = useMemo(() => (m.source === 'daily' ? smooth(pts) : pts), [pts, m.source]);
  const bands = useMemo(() => preBands(data, from, to), [data, from, to]);
  const marks = useMemo(() => markers(data, from, to), [data, from, to]);
  const [y0, y1] = yRange(metric, pts);
  const span = Math.max(1, daysBetween(from, to));
  const plotW = Math.max(10, w - PAD.l - PAD.r);
  const x = (d: string) => PAD.l + (daysBetween(from, d) / span) * plotW;
  const y = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const yTicks = m.scale ? [1, 2, 3, 4, 5] : [0, y1 / 2, y1];
  const xTicks = [0, 1, 2, 3].map((i) => addDays(from, Math.round((span * i) / 3)));
  const path = line.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const last = line[line.length - 1];

  if (pts.length < 2)
    return (
      <div className="chart-empty">
        {m.source === 'daily' ? 'צריך לפחות כמה ימים של צ׳ק-אין כדי לראות מגמה.' : 'צריך לפחות שני צ׳ק-אינים שבועיים כדי לראות מגמה.'}
      </div>
    );

  const pick = (clientX: number) => {
    const rect = wrap.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(pts[best].date) - px)) best = i;
    });
    setHover(best);
  };
  const hp: Point | null = hover != null ? pts[hover] : null;
  const hs = hp ? line.find((p) => p.date === hp.date) : undefined;
  const phase = hp ? phaseOn(data, hp.date) : null;
  const valueText = (v: number) => (m.scale ? `${v} · ${SCALES[metric as keyof typeof SCALES]?.labels[v - 1] ?? ''}` : `${v}`);

  return (
    <div className="chart" ref={wrap}>
      <svg
        width={w}
        height={H}
        viewBox={`0 0 ${w} ${H}`}
        role="img"
        aria-label={`${m.label} לאורך זמן`}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      >
        {bands.map(([a, b]) => (
          <rect key={a} className="ch-band" x={x(a)} y={PAD.t} width={Math.max(2, x(addDays(b, 1)) - x(a))} height={H - PAD.t - PAD.b} />
        ))}
        {yTicks.map((t) => (
          <g key={t}>
            <line className="ch-grid" x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} />
            <text className="ch-tick" x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
              {r1(t)}
            </text>
          </g>
        ))}
        {xTicks.map((d, i) => (
          <text key={d + i} className="ch-tick" x={x(d)} y={H - 8} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>
            {short(d)}
          </text>
        ))}
        {marks.map((mk) => (
          <g key={mk.date}>
            <line className="ch-mark" x1={x(mk.date)} x2={x(mk.date)} y1={PAD.t - 4} y2={H - PAD.b} />
            <circle className="ch-mark-dot" cx={x(mk.date)} cy={PAD.t - 12} r={8} />
            <text className="ch-mark-n" x={x(mk.date)} y={PAD.t - 8.5} textAnchor="middle">
              {mk.n}
            </text>
          </g>
        ))}
        {pts.map((p) => (
          <circle key={p.date} className="ch-dot" cx={x(p.date)} cy={y(p.value)} r={3.5} />
        ))}
        <path className="ch-line" d={path} />
        {last && (
          <>
            <circle className="ch-end" cx={x(last.date)} cy={y(last.value)} r={4.5} />
            <text className="ch-end-label" x={x(last.date) + 8} y={y(last.value) + 4}>
              {r1(last.value)}
            </text>
          </>
        )}
        {hp && (
          <>
            <line className="ch-cross" x1={x(hp.date)} x2={x(hp.date)} y1={PAD.t} y2={H - PAD.b} />
            <circle className="ch-hover" cx={x(hp.date)} cy={y(hp.value)} r={6} />
          </>
        )}
      </svg>
      {hp && (
        <div className="ch-tip" style={{ left: Math.min(Math.max(x(hp.date) - 80, 0), w - 160) }}>
          <b>{fmtDate(hp.date)}</b>
          <span>
            {m.label}: {valueText(hp.value)}
          </span>
          {hs && m.source === 'daily' && <span className="muted">ממוצע שבוע: {r1(hs.value)}</span>}
          {phase === 'pre' && <span className="muted">🌸 שבוע לפני מחזור</span>}
          {phase === 'period' && <span className="muted">🌸 מחזור</span>}
        </div>
      )}
    </div>
  );
}

/** The key under the chart, and what each numbered marker is. */
export function ChartKey({ from, to, daily }: { from: string; to: string; daily: boolean }) {
  const { data } = useStore();
  const marks = markers(data, from, to);
  return (
    <div className="chart-key">
      <div className="key-row">
        <span>
          <i className="k-dot" /> {daily ? 'כל יום' : 'כל שבוע'}
        </span>
        {daily && (
          <span>
            <i className="k-line" /> ממוצע של שבוע
          </span>
        )}
        <span>
          <i className="k-band" /> שבוע לפני מחזור
        </span>
      </div>
      {marks.length > 0 && (
        <ol className="mark-list">
          {marks.map((mk) => (
            <li key={mk.date}>
              <span className="mark-n">{mk.n}</span>
              <span>
                {fmtDate(mk.date)} · {mk.lines.join(' · ')}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
