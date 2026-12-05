/**
 * Back up everything Rulve keeps in this browser (times, sessions, learned
 * algorithms, review schedule, trainer stats, last cube) to one JSON file,
 * and restore it on another device.
 */
const PREFIX = "rulve:";
const APP = "rulve";

export interface Backup {
  app: typeof APP;
  version: 1;
  exportedAt: string;
  data: Record<string, string>;
}

export function makeBackup(storage: Storage = localStorage): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(PREFIX)) data[k] = storage.getItem(k)!;
  }
  return { app: APP, version: 1, exportedAt: new Date().toISOString(), data };
}

export type RestoreResult = { ok: true; keys: number } | { ok: false; error: string };

/** Replace this device's Rulve data with the backup's. Nothing is changed if the file isn't valid. */
export function restoreBackup(text: string, storage: Storage = localStorage): RestoreResult {
  let b: Backup;
  try {
    b = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file isn't a Rulve backup (it isn't valid JSON)." };
  }
  if (!b || b.app !== APP || typeof b.data !== "object" || b.data === null) return { ok: false, error: "That file isn't a Rulve backup." };
  const entries = Object.entries(b.data).filter(([k, v]) => k.startsWith(PREFIX) && typeof v === "string");
  if (!entries.length) return { ok: false, error: "That backup is empty." };
  for (const [, v] of entries) {
    try {
      JSON.parse(v);
    } catch {
      return { ok: false, error: "That backup is damaged." };
    }
  }
  const old: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(PREFIX)) old.push(k);
  }
  old.forEach((k) => storage.removeItem(k));
  entries.forEach(([k, v]) => storage.setItem(k, v));
  return { ok: true, keys: entries.length };
}
