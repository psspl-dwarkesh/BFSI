'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { setConsent, updatePreferences, revokeDelegation, signOutDevice, CONSENT_PURPOSES } from '@/server/domain/customer';

export async function toggleConsent(form: FormData): Promise<void> {
  const actor = await requirePortal('customer');
  const partyId = actor.partyId;
  if (!partyId) return;
  const parsed = z.object({ purpose: z.enum(CONSENT_PURPOSES), granted: z.enum(['true', 'false']) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  await command('customer.set_consent', (ctx) => setConsent(ctx, partyId, parsed.data.purpose, parsed.data.granted === 'true'));
  revalidatePath('/c/profile');
}

export async function savePreferences(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const partyId = actor.partyId;
  if (!partyId) return 'Sign in again to continue.';
  const parsed = z.object({
    language: z.enum(['en', 'hi']).optional(),
    preferredChannel: z.enum(['whatsapp', 'sms', 'email', 'app', 'voice']).optional(),
    quietFrom: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    quietTo: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check your preferences and try again.';
  const result = await command('customer.update_preferences', (ctx) => updatePreferences(ctx, partyId, parsed.data));
  if (!result.ok) return result.error;
  revalidatePath('/c/profile');
  return null;
}

export async function revokeDelegationAction(form: FormData): Promise<void> {
  const actor = await requirePortal('customer');
  const partyId = actor.partyId;
  if (!partyId) return;
  const id = z.uuid().safeParse(form.get('delegationId'));
  if (!id.success) return;
  await command('customer.revoke_delegation', (ctx) => revokeDelegation(ctx, partyId, id.data));
  revalidatePath('/c/profile');
}

export async function signOutDeviceAction(form: FormData): Promise<void> {
  await requirePortal('customer');
  const id = z.string().min(1).safeParse(form.get('loginEventId'));
  if (!id.success) return;
  await command('customer.sign_out_device', (ctx) => signOutDevice(ctx, id.data));
  revalidatePath('/c/profile');
}
