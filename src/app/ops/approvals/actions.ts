'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { approveClaim, decideAboveLimit, managerReview, committeeDecide, upholdAppeal } from '@/server/domain/claims/decisions';
import { confirmCashlessDenial } from '@/server/domain/claims/cashless';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { DomainError } from '@/server/db';
import { approveConfig, decideRole, rejectConfig } from '@/server/domain/admin';
import { approvePolicyholderImport, rejectPolicyholderImport } from '@/server/domain/people';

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

/**
 * O5 appeals: an approver who was not involved in the original decision approves the appealed claim. Above their
 * authority it goes to the approval desk like any other approval; the domain checks independence and authority.
 */
export async function approveAppealAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'senior_processor', 'claims_manager', 'review_committee');
  const parsed = z.object({
    claimNo: z.string().trim().min(1).max(40),
    rationale: z.string().trim().min(10, 'Record why the appeal succeeds (at least a sentence).').max(2000),
    amount: z.string().trim().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { claimNo, rationale, amount } = parsed.data;
  const amountPaise = amount ? Math.round(Number(amount) * 100) : undefined;
  if (amount && (!Number.isFinite(amountPaise) || (amountPaise ?? 0) <= 0)) return 'Enter a valid amount in rupees.';
  const result = await command('ops.appeal.approve', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.status !== 'under_appeal') throw new DomainError('state', 'This claim is no longer under appeal. Reload the page.');
    return approveClaim(ctx, claim.id, { rationale, amountPaise });
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

/** O5 appeals: the review committee upholds the original decision, with a quorum of three and minutes the customer's letter relies on. */
export async function upholdAppealAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'review_committee');
  const parsed = z.object({
    claimNo: z.string().trim().min(1).max(40),
    minutes: z.string().trim().min(20, 'Record why the decision stands (at least 20 characters).').max(4000),
    memberIds: z.string().trim().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { claimNo, minutes } = parsed.data;
  const memberIds = (parsed.data.memberIds ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (memberIds.length < 2) return 'Select at least two other committee members present (quorum of three).';
  const result = await command('ops.appeal.uphold', async (ctx) => upholdAppeal(ctx, (await loadClaimByNo(ctx, claimNo)).id, { memberIds, minutes }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

/**
 * O5 cashless denials: a claims manager (not the medical officer who recommended it) confirms the denial, which tells
 * the hospital and the patient they can pay and claim reimbursement, or returns it to the medical officers.
 */
export async function cashlessDenialAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    requestNo: z.string().trim().min(1).max(40),
    decision: z.enum(['confirm', 'return']),
    note: z.string().trim().min(10, 'Write the reason (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { requestNo, decision, note } = parsed.data;
  const result = await command(`ops.cashless_denial.${decision}`, async (ctx) => {
    const req = await ctx.db.maybe<{ id: string; open_review: boolean; any_review: boolean }>(
      `select pr.id,
              exists (select 1 from insure.tasks t where t.record_id = pr.id and t.type = 'preauth_denial_review' and t.status in ('open','in_progress')) as open_review,
              exists (select 1 from insure.tasks t where t.record_id = pr.id and t.type = 'preauth_denial_review') as any_review
         from insure.preauth_requests pr where pr.request_no = $1`, [requestNo]);
    if (!req) throw new DomainError('not_found', 'Pre-authorisation request not found.');
    if (req.any_review && !req.open_review) throw new DomainError('state', 'This recommendation was already decided. Reload the page.');
    await confirmCashlessDenial(ctx, req.id, { confirm: decision === 'confirm', note });
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

const adminDecisionFields = z.object({
  id: z.uuid(),
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

/** The operations manager approves or sends back a configuration change the admin wrote and tested. */
export async function adminConfigDecisionAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = adminDecisionFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose approve or reject.';
  const { id, decision, note } = parsed.data;
  if (decision === 'reject' && (note ?? '').length < 5) return 'Say why you are sending it back.';
  const result = await command(`ops.config.${decision}`, (ctx) => (decision === 'approve' ? approveConfig(ctx, id, note ?? '') : rejectConfig(ctx, id, note ?? '')));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

/** The operations manager approves or refuses a role the admin granted. */
export async function adminRoleDecisionAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = adminDecisionFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose approve or reject.';
  const { id, decision, note } = parsed.data;
  if (decision === 'reject' && (note ?? '').length < 5) return 'Say why you are refusing it.';
  const result = await command('ops.decide_role', (ctx) => decideRole(ctx, id, decision === 'approve', note ?? ''));
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}

const importDecisionFields = z.object({
  id: z.string().trim().min(1).max(40),
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

/** The operations manager approves or rejects a policyholder file the admin uploaded. Approval creates every ready row. */
export async function adminImportDecisionAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = importDecisionFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose approve or reject.';
  const { id, decision, note } = parsed.data;
  if (decision === 'reject' && (note ?? '').length < 5) return 'Say why you are rejecting it.';
  const result = await command(`ops.import.${decision}`, async (ctx) => {
    if (decision === 'approve') await approvePolicyholderImport(ctx, id, note ?? '');
    else await rejectPolicyholderImport(ctx, id, note ?? '');
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/approvals');
  return null;
}
