// Motor own-damage calculation, garage-vs-AI estimate comparison and the mock damage model (requirements §6.8, §10.1).
// Depreciation follows the India Motor Tariff (GR 8) schedule. The AI estimate is advisory: the assessor's or surveyor's
// figure is the decision of record. All money is integer paise.

import { formatINR, formatNumber } from '../core/money.ts';
import type {
  AdjudicatedLine, AiEstimate, Bilingual, CalcOutput, DamageCaptureInput, EstimateComparison, MotorCalcInput,
  MotorCalcOutput, MotorEstimateLine,
} from './types.ts';
import { compulsoryDeductibleFor, firstKeyword, normaliseText, stableHash } from './product-rules.ts';
import { getReason } from './reason-codes.ts';

export const MOTOR_CALC_VERSION = 'calc:motor-od@2026.11';
export const DAMAGE_MODEL_REF = 'model:damage-cv@1.4';

/** Paint material is taken as 25% of a paint line and depreciated at 50%: 12.5% of the line. */
export const PAINT_DEPRECIATION_PERCENT = 12.5;

/** Motor consumables, paid only with the Consumables add-on. */
export const MOTOR_CONSUMABLE_KEYWORDS = [
  'nut', 'bolt', 'screw', 'washer', 'clip', 'grease', 'engine oil', 'gear oil', 'brake oil', 'brake fluid', 'coolant',
  'ac gas', 'refrigerant', 'lubricant', 'distilled water',
];

type Material = NonNullable<MotorEstimateLine['material']>;

const en = (paise: number) => formatINR(paise);
const hi = (paise: number) => formatINR(paise, { locale: 'hi' });
const hn = (value: number) => formatNumber(value, 'hi', 1);
const round1 = (value: number) => Math.round(value * 10) / 10;

const MATERIAL_HI: Record<Material, string> = {
  metal: 'धातु', plastic: 'प्लास्टिक', rubber: 'रबर', fibreglass: 'फ़ाइबरग्लास', glass: 'काँच', tyre: 'टायर', battery: 'बैटरी',
};

/**
 * Depreciation % for a line (India Motor Tariff GR 8). Metal bands use the tariff wording "not exceeding":
 * ≤6 months nil, ≤12 5%, ≤24 10%, ≤36 15%, ≤48 25%, ≤60 35%, ≤120 40%, above 50%.
 */
export function depreciationPercent(
  material: MotorEstimateLine['material'],
  ageMonths: number,
  category: MotorEstimateLine['category'],
): number {
  if (category === 'labour') return 0;
  if (category === 'paint') return PAINT_DEPRECIATION_PERCENT;
  switch (material) {
    case 'rubber': case 'plastic': case 'tyre': case 'battery': return 50;
    case 'fibreglass': return 30;
    case 'glass': return 0;
    default: break; // metal, or unknown treated as metal
  }
  if (ageMonths <= 6) return 0;
  if (ageMonths <= 12) return 5;
  if (ageMonths <= 24) return 10;
  if (ageMonths <= 36) return 15;
  if (ageMonths <= 48) return 25;
  if (ageMonths <= 60) return 35;
  if (ageMonths <= 120) return 40;
  return 50;
}

type Adjustment = CalcOutput['adjustments'][number];

function adjustment(code: string, amountPaise: number, plain: Bilingual): Adjustment {
  const reason = getReason(code);
  return { code, label: reason.label, amountPaise, clause: reason.clause, plain };
}

