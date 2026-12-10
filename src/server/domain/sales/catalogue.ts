// The plans sold to new customers (customer portal, Plans). The catalogue is live configuration
// (`rule_set:plan_catalogue`): versioned, changed through the admin console with maker-checker, and its version is
// stored on every quote. This default is what the seed publishes and what a database without the item falls back to.
// Cover terms that belong to the product (waiting periods, room rent, sub-limits, exclusions, deductibles by engine
// size) are not repeated here: they come from the product rules (engines/product-rules.ts). Prices are not here
// either: pricing.ts builds them from the quote engine's rating tables and the rates below.
// Pure data and lookups: no I/O, so tests and the seed can import it.

import type { Bilingual } from '../../engines/types.ts';
import type { Line } from '../../core/types.ts';

export const PLAN_CATALOGUE_KEY = 'plan_catalogue';
/** Recorded on quotes priced from the code default because no live catalogue exists yet. */
export const PLAN_CATALOGUE_CODE_REF = 'code:plan-catalogue@2026.12';

type PlanBase = {
  code: string;
  productCode: string;
  name: Bilingual;
  /** One plain sentence: who the plan is for. */
  summary: Bilingual;
  /** Plan names on policies issued before this catalogue that are this plan (matched ignoring case). */
  aliases: string[];
  /** Optional add-ons the customer may choose. Never pre-selected. */
  addOns: string[];
};

export type HealthPlan = PlanBase & {
  line: 'health';
  cover: 'individual' | 'floater';
  sumInsuredOptionsPaise: number[];
  referenceSumInsuredPaise: number;
  /** Yearly premium for one person in the youngest age band at the reference sum insured. */
  baseRatePaise: number;
  /** Family floater: discount on the summed member rates. 0 for individual cover. */
  floaterDiscountPercent: number;
  /** Co-pay on every claim under this plan. The product's senior co-pay still applies by age on any plan. */
  copayPercent: number;
  /** Premium discount that comes with that co-pay. */
  copayDiscountPercent: number;
  deductibleOptionsPaise: number[];
  members: { maxAdults: number; maxChildren: number; adultRelations: string[]; childRelations: string[]; selfRequired: boolean };
  /** Entry ages. A member outside them goes to an underwriter; it never blocks the application. */
  entryAge: { adultMin: number; adultMax: number; childMinDays: number; childMax: number };
  /** An underwriter reviews when any member is this old or older and the sum insured is above the amount. */
  review: { ageFrom: number; sumInsuredAbovePaise: number };
};

export type MotorPlan = PlanBase & {
  line: 'motor';
  cover: 'comprehensive' | 'third_party';
  /** Own-damage rate as a percent of the insured declared value (IDV), by engine size. Empty for third party only. */
  odRatePercent: Array<{ maxCc: number; percent: number }>;
  voluntaryDeductibleOptionsPaise: number[];
  /** Statutory limit for damage to someone else's property. Recorded as the cover amount of a third-party policy. */
  thirdPartyPropertyLimitPaise: number;
  /** Zero depreciation is offered only on vehicles younger than this. */
  zeroDepreciationMaxAgeYears: number;
  /** An underwriter reviews older vehicles (inspection) and high values. Null: no review on that measure. */
  review: { vehicleAgeAboveYears: number | null; idvAbovePaise: number | null };
};

export type Plan = HealthPlan | MotorPlan;

export type PlanCatalogue = {
  version: string;
  /** Days a new-business quote holds its price. */
  quoteValidityDays: number;
  plans: Plan[];
};

const lakh = (n: number) => Math.round(n * 100_000 * 100);
const rupees = (n: number) => Math.round(n * 100);

