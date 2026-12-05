// Regression tests for faults found on the live site (pure, no database): cashless promise clocks named in the SLA
// config, product rules completed from the defaults, and the audit explorer's chain verdict.
// Run: node --test tests/live-fixes.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { requestClock } from '../src/server/domain/claims/cashless.ts';
import { DEFAULT_HEALTH_RULES, DEFAULT_MOTOR_RULES, withDefaultRules } from '../src/server/engines/product-rules.ts';
import { auditChainIntact, type AdminAuditRow } from '../src/server/read/audit-chain.ts';

describe('cashless request clocks', () => {
  it('maps each request kind to a clock the SLA config defines', () => {
    const seed = readFileSync(new URL('../scripts/db-seed.ts', import.meta.url), 'utf8');
    for (const kind of ['initial', 'enhancement', 'discharge']) {
      const code = requestClock(kind);
      assert.match(seed, new RegExp(`\\b${code}: \\{`), `${kind} uses ${code}, which the seeded sla/regulatory config must define`);
    }
  });

  it('keeps initial, enhancement and discharge on their own clocks', () => {
    assert.equal(requestClock('initial'), 'cashless_initial');
    assert.equal(requestClock('enhancement'), 'preauth_review');
    assert.equal(requestClock('discharge'), 'discharge');
  });
});

describe('withDefaultRules', () => {
  const seededHealth = { graceCover: false, graceDaysMonthly: 15, graceDaysOther: 30, moratoriumMonths: 60, roomRentPercent: 1, icuPercent: 2, preExistingWaitYears: 3 };

  it('completes a sparse health product with every engine field', () => {
    const rules = withDefaultRules('health', seededHealth) as typeof DEFAULT_HEALTH_RULES;
    assert.equal(rules.kind, 'health');
    assert.deepEqual(rules.nonPayableKeywords, DEFAULT_HEALTH_RULES.nonPayableKeywords);
    assert.deepEqual(rules.packages, DEFAULT_HEALTH_RULES.packages);
    assert.equal((rules as unknown as Record<string, unknown>).graceDaysMonthly, 15, 'stored terms the engines do not know are kept');
  });

  it('lets a stored value replace a default of the same shape only', () => {
    const health = withDefaultRules('health', { roomRentPercentPerDay: 2, packages: 'none' }) as typeof DEFAULT_HEALTH_RULES;
    assert.equal(health.roomRentPercentPerDay, 2);
    assert.deepEqual(health.packages, DEFAULT_HEALTH_RULES.packages);
    const motor = withDefaultRules('motor', { compulsoryDeductiblePaise: 100_000, surveyThresholdPaise: 60_000_00 }) as typeof DEFAULT_MOTOR_RULES;
    assert.deepEqual(motor.compulsoryDeductiblePaise, DEFAULT_MOTOR_RULES.compulsoryDeductiblePaise, 'a scalar never replaces the per-cc table');
    assert.equal(motor.surveyThresholdPaise, 60_000_00);
  });

  it('never lets stored rules change the line', () => {
    assert.equal(withDefaultRules('motor', { kind: 'health' }).kind, 'motor');
    assert.equal(withDefaultRules('health', null).kind, 'health');
  });
});

describe('auditChainIntact', () => {
  const row = (id: number, prev: string | null, hash: string, seq: number | null = null, extra: Partial<AdminAuditRow> = {}): AdminAuditRow => ({
    id: String(id), at: '2026-12-05 10:00:00+00', actor: 'a', actorLabel: null, action: 'x', recordType: 'claim', recordRef: null, reason: null,
    prevHash: prev, hash, seq: seq === null ? null : String(seq), hashValid: true, linked: true, ...extra,
  });

  it('accepts positioned events that link one to the next, above older linked events', () => {
    assert.equal(auditChainIntact([row(12, 'h11', 'h12', 12), row(11, 'h9', 'h11', 11), row(10, 'h8', 'h10'), row(9, 'h8', 'h9')]), false);
    assert.equal(auditChainIntact([row(12, 'h11', 'h12', 12), row(11, 'h10', 'h11', 11), row(10, 'h8', 'h10'), row(9, 'h8', 'h9')]), true);
  });

  it('rejects an event whose hash does not recompute or whose predecessor is missing', () => {
    assert.equal(auditChainIntact([row(2, 'h1', 'h2', null, { hashValid: false }), row(1, null, 'h1')]), false);
    assert.equal(auditChainIntact([row(2, 'gone', 'h2', null, { linked: false }), row(1, null, 'h1')]), false);
  });
});