export function calculateMotor(input: MotorCalcInput): MotorCalcOutput {
  const zeroDep = input.addOns.includes('zero_depreciation');
  const consumablesCovered = input.addOns.includes('consumables');
  const notes: string[] = [];

  const lines: AdjudicatedLine[] = input.lines.map((line) => {
    const claimed = line.claimedPaise;
    const desc = line.description;
    let payable = claimed;
    let reasonCode: string | null = null;
    let explanation: Bilingual | null = null;

    const consumable = line.category === 'part' ? firstKeyword(desc, MOTOR_CONSUMABLE_KEYWORDS) : null;
    if (consumable && !consumablesCovered) {
      payable = 0;
      reasonCode = 'CONSUMABLES_NOT_COVERED';
      explanation = {
        en: `We paid ${en(0)} of ${en(claimed)} for "${desc}": consumables such as nuts, bolts and oils are paid only with the Consumables add-on.`,
        hi: `"${desc}" के ${hi(claimed)} में से ${hi(0)} का भुगतान हुआ: नट-बोल्ट और तेल जैसी खपत वाली चीज़ों का भुगतान केवल कंज़्यूमेबल्स ऐड-ऑन के साथ होता है।`,
      };
    } else if (!zeroDep && !(line.category === 'part' && line.action === 'repair')) {
      const percent = depreciationPercent(line.material, input.vehicleAgeMonths, line.category);
      const deduction = Math.round((claimed * percent) / 100);
      if (deduction > 0) {
        payable = claimed - deduction;
        if (line.category === 'paint') {
          reasonCode = 'DEPRECIATION_PAINT';
          explanation = {
            en: `We paid ${en(payable)} of ${en(claimed)} for "${desc}": 50% depreciation applies to paint material, which is taken as a quarter of the paint cost (${PAINT_DEPRECIATION_PERCENT}% of this line).`,
            hi: `"${desc}" के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: पेंट के सामान पर ${hn(50)}% मूल्यह्रास लगता है, और सामान को पेंट खर्च का एक-चौथाई माना जाता है (यानी इस राशि का ${hn(PAINT_DEPRECIATION_PERCENT)}%)।`,
          };
        } else {
          const material: Material = line.material ?? 'metal';
          const ageNote = material === 'metal';
          reasonCode = 'DEPRECIATION_PARTS';
          explanation = {
            en: `We paid ${en(payable)} of ${en(claimed)} for "${desc}": ${percent}% depreciation applies to ${material} parts${ageNote ? ` on a vehicle ${input.vehicleAgeMonths} months old` : ''}.`,
            hi: `"${desc}" के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: ${MATERIAL_HI[material]} के पुर्ज़ों पर ${hn(percent)}% मूल्यह्रास लगता है${ageNote ? `, क्योंकि गाड़ी ${hn(input.vehicleAgeMonths)} महीने पुरानी है` : ''}।`,
          };
        }
      }
    }

    const reason = reasonCode ? getReason(reasonCode) : null;
    const out: AdjudicatedLine = {
      lineNo: line.lineNo,
      category: line.category,
      description: desc,
      quantity: line.quantity,
      claimedPaise: claimed,
      payablePaise: payable,
      reasonCode,
      clause: reason ? reason.clause : null,
      explanation,
      reviewState: 'auto',
    };
    if (line.material) out.material = line.material;
    if (line.action) out.action = line.action;
    return out;
  });

  const claimedPaise = lines.reduce((sum, l) => sum + l.claimedPaise, 0);
  const linesPayable = lines.reduce((sum, l) => sum + l.payablePaise, 0);
  const adjustments: Adjustment[] = [];
  let running = linesPayable;

  const compulsory = compulsoryDeductibleFor(input.rules, input.cc);
  if (compulsory > 0 && running > 0) {
    const amount = Math.min(compulsory, running);
    const band = input.cc > 1500 ? 'above 1500cc' : 'up to 1500cc';
    const bandHi = input.cc > 1500 ? `${hn(1500)}cc से ज़्यादा` : `${hn(1500)}cc तक`;
    adjustments.push(adjustment('COMPULSORY_DEDUCTIBLE', amount, {
      en: `You pay the compulsory deductible of ${en(compulsory)} for a vehicle ${band} (yours is ${input.cc}cc).`,
      hi: `${bandHi} की गाड़ी के लिए ${hi(compulsory)} की अनिवार्य कटौती आप देते हैं (आपकी गाड़ी ${hn(input.cc)}cc की है)।`,
    }));
    running -= amount;
  }

  if (input.voluntaryDeductiblePaise > 0 && running > 0) {
    const amount = Math.min(input.voluntaryDeductiblePaise, running);
    adjustments.push(adjustment('VOLUNTARY_DEDUCTIBLE', amount, {
      en: `You chose a voluntary deductible of ${en(input.voluntaryDeductiblePaise)} for a lower premium, so ${en(amount)} is yours.`,
      hi: `कम प्रीमियम के लिए आपने ${hi(input.voluntaryDeductiblePaise)} की स्वैच्छिक कटौती चुनी थी, इसलिए ${hi(amount)} आप देंगे।`,
    }));
    running -= amount;
  }

  const salvage = input.salvagePaise ?? 0;
  if (salvage > 0 && running > 0) {
    const amount = Math.min(salvage, running);
    adjustments.push(adjustment('SALVAGE', amount, {
      en: `The damaged parts you keep are valued at ${en(salvage)}, so ${en(amount)} is deducted.`,
      hi: `आपके पास रहने वाले क्षतिग्रस्त पुर्ज़ों की कीमत ${hi(salvage)} आँकी गई है, इसलिए ${hi(amount)} घटाए गए हैं।`,
    }));
    running -= amount;
  }

  if (input.idvPaise > 0 && running > input.idvPaise) {
    const amount = running - input.idvPaise;
    adjustments.push(adjustment('SUM_INSURED_EXHAUSTED', amount, {
      en: `We pay up to your vehicle's insured declared value (IDV) of ${en(input.idvPaise)}. The remaining ${en(amount)} is above it.`,
      hi: `हम आपकी गाड़ी के बीमित घोषित मूल्य (आईडीवी) ${hi(input.idvPaise)} तक भुगतान करते हैं। बाक़ी ${hi(amount)} उससे ऊपर है।`,
    }));
    running = input.idvPaise;
  }

  const repairToIdvPercent = input.idvPaise > 0 ? round1((claimedPaise / input.idvPaise) * 100) : 0;
  const totalLossSuggested = input.idvPaise > 0 && claimedPaise * 100 > input.idvPaise * input.rules.totalLossPercentOfIdv;

  notes.push(zeroDep ? 'Zero Depreciation add-on: no depreciation applied.' : `Depreciation per India Motor Tariff GR 8; vehicle age ${input.vehicleAgeMonths} months (metal ${depreciationPercent('metal', input.vehicleAgeMonths, 'part')}%).`);
  if (!consumablesCovered && lines.some((l) => l.reasonCode === 'CONSUMABLES_NOT_COVERED')) notes.push('No Consumables add-on: consumable lines not payable.');
  if (totalLossSuggested) {
    notes.push(`Repair estimate ${en(claimedPaise)} is ${formatNumber(repairToIdvPercent, 'en', 1)}% of IDV ${en(input.idvPaise)}, above the ${input.rules.totalLossPercentOfIdv}% total-loss threshold. Consider total-loss settlement, salvage disposal and registration cancellation.`);
  }
  if (claimedPaise > input.rules.surveyThresholdPaise) {
    notes.push(`Estimate above ${en(input.rules.surveyThresholdPaise)}: a licensed surveyor's report is required.`);
  }

  return {
    lines,
    totals: {
      claimedPaise,
      payablePaise: linesPayable,
      deductionPaise: claimedPaise - linesPayable,
      customerSharePaise: claimedPaise - running,
    },
    adjustments,
    netPayablePaise: running,
    flaggedCount: 0,
    notes,
    totalLossSuggested,
    repairToIdvPercent,
  };
}

