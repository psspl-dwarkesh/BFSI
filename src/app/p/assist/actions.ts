'use server';

// Partner Hub P8 mutation (agent): log a service contact against a customer in the agent's own book. The party is
// resolved from one of the agent's claims (scoped by p.agent_user_id = actor.id), so an agent can only log against
// their own customers. Starting a claim/renewal on a customer's behalf needs an OTP-consent flow that is out of
// scope here, so those buttons stay disabled ("opens in full demo").

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError } from '@/server/db';
import { logServiceContact } from '@/server/domain/grievances';

export async function logContactAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'agent');
  const parsed = z.object({
    claimNo: z.string().trim().min(1, 'Choose the customer.'),
    channel: z.enum(['call', 'whatsapp', 'app', 'email']),
    topic: z.string().trim().min(3, 'Say what the contact was about.').max(160),
    note: z.string().trim().max(2000).optional(),
    resolved: z.enum(['true', 'false']).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the contact details.';
  const { claimNo, channel, topic, note, resolved } = parsed.data;
  const result = await command('partner.assist.log_contact', async (ctx) => {
    const party = await ctx.db.maybe<{ party_id: string }>(
      `select p.party_id from insure.claims c join insure.policies p on p.id = c.policy_id
        where c.claim_no = $1 and p.agent_user_id = $2`,
      [claimNo, ctx.actor.id],
    );
    if (!party) throw new DomainError('not_found', 'That customer is not in your book.');
    return logServiceContact(ctx, { partyId: party.party_id, channel, topic, note: note || undefined, resolved: resolved === 'true' });
  });
  if (!result.ok) return result.error;
  revalidatePath('/p/assist');
  return null;
}
