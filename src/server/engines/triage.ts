// Claim triage into four lanes (requirements §6.5). Triage picks a lane, never an outcome.
// Order of precedence: suspicious → complex → fast → standard. Reasons are plain words, top reason first.

import { formatINR } from '../core/money.ts';
import type { Lane } from '../core/types.ts';
import type { TriageInput, TriageOutput } from './types.ts';

export const TRIAGE_RULE_REF = 'rule:TRIAGE@2026.11';

const inr = (paise: number) => formatINR(paise);

export function triageClaim(input: TriageInput): TriageOutput {
  const { thresholds } = input;
  const suspicious: string[] = [];
  const complex: string[] = [];
  const blockers: string[] = [];

  if (input.hardRedFlag) suspicious.push('A hard red flag was raised by the document, photo or registry checks.');
  if (input.fraudBand === 'high') suspicious.push(`Fraud score ${input.fraudScore} is in the high band.`);

  if (input.claimType === 'death') complex.push('Death claim: needs a senior processor and nominee verification.');
  if (input.claimedPaise > thresholds.standardMaxPaise) complex.push(`Amount ${inr(input.claimedPaise)} is above the standard-lane limit of ${inr(thresholds.standardMaxPaise)}.`);
  if (input.injury) complex.push('Bodily injury is involved.');
  if (input.claimType === 'theft') complex.push('Theft claim: police report and non-traceable report needed.');
  if (input.totalLossSuspected) complex.push('Repair cost may make this a total loss.');
  if (input.thirdParty || input.claimType === 'third_party') complex.push('A third party is involved.');
  if (input.multiplePolicies) complex.push('More than one policy covers this loss.');
  if (input.legalNotice) complex.push('A legal notice is on file.');

  if (input.claimedPaise > thresholds.fastMaxPaise) blockers.push(`Amount ${inr(input.claimedPaise)} is above the fast-lane limit of ${inr(thresholds.fastMaxPaise)}.`);
  if (input.coverageOverall === 'fail') blockers.push('A coverage rule recommends not paying; a processor must review it. Nothing is rejected automatically.');
  if (input.coverageOverall === 'refer') blockers.push('Some coverage checks need a processor to confirm.');
  if (input.minDocConfidence === null) blockers.push('Documents have not been read yet.');
  else if (input.minDocConfidence < thresholds.confidenceThreshold) {
    blockers.push(`Lowest document confidence ${input.minDocConfidence.toFixed(2)} is below ${thresholds.confidenceThreshold.toFixed(2)}; a processor confirms the fields.`);
  }
  if (input.fraudBand === 'medium') blockers.push(`Fraud score ${input.fraudScore} is in the medium band.`);
  if (input.priorClaims12m >= 2) blockers.push(`${input.priorClaims12m} claims in the last 12 months.`);

  let lane: Lane;
  let reasons: string[];
  if (suspicious.length > 0) {
    lane = 'suspicious';
    reasons = [...suspicious, ...complex];
  } else if (complex.length > 0) {
    lane = 'complex';
    reasons = [...complex, ...blockers.filter((b) => !b.startsWith('Amount'))];
  } else if (blockers.length === 0) {
    lane = 'fast';
    reasons = [
      `Amount ${inr(input.claimedPaise)} is within the fast-lane limit of ${inr(thresholds.fastMaxPaise)}.`,
      'All coverage checks passed.',
      'Documents were read with high confidence.',
      'Fraud score is low.',
    ];
  } else {
    lane = 'standard';
    reasons = blockers;
  }

  if (input.catastrophe) reasons.push('Tagged to a declared catastrophe event: shortened form and relaxed document rules apply.');

  return { lane, reasons, ruleRef: TRIAGE_RULE_REF };
}
