// Unit tests for asking the bank about a sent payment: the bank's record carries the reference the payout returned.
// Run: node --test tests/bank-status.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { payoutInstruct, payoutStatus } from '../src/server/adapters/index.ts';

describe('payoutStatus', () => {
  it('returns the reference the payout gave for the same instruction', () => {
    const sent = payoutInstruct({ instructionId: 'INSTR-104209', amountPaise: 66_000_00, rail: 'imps', fail: false });
    const asked = payoutStatus({ instructionId: 'INSTR-104209', rail: 'imps' });
    assert.equal(asked.status, 'confirmed');
    assert.equal(asked.bankRef, sent.bankRef);
  });

  it('gives each instruction its own reference', () => {
    assert.notEqual(payoutStatus({ instructionId: 'INSTR-1', rail: 'imps' }).bankRef, payoutStatus({ instructionId: 'INSTR-2', rail: 'imps' }).bankRef);
  });
});
