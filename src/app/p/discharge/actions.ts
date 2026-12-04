'use server';

// Partner Hub P3 mutation (hospital_desk, tpa): raise a final-bill discharge request against an approved cashless
// admission. requestDischarge re-checks hospital ownership, an approved authorisation on the claim, and that no
// discharge request is already open — scope and state are enforced in the domain layer.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { requestDischarge } from '@/server/domain/claims/cashless';

export async function requestDischargeAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the admission.'),
    finalBillRupees: z.coerce.number().positive('Enter the final bill total in rupees.'),
    roomRentRupees: z.coerce.number().positive('Enter the room rent per day in rupees.'),
    days: z.coerce.number().int().positive('Enter the number of days admitted.').max(365),
    note: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the discharge details.';
  const { claimNo, finalBillRupees, roomRentRupees, days, note } = parsed.data;
  const result = await command('partner.discharge.request', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return requestDischarge(ctx, claim.id, {
      finalBillPaise: Math.round(finalBillRupees * 100),
      roomRentPerDayPaise: Math.round(roomRentRupees * 100),
      days,
      note: note || undefined,
    });
  });
  if (!result.ok) return result.error;
  revalidatePath('/p/discharge');
  return null;
}
