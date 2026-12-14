// Small English label maps for the ops (Operations) workbench pages. Staff screens are English-primary, so these
// take no locale. Kept inside src/app/ops so the ops pages stay self-contained.
import type { ClaimType } from '@/server/core/types';
import { slaLabel as sharedSlaLabel } from '../_shell/sla-labels';

/** Staff wording for the clocks whose shared label speaks to the customer ("Settling your claim"). */
const STAFF_SLA_LABELS: Record<string, string> = {
  registration: 'Acknowledgement due',
  cashless_settlement: 'Settlement due',
  reimbursement_settlement: 'Settlement due',
  motor_settlement: 'Settlement due',
  theft_settlement: 'Settlement due',
  query_response: 'Documents due from the customer',
  grievance_resolution: 'Complaint reply due',
};

export function slaLabel(code: string | null | undefined): string {
  if (code && STAFF_SLA_LABELS[code]) return STAFF_SLA_LABELS[code];
  const shared = sharedSlaLabel(code, 'en');
  return shared === sharedSlaLabel(null, 'en') ? 'Promise clock' : shared;
}

export const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  cashless: 'Cashless',
  reimbursement: 'Reimbursement',
  own_damage: 'Own damage',
  theft: 'Theft',
  third_party: 'Third party',
  death: 'Death',
};

/** Who had the authority to decide, as stored on a decision. */
export const AUTHORITY_LABELS: Record<string, string> = {
  STP: 'Automatic, within the approval rules',
  MO: 'Medical officer',
  L1: 'Level 1 approver',
  L2: 'Level 2 approver',
  L3: 'Level 3 approver',
  committee: 'Claims committee',
};

export const LANE_LABELS: Record<string, string> = {
  fast: 'Fast lane',
  standard: 'Standard',
  complex: 'Complex',
  suspicious: 'Suspicious',
};

export const CHANNEL_LABELS: Record<string, string> = {
  app: 'App', web: 'Web', whatsapp: 'WhatsApp', call_centre: 'Call centre', branch: 'Branch',
  agent: 'Agent', hospital: 'Hospital', garage: 'Garage', third_party: 'Third party',
};

export const DOC_STATE_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  verified: 'good', readable: 'info', received: 'neutral', unreadable: 'warning', rejected_infected: 'critical', superseded: 'neutral',
};

export const RECOMMENDATION_LABELS: Record<string, string> = {
  reject: 'Repudiation', reduce: 'Reduce payable', approve_above_limit: 'Approve above limit',
  reopen: 'Reopen', ex_gratia: 'Ex-gratia', total_loss: 'Total loss',
};

export const RECO_STATUS_LABELS: Record<string, string> = {
  pending_manager: 'Pending manager', pending_committee: 'Pending committee', decided: 'Decided', returned: 'Returned',
};

/** Investigation outcomes and the fraud categories used for regulatory fraud reporting (the database checks the same keys). */
export const CASE_OUTCOME_LABELS: Record<string, string> = { genuine: 'Genuine', suspected: 'Suspected', proven: 'Proven' };
export const FRAUD_CATEGORY_LABELS: Record<string, string> = {
  policyholder: 'Policyholder', external: 'External (hospital, garage or other third party)', distribution: 'Distribution (agent or broker)',
  internal: 'Internal (staff)', affinity: 'Affinity or organised group', cyber: 'Cyber',
};

export const FRAUD_STATUS_LABELS: Record<string, string> = {
  open: 'Open', accepted: 'Accepted', dismissed: 'Dismissed', case_opened: 'Case opened',
};

export const PREAUTH_STATUS_LABELS: Record<string, string> = {
  requested: 'Requested', approved: 'Approved', referred: 'Referred', queried: 'Queried', denial_recommended: 'Denial recommended', withdrawn: 'Withdrawn',
};

/** Every payment status the database allows (insure.payments status check), in plain words. */
export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  awaiting_release: 'Waiting for release',
  instructed: 'Sent to the bank',
  confirmed: 'Paid',
  failed: 'Failed',
  returned: 'Returned by the bank',
  unknown: 'Sent, bank has not confirmed',
  reissued: 'Replaced by a reissue',
};

/** Reconciliation break kinds (insure.recon_breaks kind check), in plain words. */
export const RECON_BREAK_LABELS: Record<string, string> = {
  instruction_without_bank: "Sent to the bank, not in the bank's file yet",
  bank_without_instruction: "In the bank's file, but we sent no such payment",
  amount_mismatch: "Amount differs from the bank's file",
  duplicate_premium: 'Premium received twice',
};

export const GRIEVANCE_CATEGORY_LABELS: Record<string, string> = {
  claim_delay: 'Claim delay', claim_rejection: 'Claim rejection', deduction: 'Deduction', renewal_premium: 'Renewal premium',
  service: 'Service', mis_selling: 'Mis-selling', payment: 'Payment', privacy: 'Privacy', other: 'Other',
};

export const GRIEVANCE_STATUS_LABELS: Record<string, string> = {
  open: 'Open', acknowledged: 'Acknowledged', investigating: 'Investigating', awaiting_customer: 'Awaiting customer',
  resolved: 'Resolved', closed: 'Closed', escalated: 'Escalated',
};

export const GRIEVANCE_LEVEL_LABELS: Record<string, string> = {
  gro: 'GRO', bima_bharosa: 'Bima Bharosa', ombudsman: 'Ombudsman',
};

export const RETENTION_PLAYBOOK_LABELS: Record<string, string> = {
  rejection_recovery: 'Rejection recovery', price_objection: 'Price objection', service_recovery: 'Service recovery',
  lapse_winback: 'Lapse win-back', proactive_save: 'Proactive save',
  // Claims-to-renewal playbooks (engines/c2r.ts), named for the situation the specialist walks into.
  RED_UNRESOLVED_CLAIM: 'Claim still open', RED_REJECTED_OR_REDUCED: 'Claim rejected or reduced',
  AMBER_SLOW_PAID: 'Claim paid late', AMBER_PREMIUM_AFTER_CLAIM: 'Premium up after a claim',
  AMBER_OPEN_COMPLAINT: 'Open complaint', GREEN_FAST_CLEAN: 'Claim paid quickly',
  GREEN_NO_CLAIMS: 'No claims', GREEN_STANDARD: 'Standard renewal',
};

export function titleCase(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
