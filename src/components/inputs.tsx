/** Big, thumb-friendly inputs for the check-ins. */

/** onStep gets +1 / −1, so quick repeated taps never lose a count. */
export function Counter({ label, value, onStep, tone }: { label: string; value: number; onStep: (delta: number) => void; tone?: 'red' | 'white' }) {
  return (
    <div className={`counter ${tone ?? ''}`}>
      <span className="counter-label">{label}</span>
      <div className="counter-row">
        <button type="button" className="counter-btn" aria-label={`פחות ${label}`} onClick={() => onStep(-1)} disabled={value === 0}>
          −
        </button>
        <span className="counter-val" aria-live="polite">
          {value}
        </span>
        <button type="button" className="counter-btn" aria-label={`עוד ${label}`} onClick={() => onStep(1)}>
          +
        </button>
      </div>
    </div>
  );
}

/** 1–5 with a short label for every value. Higher is always better. */
export function Scale({ label, value, labels, onChange, hint }: { label: string; value: number; labels: string[]; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="scale">
      <div className="scale-head">
        <span className="scale-label">{label}</span>
        <span className="scale-word">{labels[value - 1]}</span>
      </div>
      <div className="scale-row" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === value}
            aria-label={`${n}: ${labels[n - 1]}`}
            className={`scale-btn${n === value ? ' on' : ''}${n < value ? ' below' : ''}`}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`toggle-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      {label}
    </button>
  );
}
