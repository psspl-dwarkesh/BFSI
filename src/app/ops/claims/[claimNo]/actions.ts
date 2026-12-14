'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole, requirePortal } from '@/server/portal';
import { flagPriority, moveLane, reassignClaim, reopenClaim, resolveDispute } from '@/server/domain/claims/decisions';
import { afterDocumentArrived, draftQueryItems, raiseQuery, type QueryItem } from '@/server/domain/claims/queries';
import { DomainError } from '@/server/db';
import { confirmClaimDocumentField } from '@/server/domain/claims/documents';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { BILL_PROCESSOR_ROLES, saveProcessorBillLines } from '@/server/domain/claims/bill-entry';
import { checkBillLines, parseLinesPayload, rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { revealClaimContact, type ContactField } from '@/server/domain/claims/contact';
import type { RevealResult } from '@/ui';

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

/**
 * O2/O4: raise one consolidated query to the customer or partner: the drafted checklist items the processor kept,
 * plus anything typed. Drafted items are rebuilt from the checklist here, never taken from the form, so they keep
 * their Hindi wording. raiseQuery requires Hindi wording on typed items when the customer reads Hindi.
 */
export async function raiseQueryAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager');
  const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v ?? '');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    label: text(160), why: text(2000), labelHi: text(160), whyHi: text(2000),
    addressedTo: z.enum(['customer', 'hospital', 'garage']).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check the query.';
  const { claimNo, label, why, labelHi, whyHi, addressedTo } = parsed.data;
  const codes = [...new Set(form.getAll('item').map(String).filter(Boolean))];
  if (!label && (why || labelHi || whyHi)) return 'Say what you need.';
  if (label && label.length < 3) return 'Say what you need.';
  if (label && why.length < 5) return 'Say why you need it, in plain words.';
  if (Boolean(labelHi) !== Boolean(whyHi)) return 'Give both the Hindi request and the Hindi reason, or leave both empty.';
  if (!label && !codes.length) return 'Choose a document from the list or type what you need.';
  const result = await command('ops.claim.raise_query', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    const chosen = (await draftQueryItems(ctx, claim)).filter((i) => codes.includes(i.code));
    if (chosen.length !== codes.length) throw new DomainError('stale', 'The list of missing documents has changed. Reload the page and choose again.');
    const typed: QueryItem[] = label ? [{ code: 'ADHOC_CLARIFICATION', label, why, ...(labelHi ? { labelHi, whyHi } : {}), kind: 'clarification' }] : [];
    return raiseQuery(ctx, claim.id, { items: [...chosen, ...typed], addressedTo });
  });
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

/** O2: reopen a closed, withdrawn or closed-for-documents claim. The DB transition table checks the role for each status. */
export async function reopenClaimAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager', 'review_committee', 'claims_processor', 'senior_processor');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    reason: z.string().trim().min(10, 'Give the reason for reopening (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reason.';
  const { claimNo, reason } = parsed.data;
  const result = await command('ops.claim.reopen', async (ctx) => reopenClaim(ctx, (await loadClaimByNo(ctx, claimNo)).id, reason));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}

/** O2: a claims manager moves a claim to another lane with a recorded reason (reviewed monthly). */
export async function moveLaneAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    lane: z.enum(['fast', 'standard', 'complex', 'suspicious']),
    reason: z.string().trim().min(10, 'Record why the lane is changing (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the lane change.';
  const { claimNo, lane, reason } = parsed.data;
  const result = await command('ops.claim.move_lane', async (ctx) => moveLane(ctx, (await loadClaimByNo(ctx, claimNo)).id, lane, reason));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}

export type BillLinesFormState = { error: string | null; savedRevision: number | null };

