// Pure rules for the renewal checkout (quote → review → pay → issue). No I/O and no clock reads, so they are
// unit-tested without a database (tests/renewal-checkout.test.ts). Money is integer paise.

import type { Line, RenewalStatus } from '../../core/types.ts';
import { HEALTH_SUM_INSURED_LIMITS, MANDATE_AFA_LIMIT_PAISE, PRE_DEBIT_NOTICE_HOURS, addDays, nextCumulativeBonus, nextPeriod, renewedPolicyNo } from './rules.ts';

export const PAY_METHODS = ['upi', 'card', 'netbanking'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export type ChargeMethod = PayMethod | 'mandate';

export const METHOD_LABELS: Record<ChargeMethod, { en: string; hi: string }> = {
  upi: { en: 'UPI', hi: 'UPI' },
  card: { en: 'Debit or credit card', hi: 'डेबिट या क्रेडिट कार्ड' },
  netbanking: { en: 'Net banking', hi: 'नेट बैंकिंग' },
  mandate: { en: 'Auto-debit', hi: 'ऑटो-डेबिट' },
};

/** Where a renewal can take a payment from, and why not otherwise. */
export type PaymentGate =
  | { allowed: true; startJourney: boolean }
  | { allowed: false; reason: 'referred' | 'lapsed' | 'reinstatement' | 'paid' | 'issued' | 'closed' | 'declined' };

/**
 * Pre-journey statuses start the journey first (→ in_progress); in_progress, grace and payment_failed go to
 * payment_pending; payment_pending resumes an attempt that never finished. A referral blocks payment.
 */
export function paymentGate(status: RenewalStatus, openReferral: boolean): PaymentGate {
  if (status === 'referred' || openReferral) {
    if (status === 'paid' || status === 'issued') return { allowed: false, reason: status };
    return { allowed: false, reason: 'referred' };
  }
  switch (status) {
    case 'upcoming': case 'notified': case 'quote_viewed': return { allowed: true, startJourney: true };
    case 'in_progress': case 'grace': case 'payment_failed': case 'payment_pending': return { allowed: true, startJourney: false };
    case 'lapsed': return { allowed: false, reason: 'lapsed' };
    case 'reinstatement_in_progress': return { allowed: false, reason: 'reinstatement' };
    case 'paid': return { allowed: false, reason: 'paid' };
    case 'issued': return { allowed: false, reason: 'issued' };
    case 'declined': return { allowed: false, reason: 'declined' };
    default: return { allowed: false, reason: 'closed' };
  }
}

export type OneStepFacts = {
  status: RenewalStatus;
  riskClass: 'red' | 'amber' | 'green' | null;
  band: 'likely' | 'uncertain' | 'at_risk' | 'very_high_risk' | null;
  quote: { current: boolean; referralRequired: boolean } | null;
  openReferral: boolean;
};

/**
 * The green path (§7.6): one confirm, then quote + pay + issue. Only green renewals (or, before classification, the
 * "likely" band) with a current quote that needs no underwriter. Red and amber renewals go to their specialist.
 */
export function oneStepEligible(f: OneStepFacts): boolean {
  const green = f.riskClass === 'green' || (f.riskClass === null && f.band === 'likely');
  if (!green) return false;
  if (!f.quote || !f.quote.current || f.quote.referralRequired || f.openReferral) return false;
  const gate = paymentGate(f.status, f.openReferral);
  return gate.allowed;
}

/** Mandate rail for the method the customer paid with. */
export function mandateRail(method: PayMethod): 'upi_autopay' | 'card' | 'enach' {
  return method === 'upi' ? 'upi_autopay' : method === 'card' ? 'card' : 'enach';
}

/**
 * Ceiling per debit for a new auto-debit: this year's amount plus a quarter for next year's change, rounded up to
 * the next ₹1,000. Above the RBI no-extra-authentication limit the mandate needs approval for each debit.
 */
export function mandateMaxPaise(amountPaise: number): number {
  const withRoom = Math.ceil((amountPaise * 1.25) / 100_000) * 100_000;
  return Math.max(100_000, withRoom);
}

export function mandateNeedsApproval(maxPaise: number): boolean {
  return maxPaise > MANDATE_AFA_LIMIT_PAISE;
}

/** A mandate debit may run once its time has come and the pre-debit notice went at least 24 hours before now. */
export function mandateDebitDue(m: { status: string; nextDebitAt: string | null; preDebitNotifiedAt: string | null }, now: Date): boolean {
  if (m.status !== 'active' || !m.nextDebitAt || !m.preDebitNotifiedAt) return false;
  if (Date.parse(m.nextDebitAt) > now.getTime()) return false;
  return Date.parse(m.preDebitNotifiedAt) <= now.getTime() - PRE_DEBIT_NOTICE_HOURS * 3_600_000;
}

/** Health sum insured choices around the current one: within the product range and on its step. */
export function sumInsuredChoices(currentPaise: number, lastYearPaise: number): number[] {
  const L = HEALTH_SUM_INSURED_LIMITS;
  const max = Math.max(lastYearPaise * L.maxMultiple, L.minPaise);
  const steps = [-2, -1, 0, 1, 2, 4];
  const base = Math.round(currentPaise / L.stepPaise) * L.stepPaise;
  const values = steps.map((s) => base + s * L.stepPaise).filter((v) => v >= L.minPaise && v <= max);
  return [...new Set([currentPaise, ...values])].filter((v) => v % L.stepPaise === 0 || v === currentPaise).sort((a, b) => a - b);
}

/** The next sum insured step above the current one, if the range allows it. */
export function nextSumInsuredStep(currentPaise: number, lastYearPaise: number): number | null {
  const L = HEALTH_SUM_INSURED_LIMITS;
  const max = Math.max(lastYearPaise * L.maxMultiple, L.minPaise);
  const next = (Math.floor(currentPaise / L.stepPaise) + 1) * L.stepPaise;
  return next <= max ? next : null;
}

export type RenewedPolicyInput = {
  line: Line;
  oldPolicyNo: string;
  periodEnd: string;
  sumInsuredPaise: number;
  cumulativeBonusPaise: number;
  ncbPercent: number;
  productRules: Record<string, unknown>;
  quote: { sumInsuredPaise: number | null; idvPaise?: number; ncbPercent?: number; tenureYears: number; claimsInTerm: number };
};

/** The renewed policy's number, period, cover and bonus, as the quote engine priced them. */
export function renewedPolicyTerms(p: RenewedPolicyInput): { policyNo: string; periodStart: string; periodEnd: string; sumInsuredPaise: number; cumulativeBonusPaise: number; ncbPercent: number } {
  const period = nextPeriod(p.periodEnd, p.quote.tenureYears);
  if (p.line === 'motor') {
    return {
      policyNo: renewedPolicyNo(p.oldPolicyNo, period.start), periodStart: period.start, periodEnd: period.end,
      sumInsuredPaise: p.quote.idvPaise ?? p.sumInsuredPaise, cumulativeBonusPaise: 0, ncbPercent: p.quote.ncbPercent ?? p.ncbPercent,
    };
  }
  const si = p.quote.sumInsuredPaise ?? p.sumInsuredPaise;
  return {
    policyNo: renewedPolicyNo(p.oldPolicyNo, period.start), periodStart: period.start, periodEnd: period.end,
    sumInsuredPaise: si, cumulativeBonusPaise: nextCumulativeBonus(p.cumulativeBonusPaise, si, p.quote.claimsInTerm === 0, p.productRules), ncbPercent: 0,
  };
}

/** The renewed policy's next due date (the day after its period ends). */
export function nextDueDate(periodEnd: string): string {
  return addDays(periodEnd, 1);
}
