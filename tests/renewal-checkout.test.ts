// Renewal checkout rules and the cross-sell panel. Run: node --test tests/renewal-checkout.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROSS_SELL_REJECTION_DAYS, crossSell, crossSellBlocked, type CrossSellInput } from '../src/server/engines/cross-sell.ts';
import {
  mandateDebitDue, mandateMaxPaise, mandateNeedsApproval, mandateRail, nextSumInsuredStep, oneStepEligible, paymentGate, renewedPolicyTerms,
  sumInsuredChoices, type OneStepFacts,
} from '../src/server/domain/renewals/checkout-rules.ts';
import { renewedPolicyNo } from '../src/server/domain/renewals/rules.ts';

const LAKH = 1_00_000 * 100;

// ------------------------------------------------------------------ cross-sell

const base: CrossSellInput = {
  line: 'health', riskClass: 'green', openComplaints: 0, daysSinceRejectedClaim: null,
  addOns: [
    { code: 'room_rent_waiver', label: { en: 'Room rent waiver', hi: 'रूम रेंट' }, deltaPaise: 90_000, held: false },
    { code: 'consumables', label: { en: 'Consumables', hi: 'कंज़्यूमेबल्स' }, deltaPaise: 60_000, held: false },
    { code: 'opd', label: { en: 'OPD', hi: 'OPD' }, deltaPaise: 40_000, held: true },
  ],
  higherSumInsured: { sumInsuredPaise: 5.5 * LAKH, deltaPaise: 120_000 },
  linesHeld: ['health'],
};

test('cross-sell suggests add-ons not held (cheapest first), a higher sum insured, then the other line', () => {
  const out = crossSell({ ...base, max: 5 });
  assert.equal(out.visible, true);
  assert.deepEqual(out.suggestions.map((s) => s.code), ['consumables', 'room_rent_waiver', `sum_insured:${5.5 * LAKH}`, 'motor_policy']);
  assert.ok(out.suggestions.every((s) => s.preselected === false), 'nothing is pre-selected');
  assert.equal(out.suggestions.find((s) => s.kind === 'other_line')?.deltaPaise, null);
  assert.ok(!out.suggestions.some((s) => s.code === 'opd'), 'an add-on already held is not suggested');
});

test('cross-sell keeps the panel small by default', () => {
  assert.equal(crossSell(base).suggestions.length, 3);
});

test('cross-sell is hidden for red renewals, open complaints and recent rejections', () => {
  assert.deepEqual(crossSell({ ...base, riskClass: 'red' }), { visible: false, reason: 'red_class', suggestions: [] });
  assert.equal(crossSell({ ...base, openComplaints: 1 }).reason, 'open_complaint');
  assert.equal(crossSell({ ...base, daysSinceRejectedClaim: 30 }).reason, 'recent_rejection');
  assert.equal(crossSell({ ...base, daysSinceRejectedClaim: CROSS_SELL_REJECTION_DAYS }).reason, 'recent_rejection');
  assert.equal(crossSell({ ...base, daysSinceRejectedClaim: CROSS_SELL_REJECTION_DAYS + 1 }).visible, true);
  assert.equal(crossSellBlocked({ riskClass: 'amber', openComplaints: 0, daysSinceRejectedClaim: null }), null, 'amber may still see suggestions');
});

test('cross-sell offers the other line only when the party holds one line', () => {
  const both = crossSell({ ...base, linesHeld: ['health', 'motor'], max: 5 });
  assert.ok(!both.suggestions.some((s) => s.kind === 'other_line'));
  const motor = crossSell({ ...base, line: 'motor', linesHeld: ['motor'], higherSumInsured: null, addOns: [], max: 5 });
  assert.deepEqual(motor.suggestions.map((s) => s.code), ['health_policy']);
});

test('cross-sell never suggests a higher sum insured on motor, and hides when there is nothing to suggest', () => {
  const motor = crossSell({ ...base, line: 'motor', linesHeld: ['motor', 'health'], addOns: [] });
  assert.deepEqual(motor, { visible: false, reason: 'nothing_to_suggest', suggestions: [] });
});

test('cross-sell copy exists in English and Hindi', () => {
  const DEVANAGARI = /[ऀ-ॿ]/;
  for (const s of crossSell({ ...base, max: 5 }).suggestions) {
    assert.ok(s.title.en && s.detail.en);
    assert.match(s.detail.hi, DEVANAGARI);
    assert.ok(!/—/.test(s.detail.en + s.title.en), 'no em dashes in copy');
  }
});

// ------------------------------------------------------------------ payment gate and the green path

test('payment gate: grace and failed payments can pay, lapsed and referred cannot', () => {
  assert.deepEqual(paymentGate('notified', false), { allowed: true, startJourney: true });
  assert.deepEqual(paymentGate('in_progress', false), { allowed: true, startJourney: false });
  assert.deepEqual(paymentGate('grace', false), { allowed: true, startJourney: false });
  assert.deepEqual(paymentGate('payment_failed', false), { allowed: true, startJourney: false });
  assert.deepEqual(paymentGate('lapsed', false), { allowed: false, reason: 'lapsed' });
  assert.deepEqual(paymentGate('referred', false), { allowed: false, reason: 'referred' });
  assert.deepEqual(paymentGate('in_progress', true), { allowed: false, reason: 'referred' }, 'an open referral blocks payment');
  assert.deepEqual(paymentGate('issued', false), { allowed: false, reason: 'issued' });
  assert.deepEqual(paymentGate('reinstatement_in_progress', false), { allowed: false, reason: 'reinstatement' });
  assert.deepEqual(paymentGate('cancelled', false), { allowed: false, reason: 'closed' });
});

