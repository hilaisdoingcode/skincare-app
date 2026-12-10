import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PhotoView } from '../types';
import { compress, compressFile, crop34 } from '../logic/image';

export const VIEW_LABEL: Record<PhotoView, string> = { front: 'חזית', left: 'צד שמאל', right: 'צד ימין' };
const VIEW_HINT: Record<PhotoView, string> = {
  front: 'מסתכלות ישר למצלמה. הפנים בתוך הקו, העיניים על הקו האופקי.',
  left: 'מסובבות את הראש ימינה, בערך חצי סיבוב, כך שהלחי השמאלית מול המצלמה.',
  right: 'מסובבות את הראש שמאלה, בערך חצי סיבוב, כך שהלחי הימנית מול המצלמה.',
};

export interface Shot {
  dataUrl: string;
  width: number;
  height: number;
}

/** Full-screen front camera with a face outline, for photos framed the same way every week. */
export function Camera({ view, onDone, onClose }: { view: PhotoView; onDone: (s: Shot) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setError('לא הצלחתי לפתוח את המצלמה מתוך האפליקציה. אפשר לצלם עם המצלמה הרגילה של האייפון.');
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const take = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    // Saved mirrored, like the preview, so it looks the way she saw it.
    // Exactly what the 3:4 frame shows, so every week's photo has the same framing.
    setShot(compress(v, v.videoWidth, v.videoHeight, { mirror: true, crop: crop34(v.videoWidth, v.videoHeight) }));
  };

  return createPortal(
    <div className="camera">
      <div className="camera-top">
        <button className="camera-x" onClick={onClose} aria-label="סגירה">
          ✕
        </button>
        <div className="camera-title">{VIEW_LABEL[view]}</div>
        <span />
      </div>

      <div className="camera-stage">
        <div className="camera-frame">
        {shot ? (
          <img className="camera-img" src={shot.dataUrl} alt="התמונה שצולמה" />
        ) : (
          <>
            <video ref={videoRef} className="camera-video" playsInline muted autoPlay />
            {!error && <FaceGuide view={view} />}
            {error && (
              <div className="camera-error">
                <p>{error}</p>
                <button className="btn primary" onClick={() => fileRef.current?.click()}>
                  צילום עם המצלמה של האייפון
                </button>
              </div>
            )}
          </>
        )}
        </div>
      </div>

      <div className="camera-bottom">
        {shot ? (
          <div className="row-btns">
            <button className="btn ghost light" onClick={() => setShot(null)}>
              צילום מחדש
            </button>
            <button className="btn primary" onClick={() => onDone(shot)}>
              שימוש בתמונה
            </button>
          </div>
        ) : (
          <>
            <p className="camera-hint">{VIEW_HINT[view]}</p>
            {!error && <button className="shutter" onClick={take} aria-label="צילום" />}
          </>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setShot(await compressFile(f));
        }}
      />
    </div>,
    document.body,
  );
}

function FaceGuide({ view }: { view: PhotoView }) {
  const cx = view === 'front' ? 50 : view === 'left' ? 46 : 54;
  return (
    <svg className="face-guide" viewBox="0 0 100 133" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <mask id="hole">
          <rect width="100" height="133" fill="white" />
          <ellipse cx={cx} cy="60" rx="27" ry="37" fill="black" />
        </mask>
      </defs>
      <rect width="100" height="133" fill="rgba(0,0,0,0.35)" mask="url(#hole)" />
      <ellipse cx={cx} cy="60" rx="27" ry="37" fill="none" stroke="white" strokeWidth="0.6" strokeDasharray="2 1.5" />
      {view === 'front' ? (
        <>
          <line x1="50" y1="26" x2="50" y2="94" stroke="white" strokeWidth="0.3" strokeDasharray="1 1.5" opacity="0.7" />
          <line x1="28" y1="55" x2="72" y2="55" stroke="white" strokeWidth="0.3" strokeDasharray="1 1.5" opacity="0.7" />
        </>
      ) : (
        <line x1="28" y1="55" x2="72" y2="55" stroke="white" strokeWidth="0.3" strokeDasharray="1 1.5" opacity="0.7" />
      )}
    </svg>
  );
}
