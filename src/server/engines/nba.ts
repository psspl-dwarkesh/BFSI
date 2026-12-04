// Next-best-action for renewals (requirements §7.4, REN-04).
// Decision order: eligibility rules → ranking (expected uplift minus cost) → guardrails
// (discount budget, promotional pause, weekly contact cap). Service recovery always comes first when there is
// an open claim, an open complaint or a recent rejection: fix that before asking for payment.

import type { NbaAction, NbaInput, NbaOutput } from './types.ts';
import { formatINR } from '../core/money.ts';

type Band = NbaInput['band'];

export const NBA_RULES_REF = 'rule:renewal-nba@1';

/** Eligibility thresholds. */
export const NBA_THRESHOLDS = {
  /** Premium increase (%) that makes an instalment plan relevant. */
  instalmentIncreasePercent: 15,
  /** Premium increase (%) that makes a cover adjustment relevant. */
  coverAdjustmentIncreasePercent: 10,
  /** Unopened reminders before switching channel or timing. */
  unopenedRemindersForChannelSwitch: 2,
} as const;

/**
 * Expected uplift in renewal probability (percentage points) by action and propensity band.
 * Ranked against NBA_COST so the engine picks the action most likely to secure renewal at the lowest cost.
 */
export const NBA_UPLIFT: Record<NbaAction, Record<Band, number>> = {
  standard_reminder: { likely: 2, uncertain: 2, at_risk: 1, very_high_risk: 0.5 },
  change_channel: { likely: 3, uncertain: 5, at_risk: 5, very_high_risk: 3 },
  auto_renew_invite: { likely: 4, uncertain: 4, at_risk: 2, very_high_risk: 1 },
  instalment_plan: { likely: 2, uncertain: 6, at_risk: 8, very_high_risk: 6 },
  cover_adjustment: { likely: 2, uncertain: 6, at_risk: 7, very_high_risk: 6 },
  loyalty_benefit: { likely: 1, uncertain: 6, at_risk: 10, very_high_risk: 12 },
  agent_call: { likely: 1, uncertain: 8, at_risk: 9, very_high_risk: 7 },
  retention_call: { likely: 1, uncertain: 7, at_risk: 14, very_high_risk: 16 },
  service_recovery_first: { likely: 20, uncertain: 20, at_risk: 20, very_high_risk: 20 },
};

/** Uplift a retention call earns when the customer had a poor claim experience, whatever the band. */
export const POOR_CLAIM_RETENTION_UPLIFT = 12;

/** Relative cost of each action in the same units (staff time, offer cost, message cost). */
export const NBA_COST: Record<NbaAction, number> = {
  standard_reminder: 0.1,
  change_channel: 0.3,
  auto_renew_invite: 0.2,
  instalment_plan: 1,
  cover_adjustment: 0.8,
  loyalty_benefit: 4,
  agent_call: 3,
  retention_call: 6,
  service_recovery_first: 5,
};

/** Tie-break order when two actions score the same. */
const ACTION_ORDER: NbaAction[] = [
  'service_recovery_first', 'retention_call', 'loyalty_benefit', 'agent_call', 'instalment_plan', 'cover_adjustment',
  'change_channel', 'auto_renew_invite', 'standard_reminder',
];

/** Promotional actions that must not go to a customer with an open claim or complaint (§7.10). */
const PROMOTIONAL: NbaAction[] = ['loyalty_benefit', 'auto_renew_invite'];

const BAND_WORDS: Record<Band, string> = {
  likely: 'likely to renew',
  uncertain: 'uncertain to renew',
  at_risk: 'at risk of lapsing',
  very_high_risk: 'at very high risk of lapsing',
};

const isHighRisk = (band: Band) => band === 'at_risk' || band === 'very_high_risk';

