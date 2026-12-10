// New-business pricing for the plans in the catalogue. The renewal quote engine prices a renewal as a waterfall
// from last year's premium; a new policy has no last year, so this module builds the price from the same rating
// tables (engines/quote.ts): age bands, the sum-insured curve, deductible discounts, IDV depreciation, no-claim
// bonus slabs, the third-party tariff, add-on rates and GST. Every line carries a plain bilingual explanation, the
// inputs it used are returned for the quote record (rule 5), and the breakdown has the shape a renewal reads next
// year (renewals/rules.ts deriveLastYear), so the first renewal starts from exactly this price.
// Money is integer paise, each line rounded once, so the lines add up to the totals. Pure: no I/O.

import type { Bilingual } from '../../engines/types.ts';
import { formatINR } from '../../core/money.ts';
import {
  DEFAULT_ADDON_CATALOGUE, GST_RATES, HEALTH_DEDUCTIBLE_DISCOUNTS, MOTOR_VOLUNTARY_DEDUCTIBLES, NCB_SLABS, QUOTE_RULES_REF, SUM_INSURED_ELASTICITY,
  addOnName, healthAgeBand, idvDepreciationPercent, nextNcbPercent, thirdPartyTariffPaise,
} from '../../engines/quote.ts';
import { ADD_ON_LABELS, ageOn, fullMonthsBetween } from '../../engines/product-rules.ts';
import type { PremiumBreakdown } from '../renewals/rules.ts';
import type { HealthPlan, MotorPlan, Plan } from './catalogue.ts';

export const SALES_QUOTE_RULES_REF = 'rule:new-business-quote@2026.12';
/** No-claim bonus earned elsewhere carries over only if the old policy ended at most this many days before cover starts. */
export const NCB_CARRY_DAYS = 90;

export type SaleLine = { code: string; label: Bilingual; amountPaise: number; explanation: Bilingual };

export type MemberInput = { name: string; relation: string; dob: string; gender: string | null };

export type VehicleInput = {
  regNo: string;
  make: string;
  model: string;
  manufactureYear: number;
  cc: number;
  exShowroomPaise: number;
  /** No-claim bonus on the customer's current policy with any insurer, as they declare it. */
  previousNcbPercent: number;
  claimedLastYear: boolean;
  /** End date of the current policy, if there is one. */
  previousPolicyEnd: string | null;
  financier: string | null;
};

export type SaleOptions = { sumInsuredPaise: number | null; deductiblePaise: number; addOns: string[] };

export type SaleQuote = {
  lines: SaleLine[];
  premiumPaise: number;
  taxRatePercent: number;
  taxPaise: number;
  totalPaise: number;
  /** Health: the sum insured. Motor: the IDV, or the third-party property limit for a third-party policy. */
  coverPaise: number;
  idvPaise: number | null;
  ncbPercent: number;
  breakdown: PremiumBreakdown;
  inputs: Record<string, unknown>;
  rulesRef: string;
  tableRef: string;
};

const inr = (paise: number) => formatINR(Math.abs(paise));
const pct = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, ''));

export function addOnLabel(code: string): Bilingual {
  return ADD_ON_LABELS[code]?.label ?? DEFAULT_ADDON_CATALOGUE[code]?.label ?? addOnName(code);
}

export function addOnRatePercent(code: string): number {
  return DEFAULT_ADDON_CATALOGUE[code]?.ratePercent ?? 0;
}

// ------------------------------------------------------------------ health

/** A member's age on the day cover starts, and whether they count as a child on this plan. */
export function memberAge(m: MemberInput, startDay: string): number {
  return ageOn(m.dob, startDay);
}

export function isChild(plan: HealthPlan, m: MemberInput): boolean {
  return plan.members.childRelations.includes(m.relation);
}

