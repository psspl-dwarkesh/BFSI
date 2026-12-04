// Pure helpers for the claims and renewal analytics read models: filter parsing, percentile and rate maths,
// duration text and weekly series. No server imports, so node:test can exercise them directly
// (tests/analytics.test.ts). The SQL computes the real aggregates; these mirror its semantics where the page
// needs to (percentile matches Postgres percentile_cont, the linear-interpolation definition).

export type Period = 30 | 90 | 365;
export const PERIODS: readonly Period[] = [30, 90, 365];
export const PERIOD_LABELS: Record<Period, string> = { 30: 'Last 30 days', 90: 'Last 90 days', 365: 'Last 12 months' };

export type LineFilter = 'all' | 'health' | 'motor';
export const LINE_FILTERS: readonly LineFilter[] = ['all', 'health', 'motor'];
export const LINE_FILTER_LABELS: Record<LineFilter, string> = { all: 'All lines', health: 'Health', motor: 'Motor' };

/** Week count for the turnaround trend. */
export const TREND_WEEKS = 8;

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

/** A searchParams value to a supported period in days. Anything else falls back. */
export function parsePeriod(value: unknown, fallback: Period = 90): Period {
  const n = Number(first(value));
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : fallback;
}

/** A searchParams value to a line filter. Anything else means all lines. */
export function parseLine(value: unknown): LineFilter {
  const v = first(value);
  return v === 'health' || v === 'motor' ? v : 'all';
}

/** The SQL parameter for a line filter: null means no filter. */
export function lineParam(line: LineFilter): string | null {
  return line === 'all' ? null : line;
}

/**
 * The p-th percentile (0 to 1) of a list with linear interpolation between closest ranks, the same definition as
 * Postgres percentile_cont. Null for an empty list.
 */
export function percentile(values: readonly number[], p: number): number | null {
  const xs = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const q = Math.min(1, Math.max(0, p));
  const pos = q * (xs.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
}

export function median(values: readonly number[]): number | null {
  return percentile(values, 0.5);
}

/** part over whole as a 0 to 1 fraction, or null when there is nothing to divide by. */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/** A fraction as whole-percent text ("12%"), one decimal below 10% ("4.5%"). En dash when there is no rate. */
export function percentText(fraction: number | null): string {
  if (fraction === null || !Number.isFinite(fraction)) return '–';
  const pct = fraction * 100;
  if (pct > 0 && pct < 10) return `${(Math.round(pct * 10) / 10).toString()}%`;
  return `${Math.round(pct)}%`;
}

/** Renewal conversion: issued over issued, lost and lapsed. */
export function conversionRate(c: { issued: number; lost: number; lapsed: number }): number | null {
  return rate(c.issued, c.issued + c.lost + c.lapsed);
}

/** Hours as short text: "3d 4h", "5h 10m", "35m", "under 1m". En dash for no value. */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '–';
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  if (totalMinutes < 1) return 'under 1m';
  const days = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  if (days > 0) return `${days}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Days as short text for public pages: "4.5 days", "1 day", "6 hours". */
export function formatDaysShort(hours: number | null | undefined, hi = false): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '–';
  if (hours < 24) {
    const h = Math.max(1, Math.round(hours));
    return hi ? `${h} घंटे` : `${h} ${h === 1 ? 'hour' : 'hours'}`;
  }
  const d = Math.round((hours / 24) * 10) / 10;
  return hi ? `${d} दिन` : `${d} ${d === 1 ? 'day' : 'days'}`;
}

/**
 * Turns rows keyed by "weeks ago" (0 = the week ending now) into a fixed-length series, oldest first. Missing
 * weeks are null so a gap is never shown as a zero turnaround.
 */
export function weeklySeries(rows: ReadonlyArray<{ ago: number; value: number | null }>, weeks = TREND_WEEKS): Array<number | null> {
  return Array.from({ length: weeks }, (_, i) => rows.find((r) => r.ago === weeks - 1 - i)?.value ?? null);
}

/** The row with the largest value of `key`, ignoring nulls. Null when no row has a value. */
export function slowest<T>(rows: readonly T[], key: (row: T) => number | null | undefined): T | null {
  let best: T | null = null;
  let bestValue = -Infinity;
  for (const row of rows) {
    const v = key(row);
    if (v !== null && v !== undefined && Number.isFinite(v) && v > bestValue) {
      best = row;
      bestValue = v;
    }
  }
  return best;
}

/** Paise to whole rupees for CSV columns. */
export function rupees(paise: number | null | undefined): number {
  return Math.round(Number(paise ?? 0) / 100);
}

/** Hours rounded to one decimal for CSV columns, blank when there is no value. */
export function csvHours(hours: number | null | undefined): number | '' {
  return hours === null || hours === undefined || !Number.isFinite(hours) ? '' : Math.round(hours * 10) / 10;
}

/** A fraction as a percentage number with one decimal for CSV columns, blank when there is no rate. */
export function csvPercent(fraction: number | null): number | '' {
  return fraction === null || !Number.isFinite(fraction) ? '' : Math.round(fraction * 1000) / 10;
}

/** Query string for an analytics URL, leaving out defaults so the plain path stays canonical. */
export function analyticsHref(path: string, params: { period: Period; line?: LineFilter }, defaults: { period: Period } = { period: 90 }): string {
  const q = new URLSearchParams();
  if (params.period !== defaults.period) q.set('period', String(params.period));
  if (params.line && params.line !== 'all') q.set('line', params.line);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
