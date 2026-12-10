import { useState } from 'react';
import type { Photo, PhotoView, WeeklyCheckin as Weekly } from '../types';
import { useStore } from '../store';
import { Scale } from '../components/inputs';
import { Camera, VIEW_LABEL, type Shot } from '../components/Camera';
import { rememberPhoto, usePhoto } from '../components/usePhoto';
import { deletePhoto, putPhoto } from '../data/db';
import { SCALES, type ScaleKey } from '../logic/scales';
import { daysBetween, fmtDate, fmtLong, toDay } from '../logic/dates';
import { newId } from '../logic/routine';

const VIEWS: PhotoView[] = ['front', 'left', 'right'];
const WEEKLY_SCALES: ScaleKey[] = ['firmness', 'texture', 'underEye'];

/** The latest weekly check-in date, and whether a new one is due (7+ days). */
export function weeklyStatus(weekly: Record<string, Weekly>, today = toDay()) {
  const last = Object.keys(weekly).sort().pop();
  return { last, due: !last || daysBetween(last, today) >= 7, daysSince: last ? daysBetween(last, today) : null };
}

function Thumb({ id, shot }: { id?: string; shot?: Shot }) {
  const photo = usePhoto(shot ? undefined : id);
  const src = shot?.dataUrl ?? photo?.dataUrl;
  return src ? <img className="thumb-img" src={src} alt="" /> : <span className="thumb-empty">📷</span>;
}

export function WeeklyCheckinForm({ onSaved }: { onSaved?: () => void }) {
  const { data, set, toast } = useStore();
  const today = toDay();
  const { last } = weeklyStatus(data.weekly, today);
  const existing = data.weekly[today];
  const prev = last ? data.weekly[last] : undefined;
  const [w, setW] = useState<Weekly>(
    existing ?? { date: today, firmness: prev?.firmness ?? 3, texture: prev?.texture ?? 3, underEye: prev?.underEye ?? 3, photos: {}, savedAt: '' },
  );
  const [shots, setShots] = useState<Partial<Record<PhotoView, Shot>>>({});
  const [removed, setRemoved] = useState<PhotoView[]>([]);
  const [camera, setCamera] = useState<PhotoView | null>(null);
  const [saving, setSaving] = useState(false);

  const has = (v: PhotoView) => !!shots[v] || (!!w.photos[v] && !removed.includes(v));

  const save = async () => {
    setSaving(true);
    try {
      const photos = { ...w.photos };
      for (const v of VIEWS) {
        const shot = shots[v];
        const old = photos[v];
        if ((shot || removed.includes(v)) && old) {
          await deletePhoto(old);
          delete photos[v];
        }
        if (shot) {
          const p: Photo = { id: newId(), date: today, view: v, ...shot };
          await putPhoto(p);
          rememberPhoto(p);
          photos[v] = p.id;
        }
      }
      set('weekly', { ...data.weekly, [today]: { ...w, date: today, photos, note: w.note?.trim() || undefined, savedAt: new Date().toISOString() } });
      toast('הצ׳ק-אין השבועי נשמר ✓');
      onSaved?.();
    } catch (e) {
      alert(`השמירה לא הצליחה (${(e as Error).message}). ייתכן שאין מספיק מקום באייפון.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="checkin">
      <div className="muted small">
        {fmtLong(today)}
        {existing ? ' · כבר מילאת היום, אפשר לעדכן' : last ? ` · הצ׳ק-אין השבועי הקודם: ${fmtDate(last)}` : ''}
      </div>

      <section className="card">
        <h2>תמונות</h2>
        <p className="tip-box">💡 כדי שאפשר יהיה להשוות: אותו מקום, אותו אור (עדיף אור יום מהחלון), אותה שעה, בלי איפור ושיער אסוף.</p>
        <div className="thumbs">
          {VIEWS.map((v) => (
            <div key={v} className="thumb">
              <button className="thumb-btn" onClick={() => setCamera(v)} aria-label={`צילום ${VIEW_LABEL[v]}`}>
                <Thumb id={removed.includes(v) ? undefined : w.photos[v]} shot={shots[v]} />
              </button>
              <span className="thumb-label">
                {VIEW_LABEL[v]}
                {v !== 'front' && <span className="muted"> (לא חובה)</span>}
              </span>
              {has(v) && (
                <button
                  className="link-btn small"
                  onClick={() => {
                    setShots((s) => ({ ...s, [v]: undefined }));
                    setRemoved((r) => [...r, v]);
                  }}
                >
                  הסרה
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="card scales">
        <h2>איך העור מרגיש השבוע</h2>
        {WEEKLY_SCALES.map((k) => (
          <Scale
            key={k}
            label={SCALES[k].label}
            labels={[...SCALES[k].labels]}
            value={w[k as 'firmness' | 'texture' | 'underEye']}
            onChange={(v) => setW({ ...w, [k]: v })}
            hint={k === 'underEye' ? 'העור כאן דק מטבעו. המטרה היא לעקוב לאורך זמן, ולא לצפות שהגוון ייעלם לגמרי.' : undefined}
          />
        ))}
        <input className="note-input" value={w.note ?? ''} onChange={(e) => setW({ ...w, note: e.target.value })} placeholder="הערה (לא חובה)" />
      </section>

      <button className="btn primary big" onClick={save} disabled={saving}>
        {saving ? 'שומרת…' : existing ? 'עדכון' : 'שמירה'}
      </button>

      {camera && (
        <Camera
          view={camera}
          onClose={() => setCamera(null)}
          onDone={(shot) => {
            setShots((s) => ({ ...s, [camera]: shot }));
            setRemoved((r) => r.filter((x) => x !== camera));
            setCamera(null);
          }}
        />
      )}
    </div>
  );
}
