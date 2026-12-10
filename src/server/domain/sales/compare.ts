// Plan facts for comparing plans side by side and for the key-facts sheet shown before a customer applies.
// Plan terms come from the catalogue; cover terms from the product rules; example prices from pricing.ts with the
// assumptions stated next to them. Pure.

import type { Bilingual, HealthProductRules, MotorProductRules } from '../../engines/types.ts';
import { withDefaultRules } from '../../engines/product-rules.ts';
import { CUMULATIVE_BONUS_DEFAULTS, addYears } from '../renewals/rules.ts';
import { HEALTH_EXCLUSION_LABELS, MOTOR_EXCLUSION_LABELS, PERIL_LABELS, termLabel } from './benefits.ts';
import type { HealthPlan, MotorPlan, Plan } from './catalogue.ts';
import { addOnLabel, priceSale, type SaleQuote } from './pricing.ts';
import { ADD_ON_LABELS } from '../../engines/product-rules.ts';

export type HealthFacts = {
  line: 'health';
  cover: HealthPlan['cover'];
  maxAdults: number;
  maxChildren: number;
  entryAge: HealthPlan['entryAge'];
  sumInsuredMinPaise: number;
  sumInsuredMaxPaise: number;
  sumInsuredOptionsPaise: number[];
  roomRentPercentPerDay: number;
  icuPercentPerDay: number;
  copayPercent: number;
  seniorCopay: { percent: number; fromAge: number };
  deductibleOptionsPaise: number[];
  waiting: { initialDays: number; specificMonths: number; pedMonths: number; moratoriumMonths: number };
  preHospitalisationDays: number;
  postHospitalisationDays: number;
  bonus: { stepPercent: number; capPercent: number };
  graceDays: number;
};

export type MotorFacts = {
  line: 'motor';
  cover: MotorPlan['cover'];
  ownDamage: boolean;
  thirdPartyPropertyLimitPaise: number;
  voluntaryDeductibleOptionsPaise: number[];
  compulsoryDeductible: { upTo1500ccPaise: number; above1500ccPaise: number };
  ncbApplies: boolean;
  ncbRetentionDays: number;
  totalLossPercent: number;
  perils: Bilingual[];
};

export type PlanFacts = {
  code: string;
  productCode: string;
  name: Bilingual;
  summary: Bilingual;
  addOns: Array<{ code: string; label: Bilingual; effect: Bilingual | null }>;
  notCovered: Bilingual[];
  facts: HealthFacts | MotorFacts;
};

export function planFacts(plan: Plan, storedProductRules: unknown): PlanFacts {
  const raw = (storedProductRules && typeof storedProductRules === 'object' ? storedProductRules : {}) as Record<string, unknown>;
  const addOns = plan.addOns.map((code) => ({ code, label: addOnLabel(code), effect: ADD_ON_LABELS[code]?.effect ?? ADD_ON_LABELS[code === 'rsa' ? 'roadside_assistance' : code]?.effect ?? null }));
  const base = { code: plan.code, productCode: plan.productCode, name: plan.name, summary: plan.summary, addOns };
  if (plan.line === 'health') {
    const r = withDefaultRules('health', raw) as HealthProductRules;
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    return {
      ...base,
      notCovered: r.exclusions.map((k) => termLabel(HEALTH_EXCLUSION_LABELS, k)),
      facts: {
        line: 'health', cover: plan.cover, maxAdults: plan.members.maxAdults, maxChildren: plan.members.maxChildren, entryAge: plan.entryAge,
        sumInsuredMinPaise: Math.min(...plan.sumInsuredOptionsPaise), sumInsuredMaxPaise: Math.max(...plan.sumInsuredOptionsPaise), sumInsuredOptionsPaise: plan.sumInsuredOptionsPaise,
        roomRentPercentPerDay: r.roomRentPercentPerDay, icuPercentPerDay: r.icuPercentPerDay, copayPercent: plan.copayPercent,
        seniorCopay: { percent: r.seniorCopayPercent, fromAge: r.seniorCopayAge }, deductibleOptionsPaise: plan.deductibleOptionsPaise,
        waiting: { initialDays: r.initialWaitingDays, specificMonths: r.specificDiseaseWaitingMonths, pedMonths: r.pedWaitingMonths, moratoriumMonths: r.moratoriumMonths },
        preHospitalisationDays: r.preHospitalisationDays, postHospitalisationDays: r.postHospitalisationDays,
        bonus: { stepPercent: num(raw.cumulativeBonusPercent, CUMULATIVE_BONUS_DEFAULTS.stepPercent), capPercent: num(raw.cumulativeBonusCapPercent, CUMULATIVE_BONUS_DEFAULTS.capPercent) },
        graceDays: r.graceDaysAnnual,
      },
    };
  }
  const r = withDefaultRules('motor', raw) as MotorProductRules;
  const ownDamage = plan.cover === 'comprehensive';
  return {
    ...base,
    notCovered: [
      ...(ownDamage ? [] : [{ en: 'Any damage to your own car, or its theft', hi: 'आपकी अपनी कार का कोई भी नुकसान, या उसकी चोरी' }]),
      ...r.exclusions.map((k) => termLabel(MOTOR_EXCLUSION_LABELS, k)),
    ],
    facts: {
      line: 'motor', cover: plan.cover, ownDamage, thirdPartyPropertyLimitPaise: plan.thirdPartyPropertyLimitPaise,
      voluntaryDeductibleOptionsPaise: plan.voluntaryDeductibleOptionsPaise,
      compulsoryDeductible: { upTo1500ccPaise: r.compulsoryDeductiblePaise.upTo1500cc, above1500ccPaise: r.compulsoryDeductiblePaise.above1500cc },
      ncbApplies: ownDamage, ncbRetentionDays: r.ncbRetentionDays, totalLossPercent: r.totalLossPercentOfIdv,
      perils: ownDamage ? [...new Map(r.coveredPerils.map((k) => [termLabel(PERIL_LABELS, k).en, termLabel(PERIL_LABELS, k)])).values()] : [],
    },
  };
}

