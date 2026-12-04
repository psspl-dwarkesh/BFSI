// Renewal propensity scoring (requirements §7.1, REN-01).
// A documented logistic model over service and payment behaviour. Protected personal attributes
// (age, gender, religion, caste, location, health status) are not inputs and must never be added.
// Pure and deterministic: the same input always gives the same score and reasons.

import type { Bilingual, PropensityInput, PropensityOutput } from './types.ts';
import { formatINR } from '../core/money.ts';

export const PROPENSITY_MODEL_REF = 'model:renewal-propensity@3.1';
export const PROPENSITY_FALLBACK_REF = 'rule:propensity-fallback@1';

/** Lower bounds of each band on the 0..1 probability of renewing. Anything below at_risk is very_high_risk. */
export const PROPENSITY_BAND_THRESHOLDS = { likely: 0.75, uncertain: 0.55, at_risk: 0.35 } as const;

export function propensityBand(propensity: number): PropensityOutput['band'] {
  if (propensity >= PROPENSITY_BAND_THRESHOLDS.likely) return 'likely';
  if (propensity >= PROPENSITY_BAND_THRESHOLDS.uncertain) return 'uncertain';
  if (propensity >= PROPENSITY_BAND_THRESHOLDS.at_risk) return 'at_risk';
  return 'very_high_risk';
}

/**
 * Logistic model coefficients (log-odds units). logit = intercept + Σ contribution; p = 1 / (1 + e^-logit).
 * Several features are centred on a typical customer so that a contribution's sign says whether the
 * feature pushes this customer towards renewing (+) or lapsing (−). Caps stop one extreme value dominating.
 * The intercept is calibrated so a typical customer (3 years' tenure, 2 renewals, +8% premium, digitally
 * active, no mandate, no claims or complaints) scores about 0.78.
 */
export const PROPENSITY_COEFFICIENTS = {
  intercept: 1.2,
  /** Per year of tenure, centred on 2 years, capped at 10. Long-standing customers renew more. */
  tenurePerYear: 0.08,
  tenureCentre: 2,
  tenureCap: 10,
  /** Per past renewal, centred on 1, capped at 8. */
  pastRenewalEach: 0.1,
  pastRenewalCentre: 1,
  pastRenewalCap: 8,
  /** Per percentage point of premium increase (capped at 60 points). Price shock is the main lapse driver. */
  premiumIncreasePerPoint: -0.035,
  premiumIncreaseCap: 60,
  /** Per percentage point of premium decrease (capped at 30 points). */
  premiumDecreasePerPoint: 0.015,
  premiumDecreaseCap: 30,
  /** Per doubling of premium above ₹20,000 (log2 scale), clamped to [-0.6, +0.3]. Larger bills lapse more. */
  premiumSizePerDoubling: -0.15,
  premiumSizeReferencePaise: 2_000_000,
  premiumSizeMin: -0.6,
  premiumSizeMax: 0.3,
  /** Per failed payment in 12 months (capped at 5). */
  paymentFailureEach: -0.35,
  paymentFailureCap: 5,
  /** Per past late renewal (capped at 5). */
  lateRenewalEach: -0.25,
  lateRenewalCap: 5,
  /** Per claim in the term (capped at 3): customers who have seen the policy pay renew slightly more. */
  claimEach: 0.1,
  claimCap: 3,
  /** Claim experience in the term. */
  claimExperience: { none: 0, good: 0.45, slow: -0.45, reduced: -0.9, rejected: -1.3, open: -1.1 },
  /** Per service contact in 30 days beyond the first (capped at 10). */
  serviceContactEach: -0.12,
  serviceContactCap: 10,
  /** Per open complaint (capped at 3). */
  openComplaintEach: -0.8,
  openComplaintCap: 3,
  /** Per complaint in the last 12 months (capped at 5). */
  complaint12mEach: -0.3,
  complaint12mCap: 5,
  /** Response rate to past reminders, centred on 0.5. */
  reminderResponseSlope: 1.2,
  reminderResponseCentre: 0.5,
  /** Effect-coded booleans: [value when true, value when false]. */
  digitalActive: [0.25, -0.25],
  hasAgent: [0.3, 0],
  hasMandate: [0.7, -0.2],
  /** Per other policy held with the insurer (capped at 4). */
  otherPolicyEach: 0.2,
  otherPolicyCap: 4,
} as const;

