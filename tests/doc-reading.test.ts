// Field reading from OCR text (§6.2 CLM-02, §6.3 CLM-03). Run: node --test tests/doc-reading.test.ts
// The OCR engine itself is exercised once at the end on a rendered image, so a broken install shows up here too.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assessQuality, classifyText, cutAtNextLabel, findAmounts, findDates, minFieldConfidence, nameAgreement, readFields,
  type OcrReading,
} from '../src/server/engines/doc-reading.ts';

function reading(text: string, confidence = 0.92, method: OcrReading['method'] = 'image_ocr'): OcrReading {
  const lines = text.split('\n').map((t) => t.trim()).filter(Boolean).map((t, i) => ({ text: t, confidence, box: [5, 5 + i * 6, 80, 4] as [number, number, number, number], page: 1 }));
  return { engine: 'test', method, text: lines.map((l) => l.text).join('\n'), lines, meanConfidence: confidence, pages: 1, ms: 1 };
}

const field = (x: ReturnType<typeof readFields>, key: string) => x.fields.find((f) => f.key === key);

const BILL = `SUNRISE MULTISPECIALTY HOSPITAL
GSTIN: 27AABCS1234F1Z5
Final Bill No: SMH/IP/2026/00451 Date: 14/11/2026
Patient Name: Meera lyer Age: 54
Room charges 3 days Rs. 18,000.00
Pharmacy Rs. 6,230.50
Sub Total Rs. 44,980.00
Discount Rs. 750.00
Net Amount Payable: Rs. 45,230.00`;

describe('small parsers', () => {
  it('reads Indian day-first dates and month names', () => {
    assert.deepEqual(findDates('Admitted 03/11/2026, discharged 7-Nov-2026'), ['2026-11-03', '2026-11-07']);
    assert.deepEqual(findDates('Date: 2026-11-14'), ['2026-11-14']);
    assert.deepEqual(findDates('31/02/2026'), []);
  });
  it('reads amounts with Indian grouping and ignores dates and bill numbers', () => {
    assert.deepEqual(findAmounts('Net Amount Payable: Rs. 1,45,230.00'), [145230]);
    assert.deepEqual(findAmounts('Bill 14/11/2026 SMH/IP/2026/00451 total 2000.00'), [2000]);
    assert.deepEqual(findAmounts('Rs. 45 ,230.00'), [45230]);
  });
  it('cuts a value where the next label starts', () => {
    assert.equal(cutAtNextLabel('SMH/IP/2026/00451 Date: 14/11/2026'), 'SMH/IP/2026/00451');
    assert.equal(cutAtNextLabel('Meera Iyer Age: 54'), 'Meera Iyer');
    assert.equal(cutAtNextLabel('Meera Iyer IP No: 1234'), 'Meera Iyer');
    assert.equal(cutAtNextLabel('12/11/2026 10:30 AM'), '12/11/2026 10:30 AM');
  });
  it('matches names across one misread letter', () => {
    assert.ok(nameAgreement('Meera lyer', 'Meera Iyer') >= 60);
    assert.ok(nameAgreement('Mrs. MEERA IYER', 'Meera Iyer') === 100);
    assert.ok(nameAgreement('Rahul Verma', 'Meera Iyer') < 60);
  });
});

describe('final hospital bill', () => {
  it('finds the payable total, not the subtotal or discount', () => {
    const x = readFields('final_bill', reading(BILL), { total: '45230.00' });
    assert.equal(field(x, 'total')?.value, '45230.00');
    assert.equal(field(x, 'bill_no')?.value, 'SMH/IP/2026/00451');
    assert.equal(field(x, 'bill_date')?.value, '2026-11-14');
    assert.equal(field(x, 'gstin')?.value, '27AABCS1234F1Z5');
    assert.equal(x.quality.readable, true);
    assert.deepEqual(x.checks.map((c) => [c.key, c.result]), [['total', 'matches']]);
  });
  it('flags a bill total that differs from the amount claimed', () => {
    const x = readFields('final_bill', reading(BILL), { total: '52000.00' });
    const check = x.checks.find((c) => c.key === 'total');
    assert.equal(check?.result, 'differs');
    assert.match(check!.note, /different from the amount claimed/);
  });
  it('never fills a missing total from the claim', () => {
    const x = readFields('final_bill', reading('CITY HOSPITAL\nThank you for choosing us\nGet well soon and stay healthy'), { total: '45230.00' });
    const total = field(x, 'total');
    assert.equal(total?.found, false);
    assert.equal(total?.value, '');
    assert.equal(total?.confidence, 0);
    assert.equal(minFieldConfidence(x), 0);
  });
});

describe('discharge summary', () => {
  const text = `DISCHARGE SUMMARY
Patient Name: Meera Iyer UHID: SMH-88213
Date of Admission: 11/11/2026 10:30 AM
Date of Discharge: 14/11/2026
Final Diagnosis: Acute appendicitis
Consultant: Dr. Anil Kulkarni
Course in hospital: uneventful`;
  it('reads name, dates, diagnosis and doctor, and checks them against the claim', () => {
    const x = readFields('discharge_summary', reading(text), { patient_name: 'Meera Iyer', admission_date: '2026-11-11', discharge_date: '2026-11-15' });
    assert.equal(field(x, 'patient_name')?.value, 'Meera Iyer');
    assert.equal(field(x, 'admission_date')?.value, '2026-11-11');
    assert.equal(field(x, 'discharge_date')?.value, '2026-11-14');
    assert.equal(field(x, 'diagnosis')?.value, 'Acute appendicitis');
    assert.equal(field(x, 'treating_doctor')?.value, 'Dr. Anil Kulkarni');
    const results = Object.fromEntries(x.checks.map((c) => [c.key, c.result]));
    assert.deepEqual(results, { patient_name: 'matches', admission_date: 'matches', discharge_date: 'differs' });
  });
  it('notices a document that is plainly another type', () => {
    const pharmacy = 'CARE PHARMACY & CHEMIST\nDrug Lic No 20B-1123\nBatch  Exp  MRP\nParacetamol 650 Rs. 32.00\nTotal Rs. 820.00';
    const x = readFields('discharge_summary', reading(pharmacy), {});
    const check = x.checks.find((c) => c.key === 'doc_type');
    assert.equal(check?.result, 'differs');
    assert.equal(x.classifiedAs, 'pharmacy_bills');
  });
});

