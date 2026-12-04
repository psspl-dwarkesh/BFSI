// Shared vocabulary for the insurance portal (requirements §5.2, §9.3, §9.4, BUILD_GUIDE §5).
// Plain TypeScript with no runtime dependencies so Next.js, Node scripts and tests can all import it.

export const CUSTOMER_ROLES = ['policyholder', 'member_delegate', 'nominee', 'corporate_hr'] as const;
export const PARTNER_ROLES = ['agent', 'hospital_desk', 'tpa', 'garage', 'surveyor', 'investigator'] as const;
export const OPS_ROLES = [
  'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'fraud_investigator',
  'claims_manager', 'review_committee', 'finance_officer', 'renewal_ops', 'retention_specialist', 'underwriter', 'grievance_officer',
] as const;
export const ADMIN_ROLES = [
  'rules_configurator', 'threshold_owner', 'template_admin', 'network_admin', 'model_owner', 'integration_admin',
  'security_admin', 'user_admin', 'compliance_auditor',
] as const;

export type CustomerRole = (typeof CUSTOMER_ROLES)[number];
export type PartnerRole = (typeof PARTNER_ROLES)[number];
export type OpsRole = (typeof OPS_ROLES)[number];
export type AdminRole = (typeof ADMIN_ROLES)[number];
export type Role = CustomerRole | PartnerRole | OpsRole | AdminRole;
export type Portal = 'customer' | 'partner' | 'ops' | 'admin';

export const ROLE_LABELS: Record<Role, string> = {
  policyholder: 'Policyholder',
  member_delegate: 'Family delegate',
  nominee: 'Nominee',
  corporate_hr: 'Corporate HR admin',
  agent: 'Agent / POSP',
  hospital_desk: 'Hospital insurance desk',
  tpa: 'TPA',
  garage: 'Garage',
  surveyor: 'Surveyor',
  investigator: 'Field investigator',
  contact_centre: 'Contact centre',
  claims_processor: 'Claims processor',
  senior_processor: 'Senior processor',
  medical_officer: 'Medical officer',
  motor_assessor: 'Motor assessor',
  fraud_investigator: 'Fraud investigator (SIU)',
  claims_manager: 'Claims manager',
  review_committee: 'Claims review committee',
  finance_officer: 'Finance officer',
  renewal_ops: 'Renewal operations',
  retention_specialist: 'Retention specialist',
  underwriter: 'Underwriter',
  grievance_officer: 'Grievance officer',
  rules_configurator: 'Rules configurator',
  threshold_owner: 'Threshold owner',
  template_admin: 'Template & campaign admin',
  network_admin: 'Network administrator',
  model_owner: 'Model owner',
  integration_admin: 'Integration admin',
  security_admin: 'Security administrator',
  user_admin: 'User administrator',
  compliance_auditor: 'Compliance / auditor',
};

export function portalOfRole(role: Role): Portal {
  if ((CUSTOMER_ROLES as readonly string[]).includes(role)) return 'customer';
  if ((PARTNER_ROLES as readonly string[]).includes(role)) return 'partner';
  if ((OPS_ROLES as readonly string[]).includes(role)) return 'ops';
  return 'admin';
}

export type Line = 'health' | 'motor';
export type ClaimType = 'cashless' | 'reimbursement' | 'own_damage' | 'theft' | 'third_party' | 'death';
export type Lane = 'fast' | 'standard' | 'complex' | 'suspicious';

export const CLAIM_STATUSES = [
  'draft', 'registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation',
  'rejection_recommended', 'approved', 'partly_approved', 'payment_in_progress', 'payment_failed', 'paid', 'rejected',
  'under_appeal', 'closed', 'closed_awaiting_documents', 'withdrawn', 'reopened',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  draft: 'Draft',
  registered: 'Registered',
  documents_pending: 'Documents pending',
  under_validation: 'Under validation',
  under_assessment: 'Under assessment',
  under_investigation: 'Under investigation',
  rejection_recommended: 'Rejection recommended',
  approved: 'Approved',
  partly_approved: 'Partly approved',
  payment_in_progress: 'Payment in progress',
  payment_failed: 'Payment failed',
  paid: 'Paid',
  rejected: 'Rejected',
  under_appeal: 'Under appeal',
  closed: 'Closed',
  closed_awaiting_documents: 'Closed — awaiting documents',
  withdrawn: 'Withdrawn',
  reopened: 'Reopened',
};

