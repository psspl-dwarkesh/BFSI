'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { completeServiceRequest } from '@/server/domain/customer';

/** C15/O: staff complete or reject a policy-change request, with a note the customer reads. */
export async function completeServiceRequestAction(_prev: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'contact_centre', 'renewal_ops', 'underwriter');
  const parsed = z.object({
    id: z.uuid(),
    outcome: z.enum(['completed', 'rejected']),
    note: z.string().trim().min(5, 'Add a short note for the customer.').max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the note.';
  const result = await command('ops.service_request.close', (ctx) => completeServiceRequest(ctx, parsed.data.id, parsed.data.outcome, parsed.data.note));
  if (!result.ok) return result.error;
  revalidatePath('/ops/requests');
  return null;
}
