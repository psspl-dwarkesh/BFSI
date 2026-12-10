// Policy decision point (§5.3, BUILD_GUIDE §5): role allows the action → record attributes match the user's
// (line, region, assignment) → not on the user's conflict list → amount within authority → maker ≠ checker →
// medical fields only for need-to-know roles → masked fields revealed only with a logged reason.

import type { Actor, Role, UserActor } from './core/types.ts';
import { hasRole } from './core/types.ts';
import { DomainError, ForbiddenError } from './db.ts';

export const OPS_CLAIM_READERS: Role[] = [
  'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'fraud_investigator',
  'claims_manager', 'review_committee', 'finance_officer', 'grievance_officer', 'retention_specialist', 'underwriter', 'renewal_ops',
];

export function requireUser(actor: Actor): UserActor {
  if (actor.kind !== 'user') throw new ForbiddenError({ en: 'A signed-in person is required', hi: 'आगे बढ़ने के लिए साइन इन करें।' });
  return actor;
}

export function requireRole(actor: Actor, ...roles: Role[]): UserActor {
  if (!hasRole(actor, ...roles)) throw new ForbiddenError(`This needs one of: ${roles.join(', ')}`);
  return actor as UserActor;
}

export function breakGlassActive(actor: Actor, now: Date): boolean {
  return actor.kind === 'user' && Boolean(actor.breakGlassUntil) && Date.parse(actor.breakGlassUntil!) > now.getTime();
}

/**
 * SQL predicate limiting claims (alias `c`, policies alias `p`, party alias `py`) to what the actor may see.
 * Returns a fragment that uses positional parameters starting at `start`, and the values to append.
 * Partners see only assigned claims, and lose access `partnerDays` after closure (§5.3).
 */
