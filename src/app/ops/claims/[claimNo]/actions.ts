'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { flagPriority, reassignClaim } from '@/server/domain/claims/decisions';
import { raiseQuery } from '@/server/domain/claims/queries';
import { loadClaimByNo } from '@/server/domain/claims/common';

/** O2: flag a claim for priority handling (retention/manager/grievance can expedite, never decide). */
export async function flagPriorityAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'retention_specialist', 'claims_manager', 'grievance_officer');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    reason: z.string().trim().min(5, 'Give a reason for priority handling.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reason.';
  const { claimNo, reason } = parsed.data;
  const result = await command('ops.claim.flag_priority', async (ctx) => flagPriority(ctx, (await loadClaimByNo(ctx, claimNo)).id, reason));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}

/** O2/O4: raise a single consolidated query to the customer or partner. */
export async function raiseQueryAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    label: z.string().trim().min(3, 'Say what you need.').max(160),
    why: z.string().trim().min(5, 'Say why you need it, in plain words.').max(2000),
    addressedTo: z.enum(['customer', 'hospital', 'garage']).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the query.';
  const { claimNo, label, why, addressedTo } = parsed.data;
  const result = await command('ops.claim.raise_query', async (ctx) =>
    raiseQuery(ctx, (await loadClaimByNo(ctx, claimNo)).id, {
      items: [{ code: 'ADHOC_CLARIFICATION', label, why, kind: 'clarification' }],
      addressedTo,
    }));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}

/** O2: a claims manager reassigns the claim to another staff member. */
export async function reassignClaimAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    userId: z.uuid(),
    reason: z.string().trim().min(5, 'Give a reason for the reassignment.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reassignment.';
  const { claimNo, userId, reason } = parsed.data;
  const result = await command('ops.claim.reassign', async (ctx) => reassignClaim(ctx, (await loadClaimByNo(ctx, claimNo)).id, userId, reason));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}
