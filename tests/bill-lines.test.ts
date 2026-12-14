// Unit tests for itemised bill lines (pure, no database): totals, mismatch flags, line sources, the "no lines, no
// straight-through" rule, and the motor cash offer states.
// Run: node --test tests/bill-lines.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  billCategoryLabel, billMismatches, checkBillLines, linesTotal, mergeProcessorLines, parseLinesPayload, readBreakup, rupeesToPaise, stpBillCondition,
  toEngineLines, toEnteredLines, type BillBreakup, type BillLineInput,
} from '../src/server/domain/claims/bill-lines.ts';
import { cashOfferIneligibility, cashOfferState } from '../src/server/domain/claims/cash-offer.ts';

const lines: BillLineInput[] = [
  { category: 'room', description: 'Room rent, single private', days: 3, quantity: 3, amountPaise: 1_350_000 },
  { category: 'surgeon', description: 'Surgeon fees', amountPaise: 2_500_000 },
  { category: 'medicines', description: 'Pharmacy', amountPaise: 1_150_000 },
];
const TOTAL = 5_000_000;

function breakup(over: Partial<BillBreakup> = {}, source: 'hospital' | 'customer' | 'processor' = 'customer'): BillBreakup {
  return {
    lines: toEnteredLines(lines, source), billTotalPaise: TOTAL, revision: 1, enteredBy: 'u1', enteredByName: 'A', enteredByRole: source,
    enteredAt: '2026-12-01T10:00:00.000Z', confirmedBy: null, confirmedByName: null, confirmedAt: null, ...over,
  };
}

describe('checkBillLines', () => {
  it('accepts lines that add up to the bill total', () => {
    const r = checkBillLines(lines, TOTAL);
    assert.equal(r.ok, true);
    assert.equal(r.totalPaise, TOTAL);
    assert.equal(r.differencePaise, 0);
    assert.deepEqual(r.errors, []);
  });
  it('rejects lines that do not add up, reporting the difference', () => {
    const r = checkBillLines(lines, TOTAL + 10_000);
    assert.equal(r.ok, false);
    assert.equal(r.differencePaise, -10_000);
    assert.match(r.errors[0], /add up to the final bill total/);
  });
  it('rejects malformed lines and an empty bill', () => {
    assert.equal(checkBillLines([], TOTAL).ok, false);
    const bad = checkBillLines([{ category: 'spa', description: 'x', amountPaise: 0, days: 0 }], 100);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => /choose a category/.test(e)));
    assert.ok(bad.errors.some((e) => /describe the charge/.test(e)));
    assert.ok(bad.errors.some((e) => /amount above zero/.test(e)));
    assert.ok(bad.errors.some((e) => /days must be between/.test(e)));
    assert.equal(checkBillLines(lines, 0).ok, false);
    assert.equal(checkBillLines([{ category: 'other', description: 'Fraction', amountPaise: 10.5 }], 10.5).ok, false);
  });
  it('caps the number of lines', () => {
    const many = Array.from({ length: 61 }, () => ({ category: 'other', description: 'Item', amountPaise: 100 }));
    assert.equal(checkBillLines(many, 6_100).ok, false);
  });
});

describe('billMismatches', () => {
  it('flags nothing when the lines match the claimed amount and the final bill', () => {
    assert.deepEqual(billMismatches(TOTAL, { claimedPaise: TOTAL, finalBillPaise: TOTAL }), []);
    assert.deepEqual(billMismatches(TOTAL, { claimedPaise: null, finalBillPaise: null }), []);
  });
  it('flags a difference from the claimed amount', () => {
    const m = billMismatches(TOTAL, { claimedPaise: 5_200_000 });
    assert.equal(m.length, 1);
    assert.equal(m[0].code, 'LINES_VS_CLAIMED');
    assert.equal(m[0].differencePaise, -200_000);
    assert.match(m[0].text, /₹2,000 less than the claimed amount/);
  });
  it('flags a difference from the final bill total', () => {
    const m = billMismatches(TOTAL, { claimedPaise: TOTAL, finalBillPaise: 4_900_000 });
    assert.deepEqual(m.map((x) => x.code), ['LINES_VS_FINAL_BILL']);
    assert.match(m[0].text, /more than the final bill total/);
  });
  it('flags both when both differ', () => {
    assert.equal(billMismatches(TOTAL, { claimedPaise: 1, finalBillPaise: 2 }).length, 2);
  });
});

