// Named business owners (PwC governance: every automated decision is explainable, auditable and has a named business
// owner). A rule, limit, template or model has an author and an approver, but the person who answers for what it does
// is its business owner: a named, active staff member. The owner is set when a version is drafted and changes only
// through a new drafted version, so the same maker-checker approval covers a change of owner.

import type { Ctx } from '../db.ts';
import { DomainError } from '../db.ts';

export type OwnerCandidate = { id: string; name: string; title: string | null };

/** Staff and admin accounts that can be named: active, and never a customer or a partner. */
export async function ownerCandidates(db: Pick<Ctx['db'], 'query'>): Promise<OwnerCandidate[]> {
  return db.query<OwnerCandidate>(
    `select u.id, u.display_name as name, u.title
       from insure.users u
      where u.active and u.kind in ('staff', 'admin')
      order by u.display_name`);
}

/**
 * The business owner for a new version. An explicit owner is checked and used. With none given, the version inherits
 * the owner of the live version, else of the latest version. Throws when there is nobody to inherit from, so a
 * version never goes through without a named owner.
 */
export async function resolveBusinessOwner(ctx: Ctx, kind: string, key: string, requested?: string | null): Promise<string> {
  if (requested) {
    const u = await ctx.db.maybe<{ id: string }>("select id from insure.users where id = $1 and active and kind in ('staff', 'admin')", [requested]);
    if (!u) throw new DomainError('invalid', 'The business owner must be an active member of staff');
    return u.id;
  }
  const inherited = await ctx.db.maybe<{ owner: string | null }>(
    `select business_owner_id::text as owner from insure.config_items
      where kind = $1 and key = $2 and business_owner_id is not null
      order by (state = 'live') desc, version desc limit 1`, [kind, key]);
  if (!inherited?.owner) throw new DomainError('invalid', 'Name a business owner for this change');
  return inherited.owner;
}
