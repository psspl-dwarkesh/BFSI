'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { declareCondition } from '@/server/domain/customer';
import { DomainError } from '@/server/db';

const fields = z.object({
  memberId: z.uuid(),
  condition: z.string().trim().min(2).max(160),
  diagnosedOn: z.iso.date().optional().or(z.literal('')),
});

export async function declareCustomerCondition(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const say = await wording();
    return parsed.error.issues[0]?.path[0] === 'condition'
      ? say('Name the condition.', 'स्वास्थ्य स्थिति का नाम लिखें।')
      : say('Check the condition details.', 'स्वास्थ्य स्थिति का विवरण जाँचें।');
  }
  const { memberId, condition, diagnosedOn } = parsed.data;
  const result = await command('customer.declare_condition', async (ctx) => {
    // the member must belong to the signed-in customer
    const own = await ctx.db.maybe('select 1 from insure.insured_members m join insure.policies p on p.id = m.policy_id where m.id = $1 and p.party_id = $2', [memberId, actor.partyId]);
    if (!own) throw new DomainError('member', { en: 'Choose a member on your own policy.', hi: 'अपनी पॉलिसी में शामिल कोई सदस्य चुनें।' });
    return declareCondition(ctx, memberId, { condition, diagnosedOn: diagnosedOn || null });
  });
  if (!result.ok) return result.error;
  revalidatePath('/c/disclosures');
  return null;
}
