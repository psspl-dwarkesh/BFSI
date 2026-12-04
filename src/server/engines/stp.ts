// Straight-through processing gate (requirements §6.6). Every condition must hold. STP never rejects: a claim that
// fails any condition simply goes to the standard lane. Eligible claims are sampled for human audit deterministically.

import { formatINR } from '../core/money.ts';
import type { StpInput, StpOutput } from './types.ts';
import { stableHash } from './product-rules.ts';

export const STP_RULE_REF = 'rule:STP@2026.11';

type Condition = { code: string; holds: (i: StpInput) => boolean; text: (i: StpInput) => string };

const inr = (paise: number) => formatINR(paise);

/** The §6.6 conditions in display order. */
export const STP_CONDITIONS: ReadonlyArray<Condition> = [
  { code: 'KILL_SWITCH_OFF', holds: (i) => !i.killSwitchActive, text: () => 'Straight-through processing is paused by a kill switch.' },
  { code: 'AMOUNT_WITHIN_CAP', holds: (i) => i.amountPaise <= i.capPaise, text: (i) => `Amount ${inr(i.amountPaise)} is above the straight-through cap of ${inr(i.capPaise)}.` },
  { code: 'COVERAGE_ALL_PASS', holds: (i) => i.coverageOverall === 'pass', text: (i) => `Not every coverage rule passed (overall: ${i.coverageOverall}).` },
  { code: 'MANDATORY_DOCS_PRESENT', holds: (i) => i.mandatoryDocsPresent, text: () => 'A mandatory document is missing.' },
  {
    code: 'DOC_CONFIDENCE_HIGH',
    holds: (i) => i.minDocConfidence !== null && i.minDocConfidence >= i.confidenceThreshold,
    text: (i) => (i.minDocConfidence === null
      ? 'Documents have not been read yet.'
      : `Lowest document confidence ${i.minDocConfidence.toFixed(2)} is below ${i.confidenceThreshold.toFixed(2)}.`),
  },
  { code: 'NO_AUTHENTICITY_FLAGS', holds: (i) => i.authenticityFlags === 0, text: (i) => `${i.authenticityFlags} authenticity flag(s) on the documents.` },
  { code: 'FRAUD_BAND_LOW', holds: (i) => i.fraudBand === 'low', text: (i) => `Fraud score is in the ${i.fraudBand} band.` },
  { code: 'NOT_ON_WATCHLIST', holds: (i) => !i.watchlistHit, text: () => 'The customer, provider or bank account is on a watchlist.' },
  { code: 'PAYEE_VERIFIED', holds: (i) => i.payeeVerified, text: () => 'The payee bank account is not verified.' },
  { code: 'PAYEE_NOT_IN_COOLING_OFF', holds: (i) => !i.payeeInCoolingOff, text: () => 'Payee bank details changed recently and are in the cooling-off period.' },
  { code: 'NO_OPEN_GRIEVANCE', holds: (i) => !i.openGrievance, text: () => 'A grievance is open on this policy.' },
  { code: 'NO_OPEN_INVESTIGATION', holds: (i) => !i.openInvestigation, text: () => 'An investigation is open on this policy.' },
  { code: 'NO_LEGAL_NOTICE', holds: (i) => !i.legalNotice, text: () => 'A legal notice is on file for this policy.' },
  { code: 'DAILY_CAP_AVAILABLE', holds: (i) => i.amountPaise <= i.dailyCapRemainingPaise, text: (i) => `Today's straight-through cap has ${inr(i.dailyCapRemainingPaise)} left, less than this claim.` },
  {
    code: 'PROVIDER_DAILY_CAP_AVAILABLE',
    holds: (i) => i.providerDailyCapRemainingPaise === null || i.amountPaise <= i.providerDailyCapRemainingPaise,
    text: (i) => `This provider's daily cap has ${inr(i.providerDailyCapRemainingPaise ?? 0)} left, less than this claim.`,
  },
  { code: 'PROVIDER_NOT_EXCLUDED', holds: (i) => !i.providerExcluded, text: () => 'The hospital or garage is excluded from the fast lane.' },
];

/** Deterministic audit bucket 0..99 for a seed (claim number). */
export function auditBucket(seed: string): number {
  return stableHash(seed) % 100;
}

export function evaluateStp(input: StpInput): StpOutput {
  const failed: StpOutput['failed'] = [];
  const passed: string[] = [];
  for (const condition of STP_CONDITIONS) {
    if (condition.holds(input)) passed.push(condition.code);
    else failed.push({ code: condition.code, text: condition.text(input) });
  }
  const eligible = failed.length === 0;
  const sampleForAudit = eligible && auditBucket(input.sampleSeed) < input.samplingRatePercent;
  return { eligible, failed, passed, sampleForAudit, ruleRef: STP_RULE_REF };
}