export const DEFAULT_PLAN_CATALOGUE: PlanCatalogue = {
  version: '2026.12',
  quoteValidityDays: 15,
  plans: [
    {
      code: 'HF-INDIVIDUAL', line: 'health', productCode: 'HEALTH-FLEX', cover: 'individual',
      name: { en: 'Health Flex Individual', hi: 'हेल्थ फ्लेक्स इंडिविजुअल' },
      summary: { en: 'Cover for one person aged 18 to 65 when they join.', hi: 'एक व्यक्ति के लिए कवर, जुड़ते समय उम्र 18 से 65 साल।' },
      aliases: ['Health Flex Individual'],
      addOns: ['room_rent_waiver', 'consumables'],
      sumInsuredOptionsPaise: [lakh(3), lakh(5), lakh(7.5), lakh(10), lakh(15), lakh(25)],
      referenceSumInsuredPaise: lakh(5),
      baseRatePaise: rupees(7800),
      floaterDiscountPercent: 0,
      copayPercent: 0,
      copayDiscountPercent: 0,
      deductibleOptionsPaise: [0, rupees(10_000), rupees(25_000), rupees(50_000)],
      members: { maxAdults: 1, maxChildren: 0, adultRelations: ['self', 'spouse', 'father', 'mother'], childRelations: [], selfRequired: false },
      entryAge: { adultMin: 18, adultMax: 65, childMinDays: 91, childMax: 25 },
      review: { ageFrom: 46, sumInsuredAbovePaise: lakh(10) },
    },
    {
      code: 'HF-FAMILY', line: 'health', productCode: 'HEALTH-FLEX', cover: 'floater',
      name: { en: 'Health Flex Family', hi: 'हेल्थ फ्लेक्स फ़ैमिली' },
      summary: { en: 'One shared cover for you, your spouse and up to three children.', hi: 'आपके, आपके जीवनसाथी और अधिकतम तीन बच्चों के लिए एक साझा कवर।' },
      aliases: ['Health Flex Family'],
      addOns: ['room_rent_waiver', 'consumables'],
      sumInsuredOptionsPaise: [lakh(5), lakh(7.5), lakh(10), lakh(15), lakh(20), lakh(25)],
      referenceSumInsuredPaise: lakh(5),
      baseRatePaise: rupees(7800),
      floaterDiscountPercent: 30,
      copayPercent: 0,
      copayDiscountPercent: 0,
      deductibleOptionsPaise: [0, rupees(10_000), rupees(25_000), rupees(50_000)],
      members: { maxAdults: 2, maxChildren: 3, adultRelations: ['self', 'spouse'], childRelations: ['son', 'daughter'], selfRequired: true },
      entryAge: { adultMin: 18, adultMax: 65, childMinDays: 91, childMax: 25 },
      review: { ageFrom: 46, sumInsuredAbovePaise: lakh(10) },
    },
    {
      code: 'HF-SENIOR', line: 'health', productCode: 'HEALTH-FLEX', cover: 'floater',
      name: { en: 'Health Flex Senior', hi: 'हेल्थ फ्लेक्स सीनियर' },
      summary: { en: 'Cover for one person or a couple aged 60 to 80 when they join.', hi: 'एक व्यक्ति या दंपति के लिए कवर, जुड़ते समय उम्र 60 से 80 साल।' },
      aliases: ['Health Flex Senior'],
      addOns: ['room_rent_waiver', 'consumables'],
      sumInsuredOptionsPaise: [lakh(3), lakh(5), lakh(7.5), lakh(10)],
      referenceSumInsuredPaise: lakh(5),
      baseRatePaise: rupees(7800),
      floaterDiscountPercent: 10,
      copayPercent: 20,
      copayDiscountPercent: 15,
      deductibleOptionsPaise: [0, rupees(10_000), rupees(25_000)],
      members: { maxAdults: 2, maxChildren: 0, adultRelations: ['self', 'spouse', 'father', 'mother'], childRelations: [], selfRequired: false },
      entryAge: { adultMin: 60, adultMax: 80, childMinDays: 91, childMax: 25 },
      review: { ageFrom: 76, sumInsuredAbovePaise: lakh(5) },
    },
    {
      code: 'MS-COMPREHENSIVE', line: 'motor', productCode: 'MOTOR-SECURE', cover: 'comprehensive',
      name: { en: 'Motor Secure Comprehensive', hi: 'मोटर सिक्योर कॉम्प्रिहेंसिव' },
      summary: { en: 'Covers damage to your own car and the harm you cause to others.', hi: 'आपकी अपनी कार का नुकसान और दूसरों को हुआ नुकसान, दोनों का कवर।' },
      aliases: ['Motor Secure'],
      addOns: ['zero_depreciation', 'engine_protect', 'consumables', 'ncb_protect', 'rsa'],
      odRatePercent: [{ maxCc: 1000, percent: 2.2 }, { maxCc: 1500, percent: 2.3 }, { maxCc: 100_000, percent: 2.4 }],
      voluntaryDeductibleOptionsPaise: [0, rupees(2500), rupees(5000), rupees(7500), rupees(15_000)],
      thirdPartyPropertyLimitPaise: lakh(7.5),
      zeroDepreciationMaxAgeYears: 5,
      review: { vehicleAgeAboveYears: 15, idvAbovePaise: lakh(50) },
    },
    {
      code: 'MS-THIRD-PARTY', line: 'motor', productCode: 'MOTOR-SECURE', cover: 'third_party',
      name: { en: 'Motor Secure Third Party', hi: 'मोटर सिक्योर थर्ड पार्टी' },
      summary: { en: 'The cover the law requires: harm you cause to other people and their property. Your own car is not covered.', hi: 'कानून के हिसाब से ज़रूरी कवर: दूसरों और उनकी संपत्ति को हुआ नुकसान। आपकी अपनी कार कवर नहीं होती।' },
      aliases: [],
      addOns: [],
      odRatePercent: [],
      voluntaryDeductibleOptionsPaise: [0],
      thirdPartyPropertyLimitPaise: lakh(7.5),
      zeroDepreciationMaxAgeYears: 0,
      review: { vehicleAgeAboveYears: null, idvAbovePaise: null },
    },
  ],
};

export function findPlan(catalogue: PlanCatalogue, code: string): Plan | null {
  return catalogue.plans.find((p) => p.code === code) ?? null;
}

export function plansForLine(catalogue: PlanCatalogue, line: Line): Plan[] {
  return catalogue.plans.filter((p) => p.line === line);
}

/** The catalogue plan an existing policy is on, from its plan name. Null when the policy's plan is not sold today. */
export function planForPolicy(catalogue: PlanCatalogue, policy: { line: Line; planName: string; planCode?: string | null }): Plan | null {
  if (policy.planCode) {
    const byCode = findPlan(catalogue, policy.planCode);
    if (byCode && byCode.line === policy.line) return byCode;
  }
  const name = policy.planName.trim().toLowerCase();
  return catalogue.plans.find((p) => p.line === policy.line && (p.aliases.some((a) => a.toLowerCase() === name) || p.name.en.toLowerCase() === name)) ?? null;
}

/** A stored catalogue is used only when it has the expected shape; anything else falls back to the code default. */
export function isPlanCatalogue(value: unknown): value is PlanCatalogue {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<PlanCatalogue>;
  return typeof v.version === 'string' && typeof v.quoteValidityDays === 'number' && Array.isArray(v.plans)
    && v.plans.every((p) => p && typeof p.code === 'string' && (p.line === 'health' || p.line === 'motor') && typeof p.productCode === 'string');
}
