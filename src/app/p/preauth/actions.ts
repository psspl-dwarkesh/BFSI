'use server';

// Partner Hub P2 mutations (hospital_desk, tpa): find the patient from the number on their card, raise a new
// cashless request, answer a medical-officer query on a pre-auth request, and raise an enhancement against an
// approved admission. Scope is enforced in the domain layer: the look-up is an exact match on the card number
// (no browsing), the patient must be on that policy, and answerPreauthQuery / requestEnhancement reject a request
// or claim that is not on the signed-in hospital's desk. The request-id lookup here is also scoped to partnerId.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError } from '@/server/db';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { answerPreauthQuery, findInsuredForCashless, requestEnhancement, requestPreauthForCard, type InsuredLookup } from '@/server/domain/claims/cashless';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';

const optionalInt = z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number().int().positive().max(120).optional());

export type LookupState = { error: string | null; found: InsuredLookup | null };

/** Step 1 of a new cashless request: the desk enters the e-card or policy number printed on the patient's card. */
export async function findInsuredAction(_previous: LookupState, form: FormData): Promise<LookupState> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const ref = String(form.get('ref') ?? '').trim();
  if (ref.length < 4 || ref.length > 40) return { error: "Enter the e-card or policy number on the patient's card.", found: null };
  const result = await command('partner.preauth.lookup', (ctx) => findInsuredForCashless(ctx, ref));
  if (!result.ok) return { error: result.error, found: null };
  return { error: null, found: result.data };
}

export type NewPreauthState = {
  error: string | null;
  done: { claimNo: string; requestNo: string; status: 'approved' | 'referred'; approvedPaise: number | null; reasons: string[] } | null;
};

/** Step 2: raise the cashless request. The rules authorise it at once or send it to a medical officer with the reasons. */
export async function requestPreauthAction(_previous: NewPreauthState, form: FormData): Promise<NewPreauthState> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    ref: z.string().trim().min(4, "Enter the e-card or policy number on the patient's card.").max(40),
    memberId: z.string().trim().min(1, 'Choose the patient.').max(64),
    procedureCode: z.string().trim().max(20).optional(),
    diagnosis: z.string().trim().min(3, 'Enter the diagnosis.').max(200),
    treatmentPlan: z.string().trim().min(5, 'Describe the planned treatment in a sentence.').max(2000),
    roomCategory: z.enum(['general', 'twin_sharing', 'single_private', 'deluxe', 'icu'], { error: 'Choose the room category.' }),
    expectedDays: z.coerce.number().int('Enter whole days.').min(1, 'Enter the expected days in hospital.').max(90, 'Enter 90 days or fewer.'),
    estimateRupees: z.string().trim().min(1, 'Enter the estimate in rupees.').max(20),
    emergency: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the request details.', done: null };
  const v = parsed.data;
  const estimatePaise = rupeesToPaise(v.estimateRupees);
  if (!estimatePaise) return { error: 'Enter the estimate in rupees, for example 45000.', done: null };
  const result = await command('partner.preauth.request', (ctx) => requestPreauthForCard(ctx, {
    ref: v.ref, memberId: v.memberId, procedureCode: v.procedureCode || undefined, diagnosis: v.diagnosis, treatmentPlan: v.treatmentPlan,
    roomCategory: v.roomCategory, expectedDays: v.expectedDays, estimatePaise, emergency: v.emergency === 'on',
  }));
  if (!result.ok) return { error: result.error, done: null };
  revalidatePath('/p/preauth');
  revalidatePath('/p');
  const r = result.data;
  return {
    error: null,
    done: {
      claimNo: r.claimNo, requestNo: r.requestNo, status: r.status,
      approvedPaise: r.status === 'approved' ? r.approvedPaise : null,
      reasons: r.status === 'referred' ? r.reasons.map((x) => x.text) : [],
    },
  };
}


export type AnswerQueryState = { error: string | null; answered: string | null };

export async function answerPreauthQueryAction(_previous: AnswerQueryState, form: FormData): Promise<AnswerQueryState> {
  const actor = await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    requestNo: z.string().trim().min(1, 'Choose the request to answer.'),
    note: z.string().trim().min(5, 'Write your answer to the query.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check your answer.', answered: null };
  const { requestNo, note } = parsed.data;
  const result = await command('partner.preauth.answer_query', async (ctx) => {
    const req = await ctx.db.maybe<{ id: string }>('select id from insure.preauth_requests where request_no = $1 and hospital_id = $2', [requestNo, actor.partnerId]);
    if (!req) throw new DomainError('not_found', 'That request is not on your desk.');
    return answerPreauthQuery(ctx, req.id, note);
  });
  if (!result.ok) return { error: result.error, answered: null };
  revalidatePath('/p/preauth');
  revalidatePath('/p/discharge');
  revalidatePath('/p');
  return { error: null, answered: requestNo };
}

export type EnhancementState = {
  error: string | null;
  done: { requestNo: string; status: 'approved' | 'referred'; approvedPaise: number | null; reasons: string[] } | null;
};

export async function requestEnhancementAction(_previous: EnhancementState, form: FormData): Promise<EnhancementState> {
  await requirePageRole('partner', 'hospital_desk', 'tpa');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the admission.'),
    amountRupees: z.coerce.number().int('Enter whole rupees.').positive('Enter the extra amount in rupees.'),
    reason: z.string().trim().min(10, 'Give the clinical reason (at least 10 characters).').max(2000),
    expectedDays: optionalInt,
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the enhancement details.', done: null };
  const { claimNo, amountRupees, reason, expectedDays } = parsed.data;
  const result = await command('partner.preauth.enhancement', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return requestEnhancement(ctx, claim.id, { estimatePaise: amountRupees * 100, reason, expectedDays: expectedDays as number | undefined });
  });
  if (!result.ok) return { error: result.error, done: null };
  revalidatePath('/p/preauth');
  const r = result.data;
  return {
    error: null,
    done: {
      requestNo: r.requestNo, status: r.status,
      approvedPaise: r.status === 'approved' ? r.approvedPaise : null,
      reasons: r.status === 'referred' ? r.reasons.map((x) => x.text) : [],
    },
  };
}
