'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError } from '@/server/db';
import { dispositionAlert } from '@/server/domain/claims/fraud-cases';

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
