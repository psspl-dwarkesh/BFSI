'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { loadRenewalByNo } from '@/server/domain/renewals/common';
import { generateQuote } from '@/server/domain/renewals/quotes';

/**
 * O10: renewal operations prepare a fresh quote with the customer's current choices (for example after a cover or
 * price change). The domain checks the staff member's lines, regions and conflicts, and refers the renewal to an
 * underwriter if the new price is outside the automatic rules.
 */
export async function refreshQuoteAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'renewal_ops');
  const parsed = z.object({ renewalNo: z.string().trim().min(1).max(40) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Choose a renewal.';
  const result = await command('ops.renewal.refresh_quote', async (ctx) => {
    const r = await loadRenewalByNo(ctx, parsed.data.renewalNo);
    await generateQuote(ctx, r.id);
  });
  if (!result.ok) return result.error;
  revalidatePath('/ops/renewals');
  return null;
}
