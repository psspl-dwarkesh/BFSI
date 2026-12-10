// Golden tests for the claims decision engines (requirements §6.4–§6.9). Run: node --test tests/engines-claims.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_HEALTH_RULES, DEFAULT_MOTOR_RULES, REASON_CODES, adjudicateHealthBill, guidedDamageEstimate, auditBucket,
  calculateMotor, compareEstimates, depreciationPercent, evaluateCoverage, evaluateStp, reasonText, resolveCopayPercent,
  scoreFraud, triageClaim,
} from '../src/server/engines/index.ts';
import type {
  CoverageInput, FraudInput, HealthBillLine, HealthCalcInput, MotorCalcInput, MotorEstimateLine, RuleResult, StpInput,
  TriageInput,
} from '../src/server/engines/types.ts';

const DEVANAGARI = /[ऀ-ॿ]/;
const ruleById = (results: RuleResult[], id: string): RuleResult => {
  const found = results.find((r) => r.ruleId === id);
  assert.ok(found, `rule ${id} present`);
  return found;
};

// ================================================================== reason codes

describe('reason codes', () => {
  const required = [
    'NON_PAYABLE_ITEM', 'ROOM_RENT_PROPORTIONATE', 'ROOM_RENT_EXCESS', 'ICU_EXCESS', 'SUB_LIMIT', 'CO_PAY', 'DEDUCTIBLE',
    'SUM_INSURED_EXHAUSTED', 'PACKAGE_RATE_CAP', 'DEPRECIATION_PARTS', 'DEPRECIATION_PAINT', 'COMPULSORY_DEDUCTIBLE',
    'VOLUNTARY_DEDUCTIBLE', 'CONSUMABLES_NOT_COVERED', 'SALVAGE', 'BETTERMENT', 'NOT_MEDICALLY_NECESSARY',
    'EXCESSIVE_VS_BENCHMARK', 'UNRELATED_TO_DIAGNOSIS', 'DAMAGE_NOT_RELATED_TO_LOSS', 'OLD_DAMAGE', 'NON_APPROVED_GARAGE_RATE',
  ];

  it('covers every contractual and discretionary code with a clause and real Hindi', () => {
    for (const code of required) {
      const reason = REASON_CODES[code];
      assert.ok(reason, `${code} defined`);
      assert.equal(reason.code, code);
      assert.ok(reason.clause.length > 5, `${code} clause`);
      assert.match(reason.plain.hi, DEVANAGARI, `${code} Hindi`);
    }
    assert.equal(REASON_CODES.OLD_DAMAGE.kind, 'discretionary');
    assert.equal(REASON_CODES.CO_PAY.kind, 'contractual');
  });

  it('reasonText returns the requested language and a safe fallback', () => {
    assert.match(reasonText('CO_PAY', 'hi'), DEVANAGARI);
    assert.match(reasonText('CO_PAY', 'en'), /share/);
    assert.match(reasonText('NO_SUCH_CODE', 'en'), /not available/);
  });
});

// ================================================================== health bill adjudication

const SI_5_LAKH = 50_000_000;

const roomRentBill: HealthBillLine[] = [
  { lineNo: 1, category: 'room', description: 'Single private room', days: 3, quantity: 3, claimedPaise: 2_400_000 },
  { lineNo: 2, category: 'nursing', description: 'Nursing charges', quantity: 1, claimedPaise: 600_000 },
  { lineNo: 3, category: 'surgeon', description: 'Surgeon fee', quantity: 1, claimedPaise: 4_000_000 },
  { lineNo: 4, category: 'anaesthetist', description: 'Anaesthetist fee', quantity: 1, claimedPaise: 1_000_000 },
  { lineNo: 5, category: 'ot', description: 'Operation theatre charges', quantity: 1, claimedPaise: 1_600_000 },
  { lineNo: 6, category: 'medicines', description: 'Pharmacy', quantity: 1, claimedPaise: 1_200_000 },
  { lineNo: 7, category: 'investigations', description: 'Lab tests', quantity: 1, claimedPaise: 800_000 },
  { lineNo: 8, category: 'consumables', description: 'Gloves and syringes', quantity: 1, claimedPaise: 300_000 },
  { lineNo: 9, category: 'other', description: 'Admission kit', quantity: 1, claimedPaise: 150_000 },
  { lineNo: 10, category: 'implants', description: 'Mesh implant', quantity: 1, claimedPaise: 2_000_000 },
  { lineNo: 11, category: 'other', description: 'Toiletries', quantity: 1, claimedPaise: 50_000 },
];

function billInput(overrides: Partial<HealthCalcInput> = {}): HealthCalcInput {
  return {
    lines: roomRentBill,
    rules: DEFAULT_HEALTH_RULES,
    sumInsuredPaise: SI_5_LAKH,
    availableSumInsuredPaise: SI_5_LAKH,
    roomCategory: 'single_private',
    actualRoomRentPerDayPaise: 800_000,
    copayPercent: 0,
    deductiblePaise: 0,
    addOns: [],
    diagnosis: 'Inguinal hernia',
    confidenceThreshold: 0.85,
    ...overrides,
  };
}

