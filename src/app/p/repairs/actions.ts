'use server';

// Partner Hub P6 mutations (garage): advance the repair milestone and submit the final invoice. updateRepairStage
// enforces the forward-only milestone order and garage ownership; submitFinalInvoice enforces that the repair is
// authorised and that the invoice is within tolerance of the authorisation — all in the domain layer.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { submitFinalInvoice, updateRepairStage } from '@/server/domain/claims/motor';

/** One-click: mark the vehicle in repair (from authorised). */
export async function startRepairAction(form: FormData): Promise<void> {
  await requirePageRole('partner', 'garage');
  const claimNo = z.string().trim().min(1).safeParse(form.get('claimNo'));
  if (!claimNo.success) return;
  await command('partner.repair.start', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo.data);
    return updateRepairStage(ctx, claim.id, 'in_repair');
  });
  revalidatePath('/p/repairs');
}

/** Mark the vehicle ready for delivery, with an optional ready date. */
export async function markReadyAction(form: FormData): Promise<void> {
  await requirePageRole('partner', 'garage');
  const parsed = z.object({ claimNo: z.string().trim().min(1), readyDate: z.string().trim().optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const { claimNo, readyDate } = parsed.data;
  await command('partner.repair.ready', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return updateRepairStage(ctx, claim.id, 'ready', readyDate || undefined);
  });
  revalidatePath('/p/repairs');
}

export async function submitFinalInvoiceAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'garage');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the claim.'),
    invoiceNo: z.string().trim().min(1, 'Enter the invoice number.').max(60),
    invoiceRupees: z.coerce.number().positive('Enter the invoice total in rupees.'),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the invoice.';
  const { claimNo, invoiceNo, invoiceRupees } = parsed.data;
  const result = await command('partner.repair.invoice', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    return submitFinalInvoice(ctx, claim.id, { invoiceNo, invoicePaise: Math.round(invoiceRupees * 100) });
  });
  if (!result.ok) return result.error;
  revalidatePath('/p/repairs');
  return null;
}