// ------------------------------------------------------------------ garage vs AI estimate comparison

const DESCRIPTION_NOISE = new Set([
  'labour', 'labor', 'paint', 'painting', 'painted', 'replace', 'replacement', 'replaced', 'repair', 'repairs', 'refit',
  'r&r', 'rr', 'denting', 'dent', 'fitting', 'removal', 'remove', 'and', '&', 'charges', 'charge', 'of', 'the', 'with',
  'new', 'job', 'work', 'part', 'assy', 'assembly',
]);
const SIDE_WORDS: Record<string, string> = { lh: 'left', rh: 'right' };

/** Matching key: category plus the description with action words removed ("Front Bumper - Painting" → "paint|front bumper"). */
export function estimateLineKey(line: Pick<MotorEstimateLine, 'category' | 'description'>): string {
  const core = normaliseText(line.description)
    .split(' ')
    .map((w) => SIDE_WORDS[w] ?? w)
    .filter((w) => w && !DESCRIPTION_NOISE.has(w))
    .join(' ');
  return `${line.category}|${core}`;
}

export function compareEstimates(
  garage: MotorEstimateLine[],
  ai: AiEstimate | MotorEstimateLine[],
  tolerancePercent: number,
): EstimateComparison {
  const aiLines: MotorEstimateLine[] = Array.isArray(ai) ? ai : ai.lines;
  const used = new Set<number>();
  const notes: string[] = [];
  const lines: EstimateComparison['lines'] = [];
  let unmatchedGarage = 0;
  let lineBreach = false;

  for (const g of garage) {
    const key = estimateLineKey(g);
    const index = aiLines.findIndex((a, i) => !used.has(i) && estimateLineKey(a) === key);
    if (index === -1) {
      unmatchedGarage += 1;
      lines.push({ lineNo: g.lineNo, description: g.description, garagePaise: g.claimedPaise, aiPaise: null, variancePaise: g.claimedPaise, variancePercent: null, outside: true });
      notes.push(`Garage line ${g.lineNo} "${g.description}" (${en(g.claimedPaise)}) has no matching AI line. Assessor to confirm the damage.`);
      continue;
    }
    used.add(index);
    const aiPaise = aiLines[index].claimedPaise;
    const variancePaise = g.claimedPaise - aiPaise;
    const variancePercent = aiPaise > 0 ? round1((variancePaise / aiPaise) * 100) : null;
    const outside = variancePercent === null ? variancePaise !== 0 : Math.abs(variancePercent) > tolerancePercent;
    if (variancePercent === null ? variancePaise > 0 : Math.abs(variancePercent) > 2 * tolerancePercent) {
      lineBreach = true;
      notes.push(`Line ${g.lineNo} "${g.description}" differs by ${variancePercent === null ? en(variancePaise) : `${variancePercent}%`} from the AI estimate, more than twice the ${tolerancePercent}% tolerance.`);
    }
    lines.push({ lineNo: g.lineNo, description: g.description, garagePaise: g.claimedPaise, aiPaise, variancePaise, variancePercent, outside });
  }

  aiLines.forEach((a, i) => {
    if (used.has(i)) return;
    lines.push({ lineNo: a.lineNo, description: a.description, garagePaise: 0, aiPaise: a.claimedPaise, variancePaise: -a.claimedPaise, variancePercent: -100, outside: false });
    notes.push(`AI line "${a.description}" (${en(a.claimedPaise)}) is not in the garage estimate.`);
  });

  const garageTotalPaise = garage.reduce((sum, l) => sum + l.claimedPaise, 0);
  const aiTotalPaise = aiLines.reduce((sum, l) => sum + l.claimedPaise, 0);
  const variancePercent = aiTotalPaise > 0 ? round1(((garageTotalPaise - aiTotalPaise) / aiTotalPaise) * 100) : garageTotalPaise > 0 ? 100 : 0;
  const withinTolerance = aiTotalPaise > 0 && Math.abs(variancePercent) <= tolerancePercent && !lineBreach && unmatchedGarage === 0;

  notes.unshift(`Garage ${en(garageTotalPaise)} vs AI ${en(aiTotalPaise)}: ${variancePercent > 0 ? '+' : ''}${variancePercent}% (tolerance ±${tolerancePercent}%). ${withinTolerance ? 'Within tolerance: repair can be authorised.' : 'Outside tolerance: assessor review.'}`);

  return { lines, garageTotalPaise, aiTotalPaise, variancePercent, withinTolerance, tolerancePercent, notes };
}