const medicinesOnly = (claimedPaise: number): HealthBillLine[] => [
  { lineNo: 1, category: 'medicines', description: 'Pharmacy', quantity: 1, claimedPaise },
];

describe('health bill adjudication', () => {
  it('room rent ₹8,000/day vs ₹5,000 eligible on ₹5 lakh SI: excess plus proportionate deduction (golden)', () => {
    const out = adjudicateHealthBill(billInput());
    const golden = out.lines.map((l) => [l.lineNo, l.payablePaise, l.reasonCode]);
    assert.deepEqual(golden, [
      [1, 1_500_000, 'ROOM_RENT_EXCESS'],
      [2, 375_000, 'ROOM_RENT_PROPORTIONATE'],
      [3, 2_500_000, 'ROOM_RENT_PROPORTIONATE'],
      [4, 625_000, 'ROOM_RENT_PROPORTIONATE'],
      [5, 1_000_000, 'ROOM_RENT_PROPORTIONATE'],
      [6, 1_200_000, null], // medicines: no proportionate deduction
      [7, 800_000, null],   // investigations: no proportionate deduction
      [8, 0, 'CONSUMABLES_NOT_COVERED'],
      [9, 0, 'NON_PAYABLE_ITEM'],
      [10, 2_000_000, null], // implants: no proportionate deduction
      [11, 0, 'NON_PAYABLE_ITEM'],
    ]);
    assert.deepEqual(out.totals, { claimedPaise: 14_100_000, payablePaise: 10_000_000, deductionPaise: 4_100_000, customerSharePaise: 4_100_000 });
    assert.equal(out.netPayablePaise, 10_000_000);
    assert.deepEqual(out.adjustments, []);
  });

  it('every reduced line carries clause and bilingual explanation with rupee figures', () => {
    const out = adjudicateHealthBill(billInput());
    const surgeon = out.lines[2];
    assert.equal(surgeon.clause, REASON_CODES.ROOM_RENT_PROPORTIONATE.clause);
    assert.match(surgeon.explanation?.en ?? '', /₹25,000 of ₹40,000/);
    assert.match(surgeon.explanation?.en ?? '', /62\.5%/);
    assert.match(surgeon.explanation?.hi ?? '', DEVANAGARI);
    for (const line of out.lines.filter((l) => l.payablePaise < l.claimedPaise)) {
      assert.ok(line.reasonCode && line.clause && line.explanation, `line ${line.lineNo} explained`);
    }
  });

  it('consumables are payable with the Consumables add-on', () => {
    const out = adjudicateHealthBill(billInput({ addOns: ['consumables'] }));
    assert.equal(out.lines[7].payablePaise, 300_000);
    assert.equal(out.lines[7].reasonCode, null);
    assert.equal(out.netPayablePaise, 10_300_000);
  });

  it('room rent waiver removes room limits and proportionate deduction', () => {
    const out = adjudicateHealthBill(billInput({ addOns: ['room_rent_waiver'] }));
    assert.equal(out.lines[0].payablePaise, 2_400_000);
    assert.equal(out.lines[2].payablePaise, 4_000_000);
    assert.equal(out.netPayablePaise, 13_600_000);
  });

  it('ICU above 2% of SI is capped and ICU stays take no proportionate deduction', () => {
    const out = adjudicateHealthBill(billInput({
      roomCategory: 'icu',
      actualRoomRentPerDayPaise: 1_500_000,
      lines: [
        { lineNo: 1, category: 'icu', description: 'ICU', days: 2, quantity: 2, claimedPaise: 3_000_000 },
        { lineNo: 2, category: 'surgeon', description: 'Surgeon fee', quantity: 1, claimedPaise: 4_000_000 },
      ],
    }));
    assert.equal(out.lines[0].payablePaise, 2_000_000);
    assert.equal(out.lines[0].reasonCode, 'ICU_EXCESS');
    assert.equal(out.lines[1].payablePaise, 4_000_000);
  });

  it('applies the deductible before co-pay', () => {
    const deductibleOnly = adjudicateHealthBill(billInput({ lines: medicinesOnly(5_000_000), deductiblePaise: 500_000 }));
    assert.deepEqual(deductibleOnly.adjustments.map((a) => [a.code, a.amountPaise]), [['DEDUCTIBLE', 500_000]]);
    assert.equal(deductibleOnly.netPayablePaise, 4_500_000);

    const both = adjudicateHealthBill(billInput({ lines: medicinesOnly(5_000_000), deductiblePaise: 500_000, copayPercent: 20 }));
    assert.deepEqual(both.adjustments.map((a) => [a.code, a.amountPaise]), [['DEDUCTIBLE', 500_000], ['CO_PAY', 900_000]]);
    assert.equal(both.netPayablePaise, 3_600_000);
    assert.equal(both.totals.customerSharePaise, 1_400_000);
  });

  it('senior co-pay of 20% on the approved amount', () => {
    const copay = resolveCopayPercent(0, DEFAULT_HEALTH_RULES, 66);
    assert.equal(copay, 20);
    assert.equal(resolveCopayPercent(0, DEFAULT_HEALTH_RULES, 60), 0);
    assert.equal(resolveCopayPercent(10, DEFAULT_HEALTH_RULES, 40), 10);
    const out = adjudicateHealthBill(billInput({ lines: medicinesOnly(5_000_000), copayPercent: copay }));
    const adj = out.adjustments[0];
    assert.equal(adj.code, 'CO_PAY');
    assert.equal(adj.amountPaise, 1_000_000);
    assert.match(adj.plain.en, /20% of the approved ₹50,000/);
    assert.equal(out.netPayablePaise, 4_000_000);
  });

  it('caps at the sum insured left', () => {
    const out = adjudicateHealthBill(billInput({ lines: medicinesOnly(5_000_000), availableSumInsuredPaise: 3_000_000 }));
    assert.deepEqual(out.adjustments.map((a) => [a.code, a.amountPaise]), [['SUM_INSURED_EXHAUSTED', 2_000_000]]);
    assert.equal(out.netPayablePaise, 3_000_000);
  });

  it('caps package lines at the agreed package rate', () => {
    const out = adjudicateHealthBill(billInput({
      diagnosis: 'Acute appendicitis',
      lines: [
        { lineNo: 1, category: 'package', description: 'PKG-APPX Laparoscopic appendicectomy package', quantity: 1, claimedPaise: 11_000_000 },
        { lineNo: 2, category: 'package', description: 'Laparoscopic appendicectomy', quantity: 1, claimedPaise: 8_000_000 },
      ],
    }));
    assert.equal(out.lines[0].payablePaise, 8_500_000);
    assert.equal(out.lines[0].reasonCode, 'PACKAGE_RATE_CAP');
    assert.match(out.lines[0].explanation?.en ?? '', /₹85,000 of ₹1,10,000/);
    assert.equal(out.lines[1].payablePaise, 8_000_000);
  });

  it('applies the cataract sub-limit of ₹40,000 as an adjustment', () => {
    const out = adjudicateHealthBill(billInput({
      diagnosis: 'Senile cataract, right eye',
      lines: [
        { lineNo: 1, category: 'package', description: 'PKG-CATR cataract surgery', quantity: 1, claimedPaise: 3_800_000 },
        { lineNo: 2, category: 'medicines', description: 'Eye drops and medicines', quantity: 1, claimedPaise: 700_000 },
      ],
    }));
    assert.equal(out.totals.payablePaise, 4_500_000);
    assert.deepEqual(out.adjustments.map((a) => [a.code, a.amountPaise]), [['SUB_LIMIT', 500_000]]);
    assert.equal(out.netPayablePaise, 4_000_000);
  });

  it('flags lines below the extraction confidence threshold', () => {
    const out = adjudicateHealthBill(billInput({
      lines: [
        { lineNo: 1, category: 'medicines', description: 'Pharmacy', quantity: 1, claimedPaise: 100_000, confidence: 0.6 },
        { lineNo: 2, category: 'investigations', description: 'X-ray', quantity: 1, claimedPaise: 100_000, confidence: 0.97 },
      ],
    }));
    assert.equal(out.lines[0].reviewState, 'flagged');
    assert.equal(out.lines[1].reviewState, 'auto');
    assert.equal(out.flaggedCount, 1);
  });
});

