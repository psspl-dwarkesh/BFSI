'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { setPartnerStatus } from '@/server/domain/admin';
import { decidePartnerLocation, registerPartner } from '@/server/domain/network';
import { MAPS_LINK_MESSAGES, readMapsLink } from '@/server/adapters/maps-link';

const statusFields = z.object({
  partnerId: z.uuid(),
  empanelment: z.enum(['pipeline', 'active', 'suspended', 'delisted']).or(z.literal('')).optional(),
  cashless: z.enum(['live', 'suspended']).or(z.literal('')).optional(),
  reason: z.string().trim().min(10, 'Record the reason. It is shown to the partner (at least 10 characters).'),
});

export async function setPartnerStatusAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'network_admin');
  const parsed = statusFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the status change.';
  const { partnerId, reason } = parsed.data;
  const empanelment = parsed.data.empanelment || undefined;
  const cashless = parsed.data.cashless || undefined;
  if (!empanelment && !cashless) return 'Choose an empanelment or cashless status to change.';
  const result = await command('admin.set_partner_status', (ctx) => setPartnerStatus(ctx, partnerId, { empanelment, cashless, reason }));
  if (!result.ok) return result.error;
  revalidatePath('/admin/network');
  return null;
}

const decisionFields = z.object({
  partnerId: z.uuid(),
  decision: z.enum(['approve', 'refuse']),
  reason: z.string().trim().max(500).default(''),
});

/** Approve or refuse a partner's new map pin. Refusing needs a reason, which the partner sees. */
export async function decideLocationAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'network_admin');
  const parsed = decisionFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Choose approve or refuse.';
  const { partnerId, decision, reason } = parsed.data;
  if (decision === 'refuse' && reason.length < 10) return 'Say why the location is refused. The partner sees it (at least 10 characters).';
  const result = await command('admin.partner_location', (ctx) => decidePartnerLocation(ctx, partnerId, { approve: decision === 'approve', reason }));
  if (!result.ok) return result.error;
  revalidatePath('/admin/network');
  revalidatePath('/c/network');
  return null;
}

const registerFields = z.object({
  type: z.enum(['hospital', 'garage'], 'Choose hospital or garage.'),
  name: z.string().trim().min(3, 'Enter the partner name.').max(120),
  city: z.string().trim().min(2, 'Enter the city.').max(60),
  region: z.string().trim().min(2, 'Choose the region.').max(40),
  address: z.string().trim().min(5, 'Enter the address.').max(300),
  services: z.enum(['cashless', 'reimbursement', 'both'], 'Choose the services the partner offers.'),
  link: z.string().trim().max(2000).default(''),
});

export type RegisterState = { error: string | null; done: { partnerNo: string; pinned: boolean } | null };

/** Register a hospital or garage. It starts in the pipeline, off the customer map, until it is marked active. */
export async function registerPartnerAction(_previous: RegisterState, form: FormData): Promise<RegisterState> {
  await requirePageRole('admin', 'network_admin');
  const parsed = registerFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the partner details.', done: null };
  const { link, ...input } = parsed.data;
  let pin: { lat: number; lng: number } | null = null;
  if (link) {
    const read = await readMapsLink(link);
    if (!read.ok) return { error: MAPS_LINK_MESSAGES[read.reason], done: null };
    pin = { lat: read.pin.lat, lng: read.pin.lng };
  }
  const result = await command('admin.register_partner', (ctx) => registerPartner(ctx, { ...input, pin, link: link || null }));
  if (!result.ok) return { error: result.error, done: null };
  revalidatePath('/admin/network');
  return { error: null, done: { partnerNo: result.data.partnerNo, pinned: Boolean(pin) } };
}