export function claimScope(actor: Actor, start: number, nowIso: string, partnerDays = 30): { sql: string; params: unknown[] } {
  if (actor.kind !== 'user') return { sql: 'true', params: [] };
  const roles = actor.roles;
  const parts: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${start + params.length - 1}`; };

  if (roles.includes('compliance_auditor') || (actor.breakGlassUntil && Date.parse(actor.breakGlassUntil) > Date.parse(nowIso))) return { sql: 'true', params: [] };

  if (roles.includes('policyholder') && actor.partyId) parts.push(`p.party_id = ${p(actor.partyId)}::uuid`);
  if (roles.includes('member_delegate')) {
    parts.push(`exists (select 1 from insure.delegations d where d.grantor_party_id = p.party_id and d.grantee_user_id = ${p(actor.id)}::uuid
      and d.revoked_at is null and d.expires_at > ${p(nowIso)}::timestamptz and 'track_claims' = any(d.scope))`);
  }
  if (roles.includes('nominee')) {
    parts.push(`exists (select 1 from insure.nominees n where n.policy_id = p.id and n.user_id = ${p(actor.id)}::uuid and n.entitlement_status <> 'not_triggered')`);
  }
  const partnerWindow = (column: string) =>
    `(${column} = ${p(actor.partnerId)}::uuid and (c.closed_at is null or c.closed_at > ${p(nowIso)}::timestamptz - make_interval(days => ${p(partnerDays)}::int)))`;
  if (actor.partnerId && (roles.includes('hospital_desk') || roles.includes('tpa'))) parts.push(partnerWindow('c.hospital_id'));
  if (actor.partnerId && roles.includes('garage')) parts.push(partnerWindow('c.garage_id'));
  if (actor.partnerId && roles.includes('surveyor')) {
    parts.push(`exists (select 1 from insure.surveys s where s.claim_id = c.id and s.surveyor_id = ${p(actor.partnerId)}::uuid and s.status <> 'declined')`);
  }
  if (actor.partnerId && roles.includes('investigator')) {
    parts.push(`exists (select 1 from insure.investigations i where i.claim_id = c.id and i.field_partner_id = ${p(actor.partnerId)}::uuid and i.closed_at is null)`);
  }
  if (roles.includes('agent')) parts.push(`p.agent_user_id = ${p(actor.id)}::uuid`);

  if (roles.some((r) => OPS_CLAIM_READERS.includes(r))) {
    const lines = p(actor.lines);
    const regions = p(actor.regions);
    const conflicts = p(actor.conflicts);
    parts.push(`(c.line = any(${lines}::text[]) and (cardinality(${regions}::text[]) = 0 or py.region = any(${regions}::text[]))
      and not (p.party_id = any(${conflicts}::uuid[])))`);
  }
  return { sql: parts.length ? `(${parts.join(' or ')})` : 'false', params };
}

/** Diagnosis and medical documents: medical officers, the assigned processor, the customer, the treating hospital, compliance (§5.3). */
export function canSeeMedical(actor: Actor, claim: { assigned_to: string | null; party_id: string; hospital_id: string | null; line: string }): boolean {
  if (claim.line !== 'health') return true;
  if (actor.kind !== 'user') return true;
  const r = actor.roles;
  if (r.includes('medical_officer') || r.includes('compliance_auditor') || r.includes('review_committee')) return true;
  if ((r.includes('claims_processor') || r.includes('senior_processor')) && claim.assigned_to === actor.id) return true;
  if ((r.includes('policyholder') || r.includes('member_delegate')) && actor.partyId === claim.party_id) return true;
  if (r.includes('policyholder') && actor.partyId === claim.party_id) return true;
  if ((r.includes('hospital_desk') || r.includes('tpa')) && actor.partnerId && actor.partnerId === claim.hospital_id) return true;
  return false;
}

/** Fraud scores and rules are visible only to fraud, management and compliance roles (§6.7, §19.5). */
export function canSeeFraud(actor: Actor): boolean {
  return hasRole(actor, 'fraud_investigator', 'claims_manager', 'review_committee', 'compliance_auditor', 'senior_processor', 'claims_processor');
}

export function assertNotConflicted(actor: Actor, partyId: string) {
  if (actor.kind === 'user' && actor.conflicts.includes(partyId)) {
    throw new ForbiddenError('Conflict of interest: you cannot handle a claim on this policy. The attempt was logged.');
  }
}

export function assertMakerChecker(makerRef: string | null | undefined, checker: Actor, what: string) {
  if (makerRef && makerRef === checker.id) {
    throw new DomainError('four_eyes', `Four-eyes rule: the person who prepared this ${what} cannot approve it.`, 403);
  }
}

export function assertWithinAuthority(actor: Actor, amountPaise: number) {
  if (actor.kind !== 'user') return;
  if (actor.roles.includes('review_committee')) return;
  if (amountPaise > actor.authorityLimitPaise) {
    throw new DomainError('authority', 'This amount is above your authority limit. Send it for approval instead.', 403);
  }
}

export function maskTail(value: string | null | undefined, visible = 4): string {
  if (!value) return '—';
  const clean = String(value);
  if (clean.length <= visible) return '•'.repeat(clean.length);
  return `${'•'.repeat(Math.min(6, clean.length - visible))}${clean.slice(-visible)}`;
}

export function maskEmail(value: string | null | undefined): string {
  if (!value) return '—';
  const [name, domain] = value.split('@');
  return `${name.slice(0, 1)}•••@${domain ?? ''}`;
}

/** Staff who work a claim with the customer and may reveal their mobile or email, with a logged reason (§5.3). */
export const CONTACT_REVEAL_ROLES: Role[] = [
  'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'fraud_investigator',
  'claims_manager', 'grievance_officer', 'retention_specialist',
];

export function canRevealContact(actor: Actor): boolean {
  return actor.kind === 'user' && actor.roles.some((r) => CONTACT_REVEAL_ROLES.includes(r));
}

export function maskMobile(value: string | null | undefined): string {
  if (!value) return '—';
  const digits = value.replace(/\D/g, '');
  return `+91 ••••• •${digits.slice(-4)}`;
}