// ================================================================== motor calculation

describe('motor depreciation and calculation', () => {
  it('follows the India Motor Tariff schedule', () => {
    assert.equal(depreciationPercent('metal', 30, 'part'), 15);
    assert.equal(depreciationPercent('plastic', 30, 'part'), 50);
    assert.equal(depreciationPercent('glass', 30, 'part'), 0);
    assert.equal(depreciationPercent('fibreglass', 30, 'part'), 30);
    assert.equal(depreciationPercent(undefined, 30, 'paint'), 12.5);
    assert.equal(depreciationPercent(undefined, 30, 'labour'), 0);
    assert.equal(depreciationPercent('metal', 5, 'part'), 0);
    assert.equal(depreciationPercent('metal', 130, 'part'), 50);
  });

  const estimate: MotorEstimateLine[] = [
    { lineNo: 1, category: 'part', description: 'Front bumper', material: 'plastic', action: 'replace', quantity: 1, claimedPaise: 1_000_000 },
    { lineNo: 2, category: 'part', description: 'Bonnet', material: 'metal', action: 'replace', quantity: 1, claimedPaise: 2_000_000 },
    { lineNo: 3, category: 'part', description: 'Windscreen', material: 'glass', action: 'replace', quantity: 1, claimedPaise: 800_000 },
    { lineNo: 4, category: 'paint', description: 'Bonnet paint', quantity: 1, claimedPaise: 800_000 },
    { lineNo: 5, category: 'labour', description: 'Bonnet labour', quantity: 1, claimedPaise: 400_000 },
    { lineNo: 6, category: 'part', description: 'Bumper clips', material: 'plastic', action: 'replace', quantity: 1, claimedPaise: 20_000 },
  ];
  const motorInput = (overrides: Partial<MotorCalcInput> = {}): MotorCalcInput => ({
    lines: estimate, rules: DEFAULT_MOTOR_RULES, vehicleAgeMonths: 30, cc: 1197, idvPaise: 50_000_000, addOns: [],
    voluntaryDeductiblePaise: 0, ...overrides,
  });

  it('depreciates by material, paint at 12.5%, consumables nil, then the compulsory deductible (golden)', () => {
    const out = calculateMotor(motorInput());
    assert.deepEqual(out.lines.map((l) => [l.lineNo, l.payablePaise, l.reasonCode]), [
      [1, 500_000, 'DEPRECIATION_PARTS'],
      [2, 1_700_000, 'DEPRECIATION_PARTS'],
      [3, 800_000, null],
      [4, 700_000, 'DEPRECIATION_PAINT'],
      [5, 400_000, null],
      [6, 0, 'CONSUMABLES_NOT_COVERED'],
    ]);
    assert.match(out.lines[1].explanation?.en ?? '', /15% depreciation applies to metal parts on a vehicle 30 months old/);
    assert.deepEqual(out.adjustments.map((a) => [a.code, a.amountPaise]), [['COMPULSORY_DEDUCTIBLE', 100_000]]);
    assert.equal(out.netPayablePaise, 4_000_000);
    assert.equal(out.totals.customerSharePaise, 1_020_000);
  });

  it('zero depreciation add-on removes depreciation', () => {
    const out = calculateMotor(motorInput({ addOns: ['zero_depreciation', 'consumables'] }));
    assert.ok(out.lines.every((l) => l.payablePaise === l.claimedPaise));
    assert.equal(out.netPayablePaise, 4_920_000);
  });

  it('compulsory deductible is ₹1,000 up to 1500cc and ₹2,000 above, voluntary on top', () => {
    assert.equal(calculateMotor(motorInput({ cc: 1500 })).adjustments[0].amountPaise, 100_000);
    const big = calculateMotor(motorInput({ cc: 1998, voluntaryDeductiblePaise: 250_000 }));
    assert.deepEqual(big.adjustments.map((a) => [a.code, a.amountPaise]), [['COMPULSORY_DEDUCTIBLE', 200_000], ['VOLUNTARY_DEDUCTIBLE', 250_000]]);
    assert.equal(big.netPayablePaise, 4_100_000 - 450_000);
  });

  it('suggests total loss above 75% of IDV', () => {
    const low = calculateMotor(motorInput({ idvPaise: 6_000_000 }));
    assert.equal(low.totalLossSuggested, true);
    assert.equal(low.repairToIdvPercent, 83.7);
    const high = calculateMotor(motorInput());
    assert.equal(high.totalLossSuggested, false);
    assert.equal(high.repairToIdvPercent, 10);
  });

  it('deducts salvage', () => {
    const out = calculateMotor(motorInput({ salvagePaise: 300_000 }));
    assert.deepEqual(out.adjustments.map((a) => a.code), ['COMPULSORY_DEDUCTIBLE', 'SALVAGE']);
    assert.equal(out.netPayablePaise, 3_700_000);
  });
});

