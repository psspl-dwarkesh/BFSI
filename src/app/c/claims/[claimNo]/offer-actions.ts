'use server';

// Customer answer to the motor cash settlement offer. acceptCashOffer and declineCashOffer re-check ownership,
// expiry, eligibility and claim state; acceptance records the approval under the cash rule.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { DomainError } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { acceptCashOffer, declineCashOffer } from '@/server/domain/claims/motor';

const claimNoField = z.object({ claimNo: z.string().trim().min(1).max(40), reason: z.string().trim().max(500).optional() });

export async function acceptCashOfferAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = claimNoField.safeParse(Object.fromEntries(form));
  if (!parsed.success) return (await wording())('Reload the page and try again.', 'पेज फिर से लोड करें और दोबारा कोशिश करें।');
  const { claimNo } = parsed.data;
  const result = await command('customer.claim.cash_offer.accept', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', { en: 'This claim is not on your account.', hi: 'यह क्लेम आपके खाते में नहीं है।' }, 403);
    return acceptCashOffer(ctx, claim.id);
  }, { actor });
  if (!result.ok) return result.error;
  revalidatePath(`/c/claims/${claimNo}`);
  revalidatePath('/c/claims');
  return null;
}

export async function declineCashOfferAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = claimNoField.safeParse(Object.fromEntries(form));
  if (!parsed.success) return (await wording())('Reload the page and try again.', 'पेज फिर से लोड करें और दोबारा कोशिश करें।');
  const { claimNo, reason } = parsed.data;
  const result = await command('customer.claim.cash_offer.decline', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', { en: 'This claim is not on your account.', hi: 'यह क्लेम आपके खाते में नहीं है।' }, 403);
    return declineCashOffer(ctx, claim.id, reason);
  }, { actor });
  if (!result.ok) return result.error;
  revalidatePath(`/c/claims/${claimNo}`);
  return null;
}