// ------------------------------------------------------------------ mock computer-vision damage estimate

type PanelSpec = { label: string; material: Material; part: number; labour: number; paint: number; paintable: boolean };

// Base prices in rupees for a small car in a non-metro city.
const PANELS: Record<string, PanelSpec> = {
  front_bumper: { label: 'Front bumper', material: 'plastic', part: 4_500, labour: 900, paint: 3_200, paintable: true },
  rear_bumper: { label: 'Rear bumper', material: 'plastic', part: 4_200, labour: 900, paint: 3_200, paintable: true },
  bonnet: { label: 'Bonnet', material: 'metal', part: 7_500, labour: 1_500, paint: 4_500, paintable: true },
  front_door: { label: 'Front door', material: 'metal', part: 9_000, labour: 1_400, paint: 4_200, paintable: true },
  rear_door: { label: 'Rear door', material: 'metal', part: 8_500, labour: 1_400, paint: 4_000, paintable: true },
  fender: { label: 'Fender', material: 'metal', part: 3_800, labour: 900, paint: 3_000, paintable: true },
  quarter_panel: { label: 'Quarter panel', material: 'metal', part: 6_500, labour: 2_200, paint: 4_200, paintable: true },
  boot_lid: { label: 'Boot lid', material: 'metal', part: 8_000, labour: 1_400, paint: 4_200, paintable: true },
  roof: { label: 'Roof', material: 'metal', part: 12_000, labour: 3_000, paint: 6_000, paintable: true },
  spoiler: { label: 'Spoiler', material: 'fibreglass', part: 4_000, labour: 600, paint: 2_500, paintable: true },
  headlamp: { label: 'Headlamp', material: 'plastic', part: 5_500, labour: 500, paint: 0, paintable: false },
  tail_lamp: { label: 'Tail lamp', material: 'plastic', part: 2_500, labour: 400, paint: 0, paintable: false },
  orvm: { label: 'Outside mirror', material: 'plastic', part: 2_800, labour: 400, paint: 0, paintable: false },
  grille: { label: 'Radiator grille', material: 'plastic', part: 2_200, labour: 400, paint: 0, paintable: false },
  windscreen: { label: 'Windscreen', material: 'glass', part: 8_000, labour: 1_500, paint: 0, paintable: false },
  rear_windshield: { label: 'Rear windshield', material: 'glass', part: 6_000, labour: 1_200, paint: 0, paintable: false },
  radiator: { label: 'Radiator', material: 'metal', part: 6_500, labour: 1_200, paint: 0, paintable: false },
  tyre: { label: 'Tyre', material: 'tyre', part: 4_500, labour: 300, paint: 0, paintable: false },
  battery: { label: 'Battery', material: 'battery', part: 5_500, labour: 200, paint: 0, paintable: false },
};
const GENERIC_PANEL: PanelSpec = { label: 'Body panel', material: 'metal', part: 6_000, labour: 1_400, paint: 4_000, paintable: true };
const PANEL_ALIASES: Record<string, string> = {
  hood: 'bonnet', windshield: 'windscreen', front_windshield: 'windscreen', front_windscreen: 'windscreen', mirror: 'orvm',
  side_mirror: 'orvm', dicky: 'boot_lid', dickey: 'boot_lid', trunk: 'boot_lid', boot: 'boot_lid', tail_light: 'tail_lamp',
  headlight: 'headlamp', wing: 'fender', door: 'front_door', rear_glass: 'rear_windshield', bumper: 'front_bumper',
};

