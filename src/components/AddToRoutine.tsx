import { useMemo, useState } from 'react';
import type { Product, Slot } from '../types';
import { useStore } from '../store';
import { Segmented, Sheet } from './ui';
import { IssueList } from './Issues';
import { checkRoutine } from '../logic/conflicts';
import { analyzePlacement } from '../logic/placement';
import { DAY_NAMES, toDay } from '../logic/dates';
import { baselineInfo, insertInOrder } from '../logic/routine';

/** Put a product into the weekly template on chosen days (and save it as an active product). */
export function AddToRoutine({ product, suggestedDays, suggestedSlot, onClose, onDone }: { product: Product; suggestedDays?: number[]; suggestedSlot?: Slot; onClose: () => void; onDone?: () => void }) {
  const { data, saveProduct, setRoutine, toast } = useStore();
  const pl = useMemo(() => analyzePlacement(product, data.routine, data.products, data.profile.goals), [product, data.routine, data.products, data.profile.goals]);
  const [slot, setSlot] = useState<Slot>(suggestedSlot ?? (pl.time === 'am' ? 'am' : 'pm'));
  const okDaysFor = (s: Slot) => pl.slots.filter((x) => x.where.slot === s && x.level === 'ok').map((x) => x.where.day).slice(0, pl.irritation >= 2 ? 2 : 7);
  const [days, setDays] = useState<number[]>(suggestedDays?.length ? suggestedDays : okDaysFor(slot));

  const byId = Object.fromEntries([...data.products.filter((p) => p.id !== product.id), product].map((p) => [p.id, p]));
  const next = {
    days: data.routine.days.map((d, i) => {
      const without = { ...d, am: d.am.filter((x) => x !== product.id), pm: d.pm.filter((x) => x !== product.id) };
      return days.includes(i) ? { ...without, [slot]: insertInOrder(without[slot], product, byId) } : { ...d, [slot]: d[slot].filter((x) => x !== product.id) };
    }),
  };
  const products = [...data.products.filter((p) => p.id !== product.id), product];
  const issues = checkRoutine(next, products).filter((i) => i.productIds.includes(product.id));
  const baseline = baselineInfo(data.meta.baselineStart);

  const save = () => {
    if (baseline?.active && !confirm(`אנחנו בתקופת הבסיס (נשארו ${baseline.daysLeft} ימים). אם מוסיפים מוצר עכשיו, יהיה קשה לדעת מה השפיע. להוסיף בכל זאת?`)) return;
    saveProduct({ ...product, status: 'active', startDate: product.status === 'active' && product.startDate ? product.startDate : toDay(), stopDate: undefined });
    setRoutine(next);
    toast('נוסף לשגרה ✓');
    onDone?.();
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={`הוספה לשגרה: ${product.name}`}
      footer={
        <button className="btn primary" disabled={!days.length} onClick={save}>
          הוספה ב-{days.length} ימים
        </button>
      }
    >
      <Segmented<Slot>
        value={slot}
        onChange={(s) => {
          setSlot(s);
          setDays(okDaysFor(s));
        }}
        options={[
          { value: 'am', label: '☀️ בוקר' },
          { value: 'pm', label: '🌙 ערב' },
        ]}
      />
      <div className="chips-row">
        {DAY_NAMES.map((d, i) => {
          const lvl = pl.slots.find((s) => s.where.day === i && s.where.slot === slot)?.level;
          return (
            <button key={d} className={`toggle-chip${days.includes(i) ? ' on' : ''}${lvl === 'avoid' ? ' bad' : ''}`} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}>
              {d}
              {lvl === 'avoid' ? ' ✕' : lvl === 'caution' ? ' !' : ''}
            </button>
          );
        })}
      </div>
      {pl.irritation >= 2 && <p className="muted small">חומר פעיל חזק: כדאי להתחיל ב-2 ימים בשבוע.</p>}
      <IssueList issues={issues} empty="אין התנגשויות בימים שנבחרו." />
    </Sheet>
  );
}
