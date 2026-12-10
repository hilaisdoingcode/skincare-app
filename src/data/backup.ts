import type { AppData } from '../types';
import { normalizeData } from './defaults';

export const APP = 'hilaglows';
const FORMAT = 1;

/** plans: an addition file (planned changes + products), merged in without replacing anything. */
export type BackupKind = 'backup' | 'setup' | 'plans';

export interface BackupFile {
  app: string;
  kind: BackupKind;
  format: number;
  exportedAt: string;
  data: Partial<AppData>;
  /** Weekly photos (from phase 3), as data URLs. */
  photos?: unknown[];
}

export interface ParsedBackup {
  kind: BackupKind;
  exportedAt: string;
  data: AppData;
  photos: unknown[];
}

export function backupText(data: AppData, photos: unknown[] = [], now = new Date()): string {
  const payload: BackupFile = { app: APP, kind: 'backup', format: FORMAT, exportedAt: now.toISOString(), data, photos };
  return JSON.stringify(payload);
}

/**
 * The backup as a plain-text file. iOS handles .txt / text/plain everywhere (Files can preview it,
 * so it is easy to see that it is not empty); a JSON file type came out broken on the iPhone before.
 */
export function backupFile(data: AppData, photos: unknown[] = [], now = new Date()): File {
  const name = `HilaGlows-backup-${now.toISOString().slice(0, 10)}.txt`;
  const bytes = new TextEncoder().encode(backupText(data, photos, now));
  return new File([bytes], name, { type: 'text/plain', lastModified: now.getTime() });
}

/** Opens the iOS share sheet with the file (falls back to a download). Call it straight from a tap. */
export async function shareFile(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

const NOT_OURS = 'הקובץ הזה לא נראה כמו גיבוי או קובץ הגדרות של HilaGlows.';

/** Parse backup / setup text (from a file or pasted). Throws an Error with a Hebrew message. */
export function parseBackup(text: string): ParsedBackup {
  const clean = text.replace(/^\uFEFF/, '').trim();
  if (!clean) throw new Error('הקובץ ריק: כנראה הוא לא נשמר כמו שצריך. אפשר לנסות קובץ אחר.');
  let json: Partial<BackupFile>;
  try {
    json = JSON.parse(clean) as Partial<BackupFile>;
  } catch {
    throw new Error(clean.startsWith('{') ? 'הקובץ נקטע או פגום, ואי אפשר לטעון ממנו. אפשר לנסות קובץ אחר.' : NOT_OURS);
  }
  if (json?.app !== APP || !json.data || typeof json.data !== 'object') throw new Error(NOT_OURS);
  if ((json.format ?? 1) > FORMAT) throw new Error('הקובץ נוצר בגרסה חדשה יותר של האפליקציה. כדאי לרענן את האפליקציה ולנסות שוב.');
  return {
    kind: json.kind === 'setup' || json.kind === 'plans' ? json.kind : 'backup',
    exportedAt: json.exportedAt ?? '',
    data: normalizeData(json.data),
    photos: Array.isArray(json.photos) ? json.photos : [],
  };
}
