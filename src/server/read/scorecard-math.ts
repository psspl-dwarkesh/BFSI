// Pure helpers for the value scorecard (/ops/scorecard): the measure shape, how a rate, a duration and a count become
// text, "No data yet" instead of a misleading zero, calendar quarters in IST, and the period filter. No server
// imports, so node:test exercises them directly (tests/scorecard.test.ts). The SQL lives in scorecard.ts.
import { formatHours, percentText, rate, weeklySeries, type Period } from './analytics-math.ts';

export type ScorecardPeriod = 30 | 90;
export const SCORECARD_PERIODS: readonly ScorecardPeriod[] = [30, 90];
export const SCORECARD_PERIOD_LABELS: Record<ScorecardPeriod, string> = { 30: 'Last 30 days', 90: 'Last 90 days' };

/** The scorecard offers 30 and 90 days. Anything else (including the 12-month analytics period) falls back to 90. */
export function parseScorecardPeriod(value: unknown): ScorecardPeriod {
  const v = Array.isArray(value) ? value[0] : value;
  return Number(v) === 30 ? 30 : 90;
}

export type MeasureGroup = 'claims' | 'servicing' | 'operations' | 'renewals';
export const MEASURE_GROUPS: ReadonlyArray<{ key: MeasureGroup; title: string; blurb: string }> = [
  { key: 'claims', title: 'Claims', blurb: 'How fast and how often claims are settled, and how much a person has to touch.' },
  { key: 'servicing', title: 'Customer servicing', blurb: 'Complaints, messages and the assistant, seen from the customer.' },
  { key: 'operations', title: 'Operations', blurb: 'How often staff correct or overrule what the system did, and whether work is done on time.' },
  { key: 'renewals', title: 'Renewals and sales', blurb: 'Whether customers renew, lapse or leave.' },
];

export type MeasureFormat = 'percent' | 'hours' | 'count';

export type Measure = {
  id: string;
  group: MeasureGroup;
  label: string;
  /** One line: how the figure is computed. */
  definition: string;
  format: MeasureFormat;
  /** A 0 to 1 fraction for percent, hours for hours, a whole number for count. Null means there is nothing to count. */
  value: number | null;
  /** What the value is based on, in words: "12 of 40 first notices". Null when there is nothing to count. */
  basis: string | null;
  /** Eight weekly points (or four quarters), oldest first, with null for a period with nothing to count. */
  trend: Array<number | null>;
  trendLabel: string | null;
  /** Where the figure comes from: an existing analytics read model, or a new count over stored records. */
  source: 'analytics' | 'records';
  /** True when the period filter does not apply (a quarterly or snapshot figure). */
  ignoresPeriod?: boolean;
};

export const NO_DATA = 'No data yet';

/** The value as text, or "No data yet" when there is nothing to count. A rate of nothing is never shown as 0%. */
export function measureText(m: Pick<Measure, 'format' | 'value'>): string {
  if (m.value === null || !Number.isFinite(m.value)) return NO_DATA;
  if (m.format === 'percent') return percentText(m.value);
  if (m.format === 'hours') return formatHours(m.value);
  return String(Math.round(m.value));
}

/** "12 of 40 first notices" for a rate; "No first notices in this period" when the whole is zero. */
export function ofText(part: number, whole: number, noun: string, nounSingular = noun): string {
  if (whole <= 0) return `No ${noun} in this period`;
  return `${part} of ${whole} ${whole === 1 ? nounSingular : noun}`;
}

export type RateInput = { id: string; group: MeasureGroup; label: string; definition: string; part: number; whole: number; noun: string; nounSingular?: string; trend?: Array<number | null>; source?: Measure['source']; ignoresPeriod?: boolean };

export function rateMeasure(i: RateInput): Measure {
  const value = rate(i.part, i.whole);
  return {
    id: i.id, group: i.group, label: i.label, definition: i.definition, format: 'percent',
    value, basis: ofText(i.part, i.whole, i.noun, i.nounSingular ?? i.noun),
    trend: i.trend ?? [], trendLabel: i.trend?.length ? 'weekly share, last 8 weeks' : null,
    source: i.source ?? 'records', ignoresPeriod: i.ignoresPeriod,
  };
}

export type HoursInput = { id: string; group: MeasureGroup; label: string; definition: string; hours: number | null; n: number; noun: string; nounSingular?: string; extra?: string; trend?: Array<number | null>; source?: Measure['source'] };

