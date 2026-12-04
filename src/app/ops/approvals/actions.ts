'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { decideAboveLimit, managerReview, committeeDecide } from '@/server/domain/claims/decisions';

/** O5: an approver decides a pending above-limit recommendation. */
export async function decideAboveLimitAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'senior_processor', 'claims_manager', 'review_committee');
  const parsed = z.object({
    recommendationId: z.uuid(),
    approve: z.enum(['true', 'false']),
    rationale: z.string().trim().min(1, 'Record your reasoning.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { recommendationId, approve, rationale } = parsed.data;
  const result = await command('ops.decide_above_limit', (ctx) => decideAboveLimit(ctx, recommendationId, { approve: approve === 'true', rationale }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

/** O5: a manager forwards or returns a rejection/reduction recommendation. */
export async function managerReviewAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    recommendationId: z.uuid(),
    forward: z.enum(['true', 'false']),
    note: z.string().trim().min(10, 'Add a review note (at least a sentence).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the review.';
  const { recommendationId, forward, note } = parsed.data;
  const result = await command('ops.manager_review', (ctx) => managerReview(ctx, recommendationId, { forward: forward === 'true', note }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

/** O5: the review committee decides a forwarded recommendation. */
export async function committeeDecideAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'review_committee');
  const parsed = z.object({
    recommendationId: z.uuid(),
    outcome: z.enum(['approved', 'partly_approved', 'rejected', 'returned']),
    minutes: z.string().trim().min(20, 'Record the minutes of the discussion.').max(4000),
    amount: z.string().trim().optional(),
    memberIds: z.string().trim().optional(), // comma-separated uuids of the other members present
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the committee decision.';
  const { recommendationId, outcome, minutes, amount } = parsed.data;
  const memberIds = (parsed.data.memberIds ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const amountPaise = amount ? Math.round(Number(amount) * 100) : undefined;
  if (amount && (!Number.isFinite(amountPaise) || (amountPaise ?? 0) < 0)) return 'Enter a valid amount in rupees.';
  if (outcome !== 'approved' && memberIds.length < 2) return 'Select at least two other committee members present (quorum of three).';
  const result = await command('ops.committee_decide', (ctx) => committeeDecide(ctx, recommendationId, { outcome, memberIds, minutes, amountPaise }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}