/** Rule-based fallback for products with no renewal history (§7.1 fallback). Probability points from a 0.70 start. */
export const PROPENSITY_FALLBACK_RULES = {
  start: 0.7,
  premiumIncreaseOver25: -0.2,
  premiumIncreaseOver15: -0.12,
  premiumIncreaseOver5: -0.05,
  premiumDecrease: 0.03,
  paymentFailureEach: -0.08,
  paymentFailureMax: -0.16,
  lateRenewalEach: -0.05,
  lateRenewalMax: -0.1,
  claimExperience: { none: 0, good: 0.05, slow: -0.1, reduced: -0.18, rejected: -0.25, open: -0.2 },
  openComplaint: -0.2,
  complaint12m: -0.05,
  serviceContacts3Plus: -0.08,
  lowReminderResponse: -0.05,
  highReminderResponse: 0.03,
  mandate: 0.15,
  agent: 0.05,
  digitalActive: 0.03,
  digitalInactive: -0.03,
  otherPolicies: 0.05,
  tenure3Plus: 0.05,
  noPastRenewals: -0.05,
  min: 0.02,
  max: 0.98,
} as const;

type FeatureKey =
  | 'tenure' | 'pastRenewals' | 'premiumChange' | 'premiumSize' | 'paymentFailures' | 'lateRenewals' | 'claimsInTerm'
  | 'claimExperience' | 'serviceContacts' | 'openComplaints' | 'complaints12m' | 'reminderResponse' | 'digitalActive'
  | 'hasAgent' | 'otherPolicies' | 'hasMandate';

