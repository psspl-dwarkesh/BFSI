'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command } from '@/server/command';
import { confirmReview, oneStepRenew, payRenewal, requoteRenewal } from '@/server/domain/renewals/checkout';
import { requirePortal } from '@/server/portal';
import type { ActionState } from './copy';

const renewalNo = z.string().trim().regex(/^[A-Z0-9-]{3,40}$/);
const paise = z.coerce.number().int().min(0).max(1_000_000_000_00);
const addOnCode = z.string().regex(/^[a-z0-9_]{2,40}$/);

const requoteFields = z.object({
  renewalNo,
  sumInsuredPaise: paise.optional(),
  deductiblePaise: paise,
  addOns: z.array(addOnCode).max(12),
});

function refresh(no: string) {
  revalidatePath(`/c/renew/${no}`);
  revalidatePath('/c/renew');
}

/** New quote version with the customer's choices (sum insured, deductible, add-ons). */
export async function requoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const raw = form.get('sumInsuredPaise');
  const parsed = requoteFields.safeParse({
    renewalNo: form.get('renewalNo'),
    sumInsuredPaise: raw === null || raw === '' ? undefined : raw,
    deductiblePaise: form.get('deductiblePaise'),
    addOns: form.getAll('addOns'),
  });
  if (!parsed.success) return { ok: false, message: 'Check your choices and try again.', code: 'form' };
  const { renewalNo: no, sumInsuredPaise, deductiblePaise, addOns } = parsed.data;
  const result = await command('renewal.requote', (ctx) => requoteRenewal(ctx, no, { sumInsuredPaise, deductiblePaise, addOns }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no);
  return { ok: true, message: result.data.referral ? 'referral' : 'updated' };
}

/** The customer confirms the pre-filled details, then goes to payment. */
export async function confirmReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const parsed = z.object({ renewalNo, confirm: z.literal('on') }).safeParse({ renewalNo: form.get('renewalNo'), confirm: form.get('confirm') });
  if (!parsed.success) return { ok: false, message: 'Tick the box to confirm your details are correct.', code: 'confirm' };
  const no = parsed.data.renewalNo;
  const result = await command('renewal.confirm_review', (ctx) => confirmReview(ctx, no), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no);
  redirect(`/c/renew/${no}/pay`);
}

const payFields = z.object({
  renewalNo,
  quoteId: z.uuid(),
  method: z.enum(['upi', 'card', 'netbanking']),
  key: z.uuid(),
  autoDebit: z.literal('on').optional(),
});

/** One payment attempt against the quote the customer saw. A decline comes back with a fresh key for the retry. */
export async function payAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const parsed = payFields.safeParse({
    renewalNo: form.get('renewalNo'), quoteId: form.get('quoteId'), method: form.get('method'), key: form.get('key'), autoDebit: form.get('autoDebit') ?? undefined,
  });
  if (!parsed.success) return { ok: false, message: 'Choose how you want to pay.', code: 'form', key: randomUUID() };
  const { renewalNo: no, quoteId, method, key, autoDebit } = parsed.data;
  const result = await command('renewal.pay', (ctx) => payRenewal(ctx, no, { quoteId, method, key, autoDebit: autoDebit === 'on' }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code, key: randomUUID() };
  refresh(no);
  revalidatePath('/c/payments');
  if (!result.data.ok) return { ok: false, message: result.data.reason, code: 'payment_failed', key: randomUUID() };
  redirect(`/c/renew/${no}/done`);
}

const oneStepFields = z.object({ renewalNo, quoteId: z.uuid(), method: z.enum(['upi', 'card', 'netbanking']), key: z.uuid() });

/** The green path: one confirm, then quote + pay + issue in one command. */
export async function oneStepAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const parsed = oneStepFields.safeParse({ renewalNo: form.get('renewalNo'), quoteId: form.get('quoteId'), method: form.get('method'), key: form.get('key') });
  if (!parsed.success) return { ok: false, message: 'Check your choices and try again.', code: 'form', key: randomUUID() };
  const { renewalNo: no, quoteId, method, key } = parsed.data;
  const result = await command('renewal.one_step', (ctx) => oneStepRenew(ctx, no, { quoteId, method, key }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code, key: randomUUID() };
  refresh(no);
  revalidatePath('/c');
  revalidatePath('/c/payments');
  if (!result.data.ok) return { ok: false, message: result.data.reason, code: 'payment_failed', key: randomUUID() };
  redirect(`/c/renew/${no}/done`);
}
