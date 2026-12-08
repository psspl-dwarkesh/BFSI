'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { flagPriority, reassignClaim } from '@/server/domain/claims/decisions';
import { afterDocumentArrived, raiseQuery } from '@/server/domain/claims/queries';
import { confirmClaimDocumentField } from '@/server/domain/claims/documents';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { BILL_PROCESSOR_ROLES, saveProcessorBillLines } from '@/server/domain/claims/bill-entry';
import { checkBillLines, parseLinesPayload, rupeesToPaise } from '@/server/domain/claims/bill-lines';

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
