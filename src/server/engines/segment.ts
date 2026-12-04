// Automated renewal segmentation (requirements §7.2, REN-02).
// Value × lapse-risk matrix with a default treatment per cell, plus overlay segments that change the treatment.

import type { SegmentInput, SegmentOutput } from './types.ts';

/** Policies held at or above this count make a customer high value regardless of premium (§7.2: value includes policies held). */
export const HIGH_VALUE_MIN_POLICIES = 3;

/** Default treatment for each cell of the §7.2 matrix. */
export const SEGMENT_TREATMENTS: Record<SegmentOutput['cell'], string> = {
  high_value_low_risk: 'Digital journey, auto-renew invitation, relationship touch from the agent',
  high_value_high_risk: 'Retention specialist call, service issues fixed first, approved offer only if needed',
  low_value_low_risk: 'Fully digital one-click renewal',
  low_value_high_risk: 'Digital sequence with a tailored message and a low-cost offer; agent only if the customer engages',
};

export const SEGMENT_OVERLAYS = ['first_renewal', 'senior', 'claim_this_year', 'open_complaint', 'lapsed', 'group'] as const;
export type SegmentOverlay = (typeof SEGMENT_OVERLAYS)[number];

/** How each overlay changes the default treatment. */
export const OVERLAY_TREATMENTS: Record<SegmentOverlay, string> = {
  first_renewal: 'First renewal: explain what the policy covered this year and how renewal works before asking for payment',
  senior: 'Senior citizen: offer an assisted call and large-print documents; an increase above 10% needs review before it is offered',
  claim_this_year: 'Claim this year: apply the claims-to-renewal playbook before the first reminder',
  open_complaint: 'Open complaint: pause sales messages and send only the statutory renewal notice until the complaint is closed',
  lapsed: 'Lapsed: reinstatement or new-policy journey, then a win-back sequence for up to 90 days',
  group: 'Group policy: renew through the HR admin with a member-list upload, group claim-experience quote and invoice payment',
};

export function segmentCustomer(input: SegmentInput): SegmentOutput {
  const valueTier: SegmentOutput['valueTier'] =
    input.premiumPaise >= input.highValueThresholdPaise || input.policiesHeld >= HIGH_VALUE_MIN_POLICIES ? 'high' : 'low';
  // Lapse risk is binary in the matrix: at_risk and very_high_risk are high; likely and uncertain are low
  // (uncertain customers get targeted actions from next-best-action rather than the high-risk treatment).
  const riskTier: SegmentOutput['riskTier'] = input.band === 'at_risk' || input.band === 'very_high_risk' ? 'high' : 'low';
  const cell = `${valueTier}_value_${riskTier}_risk` as SegmentOutput['cell'];

  const flags: Record<SegmentOverlay, boolean> = {
    first_renewal: input.firstRenewal,
    senior: input.senior,
    claim_this_year: input.claimThisYear,
    open_complaint: input.openComplaint,
    lapsed: input.lapsed,
    group: input.group,
  };
  const overlays = SEGMENT_OVERLAYS.filter((o) => flags[o]);
  const treatment = [SEGMENT_TREATMENTS[cell], ...overlays.map((o) => OVERLAY_TREATMENTS[o])].join('. ') + '.';
  return { valueTier, riskTier, cell, treatment, overlays: [...overlays] };
}