export function hoursMeasure(i: HoursInput): Measure {
  const has = i.n > 0 && i.hours !== null && Number.isFinite(i.hours);
  return {
    id: i.id, group: i.group, label: i.label, definition: i.definition, format: 'hours',
    value: has ? i.hours : null,
    basis: i.n > 0 ? `${i.n} ${i.n === 1 ? i.nounSingular ?? i.noun : i.noun}${i.extra ? `, ${i.extra}` : ''}` : `No ${i.noun} in this period`,
    trend: i.trend ?? [], trendLabel: i.trend?.length ? 'weekly, last 8 weeks' : null, source: i.source ?? 'records',
  };
}

export type CountInput = { id: string; group: MeasureGroup; label: string; definition: string; count: number; basis: string; hasData: boolean; trend?: Array<number | null>; trendLabel?: string; source?: Measure['source']; ignoresPeriod?: boolean };

export function countMeasure(i: CountInput): Measure {
  return {
    id: i.id, group: i.group, label: i.label, definition: i.definition, format: 'count',
    value: i.hasData ? i.count : null, basis: i.hasData ? i.basis : null,
    trend: i.trend ?? [], trendLabel: i.trend?.length ? i.trendLabel ?? null : null,
    source: i.source ?? 'records', ignoresPeriod: i.ignoresPeriod,
  };
}

// ================================================================ weekly series from stored rows

export type WeekRow = { ago: number; n: number; k: number; avg: number | null; med: number | null };

/** Weekly share (k over n) for the last eight weeks, oldest first. A week with nothing to count is null, not zero. */
export function weeklyRateSeries(rows: readonly WeekRow[]): Array<number | null> {
  return weeklySeries(rows.map((r) => ({ ago: r.ago, value: rate(r.k, r.n) })));
}

/** Weekly average of a measured value (hours) for the last eight weeks. */
export function weeklyAverageSeries(rows: readonly WeekRow[]): Array<number | null> {
  return weeklySeries(rows.map((r) => ({ ago: r.ago, value: r.avg })));
}

/** True when a trend has at least two points to draw (a single point is not a trend). */
export function drawable(trend: ReadonlyArray<number | null>): boolean {
  return trend.filter((v) => v !== null).length >= 2;
}

/** A trend with its gaps removed, for the sparkline. */
export function plotted(trend: ReadonlyArray<number | null>): number[] {
  return trend.filter((v): v is number => v !== null && Number.isFinite(v));
}

// ================================================================ calendar quarters in IST

const IST_MS = 5.5 * 3600_000;

/** The calendar quarter an instant falls in, in IST: { year, quarter 1 to 4 }. */
export function quarterOf(at: Date): { year: number; quarter: number } {
  const d = new Date(at.getTime() + IST_MS);
  return { year: d.getUTCFullYear(), quarter: Math.floor(d.getUTCMonth() / 3) + 1 };
}

export function quarterLabel(q: { year: number; quarter: number }): string {
  return `Q${q.quarter} ${q.year}`;
}

/** The last `count` quarters ending with the quarter of `at`, oldest first. */
export function lastQuarters(at: Date, count = 4): Array<{ year: number; quarter: number }> {
  const now = quarterOf(at);
  const out: Array<{ year: number; quarter: number }> = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const index = now.year * 4 + (now.quarter - 1) - i;
    out.push({ year: Math.floor(index / 4), quarter: (index % 4) + 1 });
  }
  return out;
}

/** The first day of a quarter as an ISO date ("2026-10-01"), the key the SQL groups by. */
export function quarterKey(q: { year: number; quarter: number }): string {
  return `${q.year}-${String((q.quarter - 1) * 3 + 1).padStart(2, '0')}-01`;
}

/** The period type the analytics helpers use, for the shared read models. */
export const asAnalyticsPeriod = (p: ScorecardPeriod): Period => p;

// ================================================================ CSV

export function scorecardCsvRows(measures: readonly Measure[], periodLabel: string): Array<Array<string | number>> {
  const groupTitle = (g: MeasureGroup) => MEASURE_GROUPS.find((x) => x.key === g)?.title ?? g;
  return measures.map((m) => [
    groupTitle(m.group), m.label, measureText(m), m.basis ?? '', m.ignoresPeriod ? 'Not filtered by period' : periodLabel, m.definition,
  ]);
}
