// Unit tests for the claims and renewal analytics helpers (pure, no database).
// Run: node --test tests/analytics.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  LINE_FILTER_LABELS, PERIOD_LABELS, analyticsHref, conversionRate, csvHours, csvPercent, formatDaysShort, formatHours, lineParam,
  median, parseLine, parsePeriod, percentText, percentile, rate, rupees, slowest, weeklySeries,
} from '../src/server/read/analytics-math.ts';

const FORBIDDEN_COPY = /\b(demo|sample|synthetic|mock|simulated|test)\b|—/i;

describe('percentile (matches Postgres percentile_cont)', () => {
  it('is null for an empty list', () => {
    assert.equal(percentile([], 0.5), null);
    assert.equal(median([]), null);
  });
  it('returns the only value for a single-item list', () => {
    assert.equal(percentile([7], 0.9), 7);
  });
  it('interpolates between the closest ranks', () => {
    // percentile_cont(0.5) of 1..4 is 2.5; percentile_cont(0.9) is 1 + 0.9 * 3 = 3.7
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.ok(Math.abs((percentile([1, 2, 3, 4], 0.9) ?? 0) - 3.7) < 1e-9);
    // the same figures the SQL gave for stays of 24, 24, 24, 48, 48 hours
    assert.equal(median([48, 24, 24, 48, 24]), 24);
  });
  it('clamps p to 0..1 and ignores non-finite values', () => {
    assert.equal(percentile([1, 2, 3], -1), 1);
    assert.equal(percentile([1, 2, 3], 2), 3);
    assert.equal(percentile([1, Number.NaN, 3], 0.5), 2);
  });
  it('does not reorder the input', () => {
    const xs = [3, 1, 2];
    median(xs);
    assert.deepEqual(xs, [3, 1, 2]);
  });
});

describe('rates', () => {
  it('divides part by whole and gives null with nothing to divide by', () => {
    assert.equal(rate(1, 4), 0.25);
    assert.equal(rate(0, 0), null);
    assert.equal(rate(3, -1), null);
  });
  it('computes renewal conversion over issued, lost and lapsed', () => {
    assert.equal(conversionRate({ issued: 3, lost: 3, lapsed: 1 }), 3 / 7);
    assert.equal(conversionRate({ issued: 0, lost: 0, lapsed: 0 }), null);
    assert.equal(conversionRate({ issued: 5, lost: 0, lapsed: 0 }), 1);
  });
  it('formats percentages: whole numbers, one decimal below 10%, an en dash for no rate', () => {
    assert.equal(percentText(3 / 7), '43%');
    assert.equal(percentText(0.045), '4.5%');
    assert.equal(percentText(0), '0%');
    assert.equal(percentText(1), '100%');
    assert.equal(percentText(null), '–');
  });
  it('gives CSV-friendly numbers', () => {
    assert.equal(csvPercent(1 / 3), 33.3);
    assert.equal(csvPercent(null), '');
    assert.equal(csvHours(2.345), 2.3);
    assert.equal(csvHours(null), '');
    assert.equal(rupees(12345678), 123457);
    assert.equal(rupees(null), 0);
  });
});

describe('durations', () => {
  it('formats hours as days, hours and minutes', () => {
    assert.equal(formatHours(240), '10d 0h');
    assert.equal(formatHours(27.5), '1d 3h');
    assert.equal(formatHours(5 + 10 / 60), '5h 10m');
    assert.equal(formatHours(0.5), '30m');
    assert.equal(formatHours(0.001), 'under 1m');
    assert.equal(formatHours(null), '–');
    assert.equal(formatHours(Number.NaN), '–');
  });
  it('formats public settlement time in days or hours, in English and Hindi', () => {
    assert.equal(formatDaysShort(1632), '68 days');
    assert.equal(formatDaysShort(36), '1.5 days');
    assert.equal(formatDaysShort(24), '1 day');
    assert.equal(formatDaysShort(6), '6 hours');
    assert.equal(formatDaysShort(0.2), '1 hour');
    assert.equal(formatDaysShort(36, true), '1.5 दिन');
    assert.equal(formatDaysShort(null), '–');
  });
});

describe('weekly series and the slowest stage', () => {
  it('fills 8 weeks oldest first, with gaps as null rather than zero', () => {
    const series = weeklySeries([{ ago: 0, value: 10 }, { ago: 6, value: 3 }, { ago: 9, value: 99 }]);
    assert.equal(series.length, 8);
    assert.deepEqual(series, [null, 3, null, null, null, null, null, 10]);
  });
  it('picks the row with the largest value and skips nulls', () => {
    const rows = [{ s: 'a', v: 24 }, { s: 'b', v: null }, { s: 'c', v: 432 }, { s: 'd', v: 48 }];
    assert.equal(slowest(rows, (r) => r.v)?.s, 'c');
    assert.equal(slowest([{ v: null }], (r) => r.v), null);
    assert.equal(slowest([], () => 1), null);
  });
});

describe('filters from searchParams', () => {
  it('accepts only the supported periods', () => {
    assert.equal(parsePeriod('30'), 30);
    assert.equal(parsePeriod(['365', '30']), 365);
    assert.equal(parsePeriod('7'), 90);
    assert.equal(parsePeriod(undefined), 90);
    assert.equal(parsePeriod('abc', 365), 365);
  });
  it('accepts health or motor and treats anything else as all lines', () => {
    assert.equal(parseLine('health'), 'health');
    assert.equal(parseLine(['motor']), 'motor');
    assert.equal(parseLine('life'), 'all');
    assert.equal(parseLine(undefined), 'all');
    assert.equal(lineParam('all'), null);
    assert.equal(lineParam('motor'), 'motor');
  });
  it('builds canonical links that leave out defaults', () => {
    assert.equal(analyticsHref('/ops/analytics', { period: 90, line: 'all' }), '/ops/analytics');
    assert.equal(analyticsHref('/ops/analytics', { period: 30, line: 'motor' }), '/ops/analytics?period=30&line=motor');
    assert.equal(analyticsHref('/ops/renewals', { period: 365 }, { period: 365 }), '/ops/renewals');
    assert.equal(analyticsHref('/ops/renewals', { period: 90 }, { period: 365 }), '/ops/renewals?period=90');
  });
  it('keeps filter labels free of placeholder wording and em dashes', () => {
    for (const label of [...Object.values(PERIOD_LABELS), ...Object.values(LINE_FILTER_LABELS)]) assert.doesNotMatch(label, FORBIDDEN_COPY);
  });
});
