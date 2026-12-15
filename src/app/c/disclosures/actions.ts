'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { declareCondition } from '@/server/domain/customer';
import { DomainError } from '@/server/db';
import { isoDate, now } from '@/server/clock';

const fields = z.object({
  memberId: z.uuid(),
  condition: z.string().trim().min(3).max(160),
  diagnosedOn: z.iso.date().optional().or(z.literal('')),
});

/** An error, with what the person entered so the form shows it again instead of starting empty. */
export type DeclareState = { error: string; values: { memberId: string; condition: string; diagnosedOn: string } } | null;

export async function declareCustomerCondition(_previous: DeclareState, form: FormData): Promise<DeclareState> {
  const actor = await requirePortal('customer');
  const values = { memberId: String(form.get('memberId') ?? ''), condition: String(form.get('condition') ?? ''), diagnosedOn: String(form.get('diagnosedOn') ?? '') };
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const say = await wording();
    const error = parsed.error.issues[0]?.path[0] === 'condition'
      ? say('Name the condition, in at least 3 letters.', 'स्वास्थ्य स्थिति का नाम कम से कम 3 अक्षरों में लिखें।')
      : say('Check the condition details.', 'स्वास्थ्य स्थिति का विवरण जाँचें।');
    return { error, values };
  }
  const { memberId, condition, diagnosedOn } = parsed.data;
  if (diagnosedOn && diagnosedOn > isoDate(await now())) {
    const say = await wording();
    return { error: say('The date diagnosed cannot be after today.', 'निदान की तारीख आज के बाद की नहीं हो सकती।'), values };
  }
  const result = await command('customer.declare_condition', async (ctx) => {
    // the member must belong to the signed-in customer
    const own = await ctx.db.maybe('select 1 from insure.insured_members m join insure.policies p on p.id = m.policy_id where m.id = $1 and p.party_id = $2', [memberId, actor.partyId]);
    if (!own) throw new DomainError('member', { en: 'Choose a member on your own policy.', hi: 'अपनी पॉलिसी में शामिल कोई सदस्य चुनें।' });
    return declareCondition(ctx, memberId, { condition, diagnosedOn: diagnosedOn || null });
  });
  if (!result.ok) return { error: result.error, values };
  revalidatePath('/c/disclosures');
  return null;
}
