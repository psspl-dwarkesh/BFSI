'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { raisePolicyChange, requestNomineeChange } from '@/server/domain/customer';

export type RequestState = { ok: boolean; error: string | null };

/** C15: the customer raises a policy-change request. Ownership of the policy is checked in the domain. */
export async function raisePolicyChangeAction(_prev: RequestState | null, form: FormData): Promise<RequestState> {
  await requirePortal('customer');
  const say = await wording();
  if (form.get('kind') === 'nominee') {
    const nominee = z.object({
      policyNo: z.string().trim().min(1, say('Choose a policy.', 'एक पॉलिसी चुनें।')),
      name: z.string().trim().min(2, say('Enter the nominee\'s full name.', 'नामित व्यक्ति का पूरा नाम लिखें।')).max(120),
      relation: z.string().trim().min(2, say('Choose the relation.', 'रिश्ता चुनें।')).max(40),
      sharePercent: z.coerce.number().int().min(1, say('The share is between 1 and 100%.', 'हिस्सा 1 से 100% के बीच हो।')).max(100, say('The share is between 1 and 100%.', 'हिस्सा 1 से 100% के बीच हो।')),
    }).safeParse(Object.fromEntries(form));
    if (!nominee.success) return { ok: false, error: nominee.error.issues[0]?.message ?? say('Check the nominee details.', 'नामित व्यक्ति का विवरण जाँचें।') };
    const { policyNo, ...input } = nominee.data;
    // The domain checks the policy belongs to this customer before it records anything.
    const result = await command('customer.nominee_change', async (ctx) => {
      const policy = await ctx.db.one<{ id: string }>('select id from insure.policies where policy_no = $1', [policyNo]);
      return requestNomineeChange(ctx, policy.id, input);
    });
    if (!result.ok) return { ok: false, error: result.error };
    revalidatePath('/c/requests');
    return { ok: true, error: null };
  }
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