describe('estimate comparison and AI damage estimate', () => {
  const ai: MotorEstimateLine[] = [
    { lineNo: 1, category: 'part', description: 'Front bumper', material: 'plastic', action: 'replace', quantity: 1, claimedPaise: 1_000_000 },
    { lineNo: 2, category: 'labour', description: 'Front bumper labour', quantity: 1, claimedPaise: 100_000 },
    { lineNo: 3, category: 'paint', description: 'Front bumper paint', quantity: 1, claimedPaise: 300_000 },
  ];
  const garage = (part: number, labour: number, paint: number): MotorEstimateLine[] => [
    { lineNo: 1, category: 'part', description: 'FRONT BUMPER', material: 'plastic', action: 'replace', quantity: 1, claimedPaise: part },
    { lineNo: 2, category: 'labour', description: 'Front bumper - R&R labour', quantity: 1, claimedPaise: labour },
    { lineNo: 3, category: 'paint', description: 'Front Bumper Painting', quantity: 1, claimedPaise: paint },
  ];

  it('is within tolerance when total and every line are close', () => {
    const out = compareEstimates(garage(1_050_000, 100_000, 320_000), ai, 10);
    assert.equal(out.variancePercent, 5);
    assert.equal(out.withinTolerance, true);
    assert.ok(out.lines.every((l) => l.aiPaise !== null));
  });

  it('is outside tolerance when the total is far off', () => {
    const out = compareEstimates(garage(1_500_000, 100_000, 320_000), ai, 10);
    assert.equal(out.withinTolerance, false);
    assert.equal(out.lines[0].outside, true);
  });

  it('is outside tolerance when one line exceeds twice the tolerance even if the total matches', () => {
    const out = compareEstimates(garage(900_000, 100_000, 400_000), ai, 10);
    assert.equal(out.variancePercent, 0);
    assert.equal(out.withinTolerance, false);
  });

  it('prices the marked parts the same way every time, with no confidence figure', () => {
    const capture = {
      make: 'Maruti Suzuki', model: 'Baleno', city: 'Pune', vehicleAgeMonths: 30,
      panels: [{ panel: 'front_bumper', severity: 'severe' as const }, { panel: 'fender_left', severity: 'minor' as const }],
    };
    const a = guidedDamageEstimate(capture);
    assert.deepEqual(guidedDamageEstimate(capture), a);
    assert.equal(a.modelRef, 'calc:guided-damage@2026.12');
    assert.equal(a.advisory, true);
    assert.ok(a.lines.every((l) => !('confidence' in l)));
    assert.equal(a.totalPaise, a.lines.reduce((s, l) => s + l.claimedPaise, 0));
    const premium = guidedDamageEstimate({ ...capture, make: 'BMW' });
    assert.ok(premium.totalPaise > a.totalPaise);
    const town = guidedDamageEstimate({ ...capture, city: 'Nashik' });
    assert.ok(a.totalPaise > town.totalPaise, 'metro labour and paint cost more');
  });
});

