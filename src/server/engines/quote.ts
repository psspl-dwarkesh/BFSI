// Dynamic renewal quotation (requirements §7.5 REN-05, §12.1 conduct rules, GAP-ANALYSIS §3).
// Builds this year's premium as a waterfall from last year's, one line per component, each with a plain
// bilingual explanation. Health: age-band movement, sum-insured change, rate revision, add-ons, deductible,
// GST (0% individual since 22 Sep 2025, 18% group). Claims never load an individual health premium (IRDAI).
// Motor: IDV depreciation, rate revision, NCB step or reset, add-ons, voluntary deductible, fixed third-party
// tariff, GST 18%. Alternatives are offered, never applied, and no add-on is pre-selected (no dark patterns).
//
// Money is integer paise; every line is rounded once with Math.round, so the lines add up exactly to the totals.

import type { Bilingual, QuoteInput, QuoteLine, QuoteOutput } from './types.ts';
import { formatINR } from '../core/money.ts';

export const QUOTE_RULES_REF = 'rule:renewal-quote@1';

type Frequency = NonNullable<QuoteInput['options']['frequency']>;
type Tenure = NonNullable<QuoteInput['options']['tenureYears']>;
type AddOnEntry = { label: Bilingual; ratePercent: number };

/**
 * Optional inputs the motor calculation can use. Every field is optional, so a plain QuoteInput is always valid.
 * Not part of the shared QuoteInput contract (engines/types.ts).
 */
export type QuoteExtras = {
  /** Engine size; selects the IRDAI private-car third-party tariff slab. Defaults to the 1000–1500cc slab. */
  vehicleCc?: number;
  /** Explicit third-party premium in paise; overrides the cc lookup. Use 0 for a standalone own-damage policy. */
  thirdPartyPaise?: number;
};

// ------------------------------------------------------------------ rating tables

/** Health age bands with premium multipliers relative to the youngest adult band. Under-18s are rated in the first band. */
export const HEALTH_AGE_BANDS = [
  { label: '18–35', maxAge: 35, factor: 1.0 },
  { label: '36–45', maxAge: 45, factor: 1.35 },
  { label: '46–50', maxAge: 50, factor: 1.85 },
  { label: '51–55', maxAge: 55, factor: 2.35 },
  { label: '56–60', maxAge: 60, factor: 2.95 },
  { label: '61–65', maxAge: 65, factor: 3.7 },
  { label: '66–70', maxAge: 70, factor: 4.6 },
  { label: '71+', maxAge: 200, factor: 5.6 },
] as const;

/** Health premium grows less than proportionally with sum insured: premium ∝ (sum insured)^0.6. */
export const SUM_INSURED_ELASTICITY = 0.6;

/** Health deductible discounts on the base premium (highest tier at or below the chosen deductible applies). */
export const HEALTH_DEDUCTIBLE_DISCOUNTS = [
  { deductiblePaise: 0, percent: 0 },
  { deductiblePaise: 1_000_000, percent: 5 },    // ₹10,000
  { deductiblePaise: 2_500_000, percent: 10 },   // ₹25,000
  { deductiblePaise: 5_000_000, percent: 18 },   // ₹50,000
  { deductiblePaise: 10_000_000, percent: 25 },  // ₹1,00,000
] as const;

/** Motor voluntary deductible discounts on the own-damage premium, with a rupee cap (former IMT tariff pattern). */
export const MOTOR_VOLUNTARY_DEDUCTIBLES = [
  { deductiblePaise: 0, percent: 0, capPaise: 0 },
  { deductiblePaise: 250_000, percent: 20, capPaise: 75_000 },     // ₹2,500 → 20%, max ₹750
  { deductiblePaise: 500_000, percent: 25, capPaise: 150_000 },    // ₹5,000 → 25%, max ₹1,500
  { deductiblePaise: 750_000, percent: 30, capPaise: 200_000 },    // ₹7,500 → 30%, max ₹2,000
  { deductiblePaise: 1_500_000, percent: 35, capPaise: 250_000 },  // ₹15,000 → 35%, max ₹2,500
] as const;

/** IDV depreciation on the ex-showroom price by vehicle age. Beyond 5 years IDV is agreed; the engine keeps 50%. */
export const MOTOR_IDV_DEPRECIATION = [
  { underYears: 0.5, percent: 5 },
  { underYears: 1, percent: 15 },
  { underYears: 2, percent: 20 },
  { underYears: 3, percent: 30 },
  { underYears: 4, percent: 40 },
  { underYears: 5, percent: 50 },
] as const;
export const MOTOR_IDV_DEPRECIATION_OVER_5_YEARS = 50;
/** The customer may move the IDV up or down by this much around the computed value. */
export const IDV_FLEX_PERCENT = 10;

/** No-claim bonus slabs; one claim-free year moves up one slab, an own-damage claim resets to 0. */
export const NCB_SLABS = [0, 20, 25, 35, 45, 50] as const;

/** IRDAI private-car third-party tariff (annual). */
export const THIRD_PARTY_TARIFF_PAISE = [
  { maxCc: 1000, paise: 209_400 },   // ₹2,094
  { maxCc: 1500, paise: 341_600 },   // ₹3,416
  { maxCc: 100_000, paise: 789_700 }, // ₹7,897
] as const;
export const DEFAULT_THIRD_PARTY_PAISE = 341_600;

/** GST rates (%) by line. Individual health is exempt since 22 Sep 2025. */
export const GST_RATES = { individualHealth: 0, groupHealth: 18, motor: 18 } as const;

/** Payment frequency: instalments per year and the instalment charge on the premium. */
export const FREQUENCY_TERMS: Record<Frequency, { perYear: number; loadingPercent: number; label: Bilingual }> = {
  annual: { perYear: 1, loadingPercent: 0, label: { en: 'annually', hi: 'सालाना' } },
  half_yearly: { perYear: 2, loadingPercent: 2, label: { en: 'half-yearly', hi: 'छमाही' } },
  quarterly: { perYear: 4, loadingPercent: 3, label: { en: 'quarterly', hi: 'तिमाही' } },
  monthly: { perYear: 12, loadingPercent: 4, label: { en: 'monthly', hi: 'मासिक' } },
};

