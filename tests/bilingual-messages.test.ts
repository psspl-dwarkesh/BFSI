// Customer-facing messages in Hindi: domain errors, bill-line checks, renewal quote options and claim query items.
// Run: node --test tests/bilingual-messages.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ConflictError, DomainError, ForbiddenError, NotFoundError } from '../src/server/db.ts';
import { checkBillLines } from '../src/server/domain/claims/bill-lines.ts';
import { validateQuoteOptions, type ResolvedOptions } from '../src/server/domain/renewals/rules.ts';
import { itemList, queryItemText } from '../src/server/domain/claims/queries.ts';

const DEVANAGARI = /[ऀ-ॿ]/;

describe('DomainError', () => {
  it('keeps the English message and carries Hindi when given both', () => {
    const e = new DomainError('invalid', { en: 'Choose a file to upload.', hi: 'अपलोड करने के लिए फ़ाइल चुनें।' });
    assert.equal(e.message, 'Choose a file to upload.');
    assert.equal(e.hi, 'अपलोड करने के लिए फ़ाइल चुनें।');
    assert.equal(e.code, 'invalid');
  });
  it('has no Hindi for a staff-only English message', () => {
    assert.equal(new DomainError('state', 'Already decided').hi, null);
  });
  it('gives the common errors a Hindi default', () => {
    for (const e of [new NotFoundError(), new ForbiddenError(), new ConflictError()]) {
      assert.match(e.hi ?? '', DEVANAGARI, e.code);
      assert.doesNotMatch(e.message, DEVANAGARI, e.code);
    }
  });
});

describe('checkBillLines in Hindi', () => {
  it('reports every problem in both languages, in the same order', () => {
    const bad = checkBillLines([{ category: 'spa', description: 'x', amountPaise: 0, days: 0 }], 100);
    assert.equal(bad.ok, false);
    assert.equal(bad.errorsHi.length, bad.errors.length);
    assert.ok(bad.errorsHi.every((e) => DEVANAGARI.test(e)));
    assert.match(bad.errorsHi[0], /^पंक्ति 1:/);
  });
  it('explains a total that does not add up', () => {
    const r = checkBillLines([{ category: 'other', description: 'Pharmacy', amountPaise: 5_000 }], 6_000);
    assert.deepEqual(r.errorsHi, ['सभी पंक्तियों का जोड़ अंतिम बिल की कुल राशि के बराबर होना चाहिए।']);
  });
});

describe('validateQuoteOptions in Hindi', () => {
  const ok: ResolvedOptions = { sumInsuredPaise: null, deductiblePaise: 0, addOns: [], tenureYears: 1, frequency: 'annual' };
  it('returns null for options that can be quoted', () => {
    assert.equal(validateQuoteOptions('health', 5_00_000_00, ok, []), null);
  });
  it('returns the problem in English and Hindi', () => {
    const r = validateQuoteOptions('motor', 5_00_000_00, { ...ok, tenureYears: 2 }, []);
    assert.equal(r?.en, 'Motor renewals are for one year');
    assert.match(r?.hi ?? '', DEVANAGARI);
  });
  it('names an unavailable add-on by its label in each language', () => {
    const r = validateQuoteOptions('health', 5_00_000_00, { ...ok, addOns: ['zero_depreciation'] }, []);
    assert.match(r?.en ?? '', /not available on this policy/);
    assert.doesNotMatch(r?.en ?? '', /zero_depreciation/);
    assert.match(r?.hi ?? '', DEVANAGARI);
  });
});

describe('queryItemText', () => {
  const item = { label: 'Discharge summary', why: 'Shows the diagnosis and treatment.', labelHi: 'डिस्चार्ज समरी', whyHi: 'इसमें बीमारी और इलाज लिखा होता है।' };
  it('shows Hindi to a Hindi reader and English to an English reader', () => {
    assert.deepEqual(queryItemText(item, 'hi'), { label: 'डिस्चार्ज समरी', why: 'इसमें बीमारी और इलाज लिखा होता है।' });
    assert.deepEqual(queryItemText(item, 'en'), { label: 'Discharge summary', why: 'Shows the diagnosis and treatment.' });
  });
  it('falls back to English for an item saved without Hindi', () => {
    assert.deepEqual(queryItemText({ label: 'Pharmacy bills', why: 'To check the amounts.' }, 'hi'), { label: 'Pharmacy bills', why: 'To check the amounts.' });
  });
  it('numbers the message list in the reader language, leaving the full stop to the template', () => {
    const items = [{ ...item, code: 'DISCHARGE', kind: 'document' as const }, { code: 'X', label: 'Pharmacy bills', why: 'To check the amounts.', kind: 'clarification' as const }];
    assert.equal(itemList(items, 'hi'), '1. डिस्चार्ज समरी: इसमें बीमारी और इलाज लिखा होता है\n2. Pharmacy bills: To check the amounts');
    assert.equal(itemList(items, 'en'), '1. Discharge summary: Shows the diagnosis and treatment\n2. Pharmacy bills: To check the amounts');
  });
});
