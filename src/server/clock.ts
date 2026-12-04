// Demo time travel (BUILD_GUIDE §8, A8): every domain "now" is real time plus an offset stored in insure.settings.
import { readDb } from './db.ts';

export type RuntimeSettings = { clockOffsetMs: number; demoMode: boolean };

// The clock offset and the demo flag are read together in one query, shared by every caller in flight and kept
// for a few seconds, so a page render does not pay a database round trip for each of them.
const TTL_MS = 3000;
let cached: { value: RuntimeSettings; at: number } | null = null;
let inflight: Promise<RuntimeSettings> | null = null;
let generation = 0;

export function runtimeSettings(): Promise<RuntimeSettings> {
  if (cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.value);
  if (inflight) return inflight;
  const gen = generation;
  const pending = readDb()
    .query<{ key: string; value: unknown }>("select key, value from insure.settings where key in ('clock_offset_seconds', 'demo_mode')")
    .then((rows) => {
      const byKey = new Map(rows.map((r) => [r.key, r.value]));
      const value: RuntimeSettings = {
        clockOffsetMs: Math.round(Number(byKey.get('clock_offset_seconds') ?? 0) * 1000),
        demoMode: byKey.get('demo_mode') === true,
      };
      if (gen === generation) cached = { value, at: Date.now() };
      return value;
    })
    .finally(() => { if (inflight === pending) inflight = null; });
  inflight = pending;
  return pending;
}

export async function clockOffsetMs(): Promise<number> {
  return (await runtimeSettings()).clockOffsetMs;
}

export function invalidateClock() {
  generation += 1;
  cached = null;
  inflight = null;
}

export async function now(): Promise<Date> {
  return new Date(Date.now() + (await clockOffsetMs()));
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function addMs(date: Date, ms: number): Date {
  return new Date(date.getTime() + ms);
}

export function isoDate(date: Date): string {
  // Calendar date in IST, the business timezone.
  const ist = new Date(date.getTime() + 330 * MINUTE);
  return ist.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY);
}

export function ageOn(dob: string, on: Date): number {
  const d = new Date(dob);
  let age = on.getUTCFullYear() - d.getUTCFullYear();
  const m = on.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
}
