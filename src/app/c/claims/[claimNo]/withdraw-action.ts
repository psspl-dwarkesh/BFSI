'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { withdrawClaim } from '@/server/domain/claims/intake';

export type WithdrawState = { error: string | null; done: boolean };

/** The customer withdraws their own claim before a decision. Ownership and the allowed statuses are checked in the domain. */
export async function withdrawClaimAction(_previous: WithdrawState, form: FormData): Promise<WithdrawState> {
  const actor = await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({ claimNo: z.string().trim().min(3).max(40), reason: z.string().trim().min(5).max(500) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: say('Tell us in a few words why you are withdrawing.', 'कुछ शब्दों में बताएँ कि आप क्लेम क्यों वापस ले रहे हैं।'), done: false };
  const result = await command('customer.withdraw_claim', async (ctx) => {
    const claim = await ctx.db.one<{ id: string }>(
      'select c.id from insure.claims c join insure.policies p on p.id = c.policy_id where c.claim_no = $1 and p.party_id = $2', [parsed.data.claimNo, actor.partyId]);
    return withdrawClaim(ctx, claim.id, parsed.data.reason);
  });
  if (!result.ok) return { error: result.error, done: false };
  revalidatePath(`/c/claims/${parsed.data.claimNo}`);
  revalidatePath('/c/claims');
  return { error: null, done: true };
}