// ================================================================== triage

describe('triage', () => {
  const base: TriageInput = {
    line: 'motor', claimType: 'own_damage', claimedPaise: 1_500_000, coverageOverall: 'pass', minDocConfidence: 0.95,
    fraudScore: 10, fraudBand: 'low', hardRedFlag: false, priorClaims12m: 0, injury: false, thirdParty: false,
    totalLossSuspected: false, multiplePolicies: false, legalNotice: false, catastrophe: false,
    thresholds: { fastMaxPaise: 2_500_000, standardMaxPaise: 50_000_000, confidenceThreshold: 0.85 },
  };

  it('routes to each lane', () => {
    assert.equal(triageClaim(base).lane, 'fast');
    assert.equal(triageClaim(base).ruleRef, 'rule:TRIAGE@2026.11');
    const standard = triageClaim({ ...base, fraudBand: 'medium', fraudScore: 40 });
    assert.equal(standard.lane, 'standard');
    assert.match(standard.reasons[0], /medium band/);
    assert.equal(triageClaim({ ...base, coverageOverall: 'refer' }).lane, 'standard');
    assert.equal(triageClaim({ ...base, injury: true }).lane, 'complex');
    assert.equal(triageClaim({ ...base, claimType: 'theft' }).lane, 'complex');
    assert.equal(triageClaim({ ...base, claimedPaise: 60_000_000 }).lane, 'complex');
    const suspicious = triageClaim({ ...base, hardRedFlag: true, injury: true });
    assert.equal(suspicious.lane, 'suspicious');
    assert.match(suspicious.reasons[0], /hard red flag/);
  });

  it('adds a catastrophe reason without changing the lane', () => {
    const out = triageClaim({ ...base, catastrophe: true });
    assert.equal(out.lane, 'fast');
    assert.match(out.reasons[out.reasons.length - 1], /catastrophe/);
  });
});

// ================================================================== fraud

describe('fraud scoring', () => {
  const clean: FraudInput = {
    line: 'motor', claimType: 'own_damage', incidentAt: '2026-10-10T10:00:00+05:30', reportedAt: '2026-10-10T12:00:00+05:30',
    policyStart: '2026-01-01', policyEnd: '2026-12-31', firstInception: '2023-01-01', claimedPaise: 1_500_000,
    approvalLimitL1Paise: 5_000_000, forensicFlags: [], duplicatePhotoMatches: [], sharedAttributes: [], providerRiskScore: 10,
    registryHits: [], priorClaims12m: 0, payeeChangedDaysAgo: null, lateIntimationDays: 0,
  };

  it('scores a clean claim low', () => {
    const out = scoreFraud(clean);
    assert.equal(out.score, 0);
    assert.equal(out.band, 'low');
    assert.equal(out.modelRef, 'model:fraud-score@2.3');
  });

  it('a duplicate photo is a hard red flag in the high band with a factual reason', () => {
    const out = scoreFraud({ ...clean, duplicatePhotoMatches: [{ claimNo: 'CL-104233', documentId: 'DOC-77' }] });
    assert.equal(out.hardRedFlag, true);
    assert.equal(out.band, 'high');
    assert.ok(out.score >= 65);
    assert.equal(out.reasons[0].code, 'DUPLICATE_PHOTO');
    assert.match(out.reasons[0].text, /Same photo appears in claim CL-104233/);
    assert.ok(out.reasons.every((r) => !/fraud/i.test(r.text)), 'reasons state facts, not verdicts');
    assert.deepEqual(out.layers, ['forensics']);
  });

  it('adds rule, anomaly and network layers and sorts by weight', () => {
    const out = scoreFraud({
      ...clean, firstInception: '2026-10-01', claimedPaise: 4_900_000, payeeChangedDaysAgo: 5,
      sharedAttributes: [{ kind: 'bank_account', otherClaims: 3 }], garageCostRatioVsPeers: 1.45,
    });
    const codes = out.reasons.map((r) => r.code);
    assert.ok(codes.includes('EARLY_CLAIM') && codes.includes('JUST_UNDER_LIMIT') && codes.includes('PAYEE_CHANGED'));
    assert.equal(out.reasons[0].code, 'SHARED_BANK_ACCOUNT');
    assert.deepEqual(out.layers, ['rules', 'anomaly', 'network']);
    assert.equal(out.score, 15 + 12 + 15 + 10 + 24);
    assert.equal(out.band, 'high');
    for (let i = 1; i < out.reasons.length; i += 1) assert.ok(out.reasons[i - 1].weight >= out.reasons[i].weight);
  });

  it('lands in the medium band for a long stay with an early claim', () => {
    const out = scoreFraud({ ...clean, line: 'health', claimType: 'reimbursement', firstInception: '2026-09-20', lengthOfStayDays: 9, normalStayDays: 4, lateIntimationDays: 10 });
    assert.equal(out.score, 15 + 8 + 12);
    assert.equal(out.band, 'medium');
  });
});

