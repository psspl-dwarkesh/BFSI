// Who may take a claim when the claims manager assigns or moves it (O2, TODO item 4). Pure, so the rule is tested
// without a database: the person is active staff, holds a role that handles claims on the claim's line, works that line,
// and covers the claim's region when they work by region. The manager moves only claims inside their own lines and
// regions. reassignClaim (decisions.ts) enforces both; the claim page and the team page list people with the same rule.
import type { Role } from '../../core/types.ts';

/** Claim statuses that need no more work. A claim in one of these is not assigned or moved. */
export const CLOSED_CLAIM_STATUSES: readonly string[] = ['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'];

const HANDLERS: Record<'health' | 'motor', readonly Role[]> = {
  health: ['claims_processor', 'senior_processor', 'medical_officer', 'claims_manager'],
  motor: ['claims_processor', 'senior_processor', 'motor_assessor', 'claims_manager'],
};

/** The roles that work claims on a line. */
export function handlerRoles(line: string): readonly Role[] {
  return line === 'health' || line === 'motor' ? HANDLERS[line] : [];
}

export type AssignTarget = { kind: string; active: boolean; roles: readonly string[]; lines: readonly string[]; regions: readonly string[] };
export type AssignClaim = { line: string; region: string | null; status: string };

/** Why this person cannot take the claim, or null when they can. */
export function assignBlock(person: AssignTarget, claim: AssignClaim): string | null {
  if (CLOSED_CLAIM_STATUSES.includes(claim.status)) return 'This claim is closed, so it is not assigned to anyone';
  if (person.kind !== 'staff' || !person.active) return 'That person is not an active member of staff';
  const handlers = handlerRoles(claim.line);
  if (!person.roles.some((r) => handlers.includes(r as Role))) return `That person does not handle ${claim.line} claims`;
  if (!person.lines.includes(claim.line)) return `That person does not work on ${claim.line} claims`;
  if (claim.region && person.regions.length && !person.regions.includes(claim.region)) return `That person does not cover the ${claim.region} region`;
  return null;
}

/** The manager's own reach: claims on their lines, and in their regions when they have any. */
export function managerCovers(manager: { lines: readonly string[]; regions: readonly string[] }, claim: { line: string; region: string | null }): boolean {
  if (!manager.lines.includes(claim.line)) return false;
  return !manager.regions.length || !claim.region || manager.regions.includes(claim.region);
}