export function priceHealth(plan: HealthPlan, input: { members: MemberInput[]; options: SaleOptions; startDay: string; loadingPercent: number }): SaleQuote {
  const si = input.options.sumInsuredPaise ?? plan.referenceSumInsuredPaise;
  const siFactor = Math.pow(si / plan.referenceSumInsuredPaise, SUM_INSURED_ELASTICITY);
  const perMember = input.members.map((m) => {
    const age = memberAge(m, input.startDay);
    const band = healthAgeBand(Math.max(age, 18));
    return { name: m.name, age, band: band.label, factor: band.factor, paise: Math.round(plan.baseRatePaise * siFactor * band.factor) };
  });
  const lines: SaleLine[] = [];
  const base = perMember.reduce((s, m) => s + m.paise, 0);
  const who = perMember.map((m) => `${m.name} (${m.age}, ${m.band})`);
  lines.push({
    code: 'base', label: { en: 'Base premium', hi: 'बेस प्रीमियम' }, amountPaise: base,
    explanation: {
      en: `${inr(plan.baseRatePaise)} a year for one person aged 18 to 35 at ${inr(plan.referenceSumInsuredPaise)} cover, adjusted for your ${inr(si)} sum insured and each member's age band: ${who.join(', ')}.`,
      hi: `${inr(plan.referenceSumInsuredPaise)} कवर पर 18 से 35 साल के एक व्यक्ति के लिए ${inr(plan.baseRatePaise)} सालाना, आपकी ${inr(si)} बीमा राशि और हर सदस्य के आयु वर्ग के हिसाब से: ${who.join(', ')}।`,
    },
  });

  let rateBase = base;
  if (plan.cover === 'floater' && plan.floaterDiscountPercent > 0 && perMember.length > 1) {
    const off = Math.round((base * plan.floaterDiscountPercent) / 100);
    rateBase -= off;
    lines.push({
      code: 'floater_discount', label: { en: 'Family floater discount', hi: 'फ़ैमिली फ़्लोटर छूट' }, amountPaise: -off,
      explanation: {
        en: `${pct(plan.floaterDiscountPercent)}% off because ${perMember.length} members share one sum insured: ${inr(off)} less.`,
        hi: `${perMember.length} सदस्य एक ही बीमा राशि साझा करते हैं, इसलिए ${pct(plan.floaterDiscountPercent)}% छूट: ${inr(off)} कम।`,
      },
    });
  }
  if (plan.copayPercent > 0 && plan.copayDiscountPercent > 0) {
    const off = Math.round((rateBase * plan.copayDiscountPercent) / 100);
    rateBase -= off;
    lines.push({
      code: 'copay_discount', label: { en: 'Co-pay discount', hi: 'को-पे छूट' }, amountPaise: -off,
      explanation: {
        en: `You pay ${pct(plan.copayPercent)}% of each claim yourself, so the premium is ${pct(plan.copayDiscountPercent)}% lower: ${inr(off)} less.`,
        hi: `हर क्लेम का ${pct(plan.copayPercent)}% आप खुद देते हैं, इसलिए प्रीमियम ${pct(plan.copayDiscountPercent)}% कम है: ${inr(off)} कम।`,
      },
    });
  }

  const tier = [...HEALTH_DEDUCTIBLE_DISCOUNTS].reverse().find((t) => input.options.deductiblePaise >= t.deductiblePaise) ?? HEALTH_DEDUCTIBLE_DISCOUNTS[0];
  let deductibleDiscount = 0;
  if (input.options.deductiblePaise > 0 && tier.percent > 0) {
    deductibleDiscount = Math.round((rateBase * tier.percent) / 100);
    lines.push({
      code: 'deductible_discount', label: { en: 'Deductible discount', hi: 'डिडक्टिबल छूट' }, amountPaise: -deductibleDiscount,
      explanation: {
        en: `You pay the first ${inr(input.options.deductiblePaise)} of claims in a year yourself, so the premium is ${pct(tier.percent)}% lower: ${inr(deductibleDiscount)} less.`,
        hi: `साल में क्लेम के पहले ${inr(input.options.deductiblePaise)} आप खुद देते हैं, इसलिए प्रीमियम ${pct(tier.percent)}% कम है: ${inr(deductibleDiscount)} कम।`,
      },
    });
  }

  const addOns = addOnLinesFor(input.options.addOns, rateBase, { en: 'base premium', hi: 'बेस प्रीमियम' });
  lines.push(...addOns.lines);
  const loading = loadingLine(input.loadingPercent, rateBase, { en: 'base premium', hi: 'बेस प्रीमियम' });
  if (loading) lines.push(loading);

  const taxRatePercent = GST_RATES.individualHealth;
  const totals = totalsOf(lines, taxRatePercent, {
    en: 'GST on individual health insurance is 0% from 22 September 2025.',
    hi: '22 सितंबर 2025 से व्यक्तिगत स्वास्थ्य बीमा पर GST 0% है।',
  });
  return {
    ...totals,
    coverPaise: si,
    idvPaise: null,
    ncbPercent: 0,
    breakdown: { basePaise: rateBase, addOns: addOns.prices, ncbPercent: 0, loadingPercent: input.loadingPercent, discountPaise: deductibleDiscount, taxRatePercent },
    inputs: {
      planCode: plan.code, startDay: input.startDay, sumInsuredPaise: si, deductiblePaise: input.options.deductiblePaise, addOns: input.options.addOns,
      loadingPercent: input.loadingPercent, members: perMember.map((m) => ({ age: m.age, band: m.band, factor: m.factor })),
      baseRatePaise: plan.baseRatePaise, referenceSumInsuredPaise: plan.referenceSumInsuredPaise, floaterDiscountPercent: plan.floaterDiscountPercent,
      copayDiscountPercent: plan.copayDiscountPercent, deductibleDiscountPercent: tier.percent,
    },
    rulesRef: SALES_QUOTE_RULES_REF,
    tableRef: QUOTE_RULES_REF,
  };
}