// ================================================================== STP gate

describe('straight-through gate', () => {
  const eligible: StpInput = {
    amountPaise: 1_500_000, capPaise: 2_500_000, coverageOverall: 'pass', mandatoryDocsPresent: true, minDocConfidence: 0.96,
    confidenceThreshold: 0.9, authenticityFlags: 0, fraudBand: 'low', watchlistHit: false, payeeVerified: true,
    payeeInCoolingOff: false, openGrievance: false, openInvestigation: false, legalNotice: false, killSwitchActive: false,
    dailyCapRemainingPaise: 100_000_000, providerDailyCapRemainingPaise: 10_000_000, providerExcluded: false,
    samplingRatePercent: 0, sampleSeed: 'CL-300001',
  };

  it('passes when every condition holds', () => {
    const out = evaluateStp(eligible);
    assert.equal(out.eligible, true);
    assert.equal(out.failed.length, 0);
    assert.equal(out.passed.length, 16);
    assert.equal(out.ruleRef, 'rule:STP@2026.11');
  });

  const failures: Array<[string, Partial<StpInput>]> = [
    ['AMOUNT_WITHIN_CAP', { amountPaise: 3_000_000 }],
    ['COVERAGE_ALL_PASS', { coverageOverall: 'refer' }],
    ['MANDATORY_DOCS_PRESENT', { mandatoryDocsPresent: false }],
    ['DOC_CONFIDENCE_HIGH', { minDocConfidence: 0.8 }],
    ['NO_AUTHENTICITY_FLAGS', { authenticityFlags: 1 }],
    ['FRAUD_BAND_LOW', { fraudBand: 'medium' }],
    ['NOT_ON_WATCHLIST', { watchlistHit: true }],
    ['PAYEE_VERIFIED', { payeeVerified: false }],
    ['PAYEE_NOT_IN_COOLING_OFF', { payeeInCoolingOff: true }],
    ['NO_OPEN_GRIEVANCE', { openGrievance: true }],
    ['NO_OPEN_INVESTIGATION', { openInvestigation: true }],
    ['NO_LEGAL_NOTICE', { legalNotice: true }],
    ['KILL_SWITCH_OFF', { killSwitchActive: true }],
    ['DAILY_CAP_AVAILABLE', { dailyCapRemainingPaise: 1_000_000 }],
    ['PROVIDER_DAILY_CAP_AVAILABLE', { providerDailyCapRemainingPaise: 1_000_000 }],
    ['PROVIDER_NOT_EXCLUDED', { providerExcluded: true }],
  ];
  for (const [code, change] of failures) {
    it(`routes to standard when ${code} fails`, () => {
      const out = evaluateStp({ ...eligible, ...change });
      assert.equal(out.eligible, false);
      assert.deepEqual(out.failed.map((f) => f.code), [code]);
      assert.ok(out.failed[0].text.length > 10);
      assert.equal(out.sampleForAudit, false);
    });
  }

  it('treats unread documents as a failed confidence check and a null provider cap as no cap', () => {
    assert.deepEqual(evaluateStp({ ...eligible, minDocConfidence: null }).failed.map((f) => f.code), ['DOC_CONFIDENCE_HIGH']);
    assert.equal(evaluateStp({ ...eligible, providerDailyCapRemainingPaise: null }).eligible, true);
  });

  it('samples deterministically by seed', () => {
    assert.equal(evaluateStp({ ...eligible, samplingRatePercent: 100 }).sampleForAudit, true);
    assert.equal(evaluateStp({ ...eligible, samplingRatePercent: 0 }).sampleForAudit, false);
    const bucket = auditBucket('CL-300001');
    assert.equal(evaluateStp({ ...eligible, samplingRatePercent: bucket + 1 }).sampleForAudit, true);
    assert.equal(evaluateStp({ ...eligible, samplingRatePercent: bucket }).sampleForAudit, false);
    const seeds = Array.from({ length: 400 }, (_, i) => `CL-${400_000 + i}`);
    const first = seeds.map((s) => evaluateStp({ ...eligible, sampleSeed: s, samplingRatePercent: 25 }).sampleForAudit);
    const second = seeds.map((s) => evaluateStp({ ...eligible, sampleSeed: s, samplingRatePercent: 25 }).sampleForAudit);
    assert.deepEqual(first, second);
    const share = first.filter(Boolean).length / seeds.length;
    assert.ok(share > 0.15 && share < 0.35, `sample share ${share}`);
  });
});

// ================================================================== coverage

type HealthOverrides = {
  policy?: Partial<CoverageInput['policy']>;
  member?: Partial<NonNullable<CoverageInput['member']>>;
  claim?: Partial<CoverageInput['claim']>;
  usedSumInsuredPaise?: number;
};

