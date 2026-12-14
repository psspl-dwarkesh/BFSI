// Unit tests for the value scorecard helpers and the decision-maker reference list (pure, no database).
// Run: node --test tests/scorecard.test.ts

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  MEASURE_GROUPS, NO_DATA, countMeasure, drawable, hoursMeasure, lastQuarters, measureText, ofText, parseScorecardPeriod, plotted,
  quarterKey, quarterLabel, quarterOf, rateMeasure, scorecardCsvRows, weeklyAverageSeries, weeklyRateSeries,
} from '../src/server/read/scorecard-math.ts';
import {
  DECISION_MAKERS, belongsTo, noRecordsText, parseRef, refLabel, registryMatches, summariseRefs, type RefCount,
} from '../src/server/read/decision-refs.ts';

const base = { group: 'claims' as const, label: 'A measure', definition: 'How it is computed.' };

describe('no data is not zero', () => {
  it('a rate over nothing says No data yet', () => {
    const m = rateMeasure({ ...base, id: 'a', part: 0, whole: 0, noun: 'claims' });
    assert.equal(m.value, null);
    assert.equal(measureText(m), NO_DATA);
    assert.equal(m.basis, 'No claims in this period');
  });
  it('zero of something is a real 0%', () => {
    const m = rateMeasure({ ...base, id: 'a', part: 0, whole: 5, noun: 'claims' });
    assert.equal(m.value, 0);
    assert.equal(measureText(m), '0%');
    assert.equal(m.basis, '0 of 5 claims');
  });
  it('a duration with no records has no value, and a count can be a real zero', () => {
    const h = hoursMeasure({ ...base, id: 'h', hours: null, n: 0, noun: 'claims paid' });
    assert.equal(measureText(h), NO_DATA);
    const zero = countMeasure({ ...base, id: 'c', count: 0, hasData: true, basis: '0 of 3 complaints' });
    assert.equal(measureText(zero), '0');
    const none = countMeasure({ ...base, id: 'c', count: 0, hasData: false, basis: 'x' });
    assert.equal(measureText(none), NO_DATA);
    assert.equal(none.basis, null);
  });
  it('a non-finite value is treated as no data', () => {
    assert.equal(measureText({ format: 'hours', value: Number.NaN }), NO_DATA);
  });
});

describe('rate and duration text', () => {
  it('3 of 6 is 50% and rounds like the analytics pages', () => {
    assert.equal(measureText(rateMeasure({ ...base, id: 'r', part: 3, whole: 6, noun: 'first notices' })), '50%');
    assert.equal(measureText(rateMeasure({ ...base, id: 'r', part: 1, whole: 40, noun: 'notices' })), '2.5%');
    assert.equal(measureText(rateMeasure({ ...base, id: 'r', part: 1, whole: 1, noun: 'notices' })), '100%');
  });
  it('durations read as days, hours and minutes', () => {
    assert.equal(measureText(hoursMeasure({ ...base, id: 'h', hours: 241, n: 1, noun: 'claims decided' })), '10d 1h');
    assert.equal(measureText(hoursMeasure({ ...base, id: 'h', hours: 0.5, n: 4, noun: 'requests' })), '30m');
  });
  it('the basis uses the singular for one', () => {
    assert.equal(ofText(1, 1, 'approvals', 'approval'), '1 of 1 approval');
    assert.equal(ofText(2, 5, 'approvals', 'approval'), '2 of 5 approvals');
    assert.equal(hoursMeasure({ ...base, id: 'h', hours: 2, n: 1, noun: 'claims decided', nounSingular: 'claim decided' }).basis, '1 claim decided');
    assert.equal(hoursMeasure({ ...base, id: 'h', hours: 2, n: 3, noun: 'requests decided', extra: 'median 1h 0m' }).basis, '3 requests decided, median 1h 0m');
  });
});

