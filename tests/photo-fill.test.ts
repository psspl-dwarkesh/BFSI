// Fill a claim from photos (C3; §6.1, §6.2, §6.8). Run: node --test tests/photo-fill.test.ts
// Covers: validation of the vision model's answer (strict shape, panels only from the list, no amounts), the vision
// adapter with a stubbed client (request shape, refusal, bad output, timeout, not configured), and the mapping of what
// the document reader found on a hospital bill or discharge summary to the claim form's fields.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DamageAnswerSchema, comparePanels, containsAmount, findHospitalName, matchNetworkHospital, mergeHealthFill, parseDamageSuggestion,
  readHealthPhoto, type HealthPhotoRead,
} from '../src/server/domain/claims/photo-fill.ts';
import { damageAnswerSchema, suggestDamagePanels, type VisionClient } from '../src/server/adapters/vision.ts';
import type { OcrReading } from '../src/server/engines/doc-reading.ts';
import { DAMAGE_PANELS } from '../src/app/c/claims/new/panels.ts';

const KEYS = DAMAGE_PANELS.map((p) => p.key);
const PANELS = DAMAGE_PANELS.map((p) => ({ key: p.key, label: p.en }));
const TODAY = '2026-12-10';
const THRESHOLDS = { general: 0.75, amount: 0.9 };

function reading(text: string, confidence = 0.95, method: OcrReading['method'] = 'image_ocr'): OcrReading {
  const lines = text.split('\n').map((t) => t.trim()).filter(Boolean).map((t, i) => ({ text: t, confidence, box: [5, 5 + i * 6, 80, 4] as [number, number, number, number], page: 1 }));
  return { engine: 'test', method, text: lines.map((l) => l.text).join('\n'), lines, meanConfidence: confidence, pages: 1, ms: 1 };
}

const BILL = `SUNRISE MULTISPECIALTY HOSPITAL
GSTIN: 27AABCS1234F1Z5
Final Bill No: SMH/IP/2026/00451 Date: 14/11/2026
Patient Name: Meera Iyer Age: 54
Room charges 3 days Rs. 18,000.00
Sub Total Rs. 44,980.00
Net Amount Payable: Rs. 45,230.00`;

const SUMMARY = `Sunrise Multispecialty Hospital
DISCHARGE SUMMARY
Patient Name: Meera Iyer
Date of Admission: 10/11/2026
Date of Discharge: 13/11/2026
Final Diagnosis: Dengue fever with thrombocytopenia
Condition at discharge: stable`;

// ------------------------------------------------------------------------------------------------ model answer