function healthCase(o: HealthOverrides = {}): CoverageInput {
  return {
    line: 'health',
    claimType: 'reimbursement',
    asOf: '2026-12-04T10:00:00+05:30',
    policy: {
      policyNo: 'HL-2026-000123', status: 'active', periodStart: '2026-04-01', periodEnd: '2027-03-31', firstInception: '2022-04-01',
      premiumMode: 'annual', premiumReceived: true, sumInsuredPaise: SI_5_LAKH, cumulativeBonusPaise: 5_000_000, addOns: [],
      deductiblePaise: 0, copayPercent: 0, wordingVersion: 'HW-2024.1', rules: DEFAULT_HEALTH_RULES, ...o.policy,
    },
    member: {
      name: 'Asha Verma', relation: 'self', dob: '1980-05-12', coveredSince: '2022-04-01', preExisting: [], disclosedConditions: [],
      ...o.member,
    },
    claim: {
      incidentAt: '2026-11-20T09:00:00+05:30', reportedAt: '2026-11-20T11:00:00+05:30', cause: 'illness', diagnosis: 'Dengue fever',
      claimedPaise: 6_000_000, ...o.claim,
    },
    usedSumInsuredPaise: o.usedSumInsuredPaise ?? 0,
  };
}

function motorCase(o: { policy?: Partial<CoverageInput['policy']>; claim?: Partial<CoverageInput['claim']>; claimType?: CoverageInput['claimType'] } = {}): CoverageInput {
  return {
    line: 'motor',
    claimType: o.claimType ?? 'own_damage',
    asOf: '2026-12-04T10:00:00+05:30',
    policy: {
      policyNo: 'MT-2026-000456', status: 'active', periodStart: '2026-03-01', periodEnd: '2027-02-28', firstInception: '2024-03-01',
      premiumMode: 'annual', premiumReceived: true, sumInsuredPaise: 60_000_000, cumulativeBonusPaise: 0, addOns: ['zero_depreciation'],
      deductiblePaise: 0, copayPercent: 0, wordingVersion: 'MW-2024.1', rules: DEFAULT_MOTOR_RULES,
      vehicle: { regNo: 'MH12AB1234', make: 'Maruti Suzuki', model: 'Baleno', cc: 1197, use: 'private', manufactureYear: 2024, idvPaise: 60_000_000 },
      financier: 'HDFC Bank', ...o.policy,
    },
    claim: {
      incidentAt: '2026-11-20T18:30:00+05:30', reportedAt: '2026-11-21T09:00:00+05:30', cause: 'accident', claimedPaise: 4_500_000,
      vehicleRegNo: 'MH 12 AB 1234', driverLicenceValid: true, vehicleUseAtLoss: 'private', ...o.claim,
    },
    usedSumInsuredPaise: 0,
  };
}

