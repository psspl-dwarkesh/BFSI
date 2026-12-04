// Five-layer fraud scoring (requirements §6.7, §12.1 fraud governance). Scores flag; investigators decide.
// Reason text states facts only, never a verdict. A duplicate photo or a blacklist hit is a hard red flag, which puts
// the claim in the high band. Thresholds and weights are visible only to fraud and compliance roles.

import { formatINR } from '../core/money.ts';
import type { FraudInput, FraudOutput, FraudReason } from './types.ts';
import { calendarDaysBetween } from './product-rules.ts';

export const FRAUD_MODEL_REF = 'model:fraud-score@2.3';
export const FRAUD_BANDS = { mediumFrom: 35, highFrom: 65 } as const;

const LAYER_ORDER: FraudReason['layer'][] = ['rules', 'anomaly', 'network', 'forensics', 'external'];

const SHARED_ATTRIBUTE: Record<FraudInput['sharedAttributes'][number]['kind'], { weight: number; label: string }> = {
  bank_account: { weight: 20, label: 'bank account' },
  device: { weight: 15, label: 'device' },
  phone: { weight: 12, label: 'phone number' },
  witness: { weight: 10, label: 'witness' },
  address: { weight: 8, label: 'address' },
  doctor: { weight: 8, label: 'treating doctor' },
};

const FORENSIC_FLAGS: Record<string, { weight: number; text: string }> = {
  edited_total: { weight: 25, text: 'The bill total shows signs of editing.' },
  font_mismatch: { weight: 12, text: 'Fonts on the document do not match each other.' },
  metadata_altered: { weight: 15, text: 'The file metadata was changed after it was created.' },
  synthetic_image: { weight: 30, text: 'A photo shows signs of being computer-generated.' },
};

export function fraudBand(score: number): FraudOutput['band'] {
  if (score >= FRAUD_BANDS.highFrom) return 'high';
  if (score >= FRAUD_BANDS.mediumFrom) return 'medium';
  return 'low';
}

export function scoreFraud(input: FraudInput): FraudOutput {
  const reasons: FraudReason[] = [];
  let hardRedFlag = false;
  const add = (layer: FraudReason['layer'], code: string, weight: number, text: string) => reasons.push({ code, layer, text, weight });

  // Layer 1: business rules.
  const daysFromInception = calendarDaysBetween(input.firstInception, input.incidentAt);
  if (daysFromInception >= 0 && daysFromInception <= 30) {
    add('rules', 'EARLY_CLAIM', 15, `Loss happened ${daysFromInception} day(s) after cover first started.`);
  }
  const daysToExpiry = calendarDaysBetween(input.incidentAt, input.policyEnd);
  if (daysToExpiry >= 0 && daysToExpiry <= 15) {
    add('rules', 'NEAR_EXPIRY', 10, `Loss happened ${daysToExpiry} day(s) before the policy end date.`);
  }
  if (input.lateIntimationDays > 7) {
    add('rules', 'LATE_INTIMATION', 8, `Reported ${input.lateIntimationDays} days after the event.`);
  }
  const limit = input.approvalLimitL1Paise;
  if (limit > 0 && input.claimedPaise <= limit && input.claimedPaise * 100 >= limit * 95) {
    add('rules', 'JUST_UNDER_LIMIT', 12, `Amount ${formatINR(input.claimedPaise)} is within 5% below the ${formatINR(limit)} approval limit.`);
  }
  if (input.priorClaims12m >= 3) {
    add('rules', 'CLAIM_FREQUENCY', 12, `${input.priorClaims12m} claims on this policy in the last 12 months.`);
  }
  if (input.payeeChangedDaysAgo !== null && input.payeeChangedDaysAgo !== undefined && input.payeeChangedDaysAgo < 30) {
    add('rules', 'PAYEE_CHANGED', 15, `Payee bank details were changed ${input.payeeChangedDaysAgo} day(s) ago.`);
  }

  // Layer 2: anomaly against peers.
  if (input.lengthOfStayDays !== undefined && input.normalStayDays !== undefined && input.normalStayDays > 0
    && input.lengthOfStayDays > input.normalStayDays * 1.5) {
    add('anomaly', 'LONG_STAY', 12, `Hospital stay of ${input.lengthOfStayDays} days against a usual ${input.normalStayDays} days for this diagnosis.`);
  }
  if (input.garageCostRatioVsPeers !== undefined && input.garageCostRatioVsPeers > 1.3) {
    add('anomaly', 'GARAGE_COST_HIGH', 10, `Garage costs are ${input.garageCostRatioVsPeers.toFixed(2)} times the peer average for similar jobs.`);
  }
  if (input.providerRiskScore >= 70) {
    add('anomaly', 'PROVIDER_RISK_HIGH', 10, `Provider risk score is ${input.providerRiskScore} out of 100.`);
  } else if (input.providerRiskScore >= 50) {
    add('anomaly', 'PROVIDER_RISK_ELEVATED', 5, `Provider risk score is ${input.providerRiskScore} out of 100.`);
  }

  // Layer 3: network links across unrelated claims.
  for (const shared of input.sharedAttributes) {
    if (shared.otherClaims <= 0) continue;
    const spec = SHARED_ATTRIBUTE[shared.kind];
    const weight = spec.weight + Math.min(6, 2 * (shared.otherClaims - 1));
    add('network', `SHARED_${shared.kind.toUpperCase()}`, weight,
      `Same ${spec.label} appears in ${shared.otherClaims} other unrelated claim${shared.otherClaims === 1 ? '' : 's'}.`);
  }

  // Layer 4: document and image forensics.
  for (const flag of input.forensicFlags) {
    const spec = FORENSIC_FLAGS[flag] ?? { weight: 12, text: `Document check raised: ${flag.replace(/_/g, ' ')}.` };
    add('forensics', `FORENSIC_${flag.toUpperCase()}`, spec.weight, spec.text);
  }
  for (const match of input.duplicatePhotoMatches) {
    hardRedFlag = true;
    add('forensics', 'DUPLICATE_PHOTO', 40, `Same photo appears in claim ${match.claimNo} (document ${match.documentId}).`);
  }

  // Layer 5: external registries.
  for (const hit of input.registryHits) {
    if (/blacklist/i.test(hit)) {
      hardRedFlag = true;
      add('external', 'REGISTRY_BLACKLIST', 40, `Industry blacklist entry: ${hit}.`);
    } else {
      add('external', 'REGISTRY_HIT', 15, `Industry claim registry record: ${hit}.`);
    }
  }

  const raw = Math.min(100, reasons.reduce((sum, r) => sum + r.weight, 0));
  const score = hardRedFlag ? Math.max(raw, FRAUD_BANDS.highFrom) : raw;
  const sorted = reasons
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.weight - a.r.weight || a.i - b.i)
    .map(({ r }) => r);
  const layers = LAYER_ORDER.filter((layer) => reasons.some((r) => r.layer === layer));

  return { score, band: fraudBand(score), hardRedFlag, layers, reasons: sorted, modelRef: FRAUD_MODEL_REF };
}
