import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let openSheets = 0;

/** Lock the page behind sheets; counted, so the order in which sheets close never matters. */
function lockPage() {
  openSheets++;
  document.documentElement.classList.add('sheet-open');
  return () => {
    openSheets = Math.max(0, openSheets - 1);
    if (openSheets === 0) document.documentElement.classList.remove('sheet-open');
  };
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => (open ? lockPage() : undefined), [open]);
  if (!open) return null;
  // Rendered on <body>, so page animations (transforms) never trap it under the tab bar.
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="סגירה">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, sub, onBack, end }: { title: string; sub?: ReactNode; onBack?: () => void; end?: ReactNode }) {
  return (
    <header className="page-head">
      {onBack && (
        <button className="back-btn" onClick={onBack}>
          → חזרה
        </button>
      )}
      <div className="page-head-row">
        <h1>{title}</h1>
        {end}
      </div>
      {sub && <div className="page-sub">{sub}</div>}
    </header>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Disclaimer() {
  return <p className="disclaimer">המידע באפליקציה הוא כללי ואינו ייעוץ רפואי. לבעיות עור מתמשכות כדאי לפנות לרופא/ת עור.</p>;
}

const ICONS: Record<string, string[]> = {
  today: ['M12 3.5v2', 'M12 18.5v2', 'M3.5 12h2', 'M18.5 12h2', 'M6 6l1.4 1.4', 'M16.6 16.6 18 18', 'M6 18l1.4-1.4', 'M16.6 7.4 18 6', 'M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z'],
  checkin: ['M9 4h6v3H9Z', 'M7.5 5.5H6A1.5 1.5 0 0 0 4.5 7v12A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5V7A1.5 1.5 0 0 0 18 5.5h-1.5', 'm8.5 13.5 2.5 2.5 4.5-5'],
  routine: ['M9 6.5h10', 'M9 12h10', 'M9 17.5h10', 'M5 6.5h.01', 'M5 12h.01', 'M5 17.5h.01'],
  products: ['M10 3.5h4', 'M10.5 3.5v3h3v-3', 'M8.5 9a2.5 2.5 0 0 1 2.5-2.5h2A2.5 2.5 0 0 1 15.5 9v10a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 19Z', 'M8.5 12.5h7'],
  more: ['M5.5 12h.01', 'M12 12h.01', 'M18.5 12h.01'],
};

export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {(ICONS[name] ?? []).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