const PREMIUM_MAKES = ['mercedes', 'mercedes benz', 'bmw', 'audi', 'volvo', 'jaguar', 'land rover', 'lexus', 'porsche', 'mini'];
const SMALL_MAKES = ['maruti', 'maruti suzuki', 'suzuki', 'tata', 'renault', 'datsun', 'nissan'];
const METRO_CITIES = ['mumbai', 'delhi', 'new delhi', 'bengaluru', 'bangalore', 'chennai', 'hyderabad', 'kolkata', 'pune', 'gurugram', 'gurgaon', 'noida'];

const TIER_MULTIPLIER = {
  small: { part: 1, labour: 1, paint: 1 },
  mid: { part: 1.45, labour: 1.2, paint: 1.3 },
  premium: { part: 3.2, labour: 2, paint: 2.2 },
} as const;

export function makeTier(make: string): 'small' | 'mid' | 'premium' {
  const m = normaliseText(make);
  if (PREMIUM_MAKES.some((p) => m === p || m.startsWith(`${p} `))) return 'premium';
  if (SMALL_MAKES.some((p) => m === p || m.startsWith(`${p} `))) return 'small';
  return 'mid';
}

function resolvePanel(panel: string): { key: string; spec: PanelSpec; side: string | null } {
  const tokens = panel.toLowerCase().replace(/[^a-z0-9]+/g, '_').split('_').filter(Boolean);
  let side: string | null = null;
  const rest: string[] = [];
  for (const t of tokens) {
    if (t === 'left' || t === 'lh') side = 'left';
    else if (t === 'right' || t === 'rh') side = 'right';
    else rest.push(t);
  }
  const base = rest.join('_');
  const key = PANELS[base] ? base : PANEL_ALIASES[base] ?? base;
  return { key, spec: PANELS[key] ?? GENERIC_PANEL, side };
}

