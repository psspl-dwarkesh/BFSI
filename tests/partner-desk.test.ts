// Partner portal guards (pure, no database): the inspection time a surveyor enters is read as India time, and a
// garage cannot send an estimate once the repair is authorised (which would undo the authorisation).
// Run: node --test tests/partner-desk.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { estimateOpen } from '../src/server/domain/claims/motor.ts';
import { parseIstDateTime } from '../src/server/domain/claims/surveys.ts';

describe('parseIstDateTime', () => {
  it('reads a datetime-local value as India time', () => {
    assert.equal(parseIstDateTime('2026-12-16T10:30'), '2026-12-16T05:00:00.000Z');
    assert.equal(parseIstDateTime('2026-12-16T03:00:15'), '2026-12-15T21:30:15.000Z');
  });

  it('rejects values that are not a real date and time', () => {
    for (const bad of ['', 'tomorrow', '2026-02-30T10:00', '2026-12-16T24:00', '2026-12-16T10:60', '2026-12-16', '2026-12-16T10:30Z', '16/12/2026 10:30']) {
      assert.equal(parseIstDateTime(bad), null, bad);
    }
  });
});

describe('estimateOpen', () => {
  it('allows an estimate while the repair waits for one or is under review', () => {
    for (const repairStage of [null, 'awaiting_estimate', 'estimate_submitted']) {
      assert.equal(estimateOpen({ status: 'under_assessment', repairStage }), true, String(repairStage));
    }
  });

  it('refuses once the repair is authorised or later', () => {
    for (const repairStage of ['authorised', 'in_repair', 'ready', 'delivered']) {
      assert.equal(estimateOpen({ status: 'under_assessment', repairStage }), false, repairStage);
    }
  });

  it('refuses on a closed or decided claim', () => {
    for (const status of ['approved', 'paid', 'closed', 'rejected', 'withdrawn']) {
      assert.equal(estimateOpen({ status, repairStage: 'awaiting_estimate' }), false, status);
    }
  });
});
