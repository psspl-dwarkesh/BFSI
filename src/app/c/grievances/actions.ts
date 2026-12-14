'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { answerGrievance, escalateGrievance, raiseGrievance, GRIEVANCE_CATEGORIES } from '@/server/domain/grievances';

const fields = z.object({
  category: z.enum(GRIEVANCE_CATEGORIES),
  description: z.string().trim().min(10).max(2000),
  linkedRef: z.string().trim().max(40).optional(),
});

export async function raiseCustomerGrievance(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const say = await wording();
    return parsed.error.issues[0]?.path[0] === 'description'
      ? say('Please describe the issue in a little more detail.', 'कृपया समस्या थोड़ा और विस्तार से बताएँ।')
      : say('Please check the complaint details.', 'कृपया शिकायत का विवरण जाँचें।');
  }
  const { category, description, linkedRef } = parsed.data;
  const result = await command('customer.raise_grievance', (ctx) =>
    raiseGrievance(ctx, { partyId: actor.partyId, category, description, linkedRef: linkedRef || null, channel: 'web' }));
  if (!result.ok) return result.error;
  revalidatePath('/c/grievances');
  return null;
}

export type ComplaintActionState = { error: string | null; done: string | null };

/** The customer answers what the grievance officer asked for. The domain checks the complaint is theirs. */
export async function replyToComplaint(_previous: ComplaintActionState, form: FormData): Promise<ComplaintActionState> {
  await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({ id: z.string().uuid(), answer: z.string().trim().min(5).max(2000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: say('Please write your reply.', 'कृपया अपना जवाब लिखें।'), done: null };
  const result = await command('customer.answer_grievance', (ctx) => answerGrievance(ctx, parsed.data.id, parsed.data.answer));
  if (!result.ok) return { error: result.error, done: null };
  revalidatePath('/c/grievances');
  return { error: null, done: say('Thank you. We have your reply and are looking into it.', 'धन्यवाद। आपका जवाब मिल गया है, हम इसे देख रहे हैं।') };
}

/** Escalate to the next level (Bima Bharosa, then the Insurance Ombudsman). The domain decides whether it is allowed yet. */
export async function escalateComplaint(_previous: ComplaintActionState, form: FormData): Promise<ComplaintActionState> {
  await requirePortal('customer');
  const say = await wording();
  const parsed = z.object({ id: z.string().uuid(), reason: z.string().trim().min(5).max(1000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: say('Please tell us why you are escalating.', 'कृपया बताएँ कि आप आगे क्यों ले जा रहे हैं।'), done: null };
  const result = await command('customer.escalate_grievance', (ctx) => escalateGrievance(ctx, parsed.data.id, parsed.data.reason));
  if (!result.ok) return { error: result.error, done: null };
  revalidatePath('/c/grievances');
  return { error: null, done: say(`Escalated. Your reference is ${result.data.reference}.`, `आगे भेज दी गई। आपका संदर्भ ${result.data.reference} है।`) };
}
