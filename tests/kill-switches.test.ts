// Unit tests for the pause switches (no database): every point the code checks is listed in the console, unknown
// names are refused, and a paused claim_stp stops the instant cash offer.
// Run: node --test tests/kill-switches.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { DECISION_POINTS, isDecisionPoint, isPaused, withKnownPoints } from '../src/server/domain/kill-switches.ts';
import { cashOfferIneligibility } from '../src/server/domain/claims/cash-offer.ts';

describe('pause switches', () => {
  it('lists every decision point, running, before any switch has been used', () => {
    const view = withKnownPoints([]);
    assert.deepEqual(view.map((k) => k.decisionPoint), Object.keys(DECISION_POINTS));
    assert.ok(view.every((k) => k.scope === 'all' && !k.active && k.label && k.effect));
  });

  it('keeps a recorded switch and its reason, and adds scoped rows after the known points', () => {
    const view = withKnownPoints([
      { decisionPoint: 'preauth_auto', scope: 'all', active: true, reason: 'Model under review', changedAt: '2026-12-01' },
      { decisionPoint: 'claim_stp', scope: 'HLT-IND', active: true, reason: 'Product change', changedAt: '2026-12-02' },
    ]);
    const preauth = view.find((k) => k.decisionPoint === 'preauth_auto' && k.scope === 'all');
    assert.equal(preauth?.active, true);
    assert.equal(preauth?.reason, 'Model under review');
    assert.equal(view.length, Object.keys(DECISION_POINTS).length + 1);
    assert.equal(view.at(-1)?.scope, 'HLT-IND');
  });

  it('accepts only names the code checks', () => {
    assert.ok(isDecisionPoint('motor_auth'));
    assert.ok(!isDecisionPoint('stp'));
    assert.ok(!isDecisionPoint('toString'));
  });

  it('asks about the given points for all business and the given scopes only', async () => {
    let seen: unknown[] = [];
    const db = { maybe: async <T>(_sql: string, params?: unknown[]) => { seen = params ?? []; return { active: true } as T; } };
    assert.equal(await isPaused(db, ['motor_auth', 'claim_stp'], ['MOT-PVT', null, undefined, '']), true);
    assert.deepEqual(seen, [['motor_auth', 'claim_stp'], ['all', 'MOT-PVT']]);
    const none = { maybe: async <T>() => ({ active: null }) as T };
    assert.equal(await isPaused(none, ['claim_stp']), false);
  });

  it('uses the same names in the code that checks them and in the seed', () => {
    const sources = ['src/server/domain/claims/pipeline.ts', 'src/server/domain/claims/cashless.ts', 'src/server/domain/claims/motor.ts', 'src/server/domain/renewals/jobs.ts']
      .map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const point of Object.keys(DECISION_POINTS)) assert.ok(sources.includes(`'${point}'`), `${point} is checked somewhere`);
    assert.ok(!/decision_point\s*(=|in)\s*\(?'stp'/.test(sources), 'no query uses the old stp name');
    const seed = readFileSync('scripts/db-seed.ts', 'utf8');
    for (const point of Object.keys(DECISION_POINTS)) assert.ok(seed.includes(`'${point}'`), `${point} is seeded`);
  });

  it('withholds the instant cash offer while claim approval by rules is paused', () => {
    const reason = cashOfferIneligibility({ estimatePaise: 100_000, capPaise: 2_500_000, anySevere: false, fraudBand: 'low', paused: true });
    assert.match(reason?.en ?? '', /paused/);
    assert.ok(reason?.hi);
    assert.equal(cashOfferIneligibility({ estimatePaise: 100_000, capPaise: 2_500_000, anySevere: false, fraudBand: 'low', paused: false }), null);
    assert.match(cashOfferIneligibility({ estimatePaise: 1, capPaise: 2, anySevere: true, fraudBand: 'low' })?.en ?? '', /You marked severe damage/);
  });
});
