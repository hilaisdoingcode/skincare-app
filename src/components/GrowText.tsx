import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

/** A textarea that grows with its text, so a finger on it scrolls the page, not the box. */
export function GrowText({ maxRows = 14, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { maxRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const line = parseFloat(getComputedStyle(el).lineHeight) || 23;
    const max = line * maxRows + 26;
    el.style.height = `${Math.min(el.scrollHeight + 3, max)}px`;
    el.style.overflowY = el.scrollHeight + 3 > max ? 'auto' : 'hidden';
  }, [props.value, maxRows]);
  return <textarea ref={ref} className={`grow ${className ?? ''}`} {...props} />;
}