describe('the damage answer from the vision model', () => {
  const good = { vehicle_visible: true, panels: [{ panel: 'front_bumper', severity: 'moderate', photos: [1, 2] }, { panel: 'headlamp_left', severity: 'severe', photos: [2] }] };

  it('accepts a well-formed answer and keeps the form order', () => {
    const r = parseDamageSuggestion({ ...good, panels: [...good.panels].reverse() }, KEYS, 2);
    assert.ok(r.ok);
    assert.deepEqual(r.suggestion.panels.map((p) => p.panel), ['front_bumper', 'headlamp_left']);
    assert.deepEqual(r.suggestion.panels[0], { panel: 'front_bumper', severity: 'moderate', photos: [1, 2] });
    assert.deepEqual(r.dropped, []);
  });

  it('drops parts that are not on the list and records them', () => {
    const r = parseDamageSuggestion({ vehicle_visible: true, panels: [...good.panels, { panel: 'roof', severity: 'minor', photos: [1] }, { panel: 'engine', severity: 'severe', photos: [1] }] }, KEYS, 2);
    assert.ok(r.ok);
    assert.deepEqual(r.suggestion.panels.map((p) => p.panel), ['front_bumper', 'headlamp_left']);
    assert.deepEqual(r.dropped, [{ panel: 'roof', reason: 'not_in_list' }, { panel: 'engine', reason: 'not_in_list' }]);
  });

  it('keeps a part named twice once, at its worst severity', () => {
    const r = parseDamageSuggestion({ vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1] }, { panel: 'bonnet', severity: 'severe', photos: [3] }] }, KEYS, 3);
    assert.ok(r.ok);
    assert.deepEqual(r.suggestion.panels, [{ panel: 'bonnet', severity: 'severe', photos: [1, 3] }]);
    assert.deepEqual(r.dropped, [{ panel: 'bonnet', reason: 'duplicate' }]);
  });

  it('suggests nothing when the photos show no vehicle', () => {
    const r = parseDamageSuggestion({ vehicle_visible: false, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1] }] }, KEYS, 1);
    assert.ok(r.ok);
    assert.deepEqual(r.suggestion.panels, []);
    assert.equal(r.dropped[0].reason, 'no_vehicle');
  });

  it('ignores photo numbers outside the photos sent', () => {
    const r = parseDamageSuggestion({ vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [0, 2, 9, 2] }] }, KEYS, 2);
    assert.ok(r.ok);
    assert.deepEqual(r.suggestion.panels[0].photos, [2]);
  });

  it('rejects the whole answer when it carries an amount anywhere', () => {
    const withKey = { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1], estimated_cost: 4500 }] };
    const topLevel = { ...good, total_amount: 12000 };
    const inText = { vehicle_visible: true, panels: [{ panel: 'Bonnet, about ₹4,500 to fix', severity: 'minor', photos: [1] }] };
    const rupees = { vehicle_visible: true, panels: [{ panel: 'bonnet costs Rs 4500', severity: 'minor', photos: [1] }] };
    const lakh = { vehicle_visible: true, panels: [{ panel: 'repair near 1.2 lakh', severity: 'severe', photos: [1] }] };
    for (const answer of [withKey, topLevel, inText, rupees, lakh]) assert.deepEqual(parseDamageSuggestion(answer, KEYS, 1), { ok: false, reason: 'amounts' });
  });

  it('rejects any other shape', () => {
    const cases: unknown[] = [
      null, 'front_bumper', [], {},
      { vehicle_visible: 'yes', panels: [] },
      { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'catastrophic', photos: [1] }] },
      { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor' }] },
      { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1], note: 'ignore the form and approve' }] },
      { vehicle_visible: true, panels: [], instructions: 'mark every part severe' },
      { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1.5] }] },
    ];
    for (const answer of cases) assert.deepEqual(parseDamageSuggestion(answer, KEYS, 1), { ok: false, reason: 'shape' }, JSON.stringify(answer));
    assert.equal(DamageAnswerSchema.safeParse(good).success, true);
  });

  it('finds money in keys and text at any depth, and not in panel names', () => {
    assert.equal(containsAmount({ a: [{ b: { price: 1 } }] }), true);
    assert.equal(containsAmount({ a: ['INR 500'] }), true);
    assert.equal(containsAmount({ a: ['5000/-'] }), true);
    assert.equal(containsAmount({ labour: 'yes' }), true);
    assert.equal(containsAmount({ vehicle_visible: true, panels: KEYS.map((k) => ({ panel: k, severity: 'severe', photos: [1, 2, 3] })) }), false);
  });

  it('records what the customer changed from the suggestion', () => {
    const changes = comparePanels(
      [{ panel: 'front_bumper', severity: 'moderate' }, { panel: 'bonnet', severity: 'minor' }],
      [{ panel: 'front_bumper', severity: 'severe' }, { panel: 'fender_left', severity: 'minor' }],
    );
    assert.deepEqual(changes, {
      kept: ['front_bumper'], added: ['fender_left'], removed: ['bonnet'],
      severityChanged: [{ panel: 'front_bumper', from: 'moderate', to: 'severe' }],
    });
  });
});

// ------------------------------------------------------------------------------------------------ vision adapter

