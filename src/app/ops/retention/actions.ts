'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { logServiceContact } from '@/server/domain/grievances';
import { reclassify } from '@/server/domain/c2r';

async function partyIdByCase(ctx: Ctx, caseId: string): Promise<string> {
  const row = await ctx.db.maybe<{ party_id: string }>('select party_id from insure.retention_cases where id = $1', [caseId]);
  if (!row) throw new DomainError('not_found', 'Retention case not found.');
  return row.party_id;
}

/** O9: log a save/service contact against the case's customer (feeds the C2R contact signal). */
export async function logServiceContactAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'retention_specialist', 'grievance_officer');
  const parsed = z.object({
    caseId: z.uuid(),
    channel: z.enum(['call', 'app', 'whatsapp', 'email']),
    topic: z.string().trim().min(2, 'Give the topic of the contact.').max(160),
    note: z.string().trim().max(2000).optional(),
    resolved: z.literal('true').optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the contact details.';
  const { caseId, channel, topic, note, resolved } = parsed.data;
  const result = await command('ops.retention.log_contact', async (ctx) =>
    logServiceContact(ctx, { partyId: await partyIdByCase(ctx, caseId), channel, topic, note, resolved: resolved === 'true' }));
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
