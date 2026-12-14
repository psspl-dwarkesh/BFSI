'use server';

// P11 partner profile: the services a hospital or garage offers, and its pin on the customer network map. A pin is
// read from a Google Maps link on the server (short links are opened there) or taken from the phone's location, shown
// back to the partner to confirm, then sent to the network team, who approve it before customers see it. The partner
// is the signed-in user's own partner, checked again in the domain functions.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { MAPS_LINK_MESSAGES, readMapsLink } from '@/server/adapters/maps-link';
import { requestPartnerLocation, setPartnerServices, withdrawPartnerLocation } from '@/server/domain/network';

const MAP_ROLES = ['hospital_desk', 'garage'] as const;

export type PinCheck = { error: string | null; pin: { lat: number; lng: number; approximate: boolean; link: string } | null };

/** Step 1: read the pin from the pasted link, so the partner can check it on the map. Nothing is saved. */
export async function findPinAction(_previous: PinCheck, form: FormData): Promise<PinCheck> {
  await requirePageRole('partner', ...MAP_ROLES);
  const link = String(form.get('link') ?? '').trim().slice(0, 2000);
  if (!link) return { error: 'Paste the Google Maps link to your place.', pin: null };
  const result = await readMapsLink(link);
  if (!result.ok) return { error: MAPS_LINK_MESSAGES[result.reason], pin: null };
  return { error: null, pin: { lat: result.pin.lat, lng: result.pin.lng, approximate: result.pin.precision === 'view', link } };
}

const sendFields = z.discriminatedUnion('source', [
  z.object({ source: z.literal('maps_link'), link: z.string().trim().min(1).max(2000) }),
  z.object({ source: z.literal('device'), lat: z.coerce.number(), lng: z.coerce.number() }),
]);

/** Step 2: the partner confirmed "This is us". A link is read again here, so the pin saved is the one in the link. */
export async function sendLocationAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', ...MAP_ROLES);
  const parsed = sendFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check the location and try again.';
  let pin: { lat: number; lng: number };
  let link: string | null = null;
  if (parsed.data.source === 'maps_link') {
    const read = await readMapsLink(parsed.data.link);
    if (!read.ok) return MAPS_LINK_MESSAGES[read.reason];
    pin = read.pin;
    link = parsed.data.link;
  } else {
    pin = { lat: parsed.data.lat, lng: parsed.data.lng };
  }
  const result = await command('partner.location.request', (ctx) => requestPartnerLocation(ctx, { ...pin, source: parsed.data.source, link }));
  if (!result.ok) return result.error;
  revalidatePath('/p/profile');
  return null;
}

export async function withdrawLocationAction(): Promise<void> {
  await requirePageRole('partner', ...MAP_ROLES);
  await command('partner.location.withdraw', (ctx) => withdrawPartnerLocation(ctx));
  revalidatePath('/p/profile');
}

export async function setServicesAction(_previous: { error: string | null; saved: boolean }, form: FormData): Promise<{ error: string | null; saved: boolean }> {
  await requirePageRole('partner', ...MAP_ROLES);
  const parsed = z.enum(['cashless', 'reimbursement', 'both']).safeParse(form.get('services'));
  if (!parsed.success) return { error: 'Choose the services you offer.', saved: false };
  const result = await command('partner.services', (ctx) => setPartnerServices(ctx, parsed.data));
  if (!result.ok) return { error: result.error, saved: false };
  revalidatePath('/p/profile');
  return { error: null, saved: true };
}