/** Deterministic factor in [0.92, 1.08] for a seed and a salt. */
function jitter(seed: string, salt: string): number {
  return 0.92 + (stableHash(`${seed}|${salt}`) % 1601) / 10_000;
}

/** Rupee figure × multipliers → paise rounded to the nearest ₹10. */
function pricePaise(rupeesValue: number, factor: number): number {
  return Math.round((rupeesValue * factor) / 10) * 1_000;
}

export function aiDamageEstimate(input: DamageCaptureInput): AiEstimate {
  const tier = makeTier(input.make);
  const mult = TIER_MULTIPLIER[tier];
  const metro = METRO_CITIES.includes(normaliseText(input.city));
  const cityFactor = metro ? 1.15 : 1;
  const lines: AiEstimate['lines'] = [];

  input.panels.forEach((p, index) => {
    const { key, spec, side } = resolvePanel(p.panel);
    const label = side ? `${spec.label} (${side})` : spec.label;
    const salt = `${index}|${key}|${side ?? ''}|${p.severity}`;
    const softPanel = spec.material !== 'metal' && spec.material !== 'fibreglass';
    const replace = p.severity === 'severe' || (p.severity === 'moderate' && softPanel);

    const base = { minor: 0.9, moderate: 0.82, severe: 0.74 }[p.severity];
    const spread = ((stableHash(`${input.seed}|conf|${salt}`) % 1201) / 10_000) - 0.06;
    const agePenalty = input.vehicleAgeMonths > 60 ? 0.02 : 0;
    const confidence = Math.round(Math.min(0.94, Math.max(0.62, base + spread - agePenalty)) * 100) / 100;

    const push = (category: MotorEstimateLine['category'], description: string, paise: number, extra: Partial<MotorEstimateLine>) => {
      if (paise <= 0) return;
      lines.push({ lineNo: lines.length + 1, category, description, quantity: 1, claimedPaise: paise, confidence, ...extra });
    };

    if (replace) {
      push('part', label, pricePaise(spec.part, mult.part * jitter(input.seed, `${salt}|part`)), { material: spec.material, action: 'replace' });
      push('labour', `${label} labour`, pricePaise(spec.labour, mult.labour * cityFactor * jitter(input.seed, `${salt}|labour`)), { action: 'replace' });
      if (spec.paintable) push('paint', `${label} paint`, pricePaise(spec.paint, mult.paint * cityFactor * jitter(input.seed, `${salt}|paint`)), {});
    } else {
      const labourFactor = p.severity === 'minor' ? 1.2 : 2.2;
      const paintFactor = p.severity === 'minor' ? 0.7 : 1;
      push('labour', `${label} labour`, pricePaise(spec.labour, labourFactor * mult.labour * cityFactor * jitter(input.seed, `${salt}|labour`)), { action: 'repair' });
      if (spec.paintable) push('paint', `${label} paint`, pricePaise(spec.paint, paintFactor * mult.paint * cityFactor * jitter(input.seed, `${salt}|paint`)), {});
    }
  });

  return {
    modelRef: DAMAGE_MODEL_REF,
    lines,
    totalPaise: lines.reduce((sum, l) => sum + l.claimedPaise, 0),
    advisory: true,
  };
}
