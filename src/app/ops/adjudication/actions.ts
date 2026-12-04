'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { approveClaim, recommendAdverse } from '@/server/domain/claims/decisions';
import { loadClaimByNo } from '@/server/domain/claims/common';

const ADJ_ROLES = ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor'] as const;

const fields = z.object({
  claimNo: z.string().trim().min(1),
  mode: z.enum(['approve', 'reject', 'reduce']),
  rationale: z.string().trim().min(1, 'Record your reasoning.').max(2000),
  amount: z.string().trim().optional(), // rupees
  clause: z.string().trim().max(120).optional(),
  reasonCode: z.string().trim().max(60).optional(),
});

/** O3: approve the current payable, or recommend a rejection/reduction (goes to the approval desk). */
export async function adjudicateClaim(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', ...ADJ_ROLES);
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision details.';
  const { claimNo, mode, rationale, amount, clause, reasonCode } = parsed.data;
  const amountPaise = amount ? Math.round(Number(amount) * 100) : undefined;
  if (amount && (!Number.isFinite(amountPaise) || (amountPaise ?? 0) < 0)) return 'Enter a valid amount in rupees.';

  if (mode === 'reject' || mode === 'reduce') {
    if (!clause) return 'Name the policy clause.';
    if (!reasonCode) return 'Give a reason code.';
  }

  const result = await command(`ops.adjudicate.${mode}`, async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (mode === 'approve') {
      return approveClaim(ctx, claim.id, { rationale, amountPaise });
    }
    return recommendAdverse(ctx, claim.id, {
      kind: mode,
      clause: clause!,
      reasonCode: reasonCode!,
      rationale,
      evidence: [],
      amountPaise: mode === 'reduce' ? amountPaise : undefined,
    });
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/adjudication');
  return null;
}
