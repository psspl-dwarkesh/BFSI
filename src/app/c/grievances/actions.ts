'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { raiseGrievance, GRIEVANCE_CATEGORIES } from '@/server/domain/grievances';

const fields = z.object({
  category: z.enum(GRIEVANCE_CATEGORIES),
  description: z.string().trim().min(10, 'Please describe the issue in a little more detail.').max(2000),
  linkedRef: z.string().trim().max(40).optional(),
});

export async function raiseCustomerGrievance(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Please check the complaint details.';
  const { category, description, linkedRef } = parsed.data;
  const result = await command('customer.raise_grievance', (ctx) =>
    raiseGrievance(ctx, { partyId: actor.partyId, category, description, linkedRef: linkedRef || null, channel: 'web' }));
  if (!result.ok) return result.error;
  revalidatePath('/c/grievances');
  return null;
}