function pct(value: number): string {
  const r = Math.round(value * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Step 1: which actions are allowed at all, each with the agent-facing reason. */
function eligibleActions(i: NbaInput): Map<NbaAction, string> {
  const eligible = new Map<NbaAction, string>();
  const issues: string[] = [];
  if (i.openClaim) issues.push('a claim is still open');
  if (i.openComplaint) issues.push('a complaint is open');
  if (i.recentRejection) issues.push('a claim was recently rejected');
  if (issues.length) {
    eligible.set('service_recovery_first',
      `Fix the service issue before asking for payment: ${issues.join(', ')}. Give the customer a clear timeline and next step first. The renewal conversation comes after.`);
  }
  if (i.poorClaimExperience) {
    eligible.set('retention_call',
      `Poor claim experience: a retention specialist should call to explain what happened and what the policy paid before any renewal request (customer is ${BAND_WORDS[i.band]}).`);
  } else if (i.valueTier === 'high' && isHighRisk(i.band)) {
    eligible.set('retention_call',
      `High-value customer ${BAND_WORDS[i.band]}: a retention specialist should call, fix any service issue and use an approved offer only if needed.`);
  }
  if (i.valueTier === 'high' && isHighRisk(i.band)) {
    eligible.set('loyalty_benefit',
      `High-value customer ${BAND_WORDS[i.band]}: a loyalty benefit within the filed discount limits can tip the decision (offer budget left ${formatINR(i.offerBudgetRemainingPaise)}).`);
  }
  if (i.activeAgent && (i.band === 'uncertain' || i.band === 'at_risk')) {
    eligible.set('agent_call',
      `Customer has an active agent and is ${BAND_WORDS[i.band]}: a call from their own agent is the most likely way to secure the renewal.`);
  }
  if (i.premiumIncreasePercent >= NBA_THRESHOLDS.instalmentIncreasePercent) {
    eligible.set('instalment_plan',
      `Premium rises ${pct(i.premiumIncreasePercent)}%: offer instalments so the customer does not have to pay the higher amount at once.`);
  } else if (!i.reliablePayer && i.band !== 'likely') {
    eligible.set('instalment_plan',
      `Payment history shows difficulty paying in one go and the customer is ${BAND_WORDS[i.band]}: offer an instalment plan.`);
  }
  if (i.premiumIncreasePercent >= NBA_THRESHOLDS.coverAdjustmentIncreasePercent) {
    eligible.set('cover_adjustment',
      `Premium rise of ${pct(i.premiumIncreasePercent)}% is the barrier: show a higher deductible or different add-ons to bring the price down.`);
  }
  if (i.remindersUnopened >= NBA_THRESHOLDS.unopenedRemindersForChannelSwitch) {
    eligible.set('change_channel',
      `${i.remindersUnopened} reminders unopened: switch to the customer's next channel or send at a time they usually respond.`);
  }
  if (i.reliablePayer && !i.hasMandate) {
    eligible.set('auto_renew_invite',
      'Pays reliably but has no auto-pay mandate: invite them to turn on auto-renew so next year needs no action.');
  }
  eligible.set('standard_reminder', i.band === 'likely'
    ? 'Likely to renew: the standard reminder schedule is enough. No extra intervention is needed.'
    : 'No targeted action applies: keep the standard reminder schedule.');
  return eligible;
}

/** Step 2: rank by expected uplift minus cost. */
function score(action: NbaAction, i: NbaInput): number {
  let uplift = NBA_UPLIFT[action][i.band];
  if (action === 'retention_call' && i.poorClaimExperience) uplift = Math.max(uplift, POOR_CLAIM_RETENTION_UPLIFT);
  return uplift - NBA_COST[action];
}

function rank(actions: NbaAction[], i: NbaInput): NbaAction[] {
  return [...actions].sort((a, b) => {
    // Service recovery is a hard precedence rule, not a scored choice.
    if (a === 'service_recovery_first') return -1;
    if (b === 'service_recovery_first') return 1;
    const diff = score(b, i) - score(a, i);
    return diff !== 0 ? diff : ACTION_ORDER.indexOf(a) - ACTION_ORDER.indexOf(b);
  });
}

export function nextBestAction(input: NbaInput): NbaOutput {
  const eligible = eligibleActions(input);
  const guardrailNotes: string[] = [];

  // Step 3: guardrails.
  if (eligible.has('loyalty_benefit') && input.offerBudgetRemainingPaise <= 0) {
    eligible.delete('loyalty_benefit');
    guardrailNotes.push('Loyalty benefit skipped: the offer budget is used up.');
  }
  const serviceRecovery = eligible.has('service_recovery_first');
  if (serviceRecovery) {
    const removed = PROMOTIONAL.filter((a) => eligible.delete(a));
    if (removed.length) guardrailNotes.push(`Promotional actions paused until the service issue is resolved: ${removed.join(', ')}.`);
  }

  let ranked = rank([...eligible.keys()], input);
  let action = ranked[0];
  let reason = eligible.get(action) ?? '';

  const capReached = input.contactsThisWeek >= input.weeklyContactCap;
  if (capReached) {
    if (action === 'service_recovery_first') {
      guardrailNotes.push(`Weekly contact cap reached (${input.contactsThisWeek} of ${input.weeklyContactCap}). Service recovery is a service contact and is not held back by the cap. Hold every sales message.`);
      ranked = ranked.filter((a) => a === 'service_recovery_first');
    } else {
      const deferred = action;
      guardrailNotes.push(`Weekly contact cap reached (${input.contactsThisWeek} of ${input.weeklyContactCap}): hold "${deferred}" until next week. Only the statutory renewal notice may go out now.`);
      action = 'standard_reminder';
      reason = `Contact limit reached for this week, so only the statutory renewal notice goes now. Next week: ${eligible.get(deferred) ?? deferred}`;
      ranked = ['standard_reminder', ...ranked.filter((a) => a !== 'standard_reminder')];
    }
  }

  if (action === 'loyalty_benefit') guardrailNotes.push('Any discount must stay within the filed discount limits and the remaining offer budget.');

  const alternatives = ranked.filter((a) => a !== action).slice(0, 3);
  return { action, reason, alternatives, guardrailNotes };
}
