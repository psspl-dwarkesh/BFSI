// The policyholder's mobile and email on a claim are masked for staff (§5.3). A reveal is open only to roles that
// work the claim with the customer, only for a claim in the person's own scope, and is logged with its reason before
// the value leaves the server. The log cannot be edited (reveal_log is append-only).
import type { Ctx } from '../../db.ts';
import { DomainError, NotFoundError } from '../../db.ts';
import { CONTACT_REVEAL_ROLES, claimScope, requireRole } from '../../policy.ts';
import { logReveal } from '../admin.ts';

export type ContactField = 'mobile' | 'email';

/** Indian mobile in the form "+91 98765 43210". Anything that is not ten digits is returned as stored. */
export function formatMobile(value: string): string {
  const digits = value.replace(/\D/g, '').slice(-10);
  return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : value;
}

export async function revealClaimContact(ctx: Ctx, claimNo: string, field: ContactField, reason: string): Promise<string> {
  requireRole(ctx.actor, ...CONTACT_REVEAL_ROLES);
  const scope = claimScope(ctx.actor, 2, ctx.now.toISOString());
  const row = await ctx.db.maybe<{ mobile: string | null; email: string | null }>(
    `select py.mobile, py.email
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where c.claim_no = $1 and ${scope.sql}`,
    [claimNo, ...scope.params],
  );
  if (!row) throw new NotFoundError({ en: 'That claim is not in your work', hi: 'यह क्लेम आपके काम में नहीं है।' });
  const value = field === 'mobile' ? row.mobile : row.email;
  if (!value) throw new DomainError('invalid', field === 'mobile' ? 'There is no mobile number on file' : 'There is no email address on file');
  await logReveal(ctx, { recordType: 'claim', recordRef: claimNo, field: `policyholder.${field}`, reason });
  return field === 'mobile' ? formatMobile(value) : value;
}