describe('coverage: health', () => {
  it('passes a clean claim with a bilingual summary', () => {
    const out = evaluateCoverage(healthCase());
    assert.equal(out.rulesVersion, 'COV-H@2026.11');
    assert.equal(out.overall, 'pass');
    assert.equal(out.availableSumInsuredPaise, 55_000_000);
    assert.equal(out.summary.expectedOutOfPocketPaise, 0);
    assert.ok(out.summary.covered.length > 0 && out.summary.covered.every((b) => DEVANAGARI.test(b.hi)));
    assert.ok(out.results.every((r) => r.version === 'COV-H@2026.11' && r.clause && r.explanation));
  });

  it('fails illness inside the initial 30-day waiting period, but not an accident', () => {
    const fresh = { policy: { firstInception: '2026-11-05', periodStart: '2026-11-05', periodEnd: '2027-11-04' }, member: { coveredSince: '2026-11-05' } };
    const illness = evaluateCoverage(healthCase(fresh));
    assert.equal(ruleById(illness.results, 'H-03').result, 'fail');
    assert.equal(illness.overall, 'fail');
    const accident = evaluateCoverage(healthCase({ ...fresh, claim: { cause: 'accident', diagnosis: 'Fracture of left radius' } }));
    assert.equal(ruleById(accident.results, 'H-03').result, 'pass');
  });

  it('fails a specified disease inside 24 months and passes after', () => {
    const early = evaluateCoverage(healthCase({
      policy: { firstInception: '2025-06-01', periodStart: '2026-06-01', periodEnd: '2027-05-31' }, member: { coveredSince: '2025-06-01' },
      claim: { diagnosis: 'Inguinal hernia' },
    }));
    const h04 = ruleById(early.results, 'H-04');
    assert.equal(h04.result, 'fail');
    assert.equal(h04.data.monthsCovered, 17);
    const later = evaluateCoverage(healthCase({ claim: { diagnosis: 'Inguinal hernia' } }));
    assert.equal(ruleById(later.results, 'H-04').result, 'pass');
  });

  it('handles pre-existing disease inside and after the moratorium', () => {
    const declared = { preExisting: ['diabetes'], disclosedConditions: ['diabetes'] };
    const inWaiting = evaluateCoverage(healthCase({
      policy: { firstInception: '2025-01-01' }, member: { ...declared, coveredSince: '2025-01-01' }, claim: { diagnosis: 'Diabetes with ketoacidosis' },
    }));
    assert.equal(ruleById(inWaiting.results, 'H-05').result, 'fail');

    const undeclared = evaluateCoverage(healthCase({
      policy: { firstInception: '2023-01-01' },
      member: { preExisting: ['diabetes'], disclosedConditions: [], coveredSince: '2023-01-01' }, claim: { diagnosis: 'Diabetes with ketoacidosis' },
    }));
    const h05 = ruleById(undeclared.results, 'H-05');
    assert.equal(h05.result, 'refer');
    assert.match(h05.explanation, /Never an automated rejection/);

    const afterMoratorium = evaluateCoverage(healthCase({
      policy: { firstInception: '2021-01-01' },
      member: { preExisting: ['diabetes'], disclosedConditions: [], coveredSince: '2021-01-01' }, claim: { diagnosis: 'Diabetes with ketoacidosis' },
    }));
    const after = ruleById(afterMoratorium.results, 'H-05');
    assert.equal(after.result, 'pass');
    assert.match(after.explanation, /moratorium/);
    assert.equal(afterMoratorium.overall, 'pass');
  });

  it('recommends fail for a lapsed policy and refers an instalment policy in grace', () => {
    const lapsed = evaluateCoverage(healthCase({ policy: { status: 'lapsed', premiumReceived: false, premiumMode: 'monthly' } }));
    assert.equal(ruleById(lapsed.results, 'H-01').result, 'fail');
    const grace = evaluateCoverage(healthCase({ policy: { status: 'grace', premiumReceived: false, premiumMode: 'monthly' } }));
    assert.equal(ruleById(grace.results, 'H-01').result, 'refer');
    const ended = evaluateCoverage(healthCase({ policy: { status: 'expired', periodStart: '2025-04-01', periodEnd: '2026-03-31' } }));
    assert.equal(ruleById(ended.results, 'H-01').result, 'fail');
  });

  it('applies senior co-pay, exclusions and the remaining sum insured', () => {
    const senior = evaluateCoverage(healthCase({ member: { dob: '1960-01-01' } }));
    assert.equal(ruleById(senior.results, 'H-09').data.copayPercent, 20);
    assert.equal(senior.summary.expectedOutOfPocketPaise, 1_200_000);
    const cosmetic = evaluateCoverage(healthCase({ claim: { diagnosis: 'Cosmetic rhinoplasty' } }));
    assert.equal(ruleById(cosmetic.results, 'H-06').result, 'fail');
    const big = evaluateCoverage(healthCase({ claim: { claimedPaise: 60_000_000 }, usedSumInsuredPaise: 0 }));
    assert.equal(ruleById(big.results, 'H-10').result, 'refer');
    assert.equal(big.summary.expectedOutOfPocketPaise, 5_000_000);
    const other = evaluateCoverage(healthCase({ claim: { otherPoliciesCovering: 1 } }));
    assert.equal(ruleById(other.results, 'H-11').result, 'refer');
  });
});

describe('coverage: motor', () => {
  it('passes a clean own-damage claim', () => {
    const out = evaluateCoverage(motorCase());
    assert.equal(out.rulesVersion, 'COV-M@2026.11');
    assert.equal(out.overall, 'pass');
    assert.equal(out.summary.expectedOutOfPocketPaise, 100_000);
  });

  it('late intimation is refer, never fail', () => {
    const out = evaluateCoverage(motorCase({ claim: { reportedAt: '2026-12-02T09:00:00+05:30' } }));
    const m09 = ruleById(out.results, 'M-09');
    assert.equal(m09.result, 'refer');
    assert.match(m09.explanation, /late intimation is not a reason to reject/);
    assert.equal(out.overall, 'refer');
    assert.ok(out.results.every((r) => r.result !== 'fail'));
  });

  it('an invalid or unconfirmed licence is refer', () => {
    const invalid = evaluateCoverage(motorCase({ claim: { driverLicenceValid: false } }));
    assert.equal(ruleById(invalid.results, 'M-03').result, 'refer');
    assert.equal(invalid.overall, 'refer');
    const pending = evaluateCoverage(motorCase({ claim: { driverLicenceValid: undefined } }));
    assert.match(ruleById(pending.results, 'M-03').explanation, /Awaiting registry/);
  });

  it('theft needs an FIR, commercial use refers, a different vehicle or excluded cause recommends fail', () => {
    const theft = evaluateCoverage(motorCase({ claimType: 'theft', claim: { cause: 'theft' } }));
    assert.equal(ruleById(theft.results, 'M-10').result, 'refer');
    assert.equal(ruleById(theft.results, 'M-03').result, 'pass');
    assert.equal(ruleById(evaluateCoverage(motorCase({ claim: { vehicleUseAtLoss: 'commercial' } })).results, 'M-04').result, 'refer');
    assert.equal(ruleById(evaluateCoverage(motorCase({ claim: { vehicleRegNo: 'KA01ZZ9999' } })).results, 'M-02').result, 'fail');
    assert.equal(ruleById(evaluateCoverage(motorCase({ claim: { cause: 'drunk_driving' } })).results, 'M-05').result, 'fail');
  });
});
