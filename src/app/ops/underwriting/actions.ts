'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { decideProposal } from '@/server/domain/sales/proposals';
import { decideReferral } from '@/server/domain/renewals/referrals';

/**
 * An underwriter decides a referred new-business application: accept (with an optional premium loading) or decline
 * with a reason the customer is sent. The role check is here and in the domain; the rules can only refer, never decide.
 */
export async function decideProposalAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'underwriter');
  const parsed = z.object({
    proposalNo: z.string().trim().min(1),
    outcome: z.enum(['accept', 'decline']),
    loadingPercent: z.coerce.number().int().min(0).max(100).optional(),
    note: z.string().trim().min(20, 'Write the reason in at least 20 characters. The customer sees it if you decline.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { proposalNo, outcome, loadingPercent, note } = parsed.data;

  const result = await command('ops.underwriting.decide', (ctx) =>
    decideProposal(ctx, proposalNo, { outcome, loadingPercent: loadingPercent ?? 0, note }));
  if (!result.ok) return result.error;

  revalidatePath('/ops/underwriting');
  revalidatePath(`/ops/underwriting/${proposalNo}`);
  redirect('/ops/underwriting');
}

/**
 * An underwriter decides a renewal the renewal rules referred: accept, accept with a loading, or decline. A loading or
 * a decline needs a permitted reason code and a note; the domain refuses claims as a reason and checks scope.
 */
export async function decideRenewalReferralAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'underwriter');
  const parsed = z.object({
    referralId: z.uuid(),
    outcome: z.enum(['accepted', 'accepted_with_loading', 'declined']),
    loadingPercent: z.coerce.number().int().min(1, 'Enter a loading of at least 1%.').max(100).optional(),
    reasonCode: z.string().trim().max(60).optional(),
    note: z.string().trim().min(15, 'Write the reason in at least a sentence.').max(2000),
  }).safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => v !== '')));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the decision.';
  const { referralId, outcome, loadingPercent, reasonCode, note } = parsed.data;
  if (outcome === 'accepted_with_loading' && !loadingPercent) return 'Enter the loading as a percentage.';
  if (outcome !== 'accepted' && !reasonCode) return 'Choose the reason code.';
  const result = await command('ops.underwriting.renewal_referral', (ctx) =>
    decideReferral(ctx, referralId, { outcome, loadingPercent, reasonCodes: reasonCode ? [reasonCode] : [], note }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/underwriting');
  return null;
}
