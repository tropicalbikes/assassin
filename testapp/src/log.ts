import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSyncExternalStore } from 'react';

/**
 * Testlog: alt, der sker under testen, skrives her, så I bagefter kan se,
 * hvordan Bluetooth og ansigtsgenkendelse opførte sig.
 */

export type LogEntry = {
  time: number;
  /** Fx "afstand", "ansigt", "drab", "fejl", "note". */
  kind: string;
  message: string;
  data?: Record<string, string | number | boolean | null | undefined>;
};

const MAX_ENTRIES = 5000;
let entries: LogEntry[] = [];
const listeners = new Set<() => void>();
let notifyScheduled = false;

function notify() {
  // Samler mange log-linjer i én skærmopdatering.
  if (notifyScheduled) return;
  notifyScheduled = true;
  setTimeout(() => {
    notifyScheduled = false;
    for (const l of listeners) l();
  }, 250);
}

export function log(kind: string, message: string, data?: LogEntry['data']) {
  entries = [...entries.slice(-(MAX_ENTRIES - 1)), { time: Date.now(), kind, message, data }];
  notify();
}

export function clearLog() {
  entries = [];
  notify();
}

export function useLog(): LogEntry[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => entries,
  );
}

function csvCell(v: unknown): string {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(list: LogEntry[] = entries): string {
  const dataKeys = Array.from(new Set(list.flatMap((e) => Object.keys(e.data ?? {})))).sort();
  const header = ['tid', 'type', 'besked', ...dataKeys];
  const rows = list.map((e) => [
    new Date(e.time).toISOString(),
    e.kind,
    e.message,
    ...dataKeys.map((k) => e.data?.[k]),
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

/** Gemmer loggen som CSV og åbner telefonens "Del"-menu (mail, AirDrop, Drev …). */
export async function shareLog(playerId: string): Promise<void> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = new File(Paths.cache, `assassin-test-${playerId}-${stamp}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(toCsv());
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Del testlog' });
}
