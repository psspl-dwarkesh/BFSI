// Default product rules for the fictional demo insurer (requirements §6.4, §6.8, §6.9; GAP-ANALYSIS §3).
// Every figure is a prototype assumption to re-verify against the filed policy wording and the IRDAI circulars.
// Money is integer paise. Keywords are lower-case and matched on word boundaries (see keywordIn).

import type { Line } from '../core/types.ts';
import type { Bilingual, HealthProductRules, MotorProductRules, ProductRules } from './types.ts';

const rupees = (value: number): number => value * 100;

export const DEFAULT_HEALTH_RULES: HealthProductRules = {
  kind: 'health',
  initialWaitingDays: 30,
  specificDiseaseWaitingMonths: 24,
  specificDiseases: [
    'cataract', 'hernia', 'hydrocele', 'hysterectomy', 'fibroid', 'knee replacement', 'hip replacement', 'joint replacement',
    'kidney stone', 'renal calculus', 'gallstone', 'cholelithiasis', 'sinusitis', 'deviated nasal septum', 'tonsillitis',
    'piles', 'haemorrhoids', 'fissure', 'fistula', 'varicose veins', 'benign prostatic hyperplasia',
  ],
  pedWaitingMonths: 36,
  moratoriumMonths: 60,
  roomRentPercentPerDay: 1,
  icuPercentPerDay: 2,
  seniorCopayPercent: 20,
  seniorCopayAge: 61,
  subLimits: {
    cataract: rupees(40_000),           // per eye
    'knee replacement': rupees(2_00_000), // per knee
  },
  exclusions: [
    'cosmetic', 'obesity', 'infertility', 'self-inflicted', 'attempted suicide', 'adventure sport', 'war',
    'alcoholism', 'substance abuse', 'nuclear',
  ],
  graceDaysAnnual: 30,
  graceDaysMonthly: 15,
  nonPayableKeywords: [
    'toiletries', 'toothpaste', 'toothbrush', 'admission kit', 'registration', 'attendant', 'comb', 'slippers', 'cosmetics',
    'baby food', 'courier', 'telephone', 'tv charges', 'laundry', 'visitor pass',
  ],
  preHospitalisationDays: 60,
  postHospitalisationDays: 90,
  packages: {
    'PKG-APPX': { name: 'Laparoscopic appendicectomy', ratePaise: rupees(85_000), normalStayDays: 2 },
    'PKG-CATR': { name: 'Cataract phacoemulsification with foldable lens', ratePaise: rupees(38_000), normalStayDays: 0 },
    'PKG-DENG': { name: 'Dengue fever medical management', ratePaise: rupees(45_000), normalStayDays: 4 },
    'PKG-CHOL': { name: 'Laparoscopic cholecystectomy', ratePaise: rupees(1_10_000), normalStayDays: 2 },
    'PKG-ANGP': { name: 'Coronary angioplasty with single stent', ratePaise: rupees(2_40_000), normalStayDays: 3 },
    'PKG-NDEL': { name: 'Normal delivery', ratePaise: rupees(45_000), normalStayDays: 2 },
    'PKG-FRAC': { name: 'Fracture fixation (ORIF)', ratePaise: rupees(1_30_000), normalStayDays: 3 },
    'PKG-DAYC': { name: 'Day-care chemotherapy cycle', ratePaise: rupees(32_000), normalStayDays: 0 },
  },
  losNorms: {
    dengue: 4,
    malaria: 4,
    typhoid: 5,
    appendicitis: 3,
    pneumonia: 5,
    cholecystitis: 3,
    gastroenteritis: 3,
    fracture: 4,
    'myocardial infarction': 5,
    'urinary tract infection': 3,
    'normal delivery': 2,
    'caesarean section': 4,
    cataract: 1,
  },
};

export const DEFAULT_MOTOR_RULES: MotorProductRules = {
  kind: 'motor',
  compulsoryDeductiblePaise: { upTo1500cc: rupees(1_000), above1500cc: rupees(2_000) },
  totalLossPercentOfIdv: 75,
  coveredPerils: [
    'accident', 'collision', 'fire', 'explosion', 'self ignition', 'lightning', 'theft', 'burglary', 'housebreaking',
    'riot', 'strike', 'malicious act', 'terrorism', 'flood', 'inundation', 'cyclone', 'storm', 'hailstorm', 'earthquake',
    'landslide', 'rockslide', 'transit',
  ],
  exclusions: [
    'drunk_driving', 'no_licence', 'commercial_use', 'wear_and_tear', 'mechanical_breakdown', 'electrical_breakdown',
    'consequential_loss', 'racing', 'war', 'nuclear',
  ],
  graceDays: 0,
  ncbRetentionDays: 90,
  surveyThresholdPaise: rupees(50_000),
};