describe('line source', () => {
  it('stamps every entered line with its source and numbers the lines', () => {
    const h = toEnteredLines(lines, 'hospital');
    assert.deepEqual(h.map((l) => l.source), ['hospital', 'hospital', 'hospital']);
    assert.deepEqual(h.map((l) => l.lineNo), [1, 2, 3]);
    assert.equal(h[0].days, 3);
    assert.equal(h[1].quantity, 1);
  });
  it('keeps the original source of unchanged lines when a processor saves', () => {
    const previous = toEnteredLines(lines, 'customer');
    const { lines: merged, changes } = mergeProcessorLines(previous, lines);
    assert.deepEqual(merged.map((l) => l.source), ['customer', 'customer', 'customer']);
    assert.deepEqual(changes, []);
  });
  it('marks edited and added lines as the processor\'s and reports the changes', () => {
    const previous = toEnteredLines(lines, 'hospital');
    const next: BillLineInput[] = [
      lines[0],
      { ...lines[1], amountPaise: 2_400_000 },
      lines[2],
      { category: 'non_medical', description: 'Admission kit', amountPaise: 100_000 },
    ];
    const { lines: merged, changes } = mergeProcessorLines(previous, next);
    assert.deepEqual(merged.map((l) => l.source), ['hospital', 'processor', 'hospital', 'processor']);
    assert.deepEqual(changes.map((c) => [c.kind, c.lineNo]), [['changed', 2], ['added', 4]]);
    const changed = changes[0];
    assert.ok(changed.kind === 'changed' && changed.before.amountPaise === 2_500_000 && changed.after.amountPaise === 2_400_000);
  });
  it('reports removed lines', () => {
    const previous = toEnteredLines(lines, 'customer');
    const { changes } = mergeProcessorLines(previous, [lines[0], lines[1]]);
    assert.deepEqual(changes.map((c) => [c.kind, c.lineNo]), [['removed', 3]]);
  });
  it('gives the engine lines without an extraction confidence to flag', () => {
    const e = toEngineLines(breakup());
    assert.equal(e.length, 3);
    assert.ok(e.every((l) => l.confidence === 1));
    assert.equal(linesTotal(breakup().lines), TOTAL);
  });
});

describe('straight-through needs trusted bill lines', () => {
  it('blocks straight-through when there are no lines', () => {
    const none = stpBillCondition(null);
    assert.equal(none.ok, false);
    assert.equal(none.code, 'NO_BILL_LINES');
    assert.match(none.reason ?? '', /processor needs to enter them/);
    assert.equal(stpBillCondition(breakup({ lines: [] })).code, 'NO_BILL_LINES');
  });
  it('blocks straight-through on unconfirmed customer lines', () => {
    const r = stpBillCondition(breakup());
    assert.equal(r.ok, false);
    assert.equal(r.code, 'CUSTOMER_LINES_UNCONFIRMED');
  });
  it('allows hospital lines and processor-confirmed lines', () => {
    assert.equal(stpBillCondition(breakup({}, 'hospital')).ok, true);
    assert.equal(stpBillCondition(breakup({ confirmedBy: 'p1', confirmedByName: 'P', confirmedAt: '2026-12-02T00:00:00Z' })).ok, true);
    assert.equal(stpBillCondition(breakup({}, 'processor')).ok, true);
  });
  it('the pipeline no longer invents bill lines', () => {
    for (const file of ['pipeline.ts', 'cashless.ts']) {
      const src = readFileSync(new URL(`../src/server/domain/claims/${file}`, import.meta.url), 'utf8');
      assert.equal(/mockBillLines/.test(src), false, `${file} still references mockBillLines`);
    }
  });
});

