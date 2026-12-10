// The role ladder ("one role up adds", §5.2, §22.1): who may add a person to the portal and which roles they may
// propose for them. A person proposes only roles strictly below their own level, and only within their own area:
//
//   level 5  security_admin, user_admin        add control-console and operations staff
//   level 4  review_committee and the other console roles (rules, thresholds, templates, network, models,
//            integrations, compliance)         add nobody
//   level 3  claims_manager                     adds the claims team below them
//   level 2  senior_processor, medical_officer, motor_assessor, fraud_investigator, underwriter, finance_officer
//   level 1  contact_centre, claims_processor, renewal_ops, retention_specialist, grievance_officer
//   level 0  customers and partners             come in through the policyholder import or partner onboarding
//
// Nobody proposes a role at or above their own level, so security_admin and user_admin are never granted from
// inside the portal. A proposal is only a request: every role still needs a second person's approval through
// requestRole / decideRole in admin.ts, which also blocks segregation-of-duties clashes (SOD_CONFLICTS).
//
// Must-not list (§5.2) choices made here: a claims manager cannot add finance officers (claim approvers do not
// release payments), fraud investigators (the SIU stays independent of the claims it checks) or grievance officers
// (complaints are reviewed apart from the decisions they are about). Compliance and the other console roles add
// nobody.
//
// Plain module with no I/O: tests import it directly.

import { ADMIN_ROLES, OPS_ROLES, ROLE_LABELS, type Role, type UserActor } from '../core/types.ts';
import { ForbiddenError } from '../db.ts';

export const ROLE_LEVEL: Record<Role, number> = {
  policyholder: 0, member_delegate: 0, nominee: 0, corporate_hr: 0,
  agent: 0, hospital_desk: 0, tpa: 0, garage: 0, surveyor: 0, investigator: 0,
  contact_centre: 1, claims_processor: 1, renewal_ops: 1, retention_specialist: 1, grievance_officer: 1,
  senior_processor: 2, medical_officer: 2, motor_assessor: 2, fraud_investigator: 2, underwriter: 2, finance_officer: 2,
  claims_manager: 3,
  review_committee: 4,
  rules_configurator: 4, threshold_owner: 4, template_admin: 4, network_admin: 4, model_owner: 4, integration_admin: 4, compliance_auditor: 4,
  user_admin: 5, security_admin: 5,
};

const STAFF_AND_CONSOLE: readonly Role[] = [...OPS_ROLES, ...ADMIN_ROLES];

/** Roles each proposer may put forward for someone else. Roles not listed here add nobody. */
export const ADDS: Partial<Record<Role, readonly Role[]>> = {
  security_admin: STAFF_AND_CONSOLE.filter((r) => ROLE_LEVEL[r] < ROLE_LEVEL.security_admin),
  user_admin: STAFF_AND_CONSOLE.filter((r) => ROLE_LEVEL[r] < ROLE_LEVEL.user_admin),
  claims_manager: ['contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor'],
};

/** Roles that may add people at all (the pages and the nav use this). */
export const ADDER_ROLES = Object.keys(ADDS) as Role[];

/** Every role the person may propose, in catalogue order. */
export function proposableRoles(roles: readonly Role[]): Role[] {
  const allowed = new Set<Role>();
  for (const own of roles) {
    for (const r of ADDS[own] ?? []) if (ROLE_LEVEL[r] < ROLE_LEVEL[own]) allowed.add(r);
  }
  return (Object.keys(ROLE_LABELS) as Role[]).filter((r) => allowed.has(r));
}

export function canPropose(roles: readonly Role[], role: Role): boolean {
  return proposableRoles(roles).includes(role);
}

/** Throws unless the actor may propose this role for someone else. */
export function assertCanPropose(actor: { kind: string; roles?: readonly Role[] }, role: Role): void {
  const roles = actor.kind === 'user' ? (actor.roles ?? []) : [];
  if (canPropose(roles, role)) return;
  const label = ROLE_LABELS[role] ?? role;
  if (!roles.some((r) => ADDS[r])) throw new ForbiddenError('Your role cannot add people or propose roles.');
  throw new ForbiddenError(`You cannot propose ${label}. A role can only be proposed by someone a level above it, in the same area.`);
}

/** The kind of account a role belongs on: operations roles on staff accounts, console roles on admin accounts. */
export function accountKindFor(role: Role): 'staff' | 'admin' | 'customer' | 'partner' {
  if ((OPS_ROLES as readonly string[]).includes(role)) return 'staff';
  if ((ADMIN_ROLES as readonly string[]).includes(role)) return 'admin';
  if (ROLE_LEVEL[role] === 0 && ['agent', 'hospital_desk', 'tpa', 'garage', 'surveyor', 'investigator'].includes(role)) return 'partner';
  return 'customer';
}

/** A role signs in through one front door; it is never granted on an account that opens another. */
export function assertRoleFitsAccount(accountKind: string, role: Role): void {
  const wanted = accountKindFor(role);
  if (wanted !== accountKind) {
    const where = { staff: 'an operations account', admin: 'a control-console account', customer: 'a customer account', partner: 'a partner account' }[wanted];
    throw new ForbiddenError(`${ROLE_LABELS[role] ?? role} belongs on ${where}. Add a separate account for it.`);
  }
}

/**
 * The highest approval authority (paise) a proposer may give a new person in this role: the delegation matrix level
 * for the role and, for an operations proposer, never more than their own limit. Console roles carry none.
 */
export function authorityCap(role: Role, matrix: { levels: Record<string, number>; roleLevels: Record<string, string> }, proposer: Pick<UserActor, 'userKind' | 'authorityLimitPaise'>): number {
  const level = matrix.roleLevels[role];
  let cap = 0;
  if (level === 'committee') cap = Number.MAX_SAFE_INTEGER;
  else if (level && level !== 'none') cap = matrix.levels[level] ?? 0;
  if (proposer.userKind === 'staff') cap = Math.min(cap, proposer.authorityLimitPaise);
  return cap;
}