// ------------------------------------------------------------------ motor

/** Vehicle age in completed years on the start day, counted from the middle of the year of manufacture. */
export function vehicleAgeYears(manufactureYear: number, startDay: string): number {
  return Math.max(0, fullMonthsBetween(`${manufactureYear}-07-01`, startDay) / 12);
}

/** IDV: the ex-showroom price less the depreciation for the vehicle's age, to the nearest rupee. */
export function idvFor(exShowroomPaise: number, ageYears: number): { idvPaise: number; depreciationPercent: number } {
  const depreciationPercent = idvDepreciationPercent(ageYears);
  return { idvPaise: Math.round((exShowroomPaise * (100 - depreciationPercent)) / 100 / 100) * 100, depreciationPercent };
}

/**
 * The no-claim bonus a new policy starts with. Earned on the current policy: claim-free moves one slab up; a claim
 * resets it; a policy that ended more than 90 days before cover starts carries nothing. Declared by the customer.
 */
export function carriedNcb(v: Pick<VehicleInput, 'previousNcbPercent' | 'claimedLastYear' | 'previousPolicyEnd'>, startDay: string): { percent: number; reason: 'none' | 'claimed' | 'expired' | 'carried' } {
  if (!v.previousPolicyEnd) return { percent: 0, reason: 'none' };
  const gap = Math.round((Date.parse(`${startDay}T00:00:00Z`) - Date.parse(`${v.previousPolicyEnd}T00:00:00Z`)) / 86_400_000);
  if (gap > NCB_CARRY_DAYS) return { percent: 0, reason: 'expired' };
  if (v.claimedLastYear) return { percent: 0, reason: 'claimed' };
  const declared = (NCB_SLABS as readonly number[]).includes(v.previousNcbPercent) ? v.previousNcbPercent : 0;
  return { percent: nextNcbPercent(declared, false), reason: 'carried' };
}

