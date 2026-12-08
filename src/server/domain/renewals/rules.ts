// Pure renewal rules shared by the renewal services (requirements §7, §8, §12.1, GAP-ANALYSIS §3). No I/O and no
// clock reads: every function takes the dates it needs, so the rules are unit-tested without a database
// (tests/renewals-domain.test.ts). Money is integer paise. Every figure is a prototype assumption to re-verify against
// the primary circulars before production (§24).

import type { Line } from '../../core/types.ts';
import type { OfferCatalogue } from '../../config.ts';
import type { Bilingual, NbaAction, PropensityOutput, QuoteInput, QuoteLine, QuoteOutput } from '../../engines/types.ts';
import {
  DEFAULT_ADDON_CATALOGUE, FREQUENCY_TERMS, GST_RATES, HEALTH_DEDUCTIBLE_DISCOUNTS, MOTOR_VOLUNTARY_DEDUCTIBLES, thirdPartyTariffPaise,
} from '../../engines/quote.ts';
import { ADD_ON_LABELS, ageOn, stableHash } from '../../engines/product-rules.ts';
import { formatINR } from '../../core/money.ts';

// ------------------------------------------------------------------ constants (§7, §12.1, §12.3, GAP-ANALYSIS §3)

/** The automation actor for renewal status changes; not shaped like a UUID, so the DB treats it as automation. */
export const RENEWAL_RULES_ID = 'rule:RENEWAL@2026.12';
/** RBI e-mandate framework: insurance premium debits up to ₹1,00,000 need no additional factor of authentication. */
export const MANDATE_AFA_LIMIT_PAISE = 1_00_000 * 100;
/** Pre-debit notice must reach the customer at least this long before a mandate debit. */
export const PRE_DEBIT_NOTICE_HOURS = 24;
/** A renewal mandate debit is planned this many days before the due date (10:00 IST). */
export const PRE_DEBIT_LEAD_DAYS = 3;
export const FREE_LOOK_DAYS = 30;
export const FREE_LOOK_REFUND_DAYS = 7;
/** Portability: the old insurer shares data within 72 hours; the new insurer decides within 5 days. */
export const PORT_OUT_DATA_HOURS = 72;
export const PORT_IN_DECISION_DAYS = 5;
/** Underwriter time limit on a renewal referral (§7.5 "with a time limit"). */
export const REFERRAL_SLA_HOURS = 48;
/** Win-back sequence and reinstatement window after lapse (§7.9). */
export const WIN_BACK_DAYS = 90;
/** The reminder at or inside this many days before expiry carries the statutory renewal notice. */
export const STATUTORY_NOTICE_OFFSET = 30;
/** Secure renewal links expire (§7.3). */
export const PAYMENT_LINK_HOURS = 72;
export const HEALTH_GST_EXEMPT_FROM = '2025-09-22';
/** Pre-exemption GST on individual health, used only to explain last year's premium. */
export const HEALTH_GST_BEFORE_EXEMPTION = 18;
export const DEFAULT_COMMISSION_PERCENT: Record<Line, number> = { health: 15, motor: 15 };
export const CUMULATIVE_BONUS_DEFAULTS = { stepPercent: 10, capPercent: 50 };
export const HEALTH_SUM_INSURED_LIMITS = { minPaise: 1_00_000 * 100, stepPaise: 50_000 * 100, maxMultiple: 5 };

export const ADDONS_BY_LINE: Record<Line, string[]> = {
  motor: ['zero_depreciation', 'engine_protect', 'consumables', 'ncb_protect', 'rsa'],
  health: ['room_rent_waiver', 'consumables'],
};

export const CONTACT_OUTCOMES = ['paid', 'promised', 'call_back', 'price_objection', 'service_issue', 'moved_to_competitor', 'not_reachable'] as const;
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number];
export const CONTACT_CHANNELS = ['call', 'whatsapp', 'sms', 'email', 'visit'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export type Channel = 'whatsapp' | 'sms' | 'email' | 'app' | 'voice';
export type Frequency = keyof typeof FREQUENCY_TERMS;
export type Tenure = 1 | 2 | 3;

const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;
const num = (v: unknown): number | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
};
const round1 = (v: number) => Math.round(v * 10) / 10;
const inr = (paise: number) => formatINR(Math.abs(paise));

// ------------------------------------------------------------------ dates (IST business calendar)