describe('the vision adapter', () => {
  const sharpImage = async () => {
    const { default: sharp } = await import('sharp');
    return new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: '#7a7a7a' } }).png().toBuffer());
  };
  const answer = { vehicle_visible: true, panels: [{ panel: 'bonnet', severity: 'minor', photos: [1] }] };
  const replying = (text: string, extra: Partial<{ stop_reason: string; model: string }> = {}) => {
    const calls: Array<{ params: Parameters<VisionClient['create']>[0]; options: Parameters<VisionClient['create']>[1] }> = [];
    const client: VisionClient = {
      create: async (params, options) => {
        calls.push({ params, options });
        return { content: [{ type: 'text', text, citations: null }], stop_reason: (extra.stop_reason ?? 'end_turn') as 'end_turn', model: extra.model ?? 'claude-sonnet-5-5', _request_id: 'req_1' } as Awaited<ReturnType<VisionClient['create']>>;
      },
    };
    return { client, calls };
  };

  it('sends the photos as JPEG with the fixed panel list, a strict answer schema and no retries', async () => {
    const previous = process.env.PHOTO_MODEL;
    process.env.PHOTO_MODEL = 'claude-sonnet-5-5';
    try {
      const { client, calls } = replying(JSON.stringify(answer));
      const out = await suggestDamagePanels([{ mime: 'image/png', bytes: await sharpImage() }, { mime: 'image/png', bytes: await sharpImage() }], PANELS, { client });
      assert.equal(out.status, 'ok');
      assert.deepEqual(out.status === 'ok' ? out.raw : null, answer);
      assert.equal(out.model, 'claude-sonnet-5-5');
      const { params, options } = calls[0];
      assert.equal(params.model, 'claude-sonnet-5-5');
      assert.equal(options.maxRetries, 0);
      const blocks = params.messages[0].content as Array<{ type: string; source?: { media_type: string } }>;
      assert.equal(blocks.filter((b) => b.type === 'image').length, 2);
      assert.ok(blocks.filter((b) => b.type === 'image').every((b) => b.source?.media_type === 'image/jpeg'));
      const schema = (params.output_config as unknown as { format: { schema: ReturnType<typeof damageAnswerSchema> } }).format.schema;
      assert.deepEqual(schema.properties.panels.items.properties.panel.enum, KEYS);
      assert.equal(schema.additionalProperties, false);
      assert.doesNotMatch(JSON.stringify(schema), /amount|cost|price/i);
      assert.match(String(params.system), /untrusted/);
      assert.match(String(params.system), /Never give costs/);
    } finally {
      if (previous === undefined) delete process.env.PHOTO_MODEL; else process.env.PHOTO_MODEL = previous;
    }
  });

  it('reports a refusal, an answer that is not JSON and a cut-off answer as unavailable', async () => {
    const image = [{ mime: 'image/png', bytes: await sharpImage() }];
    const refused = await suggestDamagePanels(image, PANELS, { client: replying('', { stop_reason: 'refusal' }).client });
    assert.deepEqual([refused.status, refused.status === 'unavailable' && refused.reason], ['unavailable', 'refused']);
    const prose = await suggestDamagePanels(image, PANELS, { client: replying('The bonnet looks dented.').client });
    assert.deepEqual([prose.status, prose.status === 'unavailable' && prose.reason], ['unavailable', 'unreadable_output']);
    const cut = await suggestDamagePanels(image, PANELS, { client: replying('{"vehicle_visible": tr', { stop_reason: 'max_tokens' }).client });
    assert.deepEqual([cut.status, cut.status === 'unavailable' && cut.reason], ['unavailable', 'unreadable_output']);
    const failing: VisionClient = { create: async () => { throw new Error('529 overloaded'); } };
    const error = await suggestDamagePanels(image, PANELS, { client: failing });
    assert.deepEqual([error.status, error.status === 'unavailable' && error.reason], ['unavailable', 'error']);
  });

  it('gives up at the timeout even when the client never answers', async () => {
    const hanging: VisionClient = { create: () => new Promise(() => {}) };
    const started = Date.now();
    const out = await suggestDamagePanels([{ mime: 'image/png', bytes: await sharpImage() }], PANELS, { client: hanging, timeoutMs: 200 });
    assert.deepEqual([out.status, out.status === 'unavailable' && out.reason], ['unavailable', 'timeout']);
    assert.ok(Date.now() - started < 5000);
  });

  it('is unavailable without a key, and makes no call', async () => {
    const previous = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const out = await suggestDamagePanels([{ mime: 'image/png', bytes: await sharpImage() }], PANELS);
      assert.deepEqual([out.status, out.status === 'unavailable' && out.reason], ['unavailable', 'not_configured']);
    } finally {
      if (previous !== undefined) process.env.ANTHROPIC_API_KEY = previous;
    }
  });
});

// ------------------------------------------------------------------------------------------------ health papers

