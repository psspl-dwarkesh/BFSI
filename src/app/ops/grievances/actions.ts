'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { escalateGrievance, requestGrievanceInfo, resolveGrievance } from '@/server/domain/grievances';

async function grievanceIdByNo(ctx: Ctx, complaintNo: string): Promise<string> {
  const row = await ctx.db.maybe<{ id: string }>('select id from insure.grievances where complaint_no = $1', [complaintNo]);
  if (!row) throw new DomainError('not_found', 'Complaint not found.');
  return row.id;
}

/** O11: the grievance officer resolves a complaint with a plain-language letter and a root cause (four-eyes). */
export async function resolveGrievanceAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'grievance_officer');
  const parsed = z.object({
    complaintNo: z.string().trim().min(1),
    resolution: z.string().trim().min(30, 'The letter must explain the outcome and the reasons in plain words.').max(4000),
    rootCause: z.string().trim().min(1, 'Tag the root cause.').max(120),
    upheld: z.literal('true').optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the resolution.';
  const { complaintNo, resolution, rootCause, upheld } = parsed.data;
  const result = await command('ops.grievance.resolve', async (ctx) =>
    resolveGrievance(ctx, await grievanceIdByNo(ctx, complaintNo), { resolution, rootCause, upheld: upheld === 'true' }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/grievances');
  return null;
}

/** O11: within 7 days the officer may ask the customer for information once. */
export async function requestGrievanceInfoAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'grievance_officer');
  const parsed = z.object({
    complaintNo: z.string().trim().min(1),
    question: z.string().trim().min(10, 'Write the question in plain words.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the question.';
  const { complaintNo, question } = parsed.data;
  const result = await command('ops.grievance.request_info', async (ctx) =>
    requestGrievanceInfo(ctx, await grievanceIdByNo(ctx, complaintNo), question));
  if (!result.ok) return result.error;
  revalidatePath('/ops/grievances');
  return null;
}

/** O11: escalate up the ladder (GRO → Bima Bharosa → Ombudsman) with references pre-filled. */
export async function escalateGrievanceAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'grievance_officer');
  const parsed = z.object({
    complaintNo: z.string().trim().min(1),
    reason: z.string().trim().min(5, 'Record why this is being escalated.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reason.';
  const { complaintNo, reason } = parsed.data;
  const result = await command('ops.grievance.escalate', async (ctx) =>
    escalateGrievance(ctx, await grievanceIdByNo(ctx, complaintNo), reason));
  if (!result.ok) return result.error;
  revalidatePath('/ops/grievances');
  return null;
}
