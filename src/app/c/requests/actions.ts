'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { raisePolicyChange } from '@/server/domain/customer';

export type RequestState = { ok: boolean; error: string | null };

/** C15: the customer raises a policy-change request. Ownership of the policy is checked in the domain. */
export async function raisePolicyChangeAction(_prev: RequestState | null, form: FormData): Promise<RequestState> {
  await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({
    policyNo: z.string().trim().min(1, say('Choose a policy.', 'एक पॉलिसी चुनें।')),
    kind: z.enum(['correction', 'endorsement', 'cancellation', 'reinstatement']),
    summary: z.string().trim().min(10, say('Tell us what you want to change, in a sentence.', 'बताइए आप क्या बदलना चाहते हैं, एक वाक्य में।')).max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? say('Check the request.', 'अनुरोध जाँचें।') };
  const result = await command('customer.policy_change', (ctx) => raisePolicyChange(ctx, parsed.data));
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath('/c/requests');
  return { ok: true, error: null };
}