describe('stored breakup and payload parsing', () => {
  it('reads a stored breakup and drops malformed lines', () => {
    const b = readBreakup({ billLines: { ...breakup(), lines: [...breakup().lines, { lineNo: 9, category: 'spa', description: 'x', amountPaise: 1, source: 'customer' }, null] } });
    assert.equal(b?.lines.length, 3);
    assert.equal(readBreakup({}), null);
    assert.equal(readBreakup({ billLines: { lines: 'nope' } }), null);
  });
  it('parses rupee amounts exactly', () => {
    assert.equal(rupeesToPaise('1,85,000.50'), 18_500_050);
    assert.equal(rupeesToPaise('₹ 450'), 45_000);
    assert.equal(rupeesToPaise(12.5), 1_250);
    assert.equal(rupeesToPaise('12.345'), null);
    assert.equal(rupeesToPaise('-5'), null);
    assert.equal(rupeesToPaise('abc'), null);
  });
  it('parses the editor payload and rejects garbage', () => {
    const parsed = parseLinesPayload(JSON.stringify([{ category: 'room', description: 'Room', days: '2', quantity: 2, amount: '9,000' }]));
    assert.deepEqual(parsed, [{ category: 'room', description: 'Room', days: 2, quantity: 2, amountPaise: 900_000 }]);
    assert.equal(parseLinesPayload('not json'), null);
    assert.equal(parseLinesPayload('{"a":1}'), null);
    const bad = parseLinesPayload(JSON.stringify([{ category: 'room', description: 'Room', amount: 'x' }]));
    assert.ok(bad && Number.isNaN(bad[0].amountPaise));
    assert.equal(checkBillLines(bad!, 100).ok, false);
  });
});

describe('motor cash offer state', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const offer = { amountPaise: 1_200_000, validUntil: '2026-12-10T10:00:00Z', basis: 'calc:guided-damage@2026.12' };
  const base = { status: 'under_assessment', fraudBand: 'low', repairStage: 'awaiting_estimate', now, missingDocuments: 0 };
  it('is open and acceptable while valid', () => {
    const s = cashOfferState({ ...base, draft: { cashOffer: offer } });
    assert.equal(s.kind, 'open');
    assert.equal(s.canAccept, true);
  });
  it('waits for documents before acceptance but can be declined', () => {
    const s = cashOfferState({ ...base, status: 'documents_pending', missingDocuments: 2, draft: { cashOffer: offer } });
    assert.equal(s.kind, 'waiting_documents');
    assert.equal(s.canAccept, false);
    assert.equal(s.canDecline, true);
  });
  it('expires, records answers and closes once repair is authorised', () => {
    assert.equal(cashOfferState({ ...base, now: new Date('2026-12-11T00:00:00Z'), draft: { cashOffer: offer } }).kind, 'expired');
    assert.equal(cashOfferState({ ...base, draft: { cashOffer: offer, cashAccepted: true } }).kind, 'accepted');
    assert.equal(cashOfferState({ ...base, draft: { cashOffer: offer, cashDeclined: { at: now.toISOString() } } }).kind, 'declined');
    assert.equal(cashOfferState({ ...base, repairStage: 'authorised', draft: { cashOffer: offer } }).kind, 'closed');
    assert.equal(cashOfferState({ ...base, status: 'approved', draft: { cashOffer: offer } }).kind, 'closed');
    assert.equal(cashOfferState({ ...base, fraudBand: 'medium', draft: { cashOffer: offer } }).kind, 'ineligible');
  });
  it('explains why no offer was made', () => {
    assert.equal(cashOfferState({ ...base, draft: {} }).kind, 'none');
    const reason = cashOfferIneligibility({ estimatePaise: 9_000_000, capPaise: 2_500_000, anySevere: false, fraudBand: 'low' });
    assert.match(reason?.en ?? '', /above the limit/);
    assert.equal(cashOfferState({ ...base, draft: { cashOfferIneligible: { reason } } }).kind, 'ineligible');
    assert.match(cashOfferIneligibility({ estimatePaise: 1, capPaise: 2, anySevere: true, fraudBand: 'low' })?.en ?? '', /severe/);
    assert.equal(cashOfferIneligibility({ estimatePaise: 1, capPaise: 2, anySevere: false, fraudBand: 'low', netPayablePaise: 100 }), null);
  });
  it('uses no em dashes in customer copy', () => {
    const s = cashOfferState({ ...base, status: 'documents_pending', missingDocuments: 1, draft: { cashOffer: offer } });
    assert.equal(/—/.test(`${s.reason?.en}${s.reason?.hi}`), false);
  });
});

describe('billCategoryLabel', () => {
  it('shows words, never the stored code', () => {
    assert.equal(billCategoryLabel('non_medical'), 'Non-medical items');
    assert.equal(billCategoryLabel('investigations', 'hi'), 'जाँच और स्कैन');
    assert.equal(billCategoryLabel('spare_parts'), 'Spare parts');
    assert.equal(billCategoryLabel(null), '');
  });
});