/** O2/O3: a processor enters, corrects or confirms the itemised bill lines. Corrections over earlier lines need a reason. */
export async function saveBillLinesAction(_previous: BillLinesFormState, form: FormData): Promise<BillLinesFormState> {
  await requirePageRole('ops', ...BILL_PROCESSOR_ROLES);
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    billTotalRupees: z.string().trim().min(1, 'Enter the final bill total.'),
    linesJson: z.string().min(2).max(60_000),
    revision: z.coerce.number().int().min(0),
    note: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the bill lines.', savedRevision: null };
  const { claimNo, billTotalRupees, linesJson, revision, note } = parsed.data;
  const billTotalPaise = rupeesToPaise(billTotalRupees);
  if (!billTotalPaise) return { error: 'Enter the final bill total in rupees.', savedRevision: null };
  const lines = parseLinesPayload(linesJson);
  if (!lines) return { error: 'The bill lines could not be read. Reload the page and try again.', savedRevision: null };
  const check = checkBillLines(lines, billTotalPaise);
  if (!check.ok) return { error: check.errors[0], savedRevision: null };
  const result = await command('ops.claim.bill_lines', async (ctx) =>
    saveProcessorBillLines(ctx, (await loadClaimByNo(ctx, claimNo)).id, { lines, billTotalPaise, note, expectedRevision: revision }));
  if (!result.ok) return { error: result.error, savedRevision: null };
  revalidatePath(`/ops/claims/${claimNo}`);
  revalidatePath('/ops/adjudication');
  return { error: null, savedRevision: result.data.revision };
}

/** O2/O4: a processor confirms or corrects a field the document reader found (§6.2). Corrections are kept with the original. */
export async function confirmDocumentFieldAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    documentId: z.uuid(),
    fieldKey: z.string().trim().min(1).max(40),
    value: z.string().trim().min(1, 'Type the value as it appears on the document.').max(200),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the value.';
  const { claimNo, documentId, fieldKey, value } = parsed.data;
  const result = await command('ops.claim.confirm_document_field', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    await confirmClaimDocumentField(ctx, claim.id, documentId, fieldKey, value);
    // A confirmed field can lift the lowest confidence, so the claim is triaged again.
    await afterDocumentArrived(ctx, claim.id);
  });
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}

/** O2: reveal the policyholder's mobile or email. The domain checks role and scope and logs the reason first. */
export async function revealContactAction(claimNo: string, field: ContactField, reason: string): Promise<RevealResult> {
  await requirePortal('ops');
  const parsed = z.object({
    claimNo: z.string().trim().min(1).max(40),
    field: z.enum(['mobile', 'email']),
    reason: z.string().trim().min(5, 'Say why you need to see it (at least 5 characters).').max(500),
  }).safeParse({ claimNo, field, reason });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Say why you need to see it.' };
  const result = await command('ops.claim.reveal_contact', (ctx) => revealClaimContact(ctx, parsed.data.claimNo, parsed.data.field, parsed.data.reason));
  return result.ok ? { value: result.data } : { error: result.error };
}

/** C8/O2: an independent reviewer (not a decider on the claim) answers a deduction dispute within 48 hours. If it
 * is overturned in whole or part, the domain books the refund and pays it. Maker-checker is enforced inside. */
export async function resolveDisputeAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'senior_processor', 'claims_manager', 'review_committee');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    disputeId: z.uuid(),
    outcome: z.enum(['upheld', 'overturned', 'partly_overturned']),
    response: z.string().trim().min(20, 'Write a plain-language answer for the customer (at least 20 characters).').max(2000),
    revisedRupees: z.string().trim().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the answer.';
  const { claimNo, disputeId, outcome, response, revisedRupees } = parsed.data;
  const revisedPaise = outcome === 'partly_overturned' ? rupeesToPaise(revisedRupees ?? '') : undefined;
  if (outcome === 'partly_overturned' && !revisedPaise) return 'Enter the amount to refund, in rupees.';
  const result = await command('ops.claim.resolve_dispute', (ctx) => resolveDispute(ctx, disputeId, { outcome, response, revisedPaise: revisedPaise ?? undefined }));
  if (!result.ok) return result.error;
  revalidatePath(`/ops/claims/${claimNo}`);
  return null;
}
