'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command } from '@/server/command';
import type { Line } from '@/server/core/types';
import { DomainError, idempotent } from '@/server/db';
import { createDraft, saveDraft, submitClaim } from '@/server/domain/claims/intake';
import { requirePortal } from '@/server/portal';

const fields = z.object({
  key: z.uuid(),
  policyId: z.uuid(),
  claimType: z.enum(['reimbursement', 'own_damage', 'theft']),
  incidentDate: z.iso.date(),
  place: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(2000),
  lateReason: z.string().trim().max(500),
});

export async function registerCustomerClaim(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check the policy, claim type, date and incident details.';
  const { key, policyId, claimType, incidentDate, place, description, lateReason } = parsed.data;
  const signature = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');

  const result = await command('customer.register_claim', (ctx) => idempotent(ctx, 'customer.register_claim', key, signature, async () => {
    const policy = await ctx.db.maybe<{ line: Line }>('select line from insure.policies where id = $1 and party_id = $2', [policyId, actor.partyId]);
    if (!policy) throw new DomainError('policy', 'Choose a policy listed on your account.');
    if ((policy.line === 'health') !== (claimType === 'reimbursement')) {
      throw new DomainError('claim_type', 'Choose a claim type that matches the policy.');
    }
    const incidentAt = new Date(`${incidentDate}T00:00:00+05:30`).toISOString();
    if (Date.parse(incidentAt) > ctx.now.getTime()) throw new DomainError('incident_date', 'The incident date cannot be in the future.');
    const { claimId } = await createDraft(ctx, { policyId, claimType, channel: 'web' });
    await saveDraft(ctx, claimId, { incidentAt, place, description, lateReason: lateReason || null });
    const { claimNo } = await submitClaim(ctx, claimId);
    return claimNo;
  }), { actor });
  if (!result.ok) return result.error;
  redirect(`/c/claims/${result.data}`);
}
