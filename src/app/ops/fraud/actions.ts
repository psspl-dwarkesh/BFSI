'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { approveOutcome, assignFieldPartner, dispositionAlert, extendCase, recordOutcome } from '@/server/domain/claims/fraud-cases';

/** O6: an investigator accepts, dismisses, or opens a case on an open fraud alert. */
export async function dispositionAlertAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'fraud_investigator', 'claims_manager');
  const parsed = z.object({
    alertNo: z.string().trim().min(1),
    action: z.enum(['accept', 'dismiss', 'open_case']),
    reason: z.string().trim().min(10, 'Every disposition needs a recorded reason.').max(2000),
    brief: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the disposition.';
  const { alertNo, action, reason, brief } = parsed.data;
  if (action === 'open_case' && (!brief || brief.length < 20)) return 'Write a brief for the case: what to verify and why.';

  const result = await command('ops.fraud.disposition', async (ctx) => {
    const alert = await ctx.db.maybe<{ id: string }>('select id from insure.fraud_alerts where alert_no = $1', [alertNo]);
    if (!alert) throw new DomainError('not_found', 'Fraud alert not found.');
    return dispositionAlert(ctx, alert.id, { action, reason, brief });
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/fraud');
  return null;
}

async function caseIdFor(ctx: Ctx, caseNo: string): Promise<string> {
  const row = await ctx.db.maybe<{ id: string }>('select id from insure.investigations where case_no = $1', [caseNo]);
  if (!row) throw new DomainError('not_found', 'Case not found.');
  return row.id;
}

/** O6: the SIU investigator records the case outcome from the field findings. A claims manager approves it next. */
export async function recordCaseOutcomeAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'fraud_investigator');
  const parsed = z.object({
    caseNo: z.string().trim().min(1),
    outcome: z.enum(['genuine', 'suspected', 'proven']),
    category: z.enum(['policyholder', 'external', 'distribution', 'internal', 'affinity', 'cyber', '']).optional(),
    note: z.string().trim().min(20, 'Summarise the evidence behind the outcome (at least 20 characters).').max(4000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the outcome.';
  const { caseNo, outcome, category, note } = parsed.data;
  if (outcome !== 'genuine' && !category) return 'Choose the fraud category. It is needed unless the outcome is genuine.';
  const result = await command('ops.fraud.case_outcome', async (ctx) =>
    recordOutcome(ctx, await caseIdFor(ctx, caseNo), { outcome, category: outcome === 'genuine' ? undefined : category || undefined, note }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/fraud');
  return null;
}

/** O6: the SIU investigator assigns an empanelled field agency to an open case; the agency is notified and sees only this case. */
export async function assignFieldAgencyAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'fraud_investigator');
  const parsed = z.object({ caseNo: z.string().trim().min(1).max(40), partnerId: z.uuid('Choose an agency.') }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose an agency.';
  const { caseNo, partnerId } = parsed.data;
  const result = await command('ops.fraud.assign_agency', async (ctx) => assignFieldPartner(ctx, await caseIdFor(ctx, caseNo), partnerId));
  if (!result.ok) return result.error;
  revalidatePath('/ops/fraud');
  return null;
}

/** O6: a claims manager (not the investigator who opened the case) extends the case deadline by up to 30 days with a reason. */
export async function extendCaseAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    caseNo: z.string().trim().min(1).max(40),
    days: z.coerce.number().int().min(1, 'Extend by at least 1 day.').max(30, 'Extend by 30 days at most.'),
    reason: z.string().trim().min(10, 'Give the reason for the extension (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the extension.';
  const { caseNo, days, reason } = parsed.data;
  const result = await command('ops.fraud.extend_case', async (ctx) => extendCase(ctx, await caseIdFor(ctx, caseNo), { days, reason }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/fraud');
  return null;
}

/** O6: a claims manager approves the recorded outcome (a different person). The case closes and the claim returns to assessment. */
export async function approveCaseOutcomeAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    caseNo: z.string().trim().min(1),
    note: z.string().trim().min(10, 'Record why you approve it (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the approval note.';
  const { caseNo, note } = parsed.data;
  const result = await command('ops.fraud.case_outcome_approve', async (ctx) => approveOutcome(ctx, await caseIdFor(ctx, caseNo), note));
  if (!result.ok) return result.error;
  revalidatePath('/ops/fraud');
  return null;
}