/** Long-term (multi-year) health policy discount by tenure. Motor renewals are annual. */
export const LONG_TERM_DISCOUNT_PERCENT: Record<Tenure, number> = { 1: 0, 2: 7.5, 3: 10 };

export const SENIOR_AGE = 60;
export const SUM_INSURED_REFERRAL_PERCENT = 50;
export const CLAIMS_REFERRAL_COUNT = 3;

/** Default add-on prices (percent of the base or own-damage premium); the input catalogue overrides these. */
export const DEFAULT_ADDON_CATALOGUE: Record<string, AddOnEntry> = {
  zero_depreciation: { label: { en: 'Zero depreciation', hi: 'ज़ीरो डेप्रिसिएशन' }, ratePercent: 18 },
  engine_protect: { label: { en: 'Engine protection', hi: 'इंजन प्रोटेक्शन' }, ratePercent: 6 },
  consumables: { label: { en: 'Consumables cover', hi: 'कंज़्यूमेबल्स कवर' }, ratePercent: 4 },
  ncb_protect: { label: { en: 'NCB protection', hi: 'NCB प्रोटेक्शन' }, ratePercent: 5 },
  rsa: { label: { en: 'Roadside assistance', hi: 'रोडसाइड असिस्टेंस' }, ratePercent: 2 },
  room_rent_waiver: { label: { en: 'Room rent waiver', hi: 'रूम रेंट की सीमा से छूट' }, ratePercent: 5 },
};

// ------------------------------------------------------------------ helpers

/** Names for add-on codes held on older policies that are not in the priced catalogue (label only, never price). */
const ADD_ON_NAMES: Record<string, Bilingual> = {
  opd: { en: 'OPD cover', hi: 'ओपीडी कवर' },
  maternity: { en: 'Maternity cover', hi: 'मातृत्व कवर' },
  critical_illness: { en: 'Critical illness cover', hi: 'गंभीर बीमारी कवर' },
  zero_dep: { en: 'Zero depreciation', hi: 'ज़ीरो डेप्रिसिएशन' },
  roadside: { en: 'Roadside assistance', hi: 'रोडसाइड असिस्टेंस' },
};

export function addOnName(code: string): Bilingual {
  if (ADD_ON_NAMES[code]) return ADD_ON_NAMES[code];
  const text = code.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return { en: text, hi: text };
}

const inr = (paise: number) => formatINR(Math.abs(paise));