export type ExamplePrice = { totalPaise: number; assumption: Bilingual; quote: SaleQuote };

/**
 * A starting price from the pricing rules for a stated example customer, shown with that example, never as a promise.
 * Health: the lowest sum insured, no deductible or add-ons. Motor: a stated example car.
 */
export function examplePrice(plan: Plan, today: string): ExamplePrice {
  const options = { sumInsuredPaise: plan.line === 'health' ? Math.min(...plan.sumInsuredOptionsPaise) : null, deductiblePaise: 0, addOns: [] as string[] };
  const dob = (age: number) => addYears(today, -age);
  if (plan.line === 'health') {
    const adultAge = Math.max(30, plan.entryAge.adultMin + 5);
    const members = plan.cover === 'floater' && plan.members.maxChildren > 0
      ? [{ name: 'Adult 1', relation: 'self', dob: dob(adultAge), gender: null }, { name: 'Adult 2', relation: 'spouse', dob: dob(adultAge), gender: null }, { name: 'Child', relation: plan.members.childRelations[0] ?? 'son', dob: dob(5), gender: null }]
      : [{ name: 'Adult', relation: plan.members.adultRelations[0] ?? 'self', dob: dob(adultAge), gender: null }];
    const quote = priceSale(plan, { members, options, startDay: today, loadingPercent: 0 });
    const si = options.sumInsuredPaise ?? 0;
    const lakh = si / 100 / 100_000;
    const assumption: Bilingual = members.length > 1
      ? { en: `Two adults aged ${adultAge} and one child aged 5, ₹${lakh} lakh cover.`, hi: `${adultAge} साल के दो वयस्क और 5 साल का एक बच्चा, ₹${lakh} लाख कवर।` }
      : { en: `One person aged ${adultAge}, ₹${lakh} lakh cover.`, hi: `${adultAge} साल का एक व्यक्ति, ₹${lakh} लाख कवर।` };
    return { totalPaise: quote.totalPaise, assumption, quote };
  }
  const year = Number(today.slice(0, 4)) - 3;
  const vehicle = { regNo: 'MH12AB1234', make: 'Example', model: 'Hatchback', manufactureYear: year, cc: 1200, exShowroomPaise: 7_00_000_00, previousNcbPercent: 0, claimedLastYear: false, previousPolicyEnd: null, financier: null };
  const quote = priceSale(plan, { vehicle, options, startDay: today, loadingPercent: 0 });
  const assumption: Bilingual = plan.cover === 'third_party'
    ? { en: 'A private car of 1,000 to 1,500 cc. The price is set by law.', hi: '1,000 से 1,500 cc की निजी कार। कीमत कानून से तय है।' }
    : { en: `A 1,200 cc car made in ${year} that cost ₹7 lakh, with no no-claim bonus.`, hi: `${year} में बनी 1,200 cc की कार, जिसकी कीमत ₹7 लाख थी, बिना नो-क्लेम बोनस के।` };
  return { totalPaise: quote.totalPaise, assumption, quote };
}
