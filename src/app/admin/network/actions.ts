'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { setPartnerStatus } from '@/server/domain/admin';

const statusFields = z.object({
  partnerId: z.uuid(),
  empanelment: z.enum(['pipeline', 'active', 'suspended', 'delisted']).or(z.literal('')).optional(),
  cashless: z.enum(['live', 'suspended']).or(z.literal('')).optional(),
  reason: z.string().trim().min(10, 'Record the reason — it is shown to the partner (at least 10 characters).'),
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
