'use server';

// Partner Hub P9 mutations (surveyor): accept or decline an allocation, schedule the inspection, and file the
// report. Each domain function re-checks that the survey belongs to the signed-in surveyor and its state; the
// survey-id lookup here is scoped to the actor's partnerId as well. Surveys are keyed in the read model by claim,
// so we resolve the latest non-declined survey for that claim held by this surveyor.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { parseIstDateTime, respondToSurvey, scheduleInspection, submitSurveyReport } from '@/server/domain/claims/surveys';

async function surveyIdFor(ctx: Ctx, claimNo: string, partnerId: string | null): Promise<string> {
  const row = await ctx.db.maybe<{ id: string }>(
    `select s.id from insure.surveys s join insure.claims c on c.id = s.claim_id
      where c.claim_no = $1 and s.surveyor_id = $2 and s.status <> 'declined'
      order by s.allocated_at desc limit 1`,
    [claimNo, partnerId],
  );
  if (!row) throw new DomainError('not_found', 'That allocation is not on your desk.');
  return row.id;
}

/** One-click: accept an offered allocation (no conflict). A refusal (already answered, not yours) is returned. */
export async function acceptSurveyAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePageRole('partner', 'surveyor');
  const claimNo = z.string().trim().min(1).safeParse(form.get('claimNo'));
  if (!claimNo.success) return 'Choose the allocation to accept.';
  const result = await command('partner.survey.accept', async (ctx) => respondToSurvey(ctx, await surveyIdFor(ctx, claimNo.data, actor.partnerId), { accept: true, conflict: false }));
  if (!result.ok) return result.error;
  revalidatePath('/p/surveys');
  revalidatePath('/p');
  return null;
}

export async function declineSurveyAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePageRole('partner', 'surveyor');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    conflict: z.enum(['true', 'false']).optional(),
    note: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check the decline details.';
  const { claimNo, conflict, note } = parsed.data;
  if (conflict === 'true' && (note ?? '').trim().length < 2) return 'Describe the conflict briefly.';
  const result = await command('partner.survey.decline', async (ctx) =>
    respondToSurvey(ctx, await surveyIdFor(ctx, claimNo, actor.partnerId), { accept: false, conflict: conflict === 'true', note: note || undefined }));
  if (!result.ok) return result.error;
  revalidatePath('/p/surveys');
  return null;
}

export async function scheduleInspectionAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePageRole('partner', 'surveyor');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    at: z.string().trim().min(1, 'Choose a date and time.'),
    mode: z.enum(['in_person', 'video']),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the inspection details.';
  const { claimNo, at, mode } = parsed.data;
  // The field holds India time with no zone; read it as IST whatever the server's timezone.
  const atIso = parseIstDateTime(at);
  if (!atIso) return 'Enter a real date and time for the inspection.';
  const result = await command('partner.survey.schedule', async (ctx) => scheduleInspection(ctx, await surveyIdFor(ctx, claimNo, actor.partnerId), { at: atIso, mode }));
  if (!result.ok) return result.error;
  revalidatePath('/p/surveys');
  return null;
}

export async function submitSurveyReportAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePageRole('partner', 'surveyor');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    assessedRupees: z.coerce.number().positive('Enter the assessed amount in rupees.'),
    findings: z.string().trim().min(20, 'Record your findings (at least 20 characters).').max(4000),
    cause: z.string().trim().min(3, 'State the cause of loss.').max(400),
    recommendation: z.enum(['repair', 'total_loss']),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the report.';
  const { claimNo, assessedRupees, findings, cause, recommendation } = parsed.data;
  const result = await command('partner.survey.report', async (ctx) =>
    submitSurveyReport(ctx, await surveyIdFor(ctx, claimNo, actor.partnerId), { assessedPaise: Math.round(assessedRupees * 100), findings, cause, recommendation }));
  if (!result.ok) return result.error;
  revalidatePath('/p/surveys');
  return null;
}
