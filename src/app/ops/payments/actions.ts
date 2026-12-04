'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { confirmPayment, failPayment, releasePayment, resolveBreak } from '@/server/domain/claims/settlement';

async function paymentIdByNo(ctx: Ctx, paymentNo: string): Promise<string> {
  const row = await ctx.db.maybe<{ id: string }>('select id from insure.payments where payment_no = $1', [paymentNo]);
  if (!row) throw new DomainError('not_found', 'Payment not found.');
  return row.id;
}

/** O8: a finance officer releases a single payment waiting for release (maker-checker: not the creator). */
export async function releasePaymentAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const parsed = z.object({ paymentNo: z.string().trim().min(1) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Choose a payment.';
  const result = await command('ops.payment.release', async (ctx) => releasePayment(ctx, await paymentIdByNo(ctx, parsed.data.paymentNo)));
  if (!result.ok) return result.error;
  revalidatePath('/ops/payments');
  return null;
}

/** O8: record the bank confirmation (reference) for an instructed payment. */
export async function confirmPaymentAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const parsed = z.object({
    paymentNo: z.string().trim().min(1),
    bankRef: z.string().trim().min(3, 'Enter the bank reference.').max(60),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reference.';
  const result = await command('ops.payment.confirm', async (ctx) => confirmPayment(ctx, await paymentIdByNo(ctx, parsed.data.paymentNo), parsed.data.bankRef));
  if (!result.ok) return result.error;
  revalidatePath('/ops/payments');
  return null;
}

/** O8: mark an instructed payment as failed/returned so it goes to the failed queue. */
export async function failPaymentAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const parsed = z.object({
    paymentNo: z.string().trim().min(1),
    reason: z.string().trim().min(5, 'Record why the payment failed.').max(200),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the reason.';
  const result = await command('ops.payment.fail', async (ctx) => failPayment(ctx, await paymentIdByNo(ctx, parsed.data.paymentNo), parsed.data.reason));
  if (!result.ok) return result.error;
  revalidatePath('/ops/payments');
  return null;
}

/** O8: a finance officer resolves an open reconciliation break. */
export async function resolveBreakAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const parsed = z.object({
    breakId: z.uuid(),
    resolution: z.string().trim().min(10, 'Record how the break was resolved.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the resolution.';
  const result = await command('ops.recon.resolve', (ctx) => resolveBreak(ctx, parsed.data.breakId, parsed.data.resolution));
  if (!result.ok) return result.error;
  revalidatePath('/ops/payments');
  return null;
}