/** The neutral customer-facing wording (§6.7: investigations are never named to the customer). */
export function customerStatus(status: ClaimStatus): ClaimStatus | 'verification' {
  if (status === 'under_investigation') return 'verification';
  if (status === 'rejection_recommended') return 'under_assessment';
  return status;
}

export type StatusTone = 'good' | 'warning' | 'critical' | 'info' | 'neutral';
export function claimStatusTone(status: ClaimStatus): StatusTone {
  switch (status) {
    case 'approved': case 'paid': case 'closed': return 'good';
    case 'partly_approved': case 'documents_pending': case 'under_appeal': case 'closed_awaiting_documents': return 'warning';
    case 'rejected': case 'payment_failed': case 'rejection_recommended': return 'critical';
    case 'draft': case 'withdrawn': return 'neutral';
    default: return 'info';
  }
}

export const RENEWAL_STATUSES = [
  'upcoming', 'notified', 'quote_viewed', 'in_progress', 'referred', 'declined', 'payment_pending', 'paid', 'payment_failed',
  'issued', 'grace', 'lapsed', 'reinstatement_in_progress', 'lost', 'ported_out', 'cancelled',
] as const;
export type RenewalStatus = (typeof RENEWAL_STATUSES)[number];
export const RENEWAL_STATUS_LABELS: Record<RenewalStatus, string> = {
  upcoming: 'Upcoming',
  notified: 'Notified',
  quote_viewed: 'Quote viewed',
  in_progress: 'In progress',
  referred: 'With underwriter',
  declined: 'Declined',
  payment_pending: 'Payment pending',
  paid: 'Paid',
  payment_failed: 'Payment failed',
  issued: 'Renewed',
  grace: 'Grace period',
  lapsed: 'Lapsed',
  reinstatement_in_progress: 'Reinstatement in progress',
  lost: 'Lost',
  ported_out: 'Ported out',
  cancelled: 'Cancelled',
};
export function renewalStatusTone(status: RenewalStatus): StatusTone {
  switch (status) {
    case 'issued': case 'paid': return 'good';
    case 'grace': case 'payment_pending': case 'referred': case 'reinstatement_in_progress': return 'warning';
    case 'lapsed': case 'payment_failed': case 'lost': case 'declined': return 'critical';
    case 'ported_out': case 'cancelled': return 'neutral';
    default: return 'info';
  }
}

export type UserActor = {
  kind: 'user';
  id: string;
  name: string;
  email: string;
  userKind: 'customer' | 'partner' | 'staff' | 'admin';
  roles: Role[];
  lines: Line[];
  regions: string[];
  authorityLimitPaise: number;
  partyId: string | null;
  partnerId: string | null;
  partnerType: string | null;
  partnerName: string | null;
  persona: string | null;
  language: 'en' | 'hi';
  conflicts: string[];
  breakGlassUntil: string | null;
};

export type SystemActor = { kind: 'system'; id: string; name: string };
export type Actor = UserActor | SystemActor;

/** The reference stored on records and events: a user UUID, or `rule:<id>@<version>` / `model:<id>@<version>` / `system:<job>`. */
export function actorRef(actor: Actor): string {
  return actor.id;
}

export function systemActor(id: string, name?: string): SystemActor {
  return { kind: 'system', id, name: name ?? id };
}

export function hasRole(actor: Actor, ...roles: Role[]): boolean {
  return actor.kind === 'user' && actor.roles.some((r) => roles.includes(r));
}
