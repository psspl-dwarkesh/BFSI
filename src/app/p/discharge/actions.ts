'use server';

// Partner Hub P3 mutation (hospital_desk, tpa): raise a final-bill discharge request against an approved cashless
// admission, with the itemised final bill. requestDischarge re-checks hospital ownership, an approved authorisation
// on the claim, that no discharge request is already open and that the lines add up to the bill total.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { requestDischarge } from '@/server/domain/claims/cashless';
import { checkBillLines, parseLinesPayload, rupeesToPaise } from '@/server/domain/claims/bill-lines';

export type DischargeState = { error: string | null; sent: { claimNo: string; requestNo: string | null; status: string | null } | null };

const fail = (error: string): DischargeState => ({ error, sent: null });

export async function requestDischargeAction(_previous: DischargeState, form: FormData): Promise<DischargeState> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the admission.'),
    finalBillRupees: z.string().trim().min(1, 'Enter the final bill total in rupees.'),
    roomRentRupees: z.coerce.number().positive('Enter the room rent per day in rupees.'),
    days: z.coerce.number().int().positive('Enter the number of days admitted.').max(365),
    linesJson: z.string().min(2, 'Enter the lines of the final bill.').max(60_000),
    note: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Check the discharge details.');
  const { claimNo, finalBillRupees, roomRentRupees, days, linesJson, note } = parsed.data;
  const finalBillPaise = rupeesToPaise(finalBillRupees);
  if (!finalBillPaise) return fail('Enter the final bill total in rupees.');
  const lines = parseLinesPayload(linesJson);
  if (!lines) return fail('The bill lines could not be read. Reload the page and enter them again.');
  const check = checkBillLines(lines, finalBillPaise);
  if (!check.ok) return fail(check.errors[0]);
  const result = await command('partner.discharge.request', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return requestDischarge(ctx, claim.id, {
      finalBillPaise,
      roomRentPerDayPaise: Math.round(roomRentRupees * 100),
      days,
      lines,
      note: note || undefined,
    });
  });
  if (!result.ok) return fail(result.error);
  revalidatePath('/p/discharge');
  revalidatePath('/p/preauth');
  return { error: null, sent: { claimNo, requestNo: result.data.requestNo, status: result.data.status } };
}
