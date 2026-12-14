'use server';

// Partner Hub P5 mutation (garage): submit (or supplement) the garage estimate for a motor claim. Lines come from
// the client editor as JSON and are rupee amounts; they are converted to paise and given line numbers here.
// submitGarageEstimate re-checks that the job is assigned to this garage, that the claim is still open and that the
// repair is not yet authorised: scope and state are enforced in the domain layer. The engine compares each line with
// the guided estimate; the result (authorised at once, or with an assessor and why) is returned to the form.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { submitGarageEstimate } from '@/server/domain/claims/motor';
import type { MotorEstimateLine } from '@/server/engines/index';

const lineSchema = z.object({
  category: z.enum(['part', 'labour', 'paint']),
  description: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().int().positive().max(99),
  amountRupees: z.coerce.number().positive(),
});

export type EstimateState = {
  error: string | null;
  sent: { claimNo: string; authorised: boolean; reasons: string[] } | null;
};

const fail = (error: string): EstimateState => ({ error, sent: null });

export async function submitGarageEstimateAction(_previous: EstimateState, form: FormData): Promise<EstimateState> {
  await requirePageRole('partner', 'garage');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the claim.'),
    supplementary: z.enum(['true', 'false']).optional(),
    note: z.string().trim().max(2000).optional(),
    linesJson: z.string().min(2).max(60_000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Check the estimate.');
  const { claimNo, supplementary, note, linesJson } = parsed.data;

  let rows: Array<z.infer<typeof lineSchema>>;
  try {
    rows = z.array(lineSchema).min(1).max(100).parse(JSON.parse(linesJson));
  } catch {
    return fail('Add at least one estimate line with a description and an amount.');
  }
  const lines: MotorEstimateLine[] = rows.map((l, i) => ({
    lineNo: i + 1,
    category: l.category,
    description: l.description,
    quantity: l.quantity,
    claimedPaise: Math.round(l.amountRupees * 100),
  }));

  const result = await command('partner.estimate.submit', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return submitGarageEstimate(ctx, claim.id, { lines, supplementary: supplementary === 'true', note: note || undefined });
  });
  if (!result.ok) return fail(result.error);
  revalidatePath('/p/estimates');
  revalidatePath('/p/repairs');
  return { error: null, sent: { claimNo, authorised: result.data.authorised, reasons: result.data.reasons } };
}