export function odRatePercent(plan: MotorPlan, cc: number): number {
  const band = plan.odRatePercent.find((b) => cc <= b.maxCc) ?? plan.odRatePercent[plan.odRatePercent.length - 1];
  return band?.percent ?? 0;
}

export function priceMotor(plan: MotorPlan, input: { vehicle: VehicleInput; options: SaleOptions; startDay: string; loadingPercent: number }): SaleQuote {
  const v = input.vehicle;
  const lines: SaleLine[] = [];
  const tp = thirdPartyTariffPaise(v.cc);
  const taxRatePercent = GST_RATES.motor;
  const gstNote: Bilingual = { en: 'GST on motor insurance is 18%.', hi: 'मोटर बीमा पर GST 18% है।' };

  if (plan.cover === 'third_party') {
    lines.push({
      code: 'third_party', label: { en: 'Third-party premium', hi: 'थर्ड-पार्टी प्रीमियम' }, amountPaise: tp,
      explanation: { en: `The fixed tariff for a private car of ${v.cc} cc. It is the same with every insurer.`, hi: `${v.cc} cc की निजी कार के लिए तय टैरिफ़। यह हर बीमा कंपनी में एक जैसा है।` },
    });
    const totals = totalsOf(lines, taxRatePercent, gstNote);
    return {
      ...totals, coverPaise: plan.thirdPartyPropertyLimitPaise, idvPaise: null, ncbPercent: 0,
      breakdown: { basePaise: 0, addOns: {}, ncbPercent: 0, loadingPercent: 0, discountPaise: 0, taxRatePercent, thirdPartyPaise: tp },
      inputs: { planCode: plan.code, startDay: input.startDay, cc: v.cc, thirdPartyPaise: tp },
      rulesRef: SALES_QUOTE_RULES_REF, tableRef: QUOTE_RULES_REF,
    };
  }

  const age = vehicleAgeYears(v.manufactureYear, input.startDay);
  const { idvPaise, depreciationPercent } = idvFor(v.exShowroomPaise, age);
  const rate = odRatePercent(plan, v.cc);
  const od = Math.round((idvPaise * rate) / 100);
  lines.push({
    code: 'own_damage', label: { en: 'Own-damage premium', hi: 'ओन-डैमेज प्रीमियम' }, amountPaise: od,
    explanation: {
      en: `${pct(rate)}% of your car's insured value (IDV) of ${inr(idvPaise)}. The IDV is the ex-showroom price of ${inr(v.exShowroomPaise)} less ${depreciationPercent}% for its age.`,
      hi: `आपकी कार के बीमित मूल्य (IDV) ${inr(idvPaise)} का ${pct(rate)}%। IDV, ${inr(v.exShowroomPaise)} की एक्स-शोरूम कीमत में से उम्र के हिसाब से ${depreciationPercent}% घटाकर है।`,
    },
  });

  const ncb = carriedNcb(v, input.startDay);
  if (ncb.percent > 0) {
    const off = Math.round((od * ncb.percent) / 100);
    lines.push({
      code: 'ncb', label: { en: 'No-claim bonus', hi: 'नो-क्लेम बोनस' }, amountPaise: -off,
      explanation: {
        en: `${ncb.percent}% off the own-damage premium, as you declared ${v.previousNcbPercent}% on your current policy and no claim on it: ${inr(off)} less.`,
        hi: `ओन-डैमेज प्रीमियम पर ${ncb.percent}% छूट, क्योंकि आपने अपनी मौजूदा पॉलिसी पर ${v.previousNcbPercent}% बोनस और कोई क्लेम नहीं बताया है: ${inr(off)} कम।`,
      },
    });
  }

  const tier = [...MOTOR_VOLUNTARY_DEDUCTIBLES].reverse().find((t) => input.options.deductiblePaise >= t.deductiblePaise) ?? MOTOR_VOLUNTARY_DEDUCTIBLES[0];
  let voluntary = 0;
  if (input.options.deductiblePaise > 0 && tier.percent > 0) {
    voluntary = Math.min(tier.capPaise, Math.round((od * tier.percent) / 100));
    lines.push({
      code: 'deductible_discount', label: { en: 'Voluntary deductible discount', hi: 'स्वैच्छिक डिडक्टिबल छूट' }, amountPaise: -voluntary,
      explanation: {
        en: `You pay an extra ${inr(input.options.deductiblePaise)} of each own-damage claim yourself, so the premium is ${tier.percent}% lower, up to ${inr(tier.capPaise)}: ${inr(voluntary)} less.`,
        hi: `हर ओन-डैमेज क्लेम के अतिरिक्त ${inr(input.options.deductiblePaise)} आप खुद देते हैं, इसलिए प्रीमियम ${tier.percent}% कम है, अधिकतम ${inr(tier.capPaise)}: ${inr(voluntary)} कम।`,
      },
    });
  }

  const addOns = addOnLinesFor(input.options.addOns, od, { en: 'own-damage premium', hi: 'ओन-डैमेज प्रीमियम' });
  lines.push(...addOns.lines);
  const loading = loadingLine(input.loadingPercent, od, { en: 'own-damage premium', hi: 'ओन-डैमेज प्रीमियम' });
  if (loading) lines.push(loading);
  lines.push({
    code: 'third_party', label: { en: 'Third-party premium', hi: 'थर्ड-पार्टी प्रीमियम' }, amountPaise: tp,
    explanation: { en: `The fixed tariff for a private car of ${v.cc} cc. It is the same with every insurer.`, hi: `${v.cc} cc की निजी कार के लिए तय टैरिफ़। यह हर बीमा कंपनी में एक जैसा है।` },
  });

  const totals = totalsOf(lines, taxRatePercent, gstNote);
  return {
    ...totals,
    coverPaise: idvPaise,
    idvPaise,
    ncbPercent: ncb.percent,
    breakdown: { basePaise: od, addOns: addOns.prices, ncbPercent: ncb.percent, loadingPercent: input.loadingPercent, discountPaise: voluntary, taxRatePercent, thirdPartyPaise: tp, idvPaise },
    inputs: {
      planCode: plan.code, startDay: input.startDay, cc: v.cc, manufactureYear: v.manufactureYear, vehicleAgeYears: Math.round(age * 10) / 10,
      exShowroomPaise: v.exShowroomPaise, depreciationPercent, idvPaise, odRatePercent: rate, ncb: { declaredPercent: v.previousNcbPercent, claimedLastYear: v.claimedLastYear, previousPolicyEnd: v.previousPolicyEnd, appliedPercent: ncb.percent, reason: ncb.reason },
      deductiblePaise: input.options.deductiblePaise, voluntaryDiscountPercent: tier.percent, addOns: input.options.addOns, loadingPercent: input.loadingPercent, thirdPartyPaise: tp,
    },
    rulesRef: SALES_QUOTE_RULES_REF,
    tableRef: QUOTE_RULES_REF,
  };
}