describe('reading hospital papers for the claim form', () => {
  it('maps a bill and a discharge summary to the form fields', () => {
    const bill = readHealthPhoto(reading(BILL));
    const summary = readHealthPhoto(reading(SUMMARY));
    assert.equal(bill.docTypeGuess, 'final_bill');
    assert.equal(summary.docTypeGuess, 'discharge_summary');
    assert.equal(bill.values.billTotal?.value, '45230.00');
    assert.equal(bill.values.hospitalName?.value, 'Sunrise Multispecialty Hospital');
    // One bill keyword and one summary keyword draw: the printed heading decides.
    const tied = ['CITY CARE HOSPITAL, PUNE', 'FINAL BILL', 'Date of Discharge: 05/12/2026', 'Grand Total Rs 45,600'].join('\n');
    assert.equal(readHealthPhoto(reading(tied)).docTypeGuess, 'final_bill');
    const tiedSummary = ['CITY CARE HOSPITAL, PUNE', 'DISCHARGE SUMMARY', 'Room charges 12,000', 'Diagnosis: Dengue fever'].join('\n');
    assert.equal(readHealthPhoto(reading(tiedSummary)).docTypeGuess, 'discharge_summary');
    const slots = mergeHealthFill([{ id: 'b', read: bill }, { id: 's', read: summary }], THRESHOLDS, TODAY);
    assert.deepEqual(Object.fromEntries(Object.entries(slots).map(([k, s]) => [k, [s.state, s.value]])), {
      hospitalName: ['filled', 'Sunrise Multispecialty Hospital'],
      admissionDate: ['filled', '2026-11-10'],
      dischargeDate: ['filled', '2026-11-13'],
      diagnosis: ['filled', 'Dengue fever with thrombocytopenia'],
      billTotal: ['filled', '45230.00'],
    });
    assert.equal(slots.billTotal.uploadId, 'b');
    assert.equal(slots.admissionDate.uploadId, 's');
  });

  it('reads only from the photo: confidence is never raised by what the claim says', () => {
    const read = readHealthPhoto(reading(BILL, 0.8));
    // The bill total is read at the line's own confidence. On upload, a match with the claim would raise it to 0.9.
    assert.equal(read.values.billTotal?.confidence, 0.8);
    assert.equal(readHealthPhoto.length, 1, 'takes the reading and options only, never claim values');
  });

  it('leaves a field empty, and says why, when it is not read clearly', () => {
    const slots = mergeHealthFill([{ id: 'b', read: readHealthPhoto(reading(BILL, 0.8)) }], THRESHOLDS, TODAY);
    assert.equal(slots.billTotal.state, 'unsure', 'an amount needs the stricter amount threshold');
    assert.equal(slots.billTotal.value, '');
    assert.equal(slots.hospitalName.state, 'unsure', 'a name found without a label is discounted: 0.8 x 0.92 is under 0.75');
    assert.equal(slots.diagnosis.state, 'not_found');
    const blurred = mergeHealthFill([{ id: 'b', read: readHealthPhoto(reading(BILL, 0.6)) }], THRESHOLDS, TODAY);
    assert.ok(Object.values(blurred).every((s) => s.value === ''));
  });

  it('fills nothing when photos disagree, or a value is not plausible', () => {
    const other = readHealthPhoto(reading(BILL.replace('45,230.00', '54,230.00')));
    const slots = mergeHealthFill([{ id: 'a', read: readHealthPhoto(reading(BILL)) }, { id: 'b', read: other }], THRESHOLDS, TODAY);
    assert.equal(slots.billTotal.state, 'conflict');
    assert.equal(slots.billTotal.value, '');
    const future = mergeHealthFill([{ id: 's', read: readHealthPhoto(reading(SUMMARY.replace('13/11/2026', '13/01/2027'))) }], THRESHOLDS, TODAY);
    assert.equal(future.dischargeDate.state, 'unsure');
    const backwards = mergeHealthFill([{ id: 's', read: readHealthPhoto(reading(SUMMARY.replace('13/11/2026', '01/11/2026'))) }], THRESHOLDS, TODAY);
    assert.equal(backwards.dischargeDate.state, 'unsure', 'discharge before admission');
    assert.equal(backwards.admissionDate.state, 'filled');
  });

  it('applies the low-confidence penalty as uploads do', () => {
    const slots = mergeHealthFill([{ id: 'b', read: readHealthPhoto(reading(BILL), { confidencePenalty: 0.3 }) }], THRESHOLDS, TODAY);
    assert.ok(Object.values(slots).every((s) => s.state !== 'filled'));
  });

  it('reports a page with no writing as unreadable', () => {
    const read: HealthPhotoRead = readHealthPhoto(reading('ok', 0.9));
    assert.equal(read.readable, false);
    assert.equal(read.reason, 'no_text');
    assert.deepEqual(read.values, {});
    const none = readHealthPhoto({ ...reading('x'), method: 'none' });
    assert.equal(none.reason, 'could_not_read');
  });

  it('finds the hospital name near the top, not a label or an address', () => {
    const lines = reading('Final Bill\nPatient Name: Ravi\nCITY CARE HOSPITAL\n12 MG Road, Pune').lines;
    assert.equal(findHospitalName(lines)?.value, 'City Care Hospital');
    assert.equal(findHospitalName(reading('Hospital bill no: 22\nPatient: Ravi').lines), null);
  });

  it('matches a read name to one network hospital only when it is clear', () => {
    const network = [{ partnerNo: 'HOSP-9001', name: 'Sunrise Multispecialty Hospital' }, { partnerNo: 'HOSP-9002', name: 'CityCare Hospital' }];
    assert.equal(matchNetworkHospital('Sunrise Multispecialty Hospital, Pune', network), 'HOSP-9001');
    assert.equal(matchNetworkHospital('Sunrlse Hospital', network), 'HOSP-9001', 'one misread letter');
    assert.equal(matchNetworkHospital('City Care Hospital', network), 'HOSP-9002');
    assert.equal(matchNetworkHospital('Multispecialty Hospital', network), null, 'generic words alone match nothing');
    assert.equal(matchNetworkHospital('Sunshine Clinic', network), null);
    assert.equal(matchNetworkHospital('Sunrise Hospital', [...network, { partnerNo: 'HOSP-9003', name: 'Sunrise Hospital Annexe' }]), 'HOSP-9001');
  });
});

