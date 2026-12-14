'use server';

// Partner Hub P6 mutations (garage): advance the repair milestone and submit the final invoice. updateRepairStage
// enforces the forward-only milestone order and garage ownership; submitFinalInvoice enforces that the repair is
// authorised and that the invoice is within tolerance of the authorisation, all in the domain layer. Each action
// returns its outcome to the form so a refusal is shown, not swallowed.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { submitFinalInvoice, updateRepairStage } from '@/server/domain/claims/motor';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type StageState = { error: string | null; done: boolean };

/** Mark the vehicle in repair (from authorised). */
export async function startRepairAction(_previous: StageState, form: FormData): Promise<StageState> {
  await requirePageRole('partner', 'garage');
  const claimNo = z.string().trim().min(1).safeParse(form.get('claimNo'));
  if (!claimNo.success) return { error: 'Choose the repair to start.', done: false };
  const result = await command('partner.repair.start', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo.data);
    return updateRepairStage(ctx, claim.id, 'in_repair');
  });
  if (!result.ok) return { error: result.error, done: false };
  revalidatePath('/p/repairs');
  return { error: null, done: true };
}

/** Mark the vehicle ready for delivery, with an optional ready date. */
export async function markReadyAction(_previous: StageState, form: FormData): Promise<StageState> {
  await requirePageRole('partner', 'garage');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the repair.'),
    readyDate: z.string().trim().refine((v) => v === '' || CALENDAR_DATE.test(v), 'Enter the ready date as a calendar date.').optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the ready date.', done: false };
  const { claimNo, readyDate } = parsed.data;
  const result = await command('partner.repair.ready', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return updateRepairStage(ctx, claim.id, 'ready', readyDate || undefined);
  });
  if (!result.ok) return { error: result.error, done: false };
  revalidatePath('/p/repairs');
  return { error: null, done: true };
}

export type InvoiceState = {
  error: string | null;
  sent: { claimNo: string; invoiceNo: string; approved: boolean; payablePaise: number; reason: string | null } | null;
};

export async function submitFinalInvoiceAction(_previous: InvoiceState, form: FormData): Promise<InvoiceState> {
  await requirePageRole('partner', 'garage');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the claim.'),
    invoiceNo: z.string().trim().min(1, 'Enter the invoice number.').max(60),
    invoiceRupees: z.coerce.number().positive('Enter the invoice total in rupees.'),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the invoice.', sent: null };
  const { claimNo, invoiceNo, invoiceRupees } = parsed.data;
  const result = await command('partner.repair.invoice', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return submitFinalInvoice(ctx, claim.id, { invoiceNo, invoicePaise: Math.round(invoiceRupees * 100) });
  });
  if (!result.ok) return { error: result.error, sent: null };
  revalidatePath('/p/repairs');
  revalidatePath('/p/payments');
  const r = result.data;
  return {
    error: null,
    sent: { claimNo, invoiceNo, approved: r.approved, payablePaise: r.payablePaise, reason: 'reason' in r ? r.reason : null },
  };
}
