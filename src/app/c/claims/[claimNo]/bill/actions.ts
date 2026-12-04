'use server';

// Customer bill break-up (reimbursement): the lines of the final hospital bill. saveCustomerBillLines re-checks that
// the claim is on the customer's account, still open, not yet confirmed by our team, and that the lines add up.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { saveCustomerBillLines } from '@/server/domain/claims/bill-entry';
import { checkBillLines, parseLinesPayload, rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { DomainError } from '@/server/db';

export type BillFormState = { error: string | null; savedRevision: number | null };

export async function saveCustomerBillAction(_previous: BillFormState, form: FormData): Promise<BillFormState> {
  const actor = await requirePortal('customer');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    billTotalRupees: z.string().trim().min(1, 'Enter the final bill total.'),
    linesJson: z.string().min(2).max(60_000),
    revision: z.coerce.number().int().min(0),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the bill lines.', savedRevision: null };
  const { claimNo, billTotalRupees, linesJson, revision } = parsed.data;
  const billTotalPaise = rupeesToPaise(billTotalRupees);
  if (!billTotalPaise) return { error: 'Enter the final bill total in rupees.', savedRevision: null };
  const lines = parseLinesPayload(linesJson);
  if (!lines) return { error: 'The bill lines could not be read. Reload the page and try again.', savedRevision: null };
  const check = checkBillLines(lines, billTotalPaise);
  if (!check.ok) return { error: check.errors[0], savedRevision: null };
  const result = await command('customer.claim.bill_lines', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', 'This claim is not on your account.', 403);
    return saveCustomerBillLines(ctx, claim.id, { lines, billTotalPaise, expectedRevision: revision });
  }, { actor });
  if (!result.ok) return { error: result.error, savedRevision: null };
  revalidatePath(`/c/claims/${claimNo}`);
  revalidatePath(`/c/claims/${claimNo}/bill`);
  return { error: null, savedRevision: result.data.revision };
}