describe('motor documents', () => {
  it('reads plate, owner and chassis from a registration certificate', () => {
    const x = readFields('rc', reading('REGISTRATION CERTIFICATE\nRegn. Number MH 12 AB 1234\nOwner Name: Rahul Verma\nChassis No: MA3FJEB1S00123456\nMaker: Maruti'), { reg_no: 'MH12AB1234', owner: 'Rahul Verma' });
    assert.equal(field(x, 'reg_no')?.value, 'MH 12 AB 1234');
    assert.equal(field(x, 'owner')?.value, 'Rahul Verma');
    assert.equal(field(x, 'chassis')?.value, '23456');
    assert.ok(x.checks.every((c) => c.result === 'matches'));
  });
  it('reads a licence number, validity and classes', () => {
    const x = readFields('driving_licence', reading('DRIVING LICENCE\nDL No: MH12 20110012345\nValid Till: 04/08/2031\nCOV: LMV, MCWG'), {});
    assert.equal(field(x, 'dl_no')?.value, 'MH12 20110012345');
    assert.equal(field(x, 'valid_till')?.value, '2031-08-04');
    assert.equal(field(x, 'class')?.value, 'LMV, MCWG');
  });
  it('accepts a damage photo with no text and reads a plate when one shows', () => {
    const blank = readFields('damage_photos', reading('', 0, 'image_ocr'), { reg_no: 'MH12AB1234' });
    assert.equal(blank.quality.readable, true);
    assert.equal(blank.fields.length, 0);
    const plate = readFields('damage_photos', reading('MH12 AB 1234'), { reg_no: 'MH12AB1234' });
    assert.equal(field(plate, 'reg_no')?.value, 'MH 12 AB 1234');
  });
});

describe('quality', () => {
  it('asks for a clearer copy when there is no usable text or the read is poor', () => {
    assert.equal(assessQuality('final_bill', reading('ab')).reason, 'no_text');
    assert.equal(assessQuality('final_bill', reading(BILL, 0.31)).reason, 'blurred');
    assert.equal(assessQuality('final_bill', { ...reading(''), method: 'none', error: 'read_failed' }).reason, 'could_not_read');
  });
  it('lowers confidence under the low-confidence toggle', () => {
    const x = readFields('final_bill', reading(BILL), {}, { confidencePenalty: 0.3 });
    assert.ok((field(x, 'total')?.confidence ?? 1) < 0.7);
  });
  it('classifies plain text by its keywords', () => {
    assert.equal(classifyText('TAX INVOICE  IRN  HSN  CGST  SGST').type, 'final_invoice');
    assert.equal(classifyText('hello world').type, null);
  });
});

describe('dates on a bill', () => {
  it('never takes the admission date as the bill date, and falls back to the latest date as a guess', () => {
    const text = 'SUNRISE HOSPITAL\nFINAL BILL\nBill No: SMH/IP/2026/00451\nAdmission Date: 02/12/2026\nDischarge Date: 05/12/2026\nTotal Amount: Rs. 48,500.00';
    const x = readFields('final_bill', reading(text), {});
    assert.equal(field(x, 'bill_date')?.value, '2026-12-05');
    assert.ok((field(x, 'bill_date')?.confidence ?? 1) < 0.9, 'a guessed date is not reported with full confidence');
  });
  it('still reads a plain Date label', () => {
    const x = readFields('final_bill', reading('Bill No: A1 Date: 14/11/2026\nAdmission Date: 02/11/2026\nNet Amount Payable: Rs. 100.00'), {});
    assert.equal(field(x, 'bill_date')?.value, '2026-11-14');
  });
});

describe('OCR engine', () => {
  it('reads a rendered bill image end to end', { timeout: 120_000 }, async () => {
    const { default: sharp } = await import('sharp');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="520"><rect width="100%" height="100%" fill="white"/>
      <text x="60" y="80" font-family="Arial" font-size="34" font-weight="bold">CITY CARE HOSPITAL</text>
      <text x="60" y="160" font-family="Arial" font-size="26">Final Bill No: CCH/2026/7781   Date: 02/12/2026</text>
      <text x="60" y="230" font-family="Arial" font-size="26">Patient Name: Arjun Mehta</text>
      <text x="60" y="320" font-family="Arial" font-size="30" font-weight="bold">Net Amount Payable: Rs. 38,450.00</text></svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const { readDocument, closeOcr } = await import('../src/server/adapters/ocr.ts');
    const r = await readDocument(new Uint8Array(png), 'image/png').finally(closeOcr);
    assert.equal(r.method, 'image_ocr');
    const x = readFields('final_bill', r, { total: '38450.00' });
    assert.equal(field(x, 'total')?.value, '38450.00');
    assert.equal(field(x, 'bill_date')?.value, '2026-12-02');
    assert.equal(x.quality.readable, true);
  });
});
