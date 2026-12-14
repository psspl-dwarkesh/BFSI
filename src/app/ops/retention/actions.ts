'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { reclassify } from '@/server/domain/c2r';
import { closeRetentionCase, logRetentionContact, RETENTION_CHANNELS } from '@/server/domain/retention';

async function partyIdByCase(ctx: Ctx, caseId: string): Promise<string> {
  const row = await ctx.db.maybe<{ party_id: string }>('select party_id from insure.retention_cases where id = $1', [caseId]);
  if (!row) throw new DomainError('not_found', 'Retention case not found.');
  return row.party_id;
}

/** O9: the retention specialist logs a save contact on the case. It records the first contact and never feeds the repeat-contact signal. */
export async function logRetentionContactAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'retention_specialist');
  const parsed = z.object({
    caseId: z.uuid(),
    channel: z.enum(RETENTION_CHANNELS),
    topic: z.string().trim().min(2, 'Give the topic of the contact.').max(160),
    note: z.string().trim().max(2000).optional(),
    resolved: z.literal('true').optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the contact details.';
  const { caseId, channel, topic, note, resolved } = parsed.data;
  const result = await command('ops.retention.log_contact', (ctx) => logRetentionContact(ctx, caseId, { channel, topic, note, resolved: resolved === 'true' }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/retention');
  return null;
}

/** O9: close a case as saved or lost, with the reason. */
export async function closeRetentionCaseAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'retention_specialist', 'claims_manager');
  const parsed = z.object({
    caseId: z.uuid(),
    outcome: z.enum(['renewed', 'lapsed', 'ported_out']),
    reason: z.string().trim().min(10, 'Say why the case is closing (at least 10 characters).').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the outcome.';
  const { caseId, outcome, reason } = parsed.data;
  const result = await command('ops.retention.close', (ctx) => closeRetentionCase(ctx, caseId, { outcome, reason }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/retention');
  return null;
}

/** O9: recompute the customer's retention class and playbook from current signals. */
export async function reclassifyAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'retention_specialist', 'claims_manager', 'renewal_ops');
  const parsed = z.object({ caseId: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Choose a case.';
  const result = await command('ops.retention.reclassify', async (ctx) => reclassify(ctx, await partyIdByCase(ctx, parsed.data.caseId)));
  if (!result.ok) return result.error;
  revalidatePath('/ops/retention');
  return null;
}