type Contribution = { key: FeatureKey; value: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const count = (value: number, cap: number) => clamp(Math.floor(value), 0, cap);

function fmtPct(value: number): string {
  const r = Math.round(Math.abs(value) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** Plain bilingual wording for each feature, derived from the customer's facts (not from the sign). */
function reasonFor(key: FeatureKey, i: PropensityInput): Bilingual {
  switch (key) {
    case 'tenure': {
      const years = Math.floor(i.tenureYears);
      if (years < 1) return { en: 'New customer, with us for less than a year', hi: 'नए ग्राहक, हमारे साथ एक साल से कम समय से' };
      return { en: `Customer for ${years} ${plural(years, 'year', 'years')}`, hi: `${years} साल से हमारे ग्राहक` };
    }
    case 'pastRenewals': {
      const n = Math.floor(i.pastRenewals);
      if (n <= 0) return { en: 'Has not renewed with us before', hi: 'पहले कभी हमारे साथ रिन्यू नहीं किया' };
      return { en: `Renewed ${n} ${plural(n, 'time', 'times')} before`, hi: `पहले ${n} बार रिन्यू कर चुके हैं` };
    }
    case 'premiumChange': {
      const p = fmtPct(i.premiumChangePercent);
      if (i.premiumChangePercent > 0) return { en: `Premium rises ${p}% this year`, hi: `प्रीमियम इस साल ${p}% बढ़ रहा है` };
      if (i.premiumChangePercent < 0) return { en: `Premium falls ${p}% this year`, hi: `प्रीमियम इस साल ${p}% घट रहा है` };
      return { en: 'Premium is unchanged this year', hi: 'इस साल प्रीमियम में कोई बदलाव नहीं' };
    }
    case 'premiumSize': {
      const amount = formatINR(i.premiumPaise);
      if (i.premiumPaise > PROPENSITY_COEFFICIENTS.premiumSizeReferencePaise) {
        return { en: `Large premium of ${amount} to pay`, hi: `${amount} का बड़ा प्रीमियम भरना है` };
      }
      return { en: `Affordable premium of ${amount}`, hi: `${amount} का किफ़ायती प्रीमियम` };
    }
    case 'paymentFailures': {
      const n = Math.floor(i.paymentFailures12m);
      if (n <= 0) return { en: 'No failed payments in the last 12 months', hi: 'पिछले 12 महीनों में कोई भुगतान असफल नहीं हुआ' };
      return n === 1
        ? { en: '1 failed payment in the last 12 months', hi: 'पिछले 12 महीनों में 1 भुगतान असफल रहा' }
        : { en: `${n} failed payments in the last 12 months`, hi: `पिछले 12 महीनों में ${n} भुगतान असफल रहे` };
    }
    case 'lateRenewals': {
      const n = Math.floor(i.lateRenewals);
      if (n <= 0) return { en: 'No late renewals on record', hi: 'कभी देर से रिन्यू नहीं किया' };
      return { en: `Renewed late ${n} ${plural(n, 'time', 'times')} before`, hi: `पहले ${n} बार देर से रिन्यू किया` };
    }
    case 'claimsInTerm': {
      const n = Math.floor(i.claimsInTerm);
      if (n <= 0) {
        return {
          en: 'No claims this term, so the value of the policy may not be felt yet',
          hi: 'इस अवधि में कोई क्लेम नहीं, इसलिए पॉलिसी का फ़ायदा शायद अभी महसूस नहीं हुआ',
        };
      }
      return n === 1
        ? { en: 'Made 1 claim this term and has seen the policy pay', hi: 'इस अवधि में 1 क्लेम किया और पॉलिसी का फ़ायदा देखा' }
        : { en: `Made ${n} claims this term and has seen the policy pay`, hi: `इस अवधि में ${n} क्लेम किए और पॉलिसी का फ़ायदा देखा` };
    }
    case 'claimExperience':
      switch (i.claimExperience) {
        case 'open': return { en: 'A claim is still open', hi: 'एक क्लेम अभी भी खुला है' };
        case 'rejected': return { en: 'A claim was rejected this term', hi: 'इस अवधि में एक क्लेम अस्वीकार हुआ' };
        case 'reduced': return { en: 'A claim was paid well below the amount claimed', hi: 'एक क्लेम माँगी गई रकम से काफ़ी कम पर निपटाया गया' };
        case 'slow': return { en: 'A claim was paid late or after several queries', hi: 'एक क्लेम देर से या कई सवालों के बाद चुकाया गया' };
        case 'good': return { en: 'A claim was paid quickly and smoothly', hi: 'एक क्लेम जल्दी और आसानी से चुकाया गया' };
        default: return { en: 'No claim experience this term', hi: 'इस अवधि में क्लेम का कोई अनुभव नहीं' };
      }
    case 'serviceContacts': {
      const n = Math.floor(i.serviceContacts30d);
      if (n < 2) return { en: 'No repeated service contacts in the last 30 days', hi: 'पिछले 30 दिनों में सेवा के लिए बार-बार संपर्क नहीं किया' };
      return { en: `Contacted us ${n} times in the last 30 days`, hi: `पिछले 30 दिनों में ${n} बार हमसे संपर्क किया` };
    }
    case 'openComplaints': {
      const n = Math.floor(i.openComplaints);
      if (n <= 0) return { en: 'No open complaints', hi: 'कोई शिकायत खुली नहीं है' };
      return n === 1
        ? { en: '1 complaint is still open', hi: '1 शिकायत अभी भी खुली है' }
        : { en: `${n} complaints are still open`, hi: `${n} शिकायतें अभी भी खुली हैं` };
    }
    case 'complaints12m': {
      const n = Math.floor(i.complaints12m);
      if (n <= 0) return { en: 'No complaints in the last 12 months', hi: 'पिछले 12 महीनों में कोई शिकायत नहीं' };
      return n === 1
        ? { en: 'Raised 1 complaint in the last 12 months', hi: 'पिछले 12 महीनों में 1 शिकायत दर्ज की' }
        : { en: `Raised ${n} complaints in the last 12 months`, hi: `पिछले 12 महीनों में ${n} शिकायतें दर्ज कीं` };
    }
    case 'reminderResponse': {
      const p = fmtPct(clamp(i.reminderResponseRate, 0, 1) * 100);
      if (i.reminderResponseRate >= 0.5) return { en: `Responds to most reminders (${p}%)`, hi: `ज़्यादातर रिमाइंडर का जवाब देते हैं (${p}%)` };
      return { en: `Rarely responds to reminders (${p}%)`, hi: `रिमाइंडर का जवाब कम ही देते हैं (${p}%)` };
    }
    case 'digitalActive':
      return i.digitalActive
        ? { en: 'Active on the app or website', hi: 'ऐप या वेबसाइट पर सक्रिय हैं' }
        : { en: 'Not active on the app or website', hi: 'ऐप या वेबसाइट पर सक्रिय नहीं हैं' };
    case 'hasAgent':
      return i.hasAgent
        ? { en: 'Has an active agent relationship', hi: 'एजेंट से नियमित संपर्क है' }
        : { en: 'No agent relationship', hi: 'कोई एजेंट जुड़ा नहीं है' };
    case 'otherPolicies': {
      const n = Math.floor(i.otherPolicies);
      if (n <= 0) return { en: 'No other policies with us', hi: 'हमारे साथ कोई और पॉलिसी नहीं' };
      return { en: `Holds ${n} other ${plural(n, 'policy', 'policies')} with us`, hi: `हमारे साथ ${n} और पॉलिसी भी हैं` };
    }
    case 'hasMandate':
      return i.hasMandate
        ? { en: 'Auto-pay mandate is set up', hi: 'ऑटो-पे मैंडेट चालू है' }
        : { en: 'No auto-pay mandate', hi: 'ऑटो-पे मैंडेट नहीं है' };
  }
}

function modelContributions(i: PropensityInput): Contribution[] {
  const C = PROPENSITY_COEFFICIENTS;
  const premiumChange = i.premiumChangePercent > 0
    ? C.premiumIncreasePerPoint * Math.min(i.premiumChangePercent, C.premiumIncreaseCap)
    : C.premiumDecreasePerPoint * Math.min(-i.premiumChangePercent, C.premiumDecreaseCap);
  const premiumSize = i.premiumPaise > 0
    ? clamp(C.premiumSizePerDoubling * Math.log2(i.premiumPaise / C.premiumSizeReferencePaise), C.premiumSizeMin, C.premiumSizeMax)
    : 0;
  return [
    { key: 'tenure', value: C.tenurePerYear * (clamp(i.tenureYears, 0, C.tenureCap) - C.tenureCentre) },
    { key: 'pastRenewals', value: C.pastRenewalEach * (count(i.pastRenewals, C.pastRenewalCap) - C.pastRenewalCentre) },
    { key: 'premiumChange', value: premiumChange },
    { key: 'premiumSize', value: premiumSize },
    { key: 'paymentFailures', value: C.paymentFailureEach * count(i.paymentFailures12m, C.paymentFailureCap) },
    { key: 'lateRenewals', value: C.lateRenewalEach * count(i.lateRenewals, C.lateRenewalCap) },
    { key: 'claimsInTerm', value: C.claimEach * count(i.claimsInTerm, C.claimCap) },
    { key: 'claimExperience', value: C.claimExperience[i.claimExperience] },
    { key: 'serviceContacts', value: C.serviceContactEach * Math.max(0, count(i.serviceContacts30d, C.serviceContactCap) - 1) },
    { key: 'openComplaints', value: C.openComplaintEach * count(i.openComplaints, C.openComplaintCap) },
    { key: 'complaints12m', value: C.complaint12mEach * count(i.complaints12m, C.complaint12mCap) },
    { key: 'reminderResponse', value: C.reminderResponseSlope * (clamp(i.reminderResponseRate, 0, 1) - C.reminderResponseCentre) },
    { key: 'digitalActive', value: i.digitalActive ? C.digitalActive[0] : C.digitalActive[1] },
    { key: 'hasAgent', value: i.hasAgent ? C.hasAgent[0] : C.hasAgent[1] },
    { key: 'otherPolicies', value: C.otherPolicyEach * count(i.otherPolicies, C.otherPolicyCap) },
    { key: 'hasMandate', value: i.hasMandate ? C.hasMandate[0] : C.hasMandate[1] },
  ];
}

function fallbackContributions(i: PropensityInput): Contribution[] {
  const R = PROPENSITY_FALLBACK_RULES;
  const change = i.premiumChangePercent;
  const premiumChange = change > 25 ? R.premiumIncreaseOver25
    : change > 15 ? R.premiumIncreaseOver15
      : change > 5 ? R.premiumIncreaseOver5
        : change < 0 ? R.premiumDecrease : 0;
  return [
    { key: 'premiumChange', value: premiumChange },
    { key: 'paymentFailures', value: Math.max(R.paymentFailureMax, R.paymentFailureEach * Math.max(0, Math.floor(i.paymentFailures12m))) },
    { key: 'lateRenewals', value: Math.max(R.lateRenewalMax, R.lateRenewalEach * Math.max(0, Math.floor(i.lateRenewals))) },
    { key: 'claimExperience', value: R.claimExperience[i.claimExperience] },
    { key: 'openComplaints', value: i.openComplaints > 0 ? R.openComplaint : 0 },
    { key: 'complaints12m', value: i.complaints12m > 0 ? R.complaint12m : 0 },
    { key: 'serviceContacts', value: i.serviceContacts30d >= 3 ? R.serviceContacts3Plus : 0 },
    { key: 'reminderResponse', value: i.reminderResponseRate < 0.3 ? R.lowReminderResponse : i.reminderResponseRate >= 0.6 ? R.highReminderResponse : 0 },
    { key: 'hasMandate', value: i.hasMandate ? R.mandate : 0 },
    { key: 'hasAgent', value: i.hasAgent ? R.agent : 0 },
    { key: 'digitalActive', value: i.digitalActive ? R.digitalActive : R.digitalInactive },
    { key: 'otherPolicies', value: i.otherPolicies > 0 ? R.otherPolicies : 0 },
    { key: 'tenure', value: i.tenureYears >= 3 ? R.tenure3Plus : 0 },
    { key: 'pastRenewals', value: i.pastRenewals <= 0 ? R.noPastRenewals : 0 },
  ];
}

/**
 * The three reasons shown to staff and customers: the largest negative contributions (or the largest positive
 * ones when the customer is likely to renew), topped up by the next strongest factors if fewer than three exist.
 */
function topReasons(contributions: Contribution[], band: PropensityOutput['band'], input: PropensityInput): Bilingual[] {
  const wantPositive = band === 'likely';
  const primary = contributions
    .filter((c) => (wantPositive ? c.value > 0 : c.value < 0))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const rest = contributions
    .filter((c) => !primary.includes(c))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return [...primary, ...rest].slice(0, 3).map((c) => reasonFor(c.key, input));
}

export function scorePropensity(input: PropensityInput): PropensityOutput {
  if (!input.productHasHistory) {
    const contributions = fallbackContributions(input);
    const raw = PROPENSITY_FALLBACK_RULES.start + contributions.reduce((sum, c) => sum + c.value, 0);
    const propensity = Math.round(clamp(raw, PROPENSITY_FALLBACK_RULES.min, PROPENSITY_FALLBACK_RULES.max) * 1000) / 1000;
    const band = propensityBand(propensity);
    return { propensity, band, topReasons: topReasons(contributions, band, input), modelRef: PROPENSITY_FALLBACK_REF };
  }
  const contributions = modelContributions(input);
  const logit = PROPENSITY_COEFFICIENTS.intercept + contributions.reduce((sum, c) => sum + c.value, 0);
  const propensity = Math.round((1 / (1 + Math.exp(-logit))) * 1000) / 1000;
  const band = propensityBand(propensity);
  return { propensity, band, topReasons: topReasons(contributions, band, input), modelRef: PROPENSITY_MODEL_REF };
}
