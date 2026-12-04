'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError } from '@/server/db';
import { moDecide } from '@/server/domain/claims/cashless';

/** O7: the medical officer approves, queries, or recommends denial on a referred pre-authorisation. */
export async function moDecideAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'medical_officer');
  const parsed = z.object({
    requestNo: z.string().trim().min(1),
    action: z.enum(['approve', 'query', 'recommend_denial']),
    approved: z.string().trim().optional(), // rupees
    customerShare: z.string().trim().optional(), // rupees
    note: z.string().trim().min(10, 'Record your clinical reasoning.').max(2000),
    clause: z.string().trim().max(120).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { requestNo, action, approved, customerShare, note, clause } = parsed.data;
  const approvedPaise = approved ? Math.round(Number(approved) * 100) : undefined;
  const customerSharePaise = customerShare ? Math.round(Number(customerShare) * 100) : undefined;
  if (action === 'approve' && (!approvedPaise || approvedPaise <= 0)) return 'Enter the authorised amount in rupees.';
  if (action === 'recommend_denial' && !clause) return 'Name the policy clause behind the recommendation.';

  const result = await command('ops.mo.decide', async (ctx) => {
    const req = await ctx.db.maybe<{ id: string }>('select id from insure.preauth_requests where request_no = $1', [requestNo]);
    if (!req) throw new DomainError('not_found', 'Pre-authorisation request not found.');
    return moDecide(ctx, req.id, { action, approvedPaise, customerSharePaise, note, clause });
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/medical');
  return null;
}