export function istDay(at: Date): string {
  return new Date(at.getTime() + IST_MS).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Same calendar date `years` later; 29 Feb rolls to 1 Mar. */
export function addYears(day: string, years: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}

export function daysFrom(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DAY_MS);
}

/** The instant of an IST wall-clock time on a calendar day. */
export function istInstant(day: string, hhmm = '00:00'): Date {
  return new Date(`${day}T${hhmm}:00+05:30`);
}

export function fmtDay(day: string, locale: 'en' | 'hi' = 'en'): string {
  return istInstant(day, '12:00').toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' });
}

export function fmtDateTime(at: Date): string {
  return at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

/** Monday 00:00 IST of the week containing `at` (contact caps run Monday to Sunday). */
export function weekStartIst(at: Date): Date {
  const istMs = at.getTime() + IST_MS;
  const midnight = istMs - (istMs % DAY_MS);
  const sinceMonday = (new Date(istMs).getUTCDay() + 6) % 7;
  return new Date(midnight - sinceMonday * DAY_MS - IST_MS);
}

/** Months start on the 1st, IST (offer budget period). */
export function monthStartIst(at: Date): Date {
  const day = istDay(at);
  return istInstant(`${day.slice(0, 8)}01`);
}

/** The renewed policy's period: the day after expiry for `tenureYears` years. */
export function nextPeriod(periodEnd: string, tenureYears: number): { start: string; end: string } {
  const start = addDays(periodEnd, 1);
  return { start, end: addDays(addYears(start, tenureYears), -1) };
}

export function ageOnDay(dob: string, day: string): number {
  return ageOn(dob, day);
}

// ------------------------------------------------------------------ measurement and product rules

/** Deterministic hold-out (§7.1 measurement): the same policy is always in or out of the control group. */
export function inControlGroup(policyId: string, percent: number): boolean {
  if (!(percent > 0)) return false;
  return stableHash(`control:${policyId}`) % 10_000 < Math.round(percent * 100);
}

/** Grace by product and premium mode (§12.1: 15 days monthly, 30 days otherwise for health; motor has none). */
export function graceDaysFor(line: Line, premiumMode: string, rules: Record<string, unknown>): number {
  if (line === 'motor') return Math.max(0, num(rules.graceDays) ?? 0);
  if (premiumMode === 'monthly') return Math.max(0, num(rules.graceDaysMonthly) ?? 15);
  return Math.max(0, num(rules.graceDaysAnnual) ?? 30);
}

/** GST rate that applied to last year's premium (individual health exempt from 22 Sep 2025). */
export function lastYearTaxRate(line: Line, isGroup: boolean, periodStart: string): number {
  if (line === 'motor') return GST_RATES.motor;
  if (isGroup) return GST_RATES.groupHealth;
  return periodStart >= HEALTH_GST_EXEMPT_FROM ? GST_RATES.individualHealth : HEALTH_GST_BEFORE_EXEMPTION;
}

/** GST on this renewal: 0% individual health, 18% group health and motor. */
export function renewalTaxRate(line: Line, isGroup: boolean): number {
  if (line === 'motor') return GST_RATES.motor;
  return isGroup ? GST_RATES.groupHealth : GST_RATES.individualHealth;
}

export function nextCumulativeBonus(currentPaise: number, sumInsuredPaise: number, claimFree: boolean, rules: Record<string, unknown> = {}): number {
  const step = num(rules.cumulativeBonusPercent) ?? CUMULATIVE_BONUS_DEFAULTS.stepPercent;
  const cap = num(rules.cumulativeBonusCapPercent) ?? CUMULATIVE_BONUS_DEFAULTS.capPercent;
  const stepPaise = Math.round((sumInsuredPaise * step) / 100);
  const maxPaise = Math.round((sumInsuredPaise * cap) / 100);
  return claimFree ? Math.min(maxPaise, currentPaise + stepPaise) : Math.max(0, currentPaise - stepPaise);
}

export function commissionPercent(line: Line, rules: Record<string, unknown>): number {
  return num(rules.renewalCommissionPercent) ?? DEFAULT_COMMISSION_PERCENT[line];
}

/**
 * Renewed policy number: the original number with the new period's start year (unique per policy and year). A hyphen,
 * not a slash, so the number works as one path segment in /c/policies/[policyNo].
 */
export function renewedPolicyNo(oldNo: string, newStart: string): string {
  return `${oldNo.replace(/[-/]R\d{4}$/, '')}-R${newStart.slice(0, 4)}`;
}

// ------------------------------------------------------------------ last year's premium

export type PremiumBreakdown = {
  basePaise: number;
  addOns: Record<string, number>;
  ncbPercent: number;
  loadingPercent: number;
  discountPaise: number;
  taxRatePercent: number;
  thirdPartyPaise?: number;
  idvPaise?: number;
};

export type PricingPolicy = {
  line: Line;
  isGroup: boolean;
  periodStart: string;
  premiumPaise: number;          // what was charged for the term, tax included
  premiumMode: string;
  sumInsuredPaise: number;
  deductiblePaise: number;
  addOns: string[];
  ncbPercent: number;
  risk: Record<string, unknown>; // motor: cc, idvPaise, thirdPartyPaise; any line: premium (PremiumBreakdown)
};

type Catalogue = Record<string, { ratePercent: number }>;

/**
 * Last year's premium waterfall for the quote engine. A policy issued by this system stores its breakdown in
 * `risk.premium`; older (seeded or migrated) policies are decomposed from the premium charged using the same
 * add-on, deductible and NCB tables the engine prices with, so the explainer starts from what the customer paid.
 */
export function deriveLastYear(p: PricingPolicy, catalogue: Catalogue = {}): { lastYear: QuoteInput['lastYear']; thirdPartyPaise?: number; source: 'stored' | 'derived' } {
  const idv = p.line === 'motor' ? (num(p.risk.idvPaise) ?? p.sumInsuredPaise) : undefined;
  const stored = (p.risk.premium ?? null) as Partial<PremiumBreakdown> | null;
  if (stored && typeof stored.basePaise === 'number') {
    return {
      source: 'stored',
      thirdPartyPaise: stored.thirdPartyPaise,
      lastYear: {
        basePremiumPaise: stored.basePaise,
        addOns: stored.addOns ?? {},
        ncbPercent: stored.ncbPercent ?? p.ncbPercent,
        loadingPercent: stored.loadingPercent ?? 0,
        discountPaise: stored.discountPaise ?? 0,
        sumInsuredPaise: p.sumInsuredPaise,
        deductiblePaise: p.deductiblePaise,
        taxRatePercent: stored.taxRatePercent ?? lastYearTaxRate(p.line, p.isGroup, p.periodStart),
        idvPaise: stored.idvPaise ?? idv,
      },
    };
  }
  const taxRate = lastYearTaxRate(p.line, p.isGroup, p.periodStart);
  const freqLoading = FREQUENCY_TERMS[(p.premiumMode in FREQUENCY_TERMS ? p.premiumMode : 'annual') as Frequency].loadingPercent;
  const net = Math.round(p.premiumPaise / (1 + taxRate / 100) / (1 + freqLoading / 100));
  const rate = (code: string) => (catalogue[code] ?? DEFAULT_ADDON_CATALOGUE[code])?.ratePercent ?? 0;
  const addOnRate = p.addOns.reduce((s, c) => s + rate(c), 0);
  if (p.line === 'health') {
    const tier = [...HEALTH_DEDUCTIBLE_DISCOUNTS].reverse().find((t) => p.deductiblePaise >= t.deductiblePaise) ?? HEALTH_DEDUCTIBLE_DISCOUNTS[0];
    const factor = Math.max(0.5, 1 + addOnRate / 100 - tier.percent / 100);
    const base = Math.round(net / factor);
    return {
      source: 'derived',
      lastYear: {
        basePremiumPaise: base,
        addOns: Object.fromEntries(p.addOns.map((c) => [c, Math.round((base * rate(c)) / 100)])),
        ncbPercent: 0, loadingPercent: 0, discountPaise: Math.round((base * tier.percent) / 100),
        sumInsuredPaise: p.sumInsuredPaise, deductiblePaise: p.deductiblePaise, taxRatePercent: taxRate,
      },
    };
  }
  const tp = num(p.risk.thirdPartyPaise) ?? thirdPartyTariffPaise(num(p.risk.cc));
  const tier = [...MOTOR_VOLUNTARY_DEDUCTIBLES].reverse().find((t) => p.deductiblePaise >= t.deductiblePaise) ?? MOTOR_VOLUNTARY_DEDUCTIBLES[0];
  const factor = Math.max(0.3, 1 - p.ncbPercent / 100 + addOnRate / 100 - tier.percent / 100);
  const od = Math.round(Math.max(0, net - tp) / factor);
  return {
    source: 'derived',
    thirdPartyPaise: num(p.risk.thirdPartyPaise),
    lastYear: {
      basePremiumPaise: od,
      addOns: Object.fromEntries(p.addOns.map((c) => [c, Math.round((od * rate(c)) / 100)])),
      ncbPercent: p.ncbPercent, loadingPercent: 0, discountPaise: Math.min(tier.capPaise, Math.round((od * tier.percent) / 100)),
      sumInsuredPaise: p.sumInsuredPaise, deductiblePaise: p.deductiblePaise, taxRatePercent: taxRate, idvPaise: idv,
    },
  };
}

/** The breakdown stored on the renewed policy, so next year's explainer starts from exactly this year's price. */
export function breakdownFromQuote(q: { lines: QuoteLine[]; ncbPercent?: number; idvPaise?: number }, line: Line,
  carry: { loadingPercent: number; taxRatePercent: number; reliefPerYearPaise?: number }): PremiumBreakdown {
  const sumOf = (codes: string[]) => q.lines.filter((l) => codes.includes(l.code)).reduce((s, l) => s + l.thisYearPaise, 0);
  const baseCodes = line === 'health' ? ['base', 'sum_insured', 'age_band', 'tariff_revision'] : ['base', 'idv', 'tariff_revision'];
  const addOns: Record<string, number> = {};
  for (const l of q.lines) if (l.code.startsWith('addon:') && l.thisYearPaise > 0) addOns[l.code.slice(6)] = l.thisYearPaise;
  const out: PremiumBreakdown = {
    basePaise: Math.max(0, sumOf(baseCodes) - (carry.reliefPerYearPaise ?? 0)),
    addOns,
    ncbPercent: q.ncbPercent ?? 0,
    loadingPercent: carry.loadingPercent,
    discountPaise: Math.max(0, -sumOf(['deductible_discount'])),
    taxRatePercent: carry.taxRatePercent,
  };
  if (line === 'motor') {
    out.thirdPartyPaise = sumOf(['third_party']);
    if (q.idvPaise !== undefined) out.idvPaise = q.idvPaise;
  }
  return out;
}

// ------------------------------------------------------------------ quote options and adjustments

export type QuoteOptionsInput = { sumInsuredPaise?: number; deductiblePaise?: number; addOns?: string[]; tenureYears?: Tenure; frequency?: Frequency };
export type ResolvedOptions = { sumInsuredPaise: number | null; deductiblePaise: number; addOns: string[]; tenureYears: Tenure; frequency: Frequency };

export function allowedAddOns(line: Line, catalogue: Record<string, { lines?: Line[] }>, held: string[] = []): string[] {
  const fromCatalogue = Object.entries(catalogue)
    .filter(([code, e]) => (e.lines ?? ADD_ON_LABELS[code]?.lines ?? []).includes(line))
    .map(([code]) => code);
  return [...new Set([...ADDONS_BY_LINE[line], ...fromCatalogue, ...held])];
}

/** Validates the customer's choices (§7.5: insured value within the allowed range, deductibles, add-ons, tenure, frequency). */
/** The first problem with the chosen options, in English and Hindi, or null when they can be quoted. */
export function validateQuoteOptions(line: Line, lastSumInsuredPaise: number, o: ResolvedOptions, allowed: string[]): Bilingual | null {
  if (!(o.frequency in FREQUENCY_TERMS)) return { en: 'Choose annual, half-yearly, quarterly or monthly payment', hi: 'सालाना, छमाही, तिमाही या मासिक भुगतान चुनें।' };
  if (![1, 2, 3].includes(o.tenureYears)) return { en: 'Choose a 1, 2 or 3 year policy', hi: '1, 2 या 3 साल की पॉलिसी चुनें।' };
  if (line === 'motor' && o.tenureYears !== 1) return { en: 'Motor renewals are for one year', hi: 'मोटर रिन्यूअल एक साल के लिए होता है।' };
  const tiers = line === 'health' ? HEALTH_DEDUCTIBLE_DISCOUNTS.map((t) => t.deductiblePaise) : MOTOR_VOLUNTARY_DEDUCTIBLES.map((t) => t.deductiblePaise);
  if (!(tiers as readonly number[]).includes(o.deductiblePaise)) {
    return {
      en: `Choose a deductible of ${tiers.map((t) => formatINR(t)).join(', ')}`,
      hi: `इनमें से कोई कटौती योग्य राशि चुनें: ${tiers.map((t) => formatINR(t, { locale: 'hi' })).join(', ')}`,
    };
  }
  if (new Set(o.addOns).size !== o.addOns.length) return { en: 'An add-on is listed twice', hi: 'एक ऐड-ऑन दो बार चुना गया है।' };
  const unknown = o.addOns.find((c) => !allowed.includes(c));
  if (unknown) {
    const label = ADD_ON_LABELS[unknown]?.label;
    return { en: `The add-on "${label?.en ?? unknown}" is not available on this policy`, hi: `ऐड-ऑन "${label?.hi ?? unknown}" इस पॉलिसी पर उपलब्ध नहीं है।` };
  }
  if (o.sumInsuredPaise !== null) {
    if (!Number.isInteger(o.sumInsuredPaise) || o.sumInsuredPaise <= 0) return { en: 'Enter the insured value in whole rupees', hi: 'बीमा राशि पूरे रुपयों में भरें।' };
    if (line === 'health') {
      const L = HEALTH_SUM_INSURED_LIMITS;
      const max = Math.max(lastSumInsuredPaise * L.maxMultiple, L.minPaise);
      if (o.sumInsuredPaise < L.minPaise || o.sumInsuredPaise > max) {
        return {
          en: `Sum insured must be between ${formatINR(L.minPaise)} and ${formatINR(max)}`,
          hi: `बीमा राशि ${formatINR(L.minPaise, { locale: 'hi' })} और ${formatINR(max, { locale: 'hi' })} के बीच होनी चाहिए।`,
        };
      }
      if (o.sumInsuredPaise % L.stepPaise !== 0) {
        return { en: `Sum insured moves in steps of ${formatINR(L.stepPaise)}`, hi: `बीमा राशि ${formatINR(L.stepPaise, { locale: 'hi' })} के गुणकों में चुनी जाती है।` };
      }
    }
  }
  return null;
}

export type QuoteAdjustment = { code: string; label: Bilingual; amountPaise: number; explanation: Bilingual };

/**
 * Adds lines the engine does not price (underwriter loading, senior-citizen cap relief, approved retention offers)
 * before tax, then recomputes tax, totals, change and instalment so the lines still add up exactly.
 */
export function applyQuoteAdjustments(q: QuoteOutput, adjustments: QuoteAdjustment[], o: { taxRatePercent: number; instalments: number; tenureYears: number }): QuoteOutput {
  const real = adjustments.filter((a) => a.amountPaise !== 0);
  if (!real.length) return q;
  const oldTax = q.lines.find((l) => l.code === 'tax');
  const lines: QuoteLine[] = [
    ...q.lines.filter((l) => l.code !== 'tax'),
    ...real.map((a) => ({ code: a.code, label: a.label, lastYearPaise: 0, thisYearPaise: a.amountPaise, deltaPaise: a.amountPaise, explanation: a.explanation })),
  ];
  const net = Math.max(0, lines.reduce((s, l) => s + l.thisYearPaise, 0));
  const tax = Math.round((net * o.taxRatePercent) / 100);
  const lastTax = oldTax?.lastYearPaise ?? 0;
  lines.push({
    code: 'tax',
    label: oldTax?.label ?? { en: `GST (${o.taxRatePercent}%)`, hi: `GST (${o.taxRatePercent}%)` },
    lastYearPaise: lastTax,
    thisYearPaise: tax,
    deltaPaise: tax - lastTax,
    explanation: o.taxRatePercent > 0
      ? { en: `GST at ${o.taxRatePercent}%: ${inr(tax)} on a premium of ${inr(net)}.`, hi: `${o.taxRatePercent}% GST: ${inr(net)} के प्रीमियम पर ${inr(tax)}।` }
      : (oldTax?.explanation ?? { en: 'No GST applies.', hi: 'कोई GST नहीं लगता।' }),
  });
  const total = net + tax;
  const shift = total - q.totalPaise;
  const out: QuoteOutput = {
    ...q,
    lines,
    premiumPaise: net,
    taxPaise: tax,
    totalPaise: total,
    changePercent: q.lastYearTotalPaise > 0 ? round1(((total / o.tenureYears - q.lastYearTotalPaise) / q.lastYearTotalPaise) * 100) : 0,
    alternatives: q.alternatives.map((a) => {
      const t = Math.max(0, a.totalPaise + shift);
      const diff = t - total;
      return {
        ...a,
        totalPaise: t,
        detail: {
          en: `Total ${inr(t)}, ${inr(diff)} ${diff <= 0 ? 'less' : 'more'} than this quote (the adjustments above still apply).`,
          hi: `कुल ${inr(t)}, इस कोटेशन से ${inr(diff)} ${diff <= 0 ? 'कम' : 'ज़्यादा'} (ऊपर के समायोजन लागू रहेंगे)।`,
        },
      };
    }),
  };
  if (o.instalments > 1) out.instalmentPaise = Math.round(total / o.instalments);
  return out;
}

/** §12.1: a senior citizen's like-for-like increase above the cap is relieved once an underwriter has reviewed it. */
export function seniorCapRelief(q: QuoteOutput, tenureYears: number): number {
  if (!q.seniorCap.breached) return 0;
  const lastNet = q.lines.filter((l) => l.code !== 'tax').reduce((s, l) => s + l.lastYearPaise, 0);
  const excess = q.seniorCap.increasePercent - q.seniorCap.capPercent;
  return Math.max(0, Math.round((lastNet * excess) / 100)) * tenureYears;
}

export function netBeforeTax(q: QuoteOutput): number {
  return q.lines.filter((l) => l.code !== 'tax').reduce((s, l) => s + l.thisYearPaise, 0);
}

// ------------------------------------------------------------------ underwriting reason codes (§7.5, §12.1)

type ReasonDef = { lines: Line[]; label: string; groupOnly?: boolean };

/**
 * IRDAI: a health renewal is not refused except for fraud, misrepresentation or non-disclosure, and never because the
 * customer made claims. There is deliberately no claims code; "other" with a note that cites claims is refused.
 */
export const DECLINE_REASON_CODES: Record<string, ReasonDef> = {
  fraud_established: { lines: ['health', 'motor'], label: 'Fraud established on file (investigation outcome attached)' },
  misrepresentation: { lines: ['health', 'motor'], label: 'Material misrepresentation in the proposal' },
  non_disclosure: { lines: ['health', 'motor'], label: 'Material non-disclosure at proposal or renewal' },
  vehicle_not_roadworthy: { lines: ['motor'], label: 'Vehicle failed inspection' },
  registration_invalid: { lines: ['motor'], label: 'Registration cancelled or invalid' },
  product_withdrawn: { lines: ['health', 'motor'], label: 'Product withdrawn. Migration to a similar product offered' },
  other: { lines: ['health', 'motor'], label: 'Other permitted reason (explain in the note)' },
};

export const LOADING_REASON_CODES: Record<string, ReasonDef> = {
  sum_insured_increase: { lines: ['health'], label: 'Large sum-insured increase' },
  break_in_cover: { lines: ['health', 'motor'], label: 'Break in cover' },
  declared_condition: { lines: ['health'], label: 'Newly declared condition on a cover increase' },
  new_member: { lines: ['health'], label: 'New member risk' },
  vehicle_modification: { lines: ['motor'], label: 'Declared vehicle modification' },
  group_experience: { lines: ['health', 'motor'], label: 'Group claim experience', groupOnly: true },
  other: { lines: ['health', 'motor'], label: 'Other permitted reason (explain in the note)' },
};

const CLAIM_WORDS = /\b(claims?|claimed|claiming|loss ratio|hospitali[sz]ations?|settlements?)\b/i;

export function validateUnderwritingReason(kind: 'decline' | 'loading', line: Line, isGroup: boolean, codes: string[], note: string): string | null {
  const list = kind === 'decline' ? DECLINE_REASON_CODES : LOADING_REASON_CODES;
  if (!codes.length) return 'Choose at least one reason code';
  for (const c of codes) {
    const def = list[c];
    if (!def) return `"${c}" is not a permitted reason code`;
    if (!def.lines.includes(line)) return `"${c}" does not apply to a ${line} policy`;
    if (def.groupOnly && !isGroup) return `"${c}" applies only to group policies`;
  }
  if (note.trim().length < 15) return 'Explain the decision in at least a sentence';
  if (codes.every((c) => c === 'other') && CLAIM_WORDS.test(note)) {
    return kind === 'decline'
      ? 'A renewal cannot be declined because the customer made claims (§12.1). Cite a permitted reason.'
      : 'A renewal cannot be loaded because the customer made claims. Cite a permitted reason.';
  }
  return null;
}

// ------------------------------------------------------------------ offers (O9)

export type OfferDef = OfferCatalogue['offers'][number];

export type OfferFacts = {
  band: PropensityOutput['band'] | null;
  valueTier: 'high' | 'low' | null;
  premiumChangePercent: number;
  claimThisYear: boolean;
  tenureYears: number;
  riskClass: 'red' | 'amber' | 'green' | null;
  hasMandate: boolean;
};

const ELIGIBILITY: Record<string, (f: OfferFacts) => boolean> = {
  any: () => true,
  at_risk: (f) => f.band === 'at_risk' || f.band === 'very_high_risk',
  high_value: (f) => f.valueTier === 'high',
  high_value_at_risk: (f) => f.valueTier === 'high' && (f.band === 'at_risk' || f.band === 'very_high_risk'),
  price_sensitive: (f) => f.premiumChangePercent >= 10,
  loyal_3y: (f) => f.tenureYears >= 3,
  claim_this_year: (f) => f.claimThisYear,
  red_or_amber: (f) => f.riskClass === 'red' || f.riskClass === 'amber',
  no_mandate: (f) => !f.hasMandate,
};

/** Eligibility is a list of known conditions joined by "+" (all must hold). Unknown conditions are never eligible. */
export function offerEligible(eligibility: string, f: OfferFacts): boolean {
  const parts = eligibility.split(/[+&,]/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return false;
  return parts.every((p) => ELIGIBILITY[p]?.(f) ?? false);
}

/**
 * Money value of an offer on the current quote, within the offer's filed maximum (`maxPercent` of the pre-tax premium).
 * discount_percent: `value` percent. free_addon: waives the price of the add-on named after FREE_ (the customer must have
 * chosen it: add-ons are never pre-selected). instalments: waives `value` percent of the instalment charge.
 * deductible_option: records the treatment; no money value.
 */
export function offerValuePaise(offer: OfferDef, q: { premiumPaise: number; lines: QuoteLine[] }): { valuePaise: number; error?: string } {
  const cap = Math.round((q.premiumPaise * Math.max(0, offer.maxPercent)) / 100);
  switch (offer.kind) {
    case 'discount_percent':
      return { valuePaise: Math.min(cap, Math.round((q.premiumPaise * Math.min(offer.value, offer.maxPercent)) / 100)) };
    case 'free_addon': {
      const code = offer.code.toLowerCase().replace(/^free_/, '');
      const lineItem = q.lines.find((l) => l.code === `addon:${code}`);
      if (!lineItem || lineItem.thisYearPaise <= 0) return { valuePaise: 0, error: `The customer has not chosen ${code.replace(/_/g, ' ')}. Offer it only after they add it themselves.` };
      return { valuePaise: Math.min(cap, lineItem.thisYearPaise) };
    }
    case 'instalments': {
      const charge = q.lines.find((l) => l.code === 'instalment_loading')?.thisYearPaise ?? 0;
      if (charge <= 0) return { valuePaise: 0, error: 'The customer pays in one go, so there is no instalment charge to waive.' };
      return { valuePaise: Math.min(cap, Math.round((charge * Math.min(100, offer.value)) / 100)) };
    }
    case 'deductible_option':
      return { valuePaise: 0 };
  }
}

// ------------------------------------------------------------------ agent worklist (P7, §7.8)

/** Premium at stake × expected loss (1 − propensity); unscored renewals count as a coin toss. */
export function worklistScore(premiumPaise: number, propensity: number | null): number {
  const p = propensity === null || !Number.isFinite(propensity) ? 0.5 : Math.min(1, Math.max(0, propensity));
  return Math.round(premiumPaise * (1 - p));
}

export const NBA_SCRIPTS: Record<NbaAction, Bilingual> = {
  standard_reminder: { en: 'Confirm they received the renewal notice and offer to send the secure link again.', hi: 'पूछें कि रिन्यूअल नोटिस मिला या नहीं, और सुरक्षित लिंक दोबारा भेजने की पेशकश करें।' },
  change_channel: { en: 'Ask which channel and time suit them for renewal messages, and note it.', hi: 'पूछें कि रिन्यूअल संदेशों के लिए कौन-सा माध्यम और समय सही है, और दर्ज करें।' },
  auto_renew_invite: { en: 'Explain auto-renew: a clear maximum, a notice 24 hours before each debit, pause or cancel any time in the app.', hi: 'ऑटो-रिन्यू समझाएँ: तय अधिकतम राशि, हर कटौती से 24 घंटे पहले सूचना, ऐप में कभी भी रोकें या रद्द करें।' },
  instalment_plan: { en: 'Walk through the premium explainer, then the instalment option and its charge.', hi: 'प्रीमियम बदलाव की व्याख्या बताएँ, फिर किस्त का विकल्प और उसका शुल्क।' },
  cover_adjustment: { en: 'Show what changed in the premium and the deductible or add-on choices that lower it.', hi: 'प्रीमियम में क्या बदला, और डिडक्टिबल या ऐड-ऑन के वे विकल्प दिखाएँ जिनसे कीमत घटती है।' },
  loyalty_benefit: { en: 'Thank them for their years with us. Mention only the offer the system allows, nothing more.', hi: 'हमारे साथ के वर्षों के लिए धन्यवाद दें। केवल वही ऑफ़र बताएँ जिसकी सिस्टम अनुमति देता है।' },
  agent_call: { en: 'Relationship call: ask about changes in the family or vehicle, then offer the pre-filled renewal link.', hi: 'संबंध कॉल: परिवार या वाहन में बदलाव के बारे में पूछें, फिर पहले से भरा रिन्यूअल लिंक भेजें।' },
  retention_call: { en: 'Listen first. Explain the last claim decision and the appeal route before discussing renewal.', hi: 'पहले सुनें। रिन्यूअल की बात से पहले पिछले क्लेम का निर्णय और अपील का रास्ता समझाएँ।' },
  service_recovery_first: { en: 'Do not ask for payment. Give a clear timeline for the open issue and who owns it.', hi: 'भुगतान न माँगें। खुले मामले की स्पष्ट समय-सीमा और ज़िम्मेदार व्यक्ति बताएँ।' },
};

// ------------------------------------------------------------------ mandates (§7.7, §12.3)

/** Above ₹1,00,000 every debit needs the customer's additional authentication, so the mandate waits for approval. */
export function mandateStatusFor(maxAmountPaise: number): 'active' | 'needs_approval' {
  return maxAmountPaise > MANDATE_AFA_LIMIT_PAISE ? 'needs_approval' : 'active';
}

/** First debit: PRE_DEBIT_LEAD_DAYS before the due date at 10:00 IST, but never sooner than the notice period allows. */
export function plannedDebitAt(dueDate: string, now: Date): Date {
  const planned = istInstant(addDays(dueDate, -PRE_DEBIT_LEAD_DAYS), '10:00');
  const earliest = new Date(now.getTime() + (PRE_DEBIT_NOTICE_HOURS + 1) * 3_600_000);
  return planned.getTime() > earliest.getTime() ? planned : earliest;
}

// ------------------------------------------------------------------ channels (§7.3, §7.9)

const CHANNEL_ORDER: Channel[] = ['whatsapp', 'sms', 'email', 'app'];

/** Preferred channel, falling back where consent is missing; after two unopened reminders the next channel is tried. */
export function pickChannel(preferred: string, granted: Set<string>, override: Channel | null, unopened: number): Channel {
  const usable = (c: Channel) => (c === 'whatsapp' ? granted.has('whatsapp') : c === 'voice' ? granted.has('voice_calls') : true);
  let c: Channel = (override ?? preferred) as Channel;
  if (!['whatsapp', 'sms', 'email', 'app', 'voice'].includes(c)) c = 'sms';
  if (!usable(c)) c = 'sms';
  if (!override && unopened >= 2) {
    const start = Math.max(0, CHANNEL_ORDER.indexOf(c));
    for (let i = 1; i <= CHANNEL_ORDER.length; i += 1) {
      const next = CHANNEL_ORDER[(start + i) % CHANNEL_ORDER.length];
      if (usable(next)) return next;
    }
  }
  return c;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