function pct(value: number): string {
  const r = Math.round(Math.abs(value) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function moreLess(delta: number): Bilingual {
  return delta >= 0 ? { en: 'more', hi: 'ज़्यादा' } : { en: 'less', hi: 'कम' };
}

function line(code: string, label: Bilingual, lastYearPaise: number, thisYearPaise: number, explanation: Bilingual): QuoteLine {
  // `+ 0` turns a negated zero discount (-0) into 0 so stored and compared amounts are plain integers.
  const last = lastYearPaise + 0;
  const now = thisYearPaise + 0;
  return { code, label, lastYearPaise: last, thisYearPaise: now, deltaPaise: now - last + 0, explanation };
}

export function healthAgeBand(age: number): (typeof HEALTH_AGE_BANDS)[number] {
  return HEALTH_AGE_BANDS.find((b) => age <= b.maxAge) ?? HEALTH_AGE_BANDS[HEALTH_AGE_BANDS.length - 1];
}

export function idvDepreciationPercent(vehicleAgeYears: number): number {
  const band = MOTOR_IDV_DEPRECIATION.find((b) => vehicleAgeYears < b.underYears);
  return band ? band.percent : MOTOR_IDV_DEPRECIATION_OVER_5_YEARS;
}

export function nextNcbPercent(currentPercent: number, ownDamageClaim: boolean, protectedBonus = false): number {
  let index = 0;
  for (let i = 0; i < NCB_SLABS.length; i++) if (currentPercent >= NCB_SLABS[i]) index = i;
  if (ownDamageClaim) return protectedBonus ? NCB_SLABS[index] : 0;
  return NCB_SLABS[Math.min(index + 1, NCB_SLABS.length - 1)];
}

export function thirdPartyTariffPaise(cc?: number): number {
  if (cc === undefined) return DEFAULT_THIRD_PARTY_PAISE;
  return (THIRD_PARTY_TARIFF_PAISE.find((t) => cc <= t.maxCc) ?? THIRD_PARTY_TARIFF_PAISE[THIRD_PARTY_TARIFF_PAISE.length - 1]).paise;
}

function healthDeductibleTier(deductiblePaise: number) {
  return [...HEALTH_DEDUCTIBLE_DISCOUNTS].reverse().find((t) => deductiblePaise >= t.deductiblePaise) ?? HEALTH_DEDUCTIBLE_DISCOUNTS[0];
}

function motorDeductibleTier(deductiblePaise: number) {
  return [...MOTOR_VOLUNTARY_DEDUCTIBLES].reverse().find((t) => deductiblePaise >= t.deductiblePaise) ?? MOTOR_VOLUNTARY_DEDUCTIBLES[0];
}

function taxRatePercent(input: QuoteInput): number {
  if (input.line === 'motor') return GST_RATES.motor;
  return input.isIndividualHealth ? GST_RATES.individualHealth : GST_RATES.groupHealth;
}

// ------------------------------------------------------------------ calculation

type Resolved = {
  /** Health: sum insured. Motor: customer-chosen IDV, or null for the computed IDV. */
  sumInsuredPaise: number | null;
  deductiblePaise: number;
  addOns: string[];
  tenureYears: Tenure;
  frequency: Frequency;
};

type Calc = {
  lines: QuoteLine[];
  /** Pre-tax premium for the whole tenure including any instalment charge. */
  netPaise: number;
  /** Pre-tax annual premium before tenure and instalment effects (used for the senior cap). */
  annualNetPaise: number;
  taxPaise: number;
  totalPaise: number;
  lastNetPaise: number;
  lastTotalPaise: number;
  instalments: number;
  addOnPricesPaise: Record<string, number>;
  ncbPercent?: number;
  idvPaise?: number;
  sumInsuredPaise: number;
};

function resolveOptions(input: QuoteInput): Resolved {
  const o = input.options;
  return {
    sumInsuredPaise: o.sumInsuredPaise ?? (input.line === 'health' ? input.lastYear.sumInsuredPaise : null),
    deductiblePaise: o.deductiblePaise ?? input.lastYear.deductiblePaise,
    // No dark patterns: by default the customer keeps exactly last year's add-ons, nothing is pre-selected.
    addOns: o.addOns ? [...o.addOns] : Object.keys(input.lastYear.addOns),
    tenureYears: input.line === 'health' ? (o.tenureYears ?? 1) : 1,
    frequency: o.frequency ?? 'annual',
  };
}

function catalogueEntry(input: QuoteInput, code: string): AddOnEntry | undefined {
  return input.addOnCatalogue[code] ?? DEFAULT_ADDON_CATALOGUE[code];
}

/** Add-on lines for this year's selection and last year's, priced as a percent of `rateBasePaise`. */
function addOnLines(input: QuoteInput, o: Resolved, rateBasePaise: number, lastRateBasePaise: number, baseWord: Bilingual) {
  const last = input.lastYear.addOns;
  const codes = [...Object.keys(last), ...o.addOns.filter((c) => !(c in last))];
  const prices: Record<string, number> = {};
  const lines: QuoteLine[] = [];
  for (const code of codes) {
    const entry = catalogueEntry(input, code);
    const label = entry?.label ?? addOnName(code);
    const lastPaise = last[code] ?? 0;
    const selected = o.addOns.includes(code);
    let thisPaise = 0;
    if (selected) {
      thisPaise = entry
        ? Math.round((rateBasePaise * entry.ratePercent) / 100)
        : lastRateBasePaise > 0 ? Math.round((lastPaise * rateBasePaise) / lastRateBasePaise) : lastPaise;
      prices[code] = thisPaise;
    }
    let explanation: Bilingual;
    if (selected && code in last) {
      explanation = entry
        ? {
          en: `Kept from last year: ${inr(lastPaise)} → ${inr(thisPaise)} (${pct(entry.ratePercent)}% of the ${baseWord.en}).`,
          hi: `पिछले साल से जारी: ${inr(lastPaise)} → ${inr(thisPaise)} (${baseWord.hi} का ${pct(entry.ratePercent)}%)।`,
        }
        : {
          en: `Kept from last year: ${inr(lastPaise)} → ${inr(thisPaise)}, moving in line with the ${baseWord.en}.`,
          hi: `पिछले साल से जारी: ${inr(lastPaise)} → ${inr(thisPaise)}, ${baseWord.hi} के अनुपात में।`,
        };
    } else if (selected) {
      explanation = {
        en: `Added this year at your choice: ${inr(thisPaise)}.`,
        hi: `इस साल आपकी पसंद से जोड़ा गया: ${inr(thisPaise)}।`,
      };
    } else {
      explanation = { en: `Removed this year: saves ${inr(lastPaise)}.`, hi: `इस साल हटाया गया: ${inr(lastPaise)} की बचत।` };
    }
    lines.push(line(`addon:${code}`, label, lastPaise, thisPaise, explanation));
  }
  return { lines, prices };
}

function calcHealth(input: QuoteInput, o: Resolved): { lines: QuoteLine[]; prices: Record<string, number>; sumInsuredPaise: number } {
  const L = input.lastYear;
  const lines: QuoteLine[] = [];
  const lastBase = L.basePremiumPaise;
  const sumInsured = o.sumInsuredPaise ?? L.sumInsuredPaise;

  lines.push(line('base', { en: 'Base premium', hi: 'बेस प्रीमियम' }, lastBase, lastBase, {
    en: `Starting point: last year's base premium of ${inr(lastBase)}. The lines below show what changed it.`,
    hi: `शुरुआत: पिछले साल का बेस प्रीमियम ${inr(lastBase)}। नीचे की पंक्तियाँ बताती हैं कि इसमें क्या बदला।`,
  }));

  // Sum insured change scales the base (less than proportionally).
  const siFactor = L.sumInsuredPaise > 0 && sumInsured > 0 ? Math.pow(sumInsured / L.sumInsuredPaise, SUM_INSURED_ELASTICITY) : 1;
  const siBase = Math.round(lastBase * siFactor);
  if (sumInsured !== L.sumInsuredPaise) {
    const delta = siBase - lastBase;
    const up = sumInsured > L.sumInsuredPaise;
    lines.push(line('sum_insured', { en: 'Sum insured change', hi: 'बीमा राशि में बदलाव' }, 0, delta, {
      en: `Sum insured ${up ? 'goes up' : 'comes down'} from ${inr(L.sumInsuredPaise)} to ${inr(sumInsured)}: ${inr(delta)} ${moreLess(delta).en}.`,
      hi: `बीमा राशि ${inr(L.sumInsuredPaise)} से ${up ? 'बढ़कर' : 'घटकर'} ${inr(sumInsured)} हो रही है: ${inr(delta)} ${moreLess(delta).hi}।`,
    }));
  }

  // Age-band movement: ratio of the summed band multipliers, so older members carry more of the premium.
  let ageBase = siBase;
  const ages = input.memberAges;
  if (ages && ages.lastYear.length > 0) {
    const lastSum = ages.lastYear.reduce((s, a) => s + healthAgeBand(a).factor, 0);
    const thisSum = ages.thisYear.reduce((s, a) => s + healthAgeBand(a).factor, 0);
    ageBase = Math.round(siBase * (thisSum / lastSum));
    const delta = ageBase - siBase;
    const movesEn: string[] = [];
    const movesHi: string[] = [];
    for (let i = 0; i < Math.min(ages.lastYear.length, ages.thisYear.length); i++) {
      const from = healthAgeBand(ages.lastYear[i]);
      const to = healthAgeBand(ages.thisYear[i]);
      if (from.label !== to.label) {
        movesEn.push(`a member aged ${ages.thisYear[i]} moves from the ${from.label} to the ${to.label} age band`);
        movesHi.push(`${ages.thisYear[i]} साल के एक सदस्य ${from.label} से ${to.label} आयु वर्ग में पहुँच गए हैं`);
      }
    }
    const added = ages.thisYear.length - ages.lastYear.length;
    if (added > 0) {
      movesEn.push(`${added} new ${added === 1 ? 'member is' : 'members are'} added`);
      movesHi.push(`${added} नए सदस्य जोड़े गए हैं`);
    } else if (added < 0) {
      movesEn.push(`${-added} ${added === -1 ? 'member is' : 'members are'} removed`);
      movesHi.push(`${-added} सदस्य हटाए गए हैं`);
    }
    const explanation: Bilingual = movesEn.length
      ? {
        en: `${movesEn.join('; ').replace(/^./, (c) => c.toUpperCase())}: ${inr(delta)} ${moreLess(delta).en}.`,
        hi: `${movesHi.join('; ')}, इसलिए प्रीमियम ${inr(delta)} ${delta >= 0 ? 'बढ़ा है' : 'घटा है'}।`,
      }
      : { en: 'No one moved to a new age band this year.', hi: 'इस साल किसी सदस्य का आयु वर्ग नहीं बदला।' };
    lines.push(line('age_band', { en: 'Age band', hi: 'आयु वर्ग' }, 0, delta, explanation));
  }

  // Rate revision filed for the plan.
  const newBase = Math.round(ageBase * (1 + input.tariffRevisionPercent / 100));
  lines.push(tariffLine(input.tariffRevisionPercent, newBase - ageBase,
    { en: "The plan's filed rates", hi: 'IRDAI में दर्ज इस प्लान की दरें सभी ग्राहकों के लिए' }, ' for all customers'));

  // Underwriting loading set at inception carries over; claims never add a loading on health.
  if (L.loadingPercent > 0) {
    const lastLoading = Math.round((lastBase * L.loadingPercent) / 100);
    const loading = Math.round((newBase * L.loadingPercent) / 100);
    lines.push(line('loading', { en: 'Loading', hi: 'लोडिंग' }, lastLoading, loading, {
      en: `${pct(L.loadingPercent)}% loading set when the policy was underwritten, not because of claims: ${inr(loading)}.`,
      hi: `पॉलिसी के अंडरराइटिंग के समय तय ${pct(L.loadingPercent)}% लोडिंग, क्लेम की वजह से नहीं: ${inr(loading)}।`,
    }));
  }

  const n = input.claimsInTerm;
  let claimsExplanation: Bilingual;
  if (!input.isIndividualHealth) {
    claimsExplanation = {
      en: 'Group pricing on claim experience is set by the underwriter at the group renewal. This quote adds no claim loading.',
      hi: 'ग्रुप पॉलिसी में क्लेम के अनुभव पर कीमत ग्रुप रिन्यूअल के समय अंडरराइटर तय करते हैं। इस कोटेशन में क्लेम के कारण कोई लोडिंग नहीं जोड़ी गई है।',
    };
  } else if (n > 0) {
    claimsExplanation = {
      en: `${n === 1 ? 'Your 1 claim this year does' : `Your ${n} claims this year do`} not raise your premium. Under IRDAI rules, claims on an individual health policy can only change your cumulative bonus, never the price.`,
      hi: `इस साल के आपके ${n} क्लेम से प्रीमियम नहीं बढ़ता। IRDAI के नियमों के अनुसार व्यक्तिगत हेल्थ पॉलिसी में क्लेम का असर सिर्फ़ आपके क्यूमुलेटिव बोनस पर पड़ता है, कीमत पर कभी नहीं।`,
    };
  } else {
    claimsExplanation = {
      en: 'No claims this year. Claims never change an individual health premium (IRDAI). A claim-free year can grow your cumulative bonus.',
      hi: 'इस साल कोई क्लेम नहीं। IRDAI के नियमों के अनुसार क्लेम से व्यक्तिगत हेल्थ प्रीमियम नहीं बदलता। बिना क्लेम वाला साल आपका क्यूमुलेटिव बोनस बढ़ा सकता है।',
    };
  }
  lines.push(line('claims', { en: 'Claims this year', hi: 'इस साल के क्लेम' }, 0, 0, claimsExplanation));

  const addOns = addOnLines(input, o, newBase, lastBase, { en: 'base premium', hi: 'बेस प्रीमियम' });
  lines.push(...addOns.lines);

  const tier = healthDeductibleTier(o.deductiblePaise);
  const discount = Math.round((newBase * tier.percent) / 100);
  lines.push(line('deductible_discount', { en: 'Deductible discount', hi: 'डिडक्टिबल छूट' }, -L.discountPaise, -discount,
    o.deductiblePaise > 0 && tier.percent > 0
      ? {
        en: `You pay the first ${inr(o.deductiblePaise)} of claims in each policy year, so the base premium is ${pct(tier.percent)}% lower: ${inr(discount)} off.`,
        hi: `हर पॉलिसी वर्ष में क्लेम के पहले ${inr(o.deductiblePaise)} आप खुद देंगे, इसलिए बेस प्रीमियम ${pct(tier.percent)}% कम है: ${inr(discount)} की छूट।`,
      }
      : {
        en: 'No deductible chosen, so no deductible discount.',
        hi: 'कोई डिडक्टिबल नहीं चुना गया, इसलिए डिडक्टिबल छूट नहीं।',
      }));

  return { lines, prices: addOns.prices, sumInsuredPaise: sumInsured };
}

/** Rate revision line. `subject` names whose rates moved, e.g. "The plan's filed rates" / "इस प्लान की दरें". */
function tariffLine(revisionPercent: number, delta: number, subject: Bilingual, enSuffix = ''): QuoteLine {
  const label = { en: 'Rate revision', hi: 'दर संशोधन' };
  if (revisionPercent === 0) {
    return line('tariff_revision', label, 0, delta, { en: 'No rate revision this year.', hi: 'इस साल दरों में कोई बदलाव नहीं हुआ।' });
  }
  const up = revisionPercent > 0;
  return line('tariff_revision', label, 0, delta, {
    en: `${subject.en} ${up ? 'went up' : 'came down'} ${pct(revisionPercent)}%${enSuffix}: ${inr(delta)} ${moreLess(delta).en}.`,
    hi: `${subject.hi} ${pct(revisionPercent)}% ${up ? 'बढ़ी हैं' : 'घटी हैं'}: ${inr(delta)} ${moreLess(delta).hi}।`,
  });
}

function calcMotor(input: QuoteInput & QuoteExtras, o: Resolved) {
  const L = input.lastYear;
  const lines: QuoteLine[] = [];
  const lastOd = L.basePremiumPaise;
  const lastIdv = L.idvPaise ?? L.sumInsuredPaise;

  lines.push(line('base', { en: 'Own-damage base premium', hi: 'ओन-डैमेज बेस प्रीमियम' }, lastOd, lastOd, {
    en: `Starting point: last year's own-damage premium of ${inr(lastOd)} for an IDV of ${inr(lastIdv)}. The lines below show what changed it.`,
    hi: `शुरुआत: पिछले साल ${inr(lastIdv)} की IDV पर ओन-डैमेज प्रीमियम ${inr(lastOd)}। नीचे की पंक्तियाँ बताती हैं कि इसमें क्या बदला।`,
  }));

  // IDV: back out the ex-showroom price from last year's IDV and depreciate it for this year's age.
  let computedIdv = lastIdv;
  let depLast: number | null = null;
  let depThis: number | null = null;
  if (input.vehicleAgeYears !== undefined && lastIdv > 0) {
    depThis = idvDepreciationPercent(input.vehicleAgeYears);
    depLast = idvDepreciationPercent(Math.max(0, input.vehicleAgeYears - 1));
    computedIdv = Math.round((lastIdv / (1 - depLast / 100)) * (1 - depThis / 100));
  }
  const minIdv = Math.round(computedIdv * (1 - IDV_FLEX_PERCENT / 100));
  const maxIdv = Math.round(computedIdv * (1 + IDV_FLEX_PERCENT / 100));
  const idv = o.sumInsuredPaise === null ? computedIdv : Math.min(maxIdv, Math.max(minIdv, o.sumInsuredPaise));
  const odAfterIdv = lastIdv > 0 ? Math.round((lastOd * idv) / lastIdv) : lastOd;
  const idvDelta = odAfterIdv - lastOd;
  const ageYears = input.vehicleAgeYears;
  const idvEn: string[] = [];
  const idvHi: string[] = [];
  if (depThis !== null && depLast !== null && ageYears !== undefined) {
    idvEn.push(`As the vehicle turns ${pct(ageYears)} ${ageYears === 1 ? 'year' : 'years'} old, its insured value (IDV) moves from ${inr(lastIdv)} to ${inr(computedIdv)} (depreciation ${depLast}% → ${depThis}% of the showroom price).`);
    idvHi.push(`वाहन ${pct(ageYears)} साल पुराना होने पर उसकी बीमित कीमत (IDV) ${inr(lastIdv)} से ${inr(computedIdv)} हो जाती है (शोरूम कीमत पर घिसावट ${depLast}% से ${depThis}%)।`);
  } else {
    idvEn.push(`Insured value (IDV) stays at ${inr(computedIdv)}.`);
    idvHi.push(`बीमित कीमत (IDV) ${inr(computedIdv)} ही रहती है।`);
  }
  if (idv !== computedIdv) {
    idvEn.push(`You chose an IDV of ${inr(idv)} (allowed ${inr(minIdv)} to ${inr(maxIdv)}).`);
    idvHi.push(`आपने ${inr(idv)} की IDV चुनी (अनुमत सीमा ${inr(minIdv)} से ${inr(maxIdv)})।`);
  }
  idvEn.push(`The own-damage premium follows the value: ${inr(idvDelta)} ${moreLess(idvDelta).en}.`);
  idvHi.push(`ओन-डैमेज प्रीमियम इसी कीमत के हिसाब से बदलता है: ${inr(idvDelta)} ${moreLess(idvDelta).hi}।`);
  lines.push(line('idv', { en: 'Vehicle value (IDV)', hi: 'वाहन की बीमित कीमत (IDV)' }, 0, idvDelta, { en: idvEn.join(' '), hi: idvHi.join(' ') }));

  // Own-damage rate revision. The third-party tariff is notified by IRDAI and does not move with it.
  const newOd = Math.round(odAfterIdv * (1 + input.tariffRevisionPercent / 100));
  lines.push(tariffLine(input.tariffRevisionPercent, newOd - odAfterIdv,
    { en: 'Own-damage rates for this vehicle class', hi: 'इस श्रेणी के वाहनों की ओन-डैमेज दरें' }));

  if (L.loadingPercent > 0) {
    const lastLoading = Math.round((lastOd * L.loadingPercent) / 100);
    const loading = Math.round((newOd * L.loadingPercent) / 100);
    lines.push(line('loading', { en: 'Loading', hi: 'लोडिंग' }, lastLoading, loading, {
      en: `${pct(L.loadingPercent)}% loading on the own-damage premium: ${inr(loading)}.`,
      hi: `ओन-डैमेज प्रीमियम पर ${pct(L.loadingPercent)}% लोडिंग: ${inr(loading)}।`,
    }));
  }

  // No-claim bonus on the own-damage premium.
  const hadProtection = 'ncb_protect' in L.addOns;
  const ncb = nextNcbPercent(L.ncbPercent, input.ownDamageClaimInTerm, hadProtection);
  const lastNcbAmount = Math.round((lastOd * L.ncbPercent) / 100);
  const ncbAmount = Math.round((newOd * ncb) / 100);
  let ncbExplanation: Bilingual;
  if (input.ownDamageClaimInTerm && hadProtection) {
    ncbExplanation = {
      en: `NCB protection kept your ${ncb}% bonus despite this year's claim: ${inr(ncbAmount)} off the own-damage premium.`,
      hi: `NCB प्रोटेक्शन की वजह से इस साल क्लेम के बाद भी आपका ${ncb}% बोनस बना रहा: ओन-डैमेज प्रीमियम पर ${inr(ncbAmount)} की छूट।`,
    };
  } else if (input.ownDamageClaimInTerm && L.ncbPercent > 0) {
    ncbExplanation = {
      en: `The own-damage claim this year resets your no-claim bonus from ${L.ncbPercent}% to 0%, so last year's ${inr(lastNcbAmount)} discount no longer applies.`,
      hi: `इस साल ओन-डैमेज क्लेम होने से आपका नो-क्लेम बोनस ${L.ncbPercent}% से घटकर 0% हो गया, इसलिए पिछले साल की ${inr(lastNcbAmount)} की छूट अब नहीं मिलेगी।`,
    };
  } else if (input.ownDamageClaimInTerm) {
    ncbExplanation = {
      en: 'The own-damage claim this year keeps your no-claim bonus at 0%.',
      hi: 'इस साल ओन-डैमेज क्लेम होने से आपका नो-क्लेम बोनस 0% ही रहेगा।',
    };
  } else if (ncb === L.ncbPercent) {
    ncbExplanation = {
      en: `Your no-claim bonus stays at the maximum ${ncb}%: ${inr(ncbAmount)} off the own-damage premium.`,
      hi: `आपका नो-क्लेम बोनस अधिकतम ${ncb}% पर बना हुआ है: ओन-डैमेज प्रीमियम पर ${inr(ncbAmount)} की छूट।`,
    };
  } else {
    ncbExplanation = {
      en: `A claim-free year moves your no-claim bonus from ${L.ncbPercent}% to ${ncb}%: ${inr(ncbAmount)} off the own-damage premium.`,
      hi: `एक साल बिना क्लेम के रहने से आपका नो-क्लेम बोनस ${L.ncbPercent}% से बढ़कर ${ncb}% हो गया: ओन-डैमेज प्रीमियम पर ${inr(ncbAmount)} की छूट।`,
    };
  }
  lines.push(line('ncb', { en: `No-claim bonus (${ncb}%)`, hi: `नो-क्लेम बोनस (${ncb}%)` }, -lastNcbAmount, -ncbAmount, ncbExplanation));

  const addOns = addOnLines(input, o, newOd, lastOd, { en: 'own-damage premium', hi: 'ओन-डैमेज प्रीमियम' });
  lines.push(...addOns.lines);

  const tier = motorDeductibleTier(o.deductiblePaise);
  const discount = Math.min(tier.capPaise, Math.round((newOd * tier.percent) / 100));
  lines.push(line('deductible_discount', { en: 'Voluntary deductible discount', hi: 'स्वैच्छिक डिडक्टिबल छूट' }, -L.discountPaise, -discount,
    o.deductiblePaise > 0 && tier.percent > 0
      ? {
        en: `Voluntary deductible of ${inr(o.deductiblePaise)} per claim: ${tier.percent}% off the own-damage premium, capped at ${inr(tier.capPaise)}, so ${inr(discount)} off.`,
        hi: `हर क्लेम पर ${inr(o.deductiblePaise)} का स्वैच्छिक डिडक्टिबल: ओन-डैमेज प्रीमियम पर ${tier.percent}% छूट (अधिकतम ${inr(tier.capPaise)}), यानी ${inr(discount)} कम।`,
      }
      : { en: 'No voluntary deductible chosen, so no deductible discount.', hi: 'कोई स्वैच्छिक डिडक्टिबल नहीं चुना गया, इसलिए डिडक्टिबल छूट नहीं।' }));

  const tp = input.thirdPartyPaise ?? thirdPartyTariffPaise(input.vehicleCc);
  if (tp > 0) {
    const cc = input.vehicleCc;
    lines.push(line('third_party', { en: 'Third-party cover', hi: 'थर्ड-पार्टी कवर' }, tp, tp, {
      en: `Third-party cover is a fixed IRDAI tariff${cc ? ` for a ${cc}cc engine` : ''}: ${inr(tp)}, unchanged.`,
      hi: `थर्ड-पार्टी कवर का प्रीमियम IRDAI तय करता है${cc ? ` (${cc}cc इंजन)` : ''}: ${inr(tp)}, कोई बदलाव नहीं।`,
    }));
  }

  return { lines, prices: addOns.prices, ncbPercent: ncb, idvPaise: idv };
}

function calculate(input: QuoteInput & QuoteExtras, o: Resolved): Calc {
  const L = input.lastYear;
  const core = input.line === 'health' ? calcHealth(input, o) : calcMotor(input, o);
  const lines = [...core.lines];
  const annualNet = lines.reduce((s, l) => s + l.thisYearPaise, 0);
  const lastNet = lines.reduce((s, l) => s + l.lastYearPaise, 0);

  // Multi-year health policy: remaining years at today's rate, less the long-term discount.
  if (o.tenureYears > 1) {
    const extraYears = o.tenureYears - 1;
    const discountPercent = LONG_TERM_DISCOUNT_PERCENT[o.tenureYears];
    const extra = annualNet * extraYears;
    const discount = Math.round((annualNet * o.tenureYears * discountPercent) / 100);
    lines.push(line('multi_year', { en: `${o.tenureYears}-year policy`, hi: `${o.tenureYears} साल की पॉलिसी` }, 0, extra, {
      en: `${o.tenureYears}-year policy: premium for the remaining ${extraYears} ${extraYears === 1 ? 'year' : 'years'} at today's rate, ${inr(extra)}.`,
      hi: `${o.tenureYears} साल की पॉलिसी: बाकी ${extraYears} साल का प्रीमियम आज की दर पर, ${inr(extra)}।`,
    }));
    lines.push(line('long_term_discount', { en: 'Long-term discount', hi: 'लंबी अवधि की छूट' }, 0, -discount, {
      en: `Paying ${o.tenureYears} years at once earns a ${pct(discountPercent)}% discount: ${inr(discount)} off.`,
      hi: `${o.tenureYears} साल का प्रीमियम एक साथ देने पर ${pct(discountPercent)}% की छूट: ${inr(discount)} कम।`,
    }));
  }

  const freq = FREQUENCY_TERMS[o.frequency];
  if (freq.loadingPercent > 0) {
    const beforeCharge = lines.reduce((s, l) => s + l.thisYearPaise, 0);
    const charge = Math.round((beforeCharge * freq.loadingPercent) / 100);
    lines.push(line('instalment_loading', { en: 'Instalment charge', hi: 'किस्त शुल्क' }, 0, charge, {
      en: `Paying ${freq.label.en} adds a ${pct(freq.loadingPercent)}% instalment charge: ${inr(charge)}.`,
      hi: `${freq.label.hi} भुगतान पर ${pct(freq.loadingPercent)}% किस्त शुल्क: ${inr(charge)}।`,
    }));
  }

  const net = lines.reduce((s, l) => s + l.thisYearPaise, 0);
  const rate = taxRatePercent(input);
  const tax = Math.round((net * rate) / 100);
  const lastTax = Math.round((lastNet * L.taxRatePercent) / 100);
  let taxExplanation: Bilingual;
  if (input.line === 'health' && input.isIndividualHealth) {
    taxExplanation = lastTax > 0
      ? {
        en: `GST on individual health insurance is 0% since 22 Sep 2025. Last year you paid ${pct(L.taxRatePercent)}% GST (${inr(lastTax)}). This year you pay none.`,
        hi: `22 सितंबर 2025 से व्यक्तिगत हेल्थ बीमा पर GST 0% है। पिछले साल आपने ${pct(L.taxRatePercent)}% GST (${inr(lastTax)}) दिया था। इस साल कोई GST नहीं।`,
      }
      : {
        en: 'GST on individual health insurance is 0% since 22 Sep 2025, so no tax is added.',
        hi: '22 सितंबर 2025 से व्यक्तिगत हेल्थ बीमा पर GST 0% है, इसलिए कोई टैक्स नहीं जुड़ता।',
      };
  } else if (input.line === 'health') {
    taxExplanation = {
      en: `GST at ${rate}% applies to group health insurance: ${inr(tax)} on a premium of ${inr(net)}.`,
      hi: `ग्रुप हेल्थ बीमा पर ${rate}% GST लगता है: ${inr(net)} के प्रीमियम पर ${inr(tax)}।`,
    };
  } else {
    taxExplanation = {
      en: `GST at ${rate}% on motor insurance: ${inr(tax)} on a premium of ${inr(net)}.`,
      hi: `मोटर बीमा पर ${rate}% GST: ${inr(net)} के प्रीमियम पर ${inr(tax)}।`,
    };
  }
  lines.push(line('tax', { en: `GST (${rate}%)`, hi: `GST (${rate}%)` }, lastTax, tax, taxExplanation));

  const motor = 'ncbPercent' in core ? core : null;
  return {
    lines,
    netPaise: net,
    annualNetPaise: annualNet,
    taxPaise: tax,
    totalPaise: net + tax,
    lastNetPaise: lastNet,
    lastTotalPaise: lastNet + lastTax,
    instalments: freq.perYear * o.tenureYears,
    addOnPricesPaise: core.prices,
    ncbPercent: motor?.ncbPercent,
    idvPaise: motor?.idvPaise,
    sumInsuredPaise: 'sumInsuredPaise' in core ? core.sumInsuredPaise : (motor?.idvPaise ?? 0),
  };
}

// ------------------------------------------------------------------ alternatives

function alternatives(input: QuoteInput & QuoteExtras, o: Resolved, current: Calc): QuoteOutput['alternatives'] {
  const result: QuoteOutput['alternatives'] = [];
  const health = input.line === 'health';

  // 1. Higher deductible: the next tier above the current choice, only if it lowers the price.
  const tiers = health ? HEALTH_DEDUCTIBLE_DISCOUNTS.map((t) => t.deductiblePaise) : MOTOR_VOLUNTARY_DEDUCTIBLES.map((t) => t.deductiblePaise);
  const next = tiers.find((d) => d > o.deductiblePaise);
  if (next !== undefined) {
    const alt = calculate(input, { ...o, deductiblePaise: next });
    if (alt.totalPaise < current.totalPaise) {
      const save = current.totalPaise - alt.totalPaise;
      result.push({
        kind: 'higher_deductible',
        label: { en: `Choose a ${inr(next)} deductible`, hi: `${inr(next)} का डिडक्टिबल चुनें` },
        totalPaise: alt.totalPaise,
        detail: health
          ? {
            en: `You pay the first ${inr(next)} of claims in each policy year. Total falls to ${inr(alt.totalPaise)}, ${inr(save)} less.`,
            hi: `हर पॉलिसी वर्ष में क्लेम के पहले ${inr(next)} आप खुद देंगे। कुल राशि घटकर ${inr(alt.totalPaise)}, यानी ${inr(save)} कम।`,
          }
          : {
            en: `You pay the first ${inr(next)} of each own-damage claim. Total falls to ${inr(alt.totalPaise)}, ${inr(save)} less.`,
            hi: `हर ओन-डैमेज क्लेम के पहले ${inr(next)} आप खुद देंगे। कुल राशि घटकर ${inr(alt.totalPaise)}, यानी ${inr(save)} कम।`,
          },
      });
    }
  }

  // 2. Quarterly instalments (~3% charge), when the customer is paying in one go.
  if (o.frequency === 'annual') {
    const alt = calculate(input, { ...o, frequency: 'quarterly' });
    const instalment = Math.round(alt.totalPaise / alt.instalments);
    const extra = alt.totalPaise - current.totalPaise;
    const loading = FREQUENCY_TERMS.quarterly.loadingPercent;
    result.push({
      kind: 'instalments',
      label: { en: 'Pay quarterly', hi: 'तिमाही किस्तों में भुगतान करें' },
      totalPaise: alt.totalPaise,
      detail: {
        en: `${alt.instalments} instalments of ${inr(instalment)}; ${inr(extra)} more in total than paying at once (${loading}% instalment charge).`,
        hi: `${inr(instalment)} की ${alt.instalments} किस्तें; एक साथ भुगतान की तुलना में कुल ${inr(extra)} ज़्यादा (${loading}% किस्त शुल्क)।`,
      },
    });
  }

  // 3. Drop the most expensive add-on the customer has chosen.
  const priced = Object.entries(current.addOnPricesPaise).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (priced.length) {
    const [code] = priced[0];
    const alt = calculate(input, { ...o, addOns: o.addOns.filter((c) => c !== code) });
    const label = catalogueEntry(input, code)?.label ?? addOnName(code);
    const save = current.totalPaise - alt.totalPaise;
    result.push({
      kind: 'drop_addon',
      label: { en: `Remove ${label.en}`, hi: `${label.hi} हटाएँ` },
      totalPaise: alt.totalPaise,
      detail: {
        en: `Total falls to ${inr(alt.totalPaise)}, ${inr(save)} less. You lose this cover from this renewal.`,
        hi: `कुल राशि घटकर ${inr(alt.totalPaise)}, यानी ${inr(save)} कम। इस रिन्यूअल से यह कवर नहीं रहेगा।`,
      },
    });
  }

  // 4. Motor after an own-damage claim that reset the bonus: offer NCB protection for next year.
  if (!health && input.ownDamageClaimInTerm && !('ncb_protect' in input.lastYear.addOns) && !o.addOns.includes('ncb_protect')) {
    const alt = calculate(input, { ...o, addOns: [...o.addOns, 'ncb_protect'] });
    const extra = alt.totalPaise - current.totalPaise;
    result.push({
      kind: 'bonus_protect',
      label: { en: 'Add NCB protection', hi: 'NCB प्रोटेक्शन जोड़ें' },
      totalPaise: alt.totalPaise,
      detail: {
        en: `Your bonus reset after this year's claim. For ${inr(extra)} more (total ${inr(alt.totalPaise)}), one claim next year will not reset the bonus you build up again.`,
        hi: `इस साल के क्लेम के बाद आपका बोनस शून्य हो गया। ${inr(extra)} ज़्यादा देकर (कुल ${inr(alt.totalPaise)}) अगले साल एक क्लेम होने पर भी दोबारा बना बोनस नहीं घटेगा।`,
      },
    });
  }
  return result;
}

// ------------------------------------------------------------------ entry point

export function buildQuote(input: QuoteInput & QuoteExtras): QuoteOutput {
  const o = resolveOptions(input);
  const calc = calculate(input, o);
  const L = input.lastYear;

  // Senior cap (§12.1): compare like for like — same cover as last year, annual, before tax — so a customer's own
  // choices (higher sum insured, new add-ons, instalments) and the GST change are not counted as a price increase.
  const sameCover = calculate(input, {
    sumInsuredPaise: input.line === 'health' ? L.sumInsuredPaise : null,
    deductiblePaise: L.deductiblePaise,
    addOns: Object.keys(L.addOns),
    tenureYears: 1,
    frequency: 'annual',
  });
  const likeForLikeIncrease = sameCover.lastNetPaise > 0
    ? round1(((sameCover.annualNetPaise - sameCover.lastNetPaise) / sameCover.lastNetPaise) * 100)
    : 0;
  const seniorApplies = input.line === 'health' && (input.memberAges?.thisYear ?? []).some((a) => a >= SENIOR_AGE);
  const seniorBreached = seniorApplies && likeForLikeIncrease > input.seniorCapPercent;

  const referralReasons: string[] = [];
  if (seniorBreached) referralReasons.push(`Senior citizen increase above ${pct(input.seniorCapPercent)}% needs review before it can be offered`);
  if (input.line === 'health' && L.sumInsuredPaise > 0) {
    const siIncrease = ((calc.sumInsuredPaise - L.sumInsuredPaise) / L.sumInsuredPaise) * 100;
    if (siIncrease > SUM_INSURED_REFERRAL_PERCENT) {
      referralReasons.push(`Sum insured increase above ${SUM_INSURED_REFERRAL_PERCENT}% needs underwriting review (${pct(siIncrease)}% requested)`);
    }
  }
  if (input.claimsInTerm >= CLAIMS_REFERRAL_COUNT) {
    referralReasons.push(input.line === 'health'
      ? `${input.claimsInTerm} claims this term: refer to an underwriter (renewal cannot be declined because of claims)`
      : `${input.claimsInTerm} claims this term: refer to an underwriter`);
  }

  const annualTotal = calc.totalPaise / o.tenureYears;
  const changePercent = calc.lastTotalPaise > 0 ? round1(((annualTotal - calc.lastTotalPaise) / calc.lastTotalPaise) * 100) : 0;

  const output: QuoteOutput = {
    lines: calc.lines,
    premiumPaise: calc.netPaise,
    taxPaise: calc.taxPaise,
    totalPaise: calc.totalPaise,
    lastYearTotalPaise: calc.lastTotalPaise,
    changePercent,
    seniorCap: { applies: seniorApplies, increasePercent: likeForLikeIncrease, capPercent: input.seniorCapPercent, breached: seniorBreached },
    referralRequired: referralReasons.length > 0,
    referralReasons,
    alternatives: alternatives(input, o, calc),
  };
  if (input.line === 'motor') {
    output.ncbPercent = calc.ncbPercent;
    output.idvPaise = calc.idvPaise;
  }
  if (calc.instalments > 1) output.instalmentPaise = Math.round(calc.totalPaise / calc.instalments);
  return output;
}