/** Labels for add-on codes used by the claims engines (pricing lives with the renewal quote catalogue). */
export const ADD_ON_LABELS: Record<string, { lines: Line[]; label: Bilingual; effect: Bilingual; effectFor?: Partial<Record<Line, Bilingual>> }> = {
  zero_depreciation: {
    lines: ['motor'],
    label: { en: 'Zero Depreciation', hi: 'ज़ीरो डेप्रिसिएशन' },
    effect: { en: 'No deduction for wear on replaced parts.', hi: 'बदले गए पुर्ज़ों पर घिसाई की कोई कटौती नहीं होती।' },
  },
  consumables: {
    lines: ['motor', 'health'],
    label: { en: 'Consumables cover', hi: 'कंज़्यूमेबल्स कवर' },
    effect: {
      en: 'Consumable items that a claim usually leaves out are paid.',
      hi: 'क्लेम में आम तौर पर छूट जाने वाली खपत की चीज़ों का भुगतान होता है।',
    },
    // A hospital stay and a car repair use up different things, so each line says its own.
    effectFor: {
      health: {
        en: 'Consumable items used in hospital, such as gloves, syringes and PPE kits, are paid.',
        hi: 'अस्पताल में इस्तेमाल होने वाली खपत की चीज़ों, जैसे दस्ताने, सिरिंज और PPE किट, का भुगतान होता है।',
      },
      motor: {
        en: 'Consumable items used in a repair, such as nuts, bolts, oils and coolant, are paid.',
        hi: 'मरम्मत में लगने वाली खपत की चीज़ों, जैसे नट-बोल्ट, तेल और कूलेंट, का भुगतान होता है।',
      },
    },
  },
  engine_protect: {
    lines: ['motor'],
    label: { en: 'Engine Protect', hi: 'इंजन प्रोटेक्ट' },
    effect: {
      en: 'Engine damage from water entry or oil leakage is covered.',
      hi: 'पानी घुसने या तेल रिसने से इंजन को हुआ नुकसान कवर होता है।',
    },
  },
  return_to_invoice: {
    lines: ['motor'],
    label: { en: 'Return to Invoice', hi: 'रिटर्न टू इनवॉइस' },
    effect: {
      en: 'On total loss or theft, the invoice price is paid instead of the insured declared value.',
      hi: 'पूरी तरह नुकसान या चोरी होने पर बीमित घोषित मूल्य की जगह खरीद बिल की कीमत मिलती है।',
    },
  },
  roadside_assistance: {
    lines: ['motor'],
    label: { en: 'Roadside Assistance', hi: 'रोडसाइड असिस्टेंस' },
    effect: { en: 'Towing, fuel delivery and on-spot help after a breakdown.', hi: 'गाड़ी खराब होने पर टोइंग, ईंधन और मौके पर मदद।' },
  },
  ncb_protect: {
    lines: ['motor'],
    label: { en: 'No Claim Bonus Protect', hi: 'नो क्लेम बोनस प्रोटेक्ट' },
    effect: { en: 'Your no-claim bonus is kept after one claim.', hi: 'एक क्लेम के बाद भी आपका नो-क्लेम बोनस बना रहता है।' },
  },
  key_replacement: {
    lines: ['motor'],
    label: { en: 'Key Replacement', hi: 'चाबी बदलवाना' },
    effect: { en: 'Lost or stolen keys and locks are replaced.', hi: 'खोई या चोरी हुई चाबी और ताले बदले जाते हैं।' },
  },
  tyre_protect: {
    lines: ['motor'],
    label: { en: 'Tyre Protect', hi: 'टायर प्रोटेक्ट' },
    effect: { en: 'Accidental tyre damage is paid without depreciation.', hi: 'दुर्घटना में टायर के नुकसान का भुगतान बिना मूल्यह्रास के होता है।' },
  },
  room_rent_waiver: {
    lines: ['health'],
    label: { en: 'Room Rent Waiver', hi: 'रूम रेंट वेवर' },
    effect: {
      en: 'No daily room-rent limit and no proportionate deduction.',
      hi: 'कमरे के किराए की कोई दैनिक सीमा नहीं और कोई अनुपातिक कटौती नहीं।',
    },
  },
};

