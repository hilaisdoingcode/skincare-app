import { useState } from 'react';
import type { PhotoView } from '../types';
import { useStore } from '../store';
import { Segmented } from '../components/ui';
import { VIEW_LABEL } from '../components/Camera';
import { usePhoto } from '../components/usePhoto';
import { daysBetween, fmtDate, fmtSpan } from '../logic/dates';

type Mode = 'side' | 'slider';

export function PhotoCompare() {
  const { data } = useStore();
  const [view, setView] = useState<PhotoView>('front');
  const dates = Object.keys(data.weekly)
    .filter((d) => data.weekly[d].photos[view])
    .sort();
  const [a, setA] = useState<string>('');
  const [b, setB] = useState<string>('');
  const [mode, setMode] = useState<Mode>('slider');
  const [pos, setPos] = useState(50);

  const dateA = dates.includes(a) ? a : dates[0];
  const dateB = dates.includes(b) ? b : dates[dates.length - 1];
  const photoA = usePhoto(dateA ? data.weekly[dateA].photos[view] : undefined);
  const photoB = usePhoto(dateB ? data.weekly[dateB].photos[view] : undefined);

  if (dates.length === 0)
    return (
      <div className="checkin">
        <Segmented<PhotoView> value={view} onChange={setView} options={(['front', 'left', 'right'] as PhotoView[]).map((v) => ({ value: v, label: VIEW_LABEL[v] }))} />
        <p className="empty">עוד אין תמונות {VIEW_LABEL[view] === 'חזית' ? 'חזית' : `של ${VIEW_LABEL[view]}`}. הן נוספות בצ׳ק-אין השבועי.</p>
      </div>
    );

  const select = (value: string, onChange: (v: string) => void, label: string) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {dates.map((d) => (
          <option key={d} value={d}>
            {fmtDate(d)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="checkin">
      <Segmented<PhotoView> value={view} onChange={setView} options={(['front', 'left', 'right'] as PhotoView[]).map((v) => ({ value: v, label: VIEW_LABEL[v] }))} />
      <div className="two">
        {select(dateA, setA, 'לפני')}
        {select(dateB, setB, 'אחרי')}
      </div>
      {dateA && dateB && dateA !== dateB && <div className="muted small center">הפרש של {fmtSpan(Math.abs(daysBetween(dateA, dateB)))}</div>}
      <Segmented<Mode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'slider', label: 'פס הזזה' },
          { value: 'side', label: 'זו לצד זו' },
        ]}
      />

      {mode === 'side' ? (
        <div className="side-by-side">
          <figure>
            {photoA && <img src={photoA.dataUrl} alt={`לפני, ${fmtDate(dateA)}`} />}
            <figcaption>{fmtDate(dateA)}</figcaption>
          </figure>
          <figure>
            {photoB && <img src={photoB.dataUrl} alt={`אחרי, ${fmtDate(dateB)}`} />}
            <figcaption>{fmtDate(dateB)}</figcaption>
          </figure>
        </div>
      ) : (
        <div className="slider-wrap" dir="ltr">
          <div className="slider-stage">
            {photoB && <img src={photoB.dataUrl} alt={`אחרי, ${fmtDate(dateB)}`} />}
            {photoA && (
              <div className="slider-top" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
                <img src={photoA.dataUrl} alt={`לפני, ${fmtDate(dateA)}`} />
              </div>
            )}
            <div className="slider-line" style={{ left: `${pos}%` }} />
            <span className="slider-tag left">{fmtDate(dateA)}</span>
            <span className="slider-tag right">{fmtDate(dateB)}</span>
          </div>
          <input className="slider-range" type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="הזזה בין התמונות" />
        </div>
      )}
    </div>
  );
}