// ------------------------------------------------------------------ shared

function addOnLinesFor(codes: string[], rateBasePaise: number, baseWord: Bilingual): { lines: SaleLine[]; prices: Record<string, number> } {
  const lines: SaleLine[] = [];
  const prices: Record<string, number> = {};
  for (const code of codes) {
    const rate = addOnRatePercent(code);
    const paise = Math.round((rateBasePaise * rate) / 100);
    prices[code] = paise;
    lines.push({
      code: `addon:${code}`, label: addOnLabel(code), amountPaise: paise,
      explanation: { en: `Added at your choice: ${pct(rate)}% of the ${baseWord.en}.`, hi: `आपकी पसंद से जोड़ा गया: ${baseWord.hi} का ${pct(rate)}%।` },
    });
  }
  return { lines, prices };
}

function loadingLine(loadingPercent: number, rateBasePaise: number, baseWord: Bilingual): SaleLine | null {
  if (loadingPercent <= 0) return null;
  const paise = Math.round((rateBasePaise * loadingPercent) / 100);
  return {
    code: 'uw_loading', label: { en: 'Underwriter loading', hi: 'अंडरराइटर लोडिंग' }, amountPaise: paise,
    explanation: {
      en: `Our underwriter added ${pct(loadingPercent)}% of the ${baseWord.en} after reviewing what you told us: ${inr(paise)} more.`,
      hi: `आपकी दी गई जानकारी की समीक्षा के बाद हमारे अंडरराइटर ने ${baseWord.hi} का ${pct(loadingPercent)}% जोड़ा: ${inr(paise)} ज़्यादा।`,
    },
  };
}