const ADD_ON_ALIASES: Record<string, string> = { zero_dep: 'zero_depreciation', rsa: 'roadside_assistance', roadside: 'roadside_assistance' };

/** What an add-on does, in the words for the policy's line (consumables differ for a hospital stay and a car repair). */
export function addOnEffect(code: string, line: Line): Bilingual | null {
  const entry = ADD_ON_LABELS[code] ?? ADD_ON_LABELS[ADD_ON_ALIASES[code] ?? ''];
  return entry ? entry.effectFor?.[line] ?? entry.effect : null;
}

// ------------------------------------------------------------------ shared helpers for the claims engines

/** Lower-case, turn `_ - /` into spaces, drop punctuation, collapse whitespace. */
export function normaliseText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[_\-/]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s&]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when `keyword` appears in `text` as whole words (a trailing plural "s"/"es" is allowed). */
export function keywordIn(text: string | null | undefined, keyword: string): boolean {
  const haystack = normaliseText(text);
  const needle = normaliseText(keyword);
  if (!haystack || !needle) return false;
  return new RegExp(`(^|\\s)${escapeRegExp(needle)}(s|es)?(\\s|$)`).test(haystack);
}

/** The first keyword (in list order) found in the text, or null. */
export function firstKeyword(text: string | null | undefined, keywords: readonly string[]): string | null {
  for (const keyword of keywords) {
    if (keywordIn(text, keyword)) return keyword;
  }
  return null;
}

/** Registration numbers compare without spaces, dashes or case: "MH 12-AB 1234" === "mh12ab1234". */
export function normaliseRegNo(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const DAY_MS = 86_400_000;

function dayNumber(value: string): number {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** The calendar date part of an ISO date or date-time. */
export function isoDay(value: string): string {
  return value.slice(0, 10);
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). Times are ignored. */
export function calendarDaysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from));
}

/** Completed calendar months from `from` to `to`. */
export function fullMonthsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = to.slice(0, 10).split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
}

export function addCalendarDays(day: string, days: number): string {
  return new Date((dayNumber(day) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** Age in completed years on a given date. */
export function ageOn(dob: string, onDay: string): number {
  return Math.floor(fullMonthsBetween(dob, onDay) / 12);
}

/** Deterministic 32-bit FNV-1a hash, used for seeded sampling and jitter (never Math.random). */
export function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function compulsoryDeductibleFor(rules: MotorProductRules, cc: number): number {
  return cc > 1500 ? rules.compulsoryDeductiblePaise.above1500cc : rules.compulsoryDeductiblePaise.upTo1500cc;
}

/**
 * Effective co-pay for a member: the policy co-pay, or the senior co-pay when the member is at or above the senior age,
 * whichever is higher. The two are not added, so a senior policy that already carries 20% is not charged 40%.
 */
export function resolveCopayPercent(policyCopayPercent: number, rules: HealthProductRules, ageYears: number | null): number {
  const senior = ageYears !== null && ageYears >= rules.seniorCopayAge ? rules.seniorCopayPercent : 0;
  return Math.max(policyCopayPercent, senior);
}

const shapeOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/**
 * The full rule set for a product line: the stored product rules laid over the defaults above. Stored products may
 * carry only a few fields (the seed keeps grace and room-rent terms), and the engines need every field. A stored
 * value replaces a default only when it has the same shape, so a scalar never stands in for a per-band table.
 */
export function withDefaultRules(line: Line, stored: unknown): ProductRules {
  const base: Record<string, unknown> = line === 'health' ? { ...DEFAULT_HEALTH_RULES } : { ...DEFAULT_MOTOR_RULES };
  const defaults: Record<string, unknown> = line === 'health' ? DEFAULT_HEALTH_RULES : DEFAULT_MOTOR_RULES;
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const [key, value] of Object.entries(stored)) {
      if (!(key in defaults) || shapeOf(defaults[key]) === shapeOf(value)) base[key] = value;
    }
  }
  base.kind = defaults.kind;
  return base as unknown as ProductRules;
}