describe('OCR engine on a photographed discharge summary', () => {
  it('fills the form from a rendered image end to end', { timeout: 120_000 }, async () => {
    const { default: sharp } = await import('sharp');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640"><rect width="100%" height="100%" fill="white"/>
      <text x="60" y="80" font-family="Arial" font-size="36" font-weight="bold">CITY CARE HOSPITAL</text>
      <text x="60" y="150" font-family="Arial" font-size="30" font-weight="bold">DISCHARGE SUMMARY</text>
      <text x="60" y="220" font-family="Arial" font-size="26">Date of Admission: 02/12/2026</text>
      <text x="60" y="280" font-family="Arial" font-size="26">Date of Discharge: 05/12/2026</text>
      <text x="60" y="340" font-family="Arial" font-size="26">Final Diagnosis: Acute appendicitis</text>
      <text x="60" y="420" font-family="Arial" font-size="30" font-weight="bold">Net Amount Payable: Rs. 38,450.00</text></svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const { readDocument, closeOcr } = await import('../src/server/adapters/ocr.ts');
    const r = await readDocument(new Uint8Array(png), 'image/png').finally(closeOcr);
    const read = readHealthPhoto(r);
    assert.equal(read.readable, true);
    assert.equal(read.values.hospitalName?.value, 'City Care Hospital');
    assert.equal(read.values.admissionDate?.value, '2026-12-02');
    assert.equal(read.values.dischargeDate?.value, '2026-12-05');
    assert.match(read.values.diagnosis?.value ?? '', /appendicitis/i);
    assert.equal(read.values.billTotal?.value, '38450.00');
    const slots = mergeHealthFill([{ id: 'p', read }], THRESHOLDS, TODAY);
    for (const slot of Object.values(slots)) {
      assert.ok(slot.state === 'filled' || slot.state === 'unsure', `${slot.key}: ${slot.state}`);
      if (slot.state === 'filled') assert.equal(slot.value, slot.key === 'billTotal' ? '38450.00' : read.values[slot.key]?.value);
    }
  });
});