function totalsOf(lines: SaleLine[], taxRatePercent: number, note: Bilingual) {
  const premiumPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  const taxPaise = Math.round((premiumPaise * taxRatePercent) / 100);
  const withTax: SaleLine[] = [...lines, {
    code: 'gst', label: { en: `GST at ${taxRatePercent}%`, hi: `${taxRatePercent}% GST` }, amountPaise: taxPaise, explanation: note,
  }];
  return { lines: withTax, premiumPaise, taxRatePercent, taxPaise, totalPaise: premiumPaise + taxPaise };
}

/** One entry point for both lines. */
export function priceSale(plan: Plan, input: { members?: MemberInput[]; vehicle?: VehicleInput | null; options: SaleOptions; startDay: string; loadingPercent: number }): SaleQuote {
  if (plan.line === 'health') return priceHealth(plan, { members: input.members ?? [], options: input.options, startDay: input.startDay, loadingPercent: input.loadingPercent });
  if (!input.vehicle) throw new Error('A motor quote needs the vehicle');
  return priceMotor(plan, { vehicle: input.vehicle, options: input.options, startDay: input.startDay, loadingPercent: input.loadingPercent });
}

/** Add-ons this plan offers for this vehicle or these members (zero depreciation only on young vehicles). */
export function offeredAddOns(plan: Plan, vehicle?: Pick<VehicleInput, 'manufactureYear'> | null, startDay?: string): string[] {
  if (plan.line === 'health') return [...plan.addOns];
  return plan.addOns.filter((code) => code !== 'zero_depreciation' || !vehicle || !startDay || vehicleAgeYears(vehicle.manufactureYear, startDay) < plan.zeroDepreciationMaxAgeYears);
}

/** Plain problems with the chosen options, each in English and Hindi. Empty when the options fit the plan. */
export function optionProblems(plan: Plan, options: SaleOptions, offered: string[]): Bilingual[] {
  const out: Bilingual[] = [];
  if (plan.line === 'health') {
    if (options.sumInsuredPaise === null || !plan.sumInsuredOptionsPaise.includes(options.sumInsuredPaise)) {
      out.push({ en: 'Choose one of the sum insured amounts shown.', hi: 'दिखाई गई बीमा राशियों में से एक चुनें।' });
    }
    if (!plan.deductibleOptionsPaise.includes(options.deductiblePaise)) out.push({ en: 'Choose one of the deductibles shown.', hi: 'दिखाए गए डिडक्टिबल में से एक चुनें।' });
  } else if (!plan.voluntaryDeductibleOptionsPaise.includes(options.deductiblePaise)) {
    out.push({ en: 'Choose one of the deductibles shown.', hi: 'दिखाए गए डिडक्टिबल में से एक चुनें।' });
  }
  const unknown = options.addOns.filter((c) => !offered.includes(c));
  if (unknown.length) out.push({ en: 'One of the add-ons you chose is not offered on this plan.', hi: 'आपका चुना एक ऐड-ऑन इस प्लान में उपलब्ध नहीं है।' });
  return out;
}
