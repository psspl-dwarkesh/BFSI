// Policy documents (§7.11 REN-11). Run: node --test tests/policy-documents.test.ts
// Renders each document from fixed records and reads the PDF text back.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { availableDocuments, financialYear, renderPolicyDocument, type PolicyDocumentData } from '../src/server/documents/policy-documents.ts';
import { pdfSafe, rupees } from '../src/server/documents/pdf-kit.ts';

const NOW = new Date('2026-12-08T10:00:00+05:30');

function health(): PolicyDocumentData {
  return {
    policy: {
      id: 'p1', policy_no: 'ABHP-2027-1042', line: 'health', plan_name: 'Family Floater', product_name: 'Abhaya Health Family', status: 'active',
      period_start: '2026-12-01', period_end: '2027-11-30', first_inception: '2022-12-01', sum_insured_paise: 1_000_000_00, cumulative_bonus_paise: 100_000_00,
      ncb_percent: 0, premium_paise: 24_850_00, premium_mode: 'annual', deductible_paise: 0, copay_percent: 10, wording_version: 'HF-2026.1',
      add_ons: ['consumables', 'room_rent_waiver'], e_card_no: 'EC-88231', financier: null, issued_at: '2026-11-28T11:20:00+05:30', is_group: false, group_name: null,
      previous_policy_no: 'ABHP-2026-0981',
      risk: { premium: { basePaise: 21_300_00, addOns: { consumables: 1_950_00, room_rent_waiver: 1_600_00 }, ncbPercent: 0, loadingPercent: 0, discountPaise: 0, taxRatePercent: 0 } },
      party_name: 'Priya Sharma', party_no: 'CU-10233', address: '21 Koregaon Park', city: 'Pune', state: 'Maharashtra', email: 'priya@example.in', mobile: '+919812345678',
    },
    members: [
      { member_no: 'M1', name: 'Priya Sharma', relation: 'self', dob: '1988-03-14', covered_since: '2022-12-01', e_card_no: 'EC-88231-1' },
      { member_no: 'M2', name: 'Kabir Sharma', relation: 'son', dob: '2016-07-02', covered_since: '2022-12-01', e_card_no: 'EC-88231-2' },
    ],
    nominees: [{ name: 'Rohan Sharma', relation: 'spouse', share_percent: 100 }],
    payment: { receipt_no: 'RCPT-7Q2K91', amount_paise: 24_850_00, method: 'upi', gateway_ref: 'pay_x81ka', completed_at: '2026-11-28T11:18:00+05:30', initiated_at: '2026-11-28T11:17:00+05:30', renewal_no: 'RN-2026-0412' },
  };
}

function motor(): PolicyDocumentData {
  const h = health();
  return {
    ...h,
    policy: { ...h.policy, policy_no: 'ABMP-6001', line: 'motor', plan_name: 'Motor Secure', product_name: 'Abhaya Motor Secure', ncb_percent: 25, copay_percent: 0,
      add_ons: ['zero_depreciation'], e_card_no: null, risk: { regNo: 'MH 12 AB 1234', make: 'Maruti', model: 'Baleno', manufactureYear: 2021, cc: 1197, idvPaise: 6_00_000_00,
        premium: { basePaise: 7_200_00, thirdPartyPaise: 3_416_00, addOns: { zero_depreciation: 1_150_00 }, taxRatePercent: 18 } }, premium_paise: 13_885_00 },
    members: [],
    payment: null,
  };
}

async function textOf(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: true });
  return (Array.isArray(text) ? text.join('\n') : text).replace(/\s+/g, ' ');
}

describe('policy documents', () => {
  it('offers the 80D certificate for health only, and a receipt only with a recorded payment', () => {
    assert.deepEqual(availableDocuments(health()), ['schedule', 'receipt', 'tax-certificate']);
    assert.deepEqual(availableDocuments(motor()), ['schedule']);
  });

  it('renders a health schedule with members, add-ons, nominee and premium', async () => {
    const pdf = await renderPolicyDocument('schedule', health(), NOW);
    assert.equal(Buffer.from(pdf.subarray(0, 5)).toString(), '%PDF-');
    const text = await textOf(pdf);
    for (const s of ['Policy schedule', 'ABHP-2027-1042', 'Kabir Sharma', 'Consumables cover', 'Rohan Sharma', 'Rs. 24,850.00', 'GST (exempt for individual health cover)']) {
      assert.ok(text.includes(s), `schedule shows "${s}"`);
    }
  });

  it('renders a motor schedule with the vehicle and GST', async () => {
    const text = await textOf(await renderPolicyDocument('schedule', motor(), NOW));
    for (const s of ['MH 12 AB 1234', 'Maruti Baleno', 'Rs. 6,00,000.00', 'GST at 18%', 'Rs. 13,885.00']) assert.ok(text.includes(s), `motor schedule shows "${s}"`);
  });

  it('renders the receipt and the 80D certificate', async () => {
    const receipt = await textOf(await renderPolicyDocument('receipt', health(), NOW));
    assert.ok(receipt.includes('RCPT-7Q2K91') && receipt.includes('UPI') && receipt.includes('Amount received'));
    const cert = await textOf(await renderPolicyDocument('tax-certificate', health(), NOW));
    assert.ok(cert.includes('Section 80D') && cert.includes('FY 2026-27') && cert.includes('Rs. 24,850.00'));
  });

  it('refuses a receipt with no payment and a certificate for motor', async () => {
    await assert.rejects(renderPolicyDocument('receipt', motor(), NOW));
    await assert.rejects(renderPolicyDocument('tax-certificate', motor(), NOW));
  });

  it('keeps text printable in standard fonts', () => {
    assert.equal(pdfSafe('₹1,200 – “ok”'), "Rs. 1,200 - \"ok\"");
    assert.equal(rupees(1_23_456_78), 'Rs. 1,23,456.78');
    assert.equal(financialYear('2027-03-31T18:00:00Z'), '2026-27'); // 31 Mar, 23:30 in India
    assert.equal(financialYear('2027-03-31T19:00:00Z'), '2027-28'); // 1 Apr, 00:30 in India
  });
});
