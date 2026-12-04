// Demo time travel (BUILD_GUIDE §8, A8): every domain "now" is real time plus an offset stored in insure.settings.
import { readDb } from './db.ts';

let cached: { offsetMs: number; at: number } | null = null;

export async function clockOffsetMs(): Promise<number> {
  if (cached && Date.now() - cached.at < 3000) return cached.offsetMs;
  const row = await readDb().maybe<{ value: unknown }>("select value from insure.settings where key = 'clock_offset_seconds'");
  const offsetMs = Math.round(Number(row?.value ?? 0) * 1000);
  cached = { offsetMs, at: Date.now() };
  return offsetMs;
}

export function invalidateClock() {
  cached = null;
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
