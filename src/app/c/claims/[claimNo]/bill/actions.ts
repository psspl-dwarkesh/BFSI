'use server';

// Customer bill break-up (reimbursement): the lines of the final hospital bill. saveCustomerBillLines re-checks that
// the claim is on the customer's account, still open, not yet confirmed by our team, and that the lines add up.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { saveCustomerBillLines } from '@/server/domain/claims/bill-entry';
import { checkBillLines, parseLinesPayload, rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { DomainError } from '@/server/db';

export type BillFormState = { error: string | null; savedRevision: number | null };

export async function saveCustomerBillAction(_previous: BillFormState, form: FormData): Promise<BillFormState> {
  const actor = await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    billTotalRupees: z.string().trim().min(1),
    linesJson: z.string().min(2).max(60_000),
    revision: z.coerce.number().int().min(0),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const totalMissing = parsed.error.issues.some((issue) => issue.path[0] === 'billTotalRupees');
    const error = totalMissing ? say('Enter the final bill total.', 'अंतिम बिल की कुल राशि भरें।') : say('Check the bill lines.', 'बिल की पंक्तियाँ जाँचें।');
    return { error, savedRevision: null };
  }
  const { claimNo, billTotalRupees, linesJson, revision } = parsed.data;
  const billTotalPaise = rupeesToPaise(billTotalRupees);
  if (!billTotalPaise) return { error: say('Enter the final bill total in rupees.', 'अंतिम बिल की कुल राशि रुपयों में भरें।'), savedRevision: null };
  const lines = parseLinesPayload(linesJson);
  if (!lines) return { error: say('The bill lines could not be read. Reload the page and try again.', 'बिल की पंक्तियाँ पढ़ी नहीं जा सकीं। पेज फिर से लोड करके दोबारा कोशिश करें।'), savedRevision: null };
  const check = checkBillLines(lines, billTotalPaise);
  if (!check.ok) return { error: say(check.errors[0], check.errorsHi[0]), savedRevision: null };
  const result = await command('customer.claim.bill_lines', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', { en: 'This claim is not on your account.', hi: 'यह क्लेम आपके खाते में नहीं है।' }, 403);
    return saveCustomerBillLines(ctx, claim.id, { lines, billTotalPaise, expectedRevision: revision });
  }, { actor });
  if (!result.ok) return { error: result.error, savedRevision: null };
  revalidatePath(`/c/claims/${claimNo}`);
  revalidatePath(`/c/claims/${claimNo}/bill`);
  return { error: null, savedRevision: result.data.revision };
}
