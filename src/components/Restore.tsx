import { useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { parseBackup, type ParsedBackup } from '../data/backup';
import { replacePhotos } from '../data/db';
import { forgetPhotos } from './usePhoto';
import type { Photo } from '../types';

const isPhoto = (p: unknown): p is Photo =>
  !!p && typeof p === 'object' && typeof (p as Photo).id === 'string' && typeof (p as Photo).dataUrl === 'string' && (p as Photo).dataUrl.startsWith('data:image/');
import { toDay } from '../logic/dates';
import { Sheet } from './ui';

/** Load a backup or a setup file, from a file or from pasted text. */
export function useRestore(onDone?: () => void) {
  const { get, replaceAll, toast } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');

  const apply = async (b: ParsedBackup): Promise<boolean> => {
    const current = get();
    if (b.kind === 'plans') {
      // Add what is new, keep everything else as it is.
      const plans = b.data.plans.filter((p) => !current.plans.some((x) => x.id === p.id));
      const products = b.data.products.filter((p) => !current.products.some((x) => x.id === p.id));
      if (!plans.length && !products.length) {
        alert('השינויים מהקובץ הזה כבר נמצאים באפליקציה.');
        return true;
      }
      await replaceAll({ ...current, plans: [...current.plans, ...plans], products: [...current.products, ...products] });
      toast(`נוספו ${plans.length} שינויים מתוכננים ✓`);
      onDone?.();
      return true;
    }
    const hasData = current.products.length > 0;
    const what = b.kind === 'setup' ? `קובץ ההגדרות (${b.data.products.length} מוצרים)` : `הגיבוי (${b.data.products.length} מוצרים)`;
    if (hasData && !confirm(`לטעון את ${what}? כל מה שיש באפליקציה עכשיו יוחלף.`)) return false;
    const today = toDay();
    const data = {
      ...b.data,
      meta: {
        ...b.data.meta,
        installedAt: current.meta.installedAt,
        setupDone: true,
        // A setup file starts the 3-week baseline today.
        baselineStart: b.kind === 'setup' ? (b.data.meta.baselineStart ?? today) : b.data.meta.baselineStart,
        lastBackupAt: b.kind === 'setup' ? current.meta.lastBackupAt : b.data.meta.lastBackupAt,
      },
    };
    await replaceAll(data);
    // A backup brings its photos; a setup file leaves the photos alone.
    if (b.kind === 'backup') {
      await replacePhotos(b.photos.filter(isPhoto));
      forgetPhotos();
    }
    toast(b.kind === 'setup' ? 'קובץ ההגדרות נטען ✓' : 'הגיבוי שוחזר ✓');
    onDone?.();
    return true;
  };

  const fromFile = async (file: File) => {
    try {
      await apply(parseBackup(await file.text()));
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const fromPaste = async () => {
    try {
      if (await apply(parseBackup(pasted))) {
        setPasteOpen(false);
        setPasted('');
      }
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const hidden: ReactNode = (
    <>
      <input
        ref={fileRef}
        type="file"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void fromFile(f);
        }}
      />
      <Sheet open={pasteOpen} onClose={() => setPasteOpen(false)} title="טעינה מטקסט מודבק">
        <textarea className="paste-box" placeholder="מדביקים כאן את כל הטקסט של הגיבוי או של קובץ ההגדרות" value={pasted} onChange={(e) => setPasted(e.target.value)} dir="ltr" />
        <button className="btn primary" disabled={!pasted.trim()} onClick={fromPaste}>
          טעינה
        </button>
      </Sheet>
    </>
  );

  return { pickFile: () => fileRef.current?.click(), openPaste: () => setPasteOpen(true), hidden };
}
