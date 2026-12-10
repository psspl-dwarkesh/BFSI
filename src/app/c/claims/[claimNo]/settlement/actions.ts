'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { disputeLine } from '@/server/domain/claims/decisions';
import { loadClaimByNo } from '@/server/domain/claims/common';

export type DisputeState = { ok: boolean; error: string | null };

/** C8: the customer questions one deducted line. The domain checks ownership and routes it to an independent
 * reviewer who answers within 48 hours. disputeLine enforces that only the policyholder (or their delegate) can
 * raise it, so loading the claim by number here is safe. */
export async function disputeLineAction(_prev: DisputeState | null, form: FormData): Promise<DisputeState> {
  await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    lineId: z.uuid(),
    reason: z.string().trim().min(10, say('Tell us why this looks wrong, in a sentence or two.', 'बताइए कि यह क्यों गलत लगता है, एक-दो वाक्यों में।')).max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? say('Check the reason.', 'कारण जाँचें।') };
  const { claimNo, lineId, reason } = parsed.data;
  const result = await command('customer.claim.dispute_line', async (ctx) => disputeLine(ctx, (await loadClaimByNo(ctx, claimNo)).id, lineId, reason));
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath(`/c/claims/${claimNo}/settlement`);
  return { ok: true, error: null };
}
