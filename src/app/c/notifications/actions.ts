'use server';

import { revalidatePath } from 'next/cache';
import { command } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { markAppMessagesRead } from '@/server/domain/notify';

/** Opening Notifications marks the customer's own in-app messages read, so the unread count on Home goes down. */
export async function markNotificationsRead(): Promise<void> {
  await requirePortal('customer');
  const result = await command('customer.read_notifications', (ctx) => markAppMessagesRead(ctx));
  if (result.ok && result.data > 0) revalidatePath('/c');
}