const green: OneStepFacts = { status: 'notified', riskClass: 'green', band: 'uncertain', quote: { current: true, referralRequired: false }, openReferral: false };

test('one-step renewal is offered only on the green path', () => {
  assert.equal(oneStepEligible(green), true);
  assert.equal(oneStepEligible({ ...green, riskClass: null, band: 'likely' }), true, 'unclassified but likely');
  assert.equal(oneStepEligible({ ...green, riskClass: null, band: 'uncertain' }), false);
  assert.equal(oneStepEligible({ ...green, riskClass: 'amber' }), false);
  assert.equal(oneStepEligible({ ...green, riskClass: 'red', band: 'likely' }), false, 'red never, whatever the band');
  assert.equal(oneStepEligible({ ...green, quote: null }), false);
  assert.equal(oneStepEligible({ ...green, quote: { current: false, referralRequired: false } }), false, 'expired quote');
  assert.equal(oneStepEligible({ ...green, quote: { current: true, referralRequired: true } }), false);
  assert.equal(oneStepEligible({ ...green, openReferral: true }), false);
  assert.equal(oneStepEligible({ ...green, status: 'lapsed' }), false);
  assert.equal(oneStepEligible({ ...green, status: 'grace' }), true);
});

// ------------------------------------------------------------------ mandates

test('auto-debit runs only after its time and a notice at least 24 hours earlier', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const due = { status: 'active', nextDebitAt: '2026-12-04T09:00:00Z', preDebitNotifiedAt: '2026-12-03T09:00:00Z' };
  assert.equal(mandateDebitDue(due, now), true);
  assert.equal(mandateDebitDue({ ...due, preDebitNotifiedAt: '2026-12-03T12:00:00Z' }, now), false, 'notice less than 24 hours ago');
  assert.equal(mandateDebitDue({ ...due, preDebitNotifiedAt: null }, now), false, 'no notice');
  assert.equal(mandateDebitDue({ ...due, nextDebitAt: '2026-12-04T11:00:00Z' }, now), false, 'not yet');
  assert.equal(mandateDebitDue({ ...due, status: 'paused' }, now), false);
});

test('a new mandate has room for next year and asks for approval above the RBI limit', () => {
  assert.equal(mandateMaxPaise(18_500 * 100), 24_000 * 100, '₹18,500 × 1.25 rounded up to the next ₹1,000');
  assert.equal(mandateNeedsApproval(mandateMaxPaise(18_500 * 100)), false);
  assert.equal(mandateNeedsApproval(mandateMaxPaise(90_000 * 100)), true);
  assert.equal(mandateRail('upi'), 'upi_autopay');
  assert.equal(mandateRail('netbanking'), 'enach');
  assert.equal(mandateRail('card'), 'card');
});

// ------------------------------------------------------------------ issuance terms

test('the renewed policy starts the day after expiry for one year with a hyphenated number', () => {
  const t = renewedPolicyTerms({
    line: 'health', oldPolicyNo: 'ABHP-8001', periodEnd: '2027-01-15', sumInsuredPaise: 5 * LAKH, cumulativeBonusPaise: 50 * 1000 * 100, ncbPercent: 0,
    productRules: {}, quote: { sumInsuredPaise: 5 * LAKH, tenureYears: 1, claimsInTerm: 0 },
  });
  assert.equal(t.policyNo, 'ABHP-8001-R2027');
  assert.equal(t.periodStart, '2027-01-16');
  assert.equal(t.periodEnd, '2028-01-15');
  assert.equal(t.cumulativeBonusPaise, 1 * LAKH, 'a claim-free year adds 10% of the sum insured');
  assert.equal(renewedPolicyNo('ABHP-8001-R2027', '2028-01-16'), 'ABHP-8001-R2028', 'a renewal of a renewal keeps one suffix');
  assert.ok(!t.policyNo.includes('/'), 'one path segment');
});

test('health bonus drops after a claim; motor carries the engine NCB and IDV', () => {
  const h = renewedPolicyTerms({
    line: 'health', oldPolicyNo: 'ABHP-8002', periodEnd: '2027-03-31', sumInsuredPaise: 5 * LAKH, cumulativeBonusPaise: 1 * LAKH, ncbPercent: 0,
    productRules: {}, quote: { sumInsuredPaise: 5 * LAKH, tenureYears: 1, claimsInTerm: 1 },
  });
  assert.equal(h.cumulativeBonusPaise, 50_000 * 100);
  const m = renewedPolicyTerms({
    line: 'motor', oldPolicyNo: 'ABMP-8003', periodEnd: '2027-03-31', sumInsuredPaise: 6 * LAKH, cumulativeBonusPaise: 0, ncbPercent: 20,
    productRules: {}, quote: { sumInsuredPaise: null, idvPaise: 5.1 * LAKH, ncbPercent: 25, tenureYears: 1, claimsInTerm: 0 },
  });
  assert.equal(m.ncbPercent, 25);
  assert.equal(m.sumInsuredPaise, 5.1 * LAKH);
  assert.equal(m.cumulativeBonusPaise, 0);
});

test('sum insured choices stay on the step and inside the range', () => {
  const choices = sumInsuredChoices(5 * LAKH, 5 * LAKH);
  assert.ok(choices.includes(5 * LAKH));
  assert.ok(choices.every((c) => c >= LAKH && c <= 25 * LAKH && c % (50_000 * 100) === 0));
  assert.deepEqual([...choices].sort((a, b) => a - b), choices);
  assert.equal(nextSumInsuredStep(5 * LAKH, 5 * LAKH), 5.5 * LAKH);
  assert.equal(nextSumInsuredStep(25 * LAKH, 5 * LAKH), null, 'already at the maximum');
});
