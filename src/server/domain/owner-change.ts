// Changing a business owner (rules, thresholds and templates). The owner is part of a version, so a change is a new
// drafted version that carries the current live body with the new owner. It then goes through the same test, approval
// (a different person) and scheduling as any other change, and the old version stays on record with its owner.

import type { Ctx } from '../db.ts';
import { DomainError } from '../db.ts';
import { draftConfig } from './admin.ts';

export type OwnedKind = 'rule_set' | 'threshold' | 'template';

export async function proposeOwnerChange(ctx: Ctx, input: { kind: OwnedKind; key: string; businessOwnerId: string; reason: string }) {
  const current = await ctx.db.maybe<{ body: unknown; version: number; owner: string | null }>(
    `select body, version, business_owner_id::text as owner from insure.config_items
      where kind = $1 and key = $2 and state in ('live', 'retired')
      order by (state = 'live') desc, version desc limit 1`, [input.kind, input.key]);
  if (!current) throw new DomainError('state', 'There is no live version to change the owner of');
  if (current.owner === input.businessOwnerId) throw new DomainError('invalid', 'That person is already the business owner');
  return draftConfig(ctx, {
    kind: input.kind, key: input.key, body: current.body, businessOwnerId: input.businessOwnerId,
    reason: `New business owner. ${input.reason.trim()}`,
  });
}
