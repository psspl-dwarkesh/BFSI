'use server';

// Partner Hub P2 mutations (hospital_desk, tpa): answer a medical-officer query on a pre-auth request, and raise
// an enhancement against an approved admission. Scope is enforced in the domain layer (answerPreauthQuery /
// requestEnhancement both reject a request or claim that is not on the signed-in hospital's desk); the request-id
// lookup here is additionally scoped to the actor's partnerId. requestPreauth (a brand-new admission) needs a
// policy + member picker that this desk view does not carry, so that button stays disabled ("opens in full demo").

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError } from '@/server/db';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { answerPreauthQuery, requestEnhancement } from '@/server/domain/claims/cashless';

const optionalInt = z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number().int().positive().max(120).optional());

export async function answerPreauthQueryAction(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    requestNo: z.string().trim().min(1, 'Choose the request to answer.'),
    note: z.string().trim().min(5, 'Write your answer to the query.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check your answer.';
  const { requestNo, note } = parsed.data;
  const result = await command('partner.preauth.answer_query', async (ctx) => {
    const req = await ctx.db.maybe<{ id: string }>('select id from insure.preauth_requests where request_no = $1 and hospital_id = $2', [requestNo, actor.partnerId]);
    if (!req) throw new DomainError('not_found', 'That request is not on your desk.');
    return answerPreauthQuery(ctx, req.id, note);
  });
  if (!result.ok) return result.error;
  revalidatePath('/p/preauth');
  return null;
}

export async function requestEnhancementAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the admission.'),
    amountRupees: z.coerce.number().positive('Enter the extra amount in rupees.'),
    reason: z.string().trim().min(10, 'Give the clinical reason (at least 10 characters).').max(2000),
    expectedDays: optionalInt,
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the enhancement details.';
  const { claimNo, amountRupees, reason, expectedDays } = parsed.data;
  const result = await command('partner.preauth.enhancement', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return requestEnhancement(ctx, claim.id, { estimatePaise: Math.round(amountRupees * 100), reason, expectedDays: expectedDays as number | undefined });
  });
  if (!result.ok) return result.error;
  revalidatePath('/p/preauth');
  return null;
}