describe('weekly trends', () => {
  it('a week with nothing to count is a gap, not a zero', () => {
    const series = weeklyRateSeries([{ ago: 0, n: 4, k: 2, avg: null, med: null }, { ago: 2, n: 0, k: 0, avg: null, med: null }, { ago: 7, n: 5, k: 5, avg: null, med: null }]);
    assert.equal(series.length, 8);
    assert.equal(series[7], 0.5);
    assert.equal(series[5], null);
    assert.equal(series[0], 1);
  });
  it('averages are carried as measured', () => {
    const series = weeklyAverageSeries([{ ago: 1, n: 2, k: 2, avg: 3.5, med: 3 }]);
    assert.equal(series[6], 3.5);
    assert.equal(series[7], null);
  });
  it('a trend needs two points to draw', () => {
    assert.equal(drawable([null, 0.5, null]), false);
    assert.equal(drawable([null, 0.5, 0.7]), true);
    assert.deepEqual(plotted([null, 0.5, 0.7]), [0.5, 0.7]);
  });
});

describe('calendar quarters in IST', () => {
  it('names the quarter and the last four', () => {
    const at = new Date('2026-12-10T05:00:00Z');
    assert.deepEqual(quarterOf(at), { year: 2026, quarter: 4 });
    assert.deepEqual(lastQuarters(at).map(quarterLabel), ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026']);
    assert.equal(quarterKey({ year: 2026, quarter: 4 }), '2026-10-01');
  });
  it('crosses a year end', () => {
    const at = new Date('2027-01-15T05:00:00Z');
    assert.deepEqual(lastQuarters(at).map(quarterLabel), ['Q2 2026', 'Q3 2026', 'Q4 2026', 'Q1 2027']);
  });
  it('uses IST, so 00:30 on 1 October is already the new quarter', () => {
    assert.deepEqual(quarterOf(new Date('2026-09-30T19:00:00Z')), { year: 2026, quarter: 4 });
    assert.deepEqual(quarterOf(new Date('2026-09-30T18:00:00Z')), { year: 2026, quarter: 3 });
  });
});

describe('period filter and export', () => {
  it('offers 30 and 90 days and falls back to 90', () => {
    assert.equal(parseScorecardPeriod('30'), 30);
    assert.equal(parseScorecardPeriod(['30', '90']), 30);
    assert.equal(parseScorecardPeriod('90'), 90);
    assert.equal(parseScorecardPeriod('365'), 90);
    assert.equal(parseScorecardPeriod(undefined), 90);
    assert.equal(parseScorecardPeriod('abc'), 90);
  });
  it('exports the value text, including No data yet', () => {
    const rows = scorecardCsvRows([
      rateMeasure({ ...base, id: 'a', part: 0, whole: 0, noun: 'claims' }),
      { ...countMeasure({ ...base, id: 'q', count: 2, hasData: true, basis: '2 of 9 complaints' }), ignoresPeriod: true, group: 'servicing' },
    ], 'Last 90 days');
    assert.deepEqual(rows[0], ['Claims', 'A measure', NO_DATA, 'No claims in this period', 'Last 90 days', 'How it is computed.']);
    assert.equal(rows[1][0], 'Customer servicing');
    assert.equal(rows[1][4], 'Not filtered by period');
  });
  it('has the four functions the client asked for, in order', () => {
    assert.deepEqual(MEASURE_GROUPS.map((g) => g.title), ['Claims', 'Customer servicing', 'Operations', 'Renewals and sales']);
  });
});

describe('visible copy follows the interface rules', () => {
  const FORBIDDEN = /\b(demo|sample|synthetic|fictional|simulated)\b|\u2014/i;
  const files = ['src/server/read/scorecard.ts', 'src/server/read/scorecard-math.ts', 'src/server/read/decision-refs.ts', 'src/app/ops/scorecard/page.tsx'];
  for (const file of files) {
    it(`${file} has no forbidden wording or em dash`, () => {
      const text = readFileSync(join(process.cwd(), file), 'utf8');
      const hit = text.split(/\r?\n/).filter((l) => FORBIDDEN.test(l));
      assert.deepEqual(hit, []);
    });
  }
});

// ================================================================ the reference list

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe('the decision-maker list matches the code', () => {
  const root = join(process.cwd(), 'src');
  const codeFiles = walk(root).filter((f) => !f.endsWith('decision-refs.ts'));
  const source = codeFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
  const refs = DECISION_MAKERS.filter((m) => !m.matchPrefix).map((m) => m.ref);

  it('lists the references the brief names', () => {
    for (const ref of ['rule:STP@2026.11', 'rule:PREAUTH@2026.11', 'rule:MOTOR-AUTH@2026.11', 'rule:MOTOR-CASH@2026.11', 'rule:VALIDATION@2026.11', 'model:fraud-score@2.3', 'calc:guided-damage@2026.12']) {
      assert.ok(refs.includes(ref), `${ref} is listed`);
    }
    assert.ok(DECISION_MAKERS.some((m) => m.kind === 'assistant' && m.ref.startsWith('rules:assistant@')));
  });
  it('has no duplicate reference', () => {
    assert.equal(new Set(DECISION_MAKERS.map((m) => m.ref)).size, DECISION_MAKERS.length);
  });
  it('every listed reference is still written by the code', () => {
    for (const ref of refs) assert.ok(source.includes(`'${ref}'`), `${ref} appears as a string in src`);
  });
  it('every reference the code writes is listed', () => {
    const found = new Set([...source.matchAll(/'((?:rule|rules|model|calc):[A-Za-z0-9-]+@[0-9][0-9.]*)'/g)].map((m) => m[1]));
    for (const ref of found) assert.ok(refs.includes(ref), `${ref} is written by the code but not listed`);
  });
});

describe('stored references in words', () => {
  it('names a listed reference with its version', () => {
    assert.equal(refLabel('rule:PREAUTH@2026.11'), 'Pre-authorisation rules, version 2026.11');
    assert.equal(refLabel('rule:ASSIGN@2026.12'), 'Claim assignment, version 2026.12');
  });
  it('names an older version of a listed rule by its stem', () => {
    assert.equal(refLabel('rule:STP@2025.04'), 'Straight-through approval, version 2025.04');
  });
  it('names the cover rules a coverage sheet used', () => {
    assert.equal(refLabel('COV-H@2026.11'), 'Health cover rules, version 2026.11');
    assert.equal(refLabel('COV-M@2026.11'), 'Motor cover rules, version 2026.11');
  });
  it('names a policy wording', () => {
    assert.equal(refLabel('HF-2026.1'), 'Health Flex policy wording, version 2026.1');
    assert.equal(refLabel('MS-2026.1'), 'Motor Secure policy wording, version 2026.1');
  });
  it('shows an unknown reference as stored', () => {
    assert.equal(refLabel('XY-2026.1'), 'XY-2026.1');
    assert.equal(refLabel('legacy-ref'), 'legacy-ref');
    assert.equal(refLabel('Dr. Kavita Shah'), 'Dr. Kavita Shah', 'a person who decided is shown by name');
  });
});

describe('matching stored references', () => {
  const rows: RefCount[] = [
    { source: 'decisions', ref: 'rule:STP@2026.11', records: 4, lastAt: '2026-12-01T00:00:00Z' },
    { source: 'audit', ref: 'rule:STP@2026.11', records: 9, lastAt: '2026-12-02T00:00:00Z' },
    { source: 'decisions', ref: 'rule:PREAUTH@2026.11', records: 2, lastAt: null },
    { source: 'fraud_alerts', ref: 'fraud-model@v3', records: 3, lastAt: '2026-12-03T00:00:00Z' },
    { source: 'renewals', ref: 'model:renewal-propensity@3.1', records: 28, lastAt: null },
    { source: 'renewals', ref: 'renewal-propensity@v2', records: 7, lastAt: null },
    { source: 'assistant', ref: 'rules:assistant@2026.12', records: 6, lastAt: null },
    { source: 'assistant', ref: 'model:claude-sonnet-5-5', records: 2, lastAt: null },
    { source: 'decisions', ref: 'rule:OLD-THING@2025.01', records: 1, lastAt: null },
    { source: 'decisions', ref: 'user:abc', records: 1, lastAt: null },
  ];
  const { makers, unmatched } = summariseRefs(rows);
  const find = (ref: string) => makers.find((m) => m.maker.ref === ref)!;

  it('counts a reference by the place its maker stores it', () => {
    assert.equal(find('rule:STP@2026.11').headline, 4);
    assert.equal(find('rule:STP@2026.11').counts.length, 2);
    assert.equal(find('rule:PREAUTH@2026.11').headline, 2);
    assert.equal(find('rule:STP@2026.11').lastAt, '2026-12-02T00:00:00Z');
  });
  it('a reference stored in a place its maker does not use is not counted for it', () => {
    assert.equal(belongsTo(DECISION_MAKERS.find((m) => m.ref === 'rule:STP@2026.11')!, 'fraud_alerts', 'rule:STP@2026.11'), false);
  });
  it('an older register-style reference counts toward the model it belongs to', () => {
    const fraud = find('model:fraud-score@2.3');
    assert.equal(fraud.headline, 3);
    assert.deepEqual(fraud.variants.map((v) => v.ref), ['fraud-model@v3']);
    const propensity = find('model:renewal-propensity@3.1');
    assert.equal(propensity.headline, 35);
    assert.equal(propensity.variants.length, 1);
  });
  it('the language model id counts toward the assistant language model, not the rules answers', () => {
    assert.equal(find('model:(language model)').headline, 2);
    assert.equal(find('rules:assistant@2026.12').headline, 6);
  });
  it('a maker with no storing field says so, and one with no recent records says that', () => {
    assert.equal(find('rule:renewal-quote@1').headline, null);
    assert.match(noRecordsText(find('rule:renewal-quote@1').maker), /No record field/);
    assert.match(noRecordsText(find('rule:MOTOR-AUTH@2026.11').maker), /No records/);
    assert.equal(find('rule:MOTOR-AUTH@2026.11').headline, 0);
  });
  it('a stored reference no maker writes is reported, and plain user ids are not', () => {
    assert.deepEqual(unmatched.map((u) => u.ref), ['rule:OLD-THING@2025.01']);
  });
});

describe('linking to the model register', () => {
  const registry = [
    { id: '1', modelKey: 'fraud-model', version: 'v3', stage: 'champion' },
    { id: '2', modelKey: 'fraud-model', version: 'v4', stage: 'shadow' },
    { id: '3', modelKey: 'renewal-propensity', version: 'v2', stage: 'champion' },
  ];
  const maker = (ref: string) => DECISION_MAKERS.find((m) => m.ref === ref)!;
  it('parses references', () => {
    assert.deepEqual(parseRef('rule:STP@2026.11'), { prefix: 'rule', stem: 'STP', version: '2026.11' });
    assert.deepEqual(parseRef('fraud-model@v3'), { prefix: null, stem: 'fraud-model', version: 'v3' });
    assert.deepEqual(parseRef('model:claude-sonnet-5-5'), { prefix: 'model', stem: 'claude-sonnet-5-5', version: null });
  });
  it('matches register entries by key, champion first', () => {
    const hits = registryMatches(maker('model:fraud-score@2.3'), [], [registry[1], registry[0], registry[2]]);
    assert.deepEqual(hits.map((h) => h.id), ['1', '2']);
  });
  it('matches the exact stored key and version too', () => {
    const hits = registryMatches(maker('model:renewal-propensity@3.1'), ['renewal-propensity@v2'], registry);
    assert.deepEqual(hits.map((h) => h.id), ['3']);
  });
  it('a rule has no register entry, and the assistant is not in the register', () => {
    assert.deepEqual(registryMatches(maker('rule:STP@2026.11'), ['rule:STP@2026.11'], registry), []);
    assert.deepEqual(registryMatches(maker('rules:assistant@2026.12'), ['rules:assistant@2026.12'], registry), []);
  });
});

describe('business owner for a new version', async () => {
  const { resolveBusinessOwner } = await import('../src/server/domain/ownership.ts');
  const ctxWith = (maybe: (sql: string, p?: unknown[]) => unknown) => ({ db: { maybe: async (sql: string, p?: unknown[]) => maybe(sql, p) } }) as never;
  it('an explicit owner must be active staff', async () => {
    await assert.rejects(resolveBusinessOwner(ctxWith(() => null), 'threshold', 'claims', 'u-1'), /active member of staff/);
    assert.equal(await resolveBusinessOwner(ctxWith(() => ({ id: 'u-1' })), 'threshold', 'claims', 'u-1'), 'u-1');
  });
  it('with none given, the new version keeps the current owner', async () => {
    assert.equal(await resolveBusinessOwner(ctxWith(() => ({ owner: 'u-9' })), 'threshold', 'claims'), 'u-9');
  });
  it('a version with nobody to inherit from needs a named owner', async () => {
    await assert.rejects(resolveBusinessOwner(ctxWith(() => ({ owner: null })), 'rule_set', 'brand-new'), /Name a business owner/);
    await assert.rejects(resolveBusinessOwner(ctxWith(() => null), 'rule_set', 'brand-new'), /Name a business owner/);
  });
});
